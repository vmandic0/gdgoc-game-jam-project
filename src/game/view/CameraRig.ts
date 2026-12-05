import { GameObjects, Math as PMath, Scene } from 'phaser';
import { OFFSCREEN_MARGIN, PLAYER_H, PLAYER_W, TILE, VIEW_H, VIEW_W, VIEW_ZOOM } from '../../shared/constants';
import type { Level } from '../../shared/level';
import type { MatchState } from '../../shared/sim';
import type { Vec } from '../session/MatchSession';

/**
 * The zone starts showing when you're this close to its sides / top / bottom (px). The bottom
 * is tight because runners on level ground are naturally only ~210 px above it.
 */
const WARN_SIDE = 340, WARN_TOP = 220, WARN_BOTTOM = 160;
const FAR = 4000;

interface View {
    camera: Phaser.Cameras.Scene2D.Camera;
    player: number;
    /** eases out jumps (respawn, hook, switching to the leader) */
    offset: Vec;
    last: Vec | null;
    zone: GameObjects.Graphics;
    /** spectating: the runner picked to watch, or null to follow the zone */
    watch: number | null;
}

/**
 * One zoomed camera per player on this machine (split top / bottom for two), each centred on
 * its player. Once that player is out or has finished it shows the elimination zone instead,
 * or whichever runner was picked with `spectate`.
 * Each view also draws that zone's edge when its player gets close to it.
 */
export class CameraRig {
    private views: View[];

    constructor(scene: Scene, private level: Level, players: number[]) {
        const h = VIEW_H / players.length;
        this.views = players.map((player, i) => {
            const camera = i === 0 ? scene.cameras.main : scene.cameras.add(0, 0, VIEW_W, h);
            camera.setViewport(0, i * h, VIEW_W, h).setZoom(VIEW_ZOOM);
            return { camera, player, offset: { x: 0, y: 0 }, last: null, zone: scene.add.graphics().setDepth(500), watch: null };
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
     * who is out or has finished.
     */
    spectate(s: MatchState, player: number, step: -1 | 1) {
        const v = this.views.find(w => w.player === player);
        const me = s.players[player];
        const racing = s.players.map((_, i) => i).filter(i => isRacing(s, i));
        if (!v || (me.alive && !me.finished) || !racing.length) return;
        const from = Math.max(0, racing.indexOf(v.watch ?? s.leader));
        v.watch = racing[(from + step + racing.length) % racing.length];
    }

    /** Who a spectating player is looking at. */
    watching(s: MatchState, player: number) {
        return this.views.find(w => w.player === player)?.watch ?? s.leader;
    }

    update(s: MatchState, pos: readonly Vec[], zone: Vec, delta: number) {
        const decay = Math.pow(0.85, delta / 16.7);
        for (const v of this.views) {
            const p = s.players[v.player];
            const me = { x: pos[v.player].x + PLAYER_W / 2, y: pos[v.player].y + PLAYER_H / 2 };
            const following = p.alive && !p.finished;
            if (v.watch !== null && !isRacing(s, v.watch)) v.watch = null;
            const watched = v.watch === null ? zone : { x: pos[v.watch].x + PLAYER_W / 2, y: pos[v.watch].y + PLAYER_H / 2 };
            const target = following ? me : watched;
            if (v.last && Math.hypot(target.x - v.last.x, target.y - v.last.y) > 60) {
                v.offset.x += v.last.x - target.x;
                v.offset.y += v.last.y - target.y;
            }
            v.last = { ...target };
            v.offset.x *= decay; v.offset.y *= decay;
            let x = target.x + v.offset.x;
            const y = target.y + v.offset.y;
            // Near the start, the invisible border is the left edge of the screen. Not in split
            // screen: there it would hold both views still while their runners move.
            const b = this.level.border;
            if (this.views.length === 1 && b && target.x >= b.x && target.y <= b.floor + 2 * TILE) {
                x = Math.max(x, b.x + v.camera.width / VIEW_ZOOM / 2);
            }
            v.camera.setScroll(Math.round(x - v.camera.width / 2), Math.round(y - v.camera.height / 2));
            this.drawZone(v, s, me, zone, following);
        }
    }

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
        g.fillStyle(0xff2244, 0.45 * near * pulse);
        g.fillRect(left - FAR, top - FAR, FAR, bottom - top + 2 * FAR);
        g.fillRect(right, top - FAR, FAR, bottom - top + 2 * FAR);
        g.fillRect(left, top - FAR, right - left, FAR);
        g.fillRect(left, bottom, right - left, FAR);
        g.lineStyle(8, 0xff2244, Math.min(1, near * 1.5)).strokeRect(left, top, right - left, bottom - top);
    }
}

const isRacing = (s: MatchState, i: number) => s.players[i].alive && !s.players[i].finished;
