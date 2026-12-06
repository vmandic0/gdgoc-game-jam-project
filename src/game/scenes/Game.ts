import { Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MENU_H, MENU_W, PLAYER_W, VIEW_H, VIEW_W } from '../../shared/constants';
import { powerUp } from '../../shared/powerups';
import { standings, type GameEvent, type PlayerState } from '../../shared/sim';
import { setMusicVolume, sfx } from '../audio';
import { FONT } from '../assets/generated';
import { showTouchControls } from '../input/touch';
import { net } from '../net/NetClient';
import type { MatchSession, Vec } from '../session/MatchSession';
import { OnlineSession } from '../session/OnlineSession';
import { bestTime } from '../storage/bestTimes';
import { confirmDialog, Dialog, dialog } from '../ui/dialog';
import { CameraRig } from '../view/CameraRig';
import { showControls } from '../view/controlsHint';
import { Effects } from '../view/Effects';
import { Hud } from '../view/Hud';
import { hex, RunnerView } from '../view/RunnerView';
import { WorldView } from '../view/WorldView';
import type { ResultsData } from './Results';

export interface GameData {
    session: MatchSession;
    /** builds a fresh local session for "restart" / "play again" (local modes only) */
    again?: (seed: number) => MatchSession;
    /** shown as a toast when the race screen opens */
    notice?: string;
}

/** The "you got X" text floating above a runner. */
interface Tag { text: Phaser.GameObjects.Text; player: number; age: number; }
const TAG_MS = 1600;

/**
 * Draws a match and forwards time to it. Knows nothing about where the match runs:
 * that's the session's job (local or online).
 */
export class Game extends Scene {
    private setup: GameData;
    private session: MatchSession;
    private world: WorldView;
    private rig: CameraRig;
    private runners: RunnerView[] = [];
    private hud: Hud | null = null;
    private overlay: Scene | null = null;
    private fx: Effects;
    private tags: Tag[] = [];
    private menu: Dialog | null = null;
    private lastTick = -1;
    private ending = false;

    constructor() { super('Game'); }

    create(data: GameData) {
        this.setup = data;
        this.session = data.session;
        this.ending = false;
        this.lastTick = -1;
        this.hud = null;
        this.overlay = null;
        this.menu = null;
        this.tags = [];
        setMusicVolume(0.15);
        // Races render at a larger size (still pixel-exact); menus get theirs back after.
        this.scale.setGameSize(VIEW_W, VIEW_H);
        const s = this.session.state;
        const lvl = this.session.level;
        const locals = this.session.local.map(l => l.player);

        this.rig = new CameraRig(this, lvl, locals);
        this.world = new WorldView(this, lvl, this.rig.cameras, this.session.mode === 'local');
        // Draw local players on top, first player topmost.
        this.runners = s.players.map((p, i) => new RunnerView(this, p.character, p.name, 100 - i, p.skin));
        this.fx = new Effects(this, this.rig);
        showControls(this, this.rig, lvl, this.session.mode, locals);
        // Phones get on-screen buttons (one player per device, so not in local versus).
        showTouchControls(this.session.mode !== 'local');
        // Local versus: player 1 spectates with A / D, player 2 with the arrows.
        const spectateKeys = this.session.mode === 'local' && locals.length > 1 ? ['A / D', 'LEFT / RIGHT'] : ['LEFT / RIGHT'];

        const best = this.session.mode === 'single' ? bestTime(this.session.levelId, this.session.seed) : null;
        this.scene.launch('Overlay', {
            ready: (overlay: Scene) => {
                this.overlay = overlay;
                this.hud = new Hud(overlay, this.session.state, lvl.nodes.length, locals, best, spectateKeys);
                if (data.notice) this.hud.toast(data.notice.toUpperCase(), '#ff8080');
            },
        });

        // P pauses. Not ESC: in fullscreen the browser keeps that one to leave fullscreen.
        const onKey = (e: KeyboardEvent) => {
            if (e.code === 'KeyP') { if (!e.repeat) this.openPause(); }
            else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.spectate(e.code, -1);
            else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.spectate(e.code, 1);
        };
        window.addEventListener('keydown', onKey);

        const offs: (() => void)[] = [];
        if (this.session.mode === 'online') {
            offs.push(
                net.onClose(reason => this.scene.start('MainMenu', { message: reason })),
                net.on('lobby', m => { if (!m.inMatch) this.scene.start('Lobby', { lobby: m }); }),
                // The host restarted the race.
                net.on('start', m => {
                    offs.forEach(o => o());
                    this.scene.restart({ session: new OnlineSession(net, m.levelId, m.seed, m.you, m.players, m.zone) });
                }),
            );
        }

        const session = this.session;
        this.events.once('shutdown', () => {
            window.removeEventListener('keydown', onKey);
            showTouchControls(false);
            offs.forEach(o => o());
            this.closeMenu();
            this.scene.stop('Overlay');
            this.runners.forEach(r => r.destroy());
            session.destroy();
            this.scale.setGameSize(MENU_W, MENU_H);
            setMusicVolume(0.35);
        });
    }

