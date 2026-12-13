import type { Incident } from './types';

/** What to call an incident's place. Radio carries no GPS, so "not given" must be said plainly. */
export const placeName = (i: Incident) => i.fields.landmark ?? (i.located ? 'GPS position' : 'Location not given');
