import type { PrefabDef } from '../prefab';
import { chimney } from './chimney';
import { halfpipe } from './halfpipe';
import { spikeHill, twinHills, spikeValley } from './groundedSlopes';
import { steppingStones, brokenBridge } from './platformJumps';
import { spikeRun } from './spikeRun';

/**
 * Hand-designed map pieces the random generator mixes into courses.
 * To add one: copy a file in this folder, draw your piece, and list it here.
 * Run `npm run playtest` afterwards: it validates prefabs and proves courses are beatable.
 */
export const PREFABS: PrefabDef[] = [
	chimney,
	halfpipe,
	spikeRun,
	spikeHill,
	twinHills,
	spikeValley,
	steppingStones,
	brokenBridge,
];