    /**
     * Once you're out or done, left / right picks which runner to watch. In local versus A / D
     * is player 1's, the arrows player 2's.
     */
    private spectate(code: string, step: -1 | 1) {
        const s = this.session.state;
        if (s.players.length < 2 || this.menu || s.phase !== 'running') return;
        const locals = this.session.local;
        const who = locals.length > 1 && code.startsWith('Arrow') ? locals[1] : locals[0];
        if (this.rig.spectate(s, who.player, step)) sfx(this, 'select');
    }

    /** Offline, the race is frozen while the pause menu (or its confirmation) is up. */
    private get frozen() { return this.menu !== null && this.session.mode !== 'online'; }

    private openPause() {
        const overlay = this.overlay;
        if (!overlay || this.menu || this.ending) return;
        const online = this.session.mode === 'online';
        if (!online) { this.tweens.pauseAll(); this.anims.pauseAll(); }
        sfx(this, 'menu_open');
        this.menu = dialog(overlay, online ? 'MENU' : 'PAUSED', [
            { kind: 'button', label: 'RESUME', action: () => this.closeMenu() },
            ...(online ? [] : [{ kind: 'button' as const, label: 'RESTART', action: () => this.restartRace() }]),
            { kind: 'button', label: 'EXIT', action: () => this.confirmExit() },
        ], () => this.closeMenu(), 'KeyP');
    }

    private closeMenu() {
        if (!this.menu) return;
        this.menu.close();
        this.menu = null;
        this.tweens.resumeAll();
        this.anims.resumeAll();
    }

    /** Swap the pause menu for a confirmation, keeping the race paused. */
    private ask(question: string, onYes: () => void) {
        this.menu?.close();
        this.menu = confirmDialog(this.overlay!, question, onYes, () => { this.closeMenu(); this.openPause(); });
    }

    private restartRace() {
        if (this.session.mode === 'online') {
            this.closeMenu();
            this.hud?.toast('RESTART IS DISABLED IN ONLINE MATCHES.', '#ff8080');
            return;
        }
        const again = this.setup.again!;
        this.closeMenu();
        this.scene.restart({ session: again(this.session.seed), again });
    }

    private confirmExit() {
        const online = this.session.mode === 'online';
        this.ask(online ? 'LEAVE THE ROOM?' : 'QUIT THE RACE?', () => {
            this.closeMenu();
            if (online) { net.disconnect(); this.scene.start('OnlineMenu'); }
            else this.scene.start('MainMenu');
        });
    }

    update(_time: number, delta: number) {
        if (this.frozen) return;
        const events = this.session.update(delta);
        const s = this.session.state;
        const { players: pos, cam } = this.session.positions();

        events.forEach(e => this.onEvent(e, pos));
        if (s.tick !== this.lastTick) {
            this.lastTick = s.tick;
            this.fx.perTick(s.tick, s.players, pos, this.runners);
            this.footsteps(s.tick, s.players);
        }

        // Race places over the runners' heads (versus only, once the race is on).
        const order = s.players.length > 1 && s.phase !== 'countdown' ? standings(s.players) : null;
        s.players.forEach((p, i) => this.runners[i].update(p, pos[i].x, pos[i].y, s.tick, order ? order.indexOf(i) : null));
        this.rig.update(s, pos, cam, delta);
        this.world.update(s.tick, s.boxCooldown, s.bananas, s.projectiles);
        this.updateTags(pos, delta);
        this.hud?.update(s, player => this.rig.watching(s, player));

        if (s.phase === 'over' && !this.ending) this.finish();
    }

    /** Tell a player on this machine what they picked up, right above their head. */
    private showTag(player: number, message: string) {
        this.tags.filter(t => t.player === player).forEach(t => { t.age = TAG_MS; });
        const text = this.add.text(0, 0, message, {
            fontFamily: FONT, fontSize: 18, color: '#fce060', stroke: '#000000', strokeThickness: 6,
        }).setOrigin(0.5, 1).setDepth(600);
        this.rig.onlyFor(player, text);
        this.tags.push({ text, player, age: 0 });
    }

