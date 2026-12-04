import type { DesignedLevelDef } from '../designedLevel';
import { trainingGrounds } from './trainingGrounds';

/**
 * Hand-designed full levels shown in the course list. To add one: copy trainingGrounds.ts,
 * draw your map, give it a unique id, and list it here.
 */
export const DESIGNED_LEVELS: DesignedLevelDef[] = [trainingGrounds];
