import { GameObjects, Math as PMath, Scene } from 'phaser';
import { COUNTDOWN_TICKS, OFFSCREEN_MARGIN, PLAYER_H, PLAYER_W, TICK_RATE, TILE, VIEW_H, VIEW_W, VIEW_ZOOM } from '../../shared/constants';
import type { Level } from '../../shared/level';
import type { MatchState } from '../../shared/sim';
import type { Vec } from '../session/MatchSession';

/**
 * The zone starts showing when you're this close to its sides / top / bottom (px). The bottom
 * is tight because runners on level ground are naturally only ~210 px above it.
 */
const WARN_SIDE = 340, WARN_TOP = 220, WARN_BOTTOM = 160;
/** The zone's edge fades out this far (px) from the runner along it. */
const ZONE_FADE = 460;
/** The red band outside the zone's edge: thickness of each layer, from the edge out. */
const ZONE_BANDS = [18, 40, 80, 140];
const ZONE_STEP = 24;
/** After finishing, your view zooms in on your runner this much. */
const CHEER_ZOOM = 2.1;
/**
 * Once you get moving, your view leans toward where the course goes next: the racing line
 * this many nodes (tiles) ahead, this share of the way, at most this far, full at this speed.
 */
const LEAD_NODES = 10, LEAD_SHARE = 0.55, LEAD_MAX_X = 210, LEAD_MAX_Y = 110, LEAD_FULL_SPEED = 260;
/** In versus, your view stays where you were knocked out for this long before moving on. */
const OUT_HOLD_TICKS = Math.round(1.3 * TICK_RATE);

/**
 * The 3-2-1 countdown: one camera shot per number, hard cuts between them. `at` is the shot's
 * centre relative to the runner, `push` how much the zoom grows over the shot.
 */
interface Shot { at: Vec; drift: Vec; zoom: number; push: number; angle: number; }
const SHOTS: Shot[] = [
    { at: { x: 380, y: -130 }, drift: { x: -200, y: 30 }, zoom: 0.9, push: 0.08, angle: 0 },
    { at: { x: 10, y: -10 }, drift: { x: 0, y: 0 }, zoom: 2.3, push: 0.35, angle: 4 },
    { at: { x: 170, y: -50 }, drift: { x: -60, y: 0 }, zoom: 1.55, push: 0.2, angle: -3 },
];

interface View {
    camera: Phaser.Cameras.Scene2D.Camera;
    player: number;
    /** eases out jumps (respawn, hook, switching to the leader) */
    offset: Vec;
    last: Vec | null;
    zone: GameObjects.Graphics;
    /** spectating: the runner picked to watch, or null for the default (see update) */
    watch: number | null;
    zoom: number;
    angle: number;
    /** current lean toward the course ahead (eased) */
    lead: Vec;
}

/**
 * One zoomed camera per player on this machine (split top / bottom for two), each centred on
 * its player. During the countdown it cuts between a few shots of the start. Once its player
 * has finished it zooms in on them; once they're out it holds there for a moment, then shows
 * the elimination zone. Either way `spectate` picks another runner to watch instead.
 * Each view also draws that zone's edge when its player gets close to it.
 */
export class CameraRig {
    private views: View[];

    constructor(scene: Scene, private level: Level, players: number[]) {
        const h = VIEW_H / players.length;
        this.views = players.map((player, i) => {
            const camera = i === 0 ? scene.cameras.main : scene.cameras.add(0, 0, VIEW_W, h);
            camera.setViewport(0, i * h, VIEW_W, h).setZoom(VIEW_ZOOM);
            return {
                camera, player, offset: { x: 0, y: 0 }, last: null, zone: scene.add.graphics().setDepth(500), watch: null,
                zoom: VIEW_ZOOM, angle: 0, lead: { x: 0, y: 0 },
            };
        });
        for (const v of this.views) for (const other of this.views) if (other !== v) other.camera.ignore(v.zone);
    }

    get cameras() { return this.views.map(v => v.camera); }

    /** The camera belonging to a player on this machine, if any. */
    cameraOf(player: number) { return this.views.find(v => v.player === player)?.camera; }

    /** Make a world object visible only in that player's view. */
    onlyFor(player: number, object: GameObjects.GameObject) {
        for (const v of this.views) if (v.player !== player) v.camera.ignore(object);
    }

