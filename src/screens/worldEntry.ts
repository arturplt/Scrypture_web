/** Where leaving the world screen goes: Home when the world was opened from the plane button there, else the list of worlds. */
let fromHome = false;
export const enterWorldFromHome = (v: boolean) => { fromHome = v; };
/** A flight that came from Home has just landed back there (Bóbr says how it looked from the dam): read once. */
let backFromWorld = false;
export const worldExitPath = () => { if (fromHome) backFromWorld = true; return fromHome ? '/' : '/games/paperplane'; };
export const takeBackFromWorld = () => { const v = backFromWorld; backFromWorld = false; return v; };
