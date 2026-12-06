import { Scene } from 'phaser';
import { POWERUPS } from '../../shared/powerups';

/**
 * Power-up icons (32x32) shown in the HUD item slot and on pickup.
 * Either a PNG in public/assets/powerups/ (set `url`) or a generated pixel icon:
 * a coloured badge with an 8x8 glyph. Power-ups without an entry get a '?' badge.
 */
export interface PowerUpArt { color: number; glyph?: string[]; url?: string; }

export const POWERUP_ART: Record<string, PowerUpArt> = {
    speed: { color: 0xe83800, glyph: ['..#..#..', '...#..#.', '....#..#', '.....#.#', '.....#.#', '....#..#', '...#..#.', '..#..#..'] },
    jump: { color: 0x00a800, glyph: ['...##...', '..####..', '.######.', '...##...', '...##...', '........', '.######.', '.######.'] },
    airjump: { color: 0x2060f0, glyph: ['...#....', '..###...', '.#####..', '...#....', '....#...', '...###..', '..#####.', '....#...'] },
    shield: { color: 0x9020c0, glyph: ['.######.', '.#....#.', '.#.##.#.', '.#.##.#.', '.#....#.', '..#..#..', '...##...', '........'] },
    dash: { color: 0xf06000, glyph: ['........', '##..#...', '....##..', '###.###.', '....##..', '##..#...', '........', '........'] },
    feather: { color: 0x40b0e0, glyph: ['......##', '.....###', '....###.', '...###..', '..###...', '.###....', '.#......', '#.......'] },
    shock: { color: 0xd0c000, glyph: ['....##..', '...##...', '..##....', '.######.', '....##..', '...##...', '..##....', '.##.....'] },
    slowed: { color: 0x304080, glyph: ['.######.', '..#..#..', '...##...', '...##...', '..#..#..', '.#....#.', '.######.', '........'] },
    banana: { color: 0x8c6c00, glyph: ['...#....', '...##...', '..####..', '.######.', '###..###', '##....##', '#......#', '........'] },
    hook: { color: 0x606878, glyph: ['...##...', '...##...', '...##...', '...##...', '#..##...', '#..##...', '#####...', '.###....'] },
    slip: { color: 0x806000, glyph: ['........', '.##.....', '...##...', '.....##.', '...##...', '.##.....', '########', '........'] },
    boulder: { color: 0x8a5a30, glyph: ['..####..', '.#....#.', '#..#...#', '#......#', '#....#.#', '#......#', '.#....#.', '..####..'] },
    seeker: { color: 0xd020a0, glyph: ['........', '...##...', '..####..', '########', '########', '..####..', '...##...', '........'] },
    zap: { color: 0x3050e0, glyph: ['....###.', '...###..', '..###...', '.######.', '...###..', '..###...', '.##.....', '#.......'] },
    stunned: { color: 0xc08000, glyph: ['#.....#.', '.#...#..', '..#.#...', '...#....', '..#.#...', '.#...#..', '#.....#.', '........'] },
    // Not a power-up: the lobby's "swap characters" button.
    swap: { color: 0xe8a800, glyph: ['..#.....', '.######.', '..#.....', '........', '........', '.....#..', '.######.', '.....#..'] },
};

const QUESTION = ['..####..', '.#....#.', '......#.', '....##..', '...#....', '........', '...#....', '........'];

export const powerUpTexture = (id: string) => `item_${id}`;

export function preloadPowerUpArt(scene: Scene) {
    for (const [id, art] of Object.entries(POWERUP_ART)) if (art.url) scene.load.image(powerUpTexture(id), art.url);
}

export function generatePowerUpArt(scene: Scene) {
    for (const id of new Set([...POWERUPS.map(p => p.id), ...Object.keys(POWERUP_ART)])) {
        const key = powerUpTexture(id);
        if (scene.textures.exists(key)) continue;
        const art = POWERUP_ART[id] ?? { color: 0x808080, glyph: QUESTION };
        const g = scene.add.graphics();
        g.fillStyle(0x000000).fillRoundedRect(0, 0, 32, 32, 6);
        g.fillStyle(art.color).fillRoundedRect(2, 2, 28, 28, 5);
        g.fillStyle(0xffffff, 0.35).fillRect(5, 4, 22, 3);
        (art.glyph ?? QUESTION).forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch === '#') g.fillStyle(0xfcfcfc).fillRect(4 + x * 3, 4 + y * 3, 3, 3);
        }));
        g.generateTexture(key, 32, 32);
        g.destroy();
    }
}