    /**
     * Watch the previous / next runner still racing, starting from the leader. Only for a player
     * who is out or has finished. Returns whether anything changed.
     */
    spectate(s: MatchState, player: number, step: -1 | 1) {
        const v = this.views.find(w => w.player === player);
        const me = s.players[player];
        const racing = s.players.map((_, i) => i).filter(i => isRacing(s, i));
        if (!v || (me.alive && !me.finished) || !racing.length) return false;
        const from = Math.max(0, racing.indexOf(v.watch ?? s.leader));
        v.watch = racing[(from + (v.watch === null ? 0 : step) + racing.length) % racing.length];
        return true;
    }

    /** Who a spectating player is looking at, or null while still looking at themselves. */
    watching(s: MatchState, player: number) {
        const v = this.views.find(w => w.player === player);
        if (!v) return null;
        if (v.watch !== null) return v.watch;
        return s.players[player].finished || this.holding(s, player) ? null : s.leader;
    }

    /** The countdown shot showing now (0, 1, 2), or -1 once the race is on. */
    static shot(s: MatchState) {
        if (s.phase !== 'countdown') return -1;
        return Math.min(SHOTS.length - 1, Math.floor((1 - s.countdown / COUNTDOWN_TICKS) * SHOTS.length));
    }

    private holding(s: MatchState, player: number) {
        const p = s.players[player];
        return !p.alive && s.raceTicks - p.outTick < OUT_HOLD_TICKS;
    }

    update(s: MatchState, pos: readonly Vec[], zone: Vec, delta: number) {
        const decay = Math.pow(0.85, delta / 16.7);
        const ease = 1 - Math.pow(0.9, delta / 16.7);
        for (const v of this.views) {
            const p = s.players[v.player];
            const me = { x: pos[v.player].x + PLAYER_W / 2, y: pos[v.player].y + PLAYER_H / 2 };
            const following = p.alive && !p.finished;

            const shot = CameraRig.shot(s);
            if (shot >= 0) {
                // Countdown: cut between the shots, each slowly drifting / pushing in.
                const per = COUNTDOWN_TICKS / SHOTS.length;
                const t = PMath.Clamp(((COUNTDOWN_TICKS - s.countdown) - shot * per) / per, 0, 1);
                const k = SHOTS[shot];
                const x = me.x + k.at.x + k.drift.x * t, y = me.y + k.at.y + k.drift.y * t;
                v.zoom = k.zoom + k.push * t;
                v.angle = k.angle;
                v.camera.setZoom(v.zoom).setAngle(v.angle);
                v.camera.setScroll(Math.round(x - v.camera.width / 2), Math.round(y - v.camera.height / 2));
                v.last = { x, y };
                v.offset = { x: 0, y: 0 };
                v.zone.clear();
                continue;
            }

            if (v.watch !== null && !isRacing(s, v.watch)) v.watch = null;
            const watched = v.watch === null ? zone : { x: pos[v.watch].x + PLAYER_W / 2, y: pos[v.watch].y + PLAYER_H / 2 };
            const onMe = following || (v.watch === null && (p.finished || this.holding(s, v.player)));
            const target = onMe ? me : watched;
            const cheering = p.finished && v.watch === null;

            v.zoom += ((cheering ? CHEER_ZOOM : VIEW_ZOOM) - v.zoom) * ease;
            v.angle += (0 - v.angle) * ease;
            if (Math.abs(v.angle) < 0.05) v.angle = 0;
            v.camera.setZoom(v.zoom).setAngle(v.angle);

            if (v.last && Math.hypot(target.x - v.last.x, target.y - v.last.y) > 60) {
                v.offset.x += v.last.x - target.x;
                v.offset.y += v.last.y - target.y;
            }
            v.last = { ...target };
            v.offset.x *= decay; v.offset.y *= decay;

            // Lean toward where the course goes, more the faster you move (none standing still).
            let leadX = 0, leadY = 0;
            if (following) {
                const nodes = this.level.nodes;
                const ahead = nodes[Math.min(nodes.length - 1, p.progress + LEAD_NODES)];
                const moving = Math.min(1, Math.hypot(p.vx, p.vy) / LEAD_FULL_SPEED);
                leadX = PMath.Clamp((ahead.x - me.x) * LEAD_SHARE, -LEAD_MAX_X, LEAD_MAX_X) * moving;
                leadY = PMath.Clamp((ahead.y - me.y) * LEAD_SHARE, -LEAD_MAX_Y, LEAD_MAX_Y) * moving;
            }
            const leadEase = 1 - Math.pow(0.95, delta / 16.7);
            v.lead.x += (leadX - v.lead.x) * leadEase;
            v.lead.y += (leadY - v.lead.y) * leadEase;

            let x = target.x + v.offset.x + v.lead.x;
            // Zoomed in on a finisher, frame them a bit lower so the flip fits.
            const y = target.y + v.offset.y + v.lead.y - (cheering ? 30 : 0);
            // Near the start, the invisible border is the left edge of the screen. Not in split
            // screen: there it would hold both views still while their runners move.
            const b = this.level.border;
            if (this.views.length === 1 && b && target.x >= b.x && target.y <= b.floor + 2 * TILE) {
                x = Math.max(x, b.x + v.camera.width / v.zoom / 2);
            }
            v.camera.setScroll(Math.round(x - v.camera.width / 2), Math.round(y - v.camera.height / 2));
            this.drawZone(v, s, me, zone, following);
        }
    }

