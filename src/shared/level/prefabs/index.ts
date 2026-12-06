import type { PrefabDef } from '../prefab';
import { chimney } from './chimney';
import { halfpipe, halfpipeWide, halfpipeDeep, halfpipeSpikes, halfpipeDeepSpikes } from './halfpipe';
import {
	chimneyUpTemplate,
	chimneyDownTemplate,
	verticalShaftTemplate,
	horizontalSpikesTemplate,
	slopeWaveTemplate,
	pipeChamberTemplate,
} from './templates';

/**
 * Hand-designed map pieces the random generator mixes into courses.
 * To add one: copy a file in this folder, draw your piece, and list it here.
 * Run `npm run playtest` afterwards: it validates prefabs and proves courses are beatable.
 */
export const PREFABS: PrefabDef[] = [
	chimney,
	halfpipe,
	halfpipeWide,
	halfpipeDeep,
	halfpipeSpikes,
	halfpipeDeepSpikes,
	chimneyUpTemplate,
	chimneyDownTemplate,
	verticalShaftTemplate,
	horizontalSpikesTemplate,
	slopeWaveTemplate,
	pipeChamberTemplate,
];
