import type { Kit } from '../../quiz/wn/words';
import type { Outcome } from '../../quiz/wn/core';

/** What the shell gives a game board. */
export interface BoardCtx {
  kit: Kit; level: number;
  /** seconds left, milliseconds used, and whether the item is still open (false once it has an outcome) */
  left: number; ms: number; live: boolean;
  /** the time ran out: the board closes the item with what it has */
  expired: boolean;
  streak: number;
  done: (o: Outcome) => void;
  /** a line above the buttons (a hint, a refusal) */
  say: (text: string) => void;
}
