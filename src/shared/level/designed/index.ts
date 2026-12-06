import type { DesignedLevelDef } from '../designedLevel';
import { level1 } from './level1';
import { level2 } from './level2';
import { track1 } from './track1';
import { trainingGrounds } from './trainingGrounds';

/**
 * Hand-designed full levels shown in the course list, in this order. To add one: copy
 * trainingGrounds.ts, draw your map, give it a unique id, and list it here.
 */
export const DESIGNED_LEVELS: DesignedLevelDef[] = [trainingGrounds, level1, level2, track1];
