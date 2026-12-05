import { cell, Cursor, newPlan, Plan } from './carver';

/**
 * A prefab is a hand-designed piece of map (drawn as ASCII) that the random generator can
 * drop into any course, or that you can chain into your own levels.
 *
 * Draw it as if the route enters from the LEFT; it is mirrored automatically when the route
 * is heading left.
 *
 * Legend:
 *   #  solid ground          .  open air            ^  spikes (deadly)
 *   /  slope rising to the right      \  slope rising to the left   (45 degrees, solid below them!)
 *   ?  item box spot (open air; one box per runner, stacked upwards)
 *   A  entrance (open air; must be in column 0, with # below it)
 *   B  exit (open air; must be in the first or last column, with # below it)
 *   (space) leave untouched (stays solid)
 *
 * A and B are doorways: keep at least the cell above each of them open too, since runners
 * are a bit taller than one tile.
 * The entrance/exit cells are where a runner stands, so the route continues from B at the
 * same floor height. Corridors around them are 6 tiles tall; keep open air near A within
 * the 6 rows above its floor.
 */
export interface PrefabDef {
    id: string;
    rows: string[];
    /** only used once the course is at least this far along (0..1). Default 0. */
    minDifficulty?: number;
    /** relative chance among prefabs. Default 1. */
    weight?: number;
    /** may be placed open to the sky (no ceiling: everything above the piece is air). Default false. */
    open?: boolean;
}

interface Parsed { w: number; h: number; grid: string[][]; a: [number, number]; b: [number, number]; }

function parse(def: PrefabDef): Parsed | string[] {
    const errors: string[] = [];
    const w = Math.max(...def.rows.map(r => r.length));
    const grid = def.rows.map(r => [...r.padEnd(w, ' ')]);
    let a: [number, number] | null = null, b: [number, number] | null = null;
    grid.forEach((row, y) => row.forEach((ch, x) => {
        if (ch === 'A') { if (a) errors.push('more than one A'); a = [x, y]; }
        if (ch === 'B') { if (b) errors.push('more than one B'); b = [x, y]; }
        if (!'#.^?AB/\\ '.includes(ch)) errors.push(`unknown character '${ch}' at ${x},${y}`);
    }));
    if (!a) errors.push('missing entrance A');
    if (!b) errors.push('missing exit B');
    if (a && b) {
        const [ax, ay] = a as [number, number], [bx, by] = b as [number, number];
        if (ax !== 0) errors.push('A must be in column 0');
        if (bx !== 0 && bx !== w - 1) errors.push('B must be in the first or last column');
        if (grid[ay + 1]?.[ax] !== '#') errors.push('A needs # below it');
        if (grid[by + 1]?.[bx] !== '#') errors.push('B needs # below it');
        // A runner is a bit over one tile tall: the doorways need open air above them.
        const open = (x: number, y: number) => '.?AB'.includes(grid[y]?.[x] ?? '#');
        if (!open(ax, ay - 1)) errors.push('the cell above A must be open (runners are 2 tiles tall)');
        if (!open(bx, by - 1)) errors.push('the cell above B must be open (runners are 2 tiles tall)');
    }
    return errors.length ? errors : { w, h: grid.length, grid, a: a!, b: b! };
}

/** Returns a list of problems with a prefab definition (empty = valid). */
export function validatePrefab(def: PrefabDef): string[] {
    const r = parse(def);
    return Array.isArray(r) ? r : [];
}

/** Turns a prefab into a carving Plan starting at the cursor. */
export function prefabPlan(def: PrefabDef, c: Cursor, open = false): Plan {
    const p = parse(def);
    if (Array.isArray(p)) throw new Error(`prefab '${def.id}': ${p.join('; ')}`);
    const [ax, ay] = p.a, [bx, by] = p.b;
    const gx = (x: number) => c.col + c.dir * (x - ax);
    const gy = (y: number) => c.floor - 1 + (y - ay);
    const plan = newPlan(`prefab:${def.id}`, c, open);
    p.grid.forEach((row, y) => row.forEach((ch, x) => {
        const at = cell(gx(x), gy(y));
        if (ch === '#') plan.fill.push(at);
        else if (ch === '^') plan.spikes.push(at);
        else if (ch === '/' || ch === '\\') plan.slopes.push({ c: gx(x), r: gy(y), rise: ((ch === '/' ? 1 : -1) * c.dir) as 1 | -1 });
        else if (ch !== ' ') {
            plan.air.push(at);
            if (ch === '?') plan.boxes.push([gx(x), gy(y)]);
        }
    }));
    const localExit = bx === p.w - 1 ? 1 : -1;
    const exitDir = (localExit * c.dir) as 1 | -1;
    plan.next = { col: gx(bx) + exitDir, floor: gy(by) + 1, dir: exitDir };
    plan.length = Math.abs(bx - ax) + Math.abs(by - ay) + 4;
    return plan;
}
