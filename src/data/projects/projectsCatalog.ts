import rawCatalog from '../../../backend/src/data/projectsCatalog.json';
import type { GuidedProject } from '../../../backend/src/shared/projects/types';

export const projectsCatalog = rawCatalog as unknown as GuidedProject[];
