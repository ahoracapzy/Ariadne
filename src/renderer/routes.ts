import type { SectionId } from '../shared/schema';

export type Route =
  | { name: 'overview' }
  | { name: 'guide' }
  | { name: 'section'; id: SectionId }
  | { name: 'legacy' }
  | { name: 'export' }
  | { name: 'settings' };
