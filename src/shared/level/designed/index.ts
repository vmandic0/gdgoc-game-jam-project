import type { DesignedLevelDef } from '../designedLevel';
import { trainingGrounds } from './trainingGrounds';
import { track1 } from './track1';

/**
 * Hand-designed full levels shown in the course list. To add one: copy trainingGrounds.ts,
 * draw your map, give it a unique id, and list it here.
 */
export const DESIGNED_LEVELS: DesignedLevelDef[] = [trainingGrounds, track1];