    /**
     * The zone's edge in red, strongest right next to the runner and fading out along the edge
     * (and outwards) the further it is from them.
     */
    private drawZone(v: View, s: MatchState, me: Vec, zone: Vec, following: boolean) {
        const g = v.zone.clear();
        if (!s.rules.offscreenElimination || s.phase !== 'running' || !following || v.player === s.leader) return;
        const halfW = VIEW_W / 2 + OFFSCREEN_MARGIN, halfH = VIEW_H / 2 + OFFSCREEN_MARGIN;
        const left = zone.x - halfW, right = zone.x + halfW, top = zone.y - halfH, bottom = zone.y + halfH;
        const near = PMath.Clamp(Math.max(
            1 - Math.min(me.x - left, right - me.x) / WARN_SIDE,
            1 - (me.y - top) / WARN_TOP,
            1 - (bottom - me.y) / WARN_BOTTOM,
        ), 0, 1);
        if (!near) return;
        const pulse = 0.75 + 0.25 * Math.sin(s.tick * 0.3);

        // Each edge in short pieces; `out` points away from the inside.
        const edges: { from: Vec; to: Vec; out: Vec }[] = [
            { from: { x: left, y: top }, to: { x: left, y: bottom }, out: { x: -1, y: 0 } },
            { from: { x: right, y: top }, to: { x: right, y: bottom }, out: { x: 1, y: 0 } },
            { from: { x: left, y: top }, to: { x: right, y: top }, out: { x: 0, y: -1 } },
            { from: { x: left, y: bottom }, to: { x: right, y: bottom }, out: { x: 0, y: 1 } },
        ];
        for (const e of edges) {
            const len = Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y);
            const dx = (e.to.x - e.from.x) / len, dy = (e.to.y - e.from.y) / len;
            for (let d = 0; d < len; d += ZONE_STEP) {
                const step = Math.min(ZONE_STEP, len - d);
                const cx = e.from.x + dx * (d + step / 2), cy = e.from.y + dy * (d + step / 2);
                const fade = 1 - Math.hypot(cx - me.x, cy - me.y) / ZONE_FADE;
                if (fade <= 0) continue;
                const a = near * fade * fade;
                const x0 = e.from.x + dx * d, y0 = e.from.y + dy * d;
                // Bands outside the edge, each fainter than the last.
                let inner = 0;
                ZONE_BANDS.forEach((w, k) => {
                    g.fillStyle(0xff2244, 0.5 * a * pulse * (1 - k / ZONE_BANDS.length));
                    const bx = e.out.x ? (e.out.x > 0 ? x0 + inner : x0 - inner - w) : x0;
                    const by = e.out.y ? (e.out.y > 0 ? y0 + inner : y0 - inner - w) : y0;
                    g.fillRect(bx, by, e.out.x ? w : step, e.out.y ? w : step);
                    inner += w;
                });
                g.lineStyle(8, 0xff2244, Math.min(1, a * 1.5));
                g.lineBetween(x0, y0, x0 + dx * step, y0 + dy * step);
            }
        }
    }
}

const isRacing = (s: MatchState, i: number) => s.players[i].alive && !s.players[i].finished;
