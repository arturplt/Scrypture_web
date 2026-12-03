/** Where Bóbr stands in his pen's endless world (in pen widths) and how wide the pen is in pixels: written by BobrPen every frame, read by PenScene to slide the scenery. */
export const penView = {
  pos: 0, width: 300,
  /** the rock game has the pen: Bóbr stands still, so the scenery does too */ hold: false,
  /** where his feet are, as a fraction of the card's height up from its bottom (-1: unknown); the grass strips whose base is lower than that stand in front of him */ feet: -1,
  /** where the Start Here sign stands, in pixels from the scenery's middle (the fireflies keep it company) */ signX: 0,
  /** One frame loop for the whole pen: BobrPen's. After it has moved Bóbr, the sign and the items it calls `apply`, so the scenery is placed from the very same position in the same frame (two loops of their own left the ground a frame behind the sign). `drivenAt` is the time of its last call; a scene with no BobrPen (the onboarding) runs its own loop instead. */
  apply: null as null | ((now: number) => void), drivenAt: -1e9,
};

/** How fast the Start Here sign slides, as a share of Bóbr's own walking speed: it stands on the ground between the last two grass strips, so it moves with them (the strip it stands on, `scene-signline` in PenScene, has exactly this speed). Things nearer slide faster, things farther slower. */
export const SIGN_FAR = 1.37;
