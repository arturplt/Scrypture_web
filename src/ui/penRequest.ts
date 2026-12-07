import type { PenPlay } from './PenGame';

/** A game asked for from another screen: Home starts it in the pen when it opens. */
let wanted: PenPlay | null = null;
export const requestPen = (p: PenPlay) => { wanted = p; };
export const peekPenRequest = () => wanted;
export const clearPenRequest = () => { wanted = null; };