    private updateTags(pos: readonly Vec[], delta: number) {
        this.tags = this.tags.filter(t => {
            t.age += delta;
            if (t.age >= TAG_MS) { t.text.destroy(); return false; }
            const at = pos[t.player];
            t.text.setPosition(at.x + PLAYER_W / 2, at.y - 26 - Math.min(1, t.age / 200) * 12)
                .setAlpha(Math.min(1, (TAG_MS - t.age) / 300));
            return true;
        });
    }

    private footsteps(tick: number, players: readonly PlayerState[]) {
        players.forEach((p, i) => {
            if (!p.alive || !this.rig.cameraOf(i)) return;
            if (p.onGround && Math.abs(p.vx) > 120 && tick % 14 === 0) sfx(this, 'step');
            if (p.wallDir !== 0 && p.vy > 60 && tick % 20 === 0) sfx(this, 'slide');
        });
    }

    private onEvent(e: GameEvent, pos: Vec[]) {
        const s = this.session.state;
        this.fx.onEvent(e, s.players, pos);
        const name = (i: number) => s.players[i].name.toUpperCase();
        const color = (i: number) => hex(characterById(s.players[i].character).color);
        const mine = (i: number) => !!this.rig.cameraOf(i);
        switch (e.type) {
            case 'go':
                this.hud?.go();
                sfx(this, 'start');
                break;
            case 'jump':
                if (mine(e.player)) sfx(this, 'jump');
                break;
            case 'pickup':
                if (mine(e.player)) {
                    this.showTag(e.player, powerUp(e.item)?.name.toUpperCase() ?? '');
                    sfx(this, 'box_hit');
                    sfx(this, 'powerup');
                }
                break;
            case 'use': {
                const def = powerUp(e.item);
                if (def) this.hud?.toast(`${name(e.player)}: ${def.name.toUpperCase()}!`, color(e.player));
                if (e.item === 'hook' || e.item === 'seeker') sfx(this, 'whip');
                if (e.item === 'boulder') sfx(this, 'pre_jump');
                break;
            }
            case 'slip':
                sfx(this, 'banana');
                break;
            case 'hit':
                this.hud?.toast(e.by === e.player ? `${name(e.player)} HIT THEMSELF!` : `${name(e.by)} HIT ${name(e.player)}!`, color(e.by));
                sfx(this, 'box_hit');
                if (mine(e.player)) sfx(this, 'death');
                break;
            case 'blocked':
                this.hud?.toast(`${name(e.player)}'S SHIELD BLOCKED IT!`, color(e.player));
                sfx(this, 'box_hit');
                break;
            case 'finish':
                this.runners[e.player].celebrate();
                if (s.players.length > 1) this.hud?.toast(`${name(e.player)} FINISHED!`, color(e.player));
                sfx(this, 'win');
                break;
            case 'die':
                if (s.players.length > 1 && !s.rules.respawnOnDeath) this.hud?.toast(`${name(e.player)} IS OUT!`, color(e.player));
                sfx(this, 'death');
                break;
        }
    }

    private finish() {
        this.ending = true;
        this.closeMenu();
        const s = this.session.state;
        const winner = s.winner ?? -1;
        if (s.players.length === 1) {
            // Beat the saved best (Results saves the new one)? Say so, blinking.
            const prev = bestTime(this.session.levelId, this.session.seed);
            const record = winner === 0 && prev !== null && s.raceTicks < prev;
            this.hud?.showBanner(winner !== 0 ? 'OUT!' : record ? 'FINISH!\nNEW BEST!' : 'FINISH!', '#fcfcfc', record);
        }
        else if (winner >= 0) this.hud?.showBanner(`${s.players[winner].name.toUpperCase()}\nWINS!`, hex(characterById(s.players[winner].character).color));
        else this.hud?.showBanner('NOBODY WINS!');

        // Give a finish its moment (zoom, flip, confetti) before the results.
        const justFinished = s.players.some(p => p.finished && s.raceTicks - p.finishTick < 30);
        this.time.delayedCall(justFinished ? 3200 : 1800, () => {
            const result: ResultsData = {
                mode: this.session.mode, levelId: this.session.levelId, seed: this.session.seed,
                winner, reason: s.endReason,
                players: s.players.map(({ name, character, skin, finishTick, alive, progress, outTick }) => ({ name, character, skin, finishTick, alive, progress, outTick })),
                raceTicks: s.raceTicks, again: this.setup.again,
            };
            this.scene.start('Results', result);
        });
    }
}