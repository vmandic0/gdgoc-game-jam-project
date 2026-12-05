import { Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MENU_H, MENU_W, VIEW_H, VIEW_W } from '../../shared/constants';
import { powerUp } from '../../shared/powerups';
import type { GameEvent } from '../../shared/sim';
import { net } from '../net/NetClient';
import type { MatchSession } from '../session/MatchSession';
import { bestTime } from '../storage/bestTimes';
import { Effects } from '../view/Effects';
import { Hud } from '../view/Hud';
import { hex, RunnerView } from '../view/RunnerView';
import { WorldView } from '../view/WorldView';
import type { ResultsData } from './Results';

export interface GameData {
    session: MatchSession;
    /** builds a fresh local session for "play again" (local modes only) */
    again?: (seed: number) => MatchSession;
}

/**
 * Draws a match and forwards time to it. Knows nothing about where the match runs:
 * that's the session's job (local or online).
 */
export class Game extends Scene {
    private session: MatchSession;
    private setup: GameData;
    private world: WorldView;
    private runners: RunnerView[] = [];
    private hud: Hud;
    private fx: Effects;
    private lastTick = -1;
    private ending = false;

    constructor() { super('Game'); }

    create(data: GameData) {
        this.setup = data;
        this.session = data.session;
        this.ending = false;
        this.lastTick = -1;
        // Races render at a larger size (zoomed out, still pixel-exact); menus get theirs back after.
        this.scale.setGameSize(VIEW_W, VIEW_H);
        this.events.once('shutdown', () => this.scale.setGameSize(MENU_W, MENU_H));
        const s = this.session.state;
        const lvl = this.session.level;

        this.world = new WorldView(this, lvl, s.players.length);
        // Draw local players on top, first player topmost.
        this.runners = s.players.map((p, i) => new RunnerView(this, p.character, p.name, 100 - i));
        this.fx = new Effects(this);
        const locals = this.session.local.map(l => l.player);
        const best = this.session.mode === 'single' ? bestTime(this.session.levelId, this.session.seed) : null;
        this.hud = new Hud(this, s, lvl.nodes.length, locals, best, this.session.mode === 'online' ? locals[0] : null);

        this.events.once('shutdown', () => {
            this.runners.forEach(r => r.destroy());
            this.session.destroy();
        });
        if (this.session.mode === 'online') {
            const offs = [
                net.onClose(reason => this.scene.start('MainMenu', { message: reason })),
                net.on('lobby', m => { if (!m.inMatch) this.scene.start('Lobby', { lobby: m }); }),
            ];
            this.events.once('shutdown', () => offs.forEach(o => o()));
        }
        // ESC leaves the race.
        this.input.keyboard!.on('keydown-ESC', () => {
            if (this.session.mode === 'online') { net.disconnect(); this.scene.start('OnlineMenu'); }
            else this.scene.start('MainMenu');
        });
    }

    update(_time: number, delta: number) {
        const events = this.session.update(delta);
        const s = this.session.state;
        const { players: pos, cam } = this.session.positions();

        events.forEach(e => this.onEvent(e, pos));
        if (s.tick !== this.lastTick) {
            this.lastTick = s.tick;
            this.fx.perTick(s.tick, s.players, pos, this.runners);
        }

        const camera = this.cameras.main;
        camera.scrollX = Math.round(cam.x - VIEW_W / 2);
        camera.scrollY = Math.round(cam.y - VIEW_H / 2);
        this.world.update(camera.scrollX, camera.scrollY, s.tick, s.boxCooldown);
        s.players.forEach((p, i) => this.runners[i].update(p, pos[i].x, pos[i].y, s.tick));
        this.hud.update(s, pos, cam);

        if (s.phase === 'over' && !this.ending) this.finish();
    }

    private onEvent(e: GameEvent, pos: { x: number; y: number }[]) {
        const s = this.session.state;
        this.fx.onEvent(e, s.players, pos);
        const name = (i: number) => s.players[i].name.toUpperCase();
        const color = (i: number) => hex(characterById(s.players[i].character).color);
        switch (e.type) {
            case 'go': this.hud.go(); break;
            case 'pickup': this.world.popBox(e.box); break;
            case 'use': {
                const def = powerUp(e.item);
                if (def) this.hud.toast(`${name(e.player)}: ${def.name.toUpperCase()}!`, color(e.player));
                break;
            }
            case 'die':
                if (s.players.length > 1 && !s.rules.respawnOnDeath) this.hud.toast(`${name(e.player)} IS OUT!`, color(e.player));
                break;
        }
    }

    private finish() {
        this.ending = true;
        const s = this.session.state;
        const winner = s.winner ?? -1;
        if (s.players.length === 1) this.hud.showBanner(winner === 0 ? 'FINISH!' : 'OUT!');
        else if (winner >= 0) this.hud.showBanner(`${s.players[winner].name.toUpperCase()}\nWINS!`, hex(characterById(s.players[winner].character).color));
        else this.hud.showBanner('NOBODY WINS!');

        this.time.delayedCall(1800, () => {
            const result: ResultsData = {
                mode: this.session.mode, levelId: this.session.levelId, seed: this.session.seed,
                winner, reason: s.endReason, players: s.players.map(p => ({ name: p.name, character: p.character, finishTick: p.finishTick, alive: p.alive })),
                raceTicks: s.raceTicks, again: this.setup.again,
            };
            this.scene.start('Results', result);
        });
    }
}
