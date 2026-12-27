import type { CatalogEntry } from '../domain/catalog';
import type { PenPlay } from './PenGame';

/** A game asked for from another screen: Home starts it in the pen when it opens. */
let wanted: PenPlay | null = null;
export const requestPen = (p: PenPlay) => { wanted = p; };
export const peekPenRequest = () => wanted;
export const clearPenRequest = () => { wanted = null; };

/** Kept in memory for the next Home mount, including React's strict-mode replay. */
let building: CatalogEntry | null = null;
export const requestBuild = (entry: CatalogEntry) => { building = entry; };
export const peekBuild = () => building;
export const clearBuild = () => { building = null; };
