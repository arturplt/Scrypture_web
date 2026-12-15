import { useLayoutEffect, useMemo, useRef } from 'react';
import { EGG_H, EGG_W, eggPixels, type EggState } from '../domain/egg';
import { penSize } from './penBobr';
import { PEN_STAND_Y } from './BobrView';
import { FIELD_H } from '../domain';
import { SPRITE_SCALE, useRigSprite } from './rigSprites';
import type { Motion } from '../domain/rig/motions';

const urls = new Map<EggState, string>();
/** The egg at one of its states as a picture (drawn once per state). */
export function eggUrl(state: EggState): string {
  let u = urls.get(state);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = EGG_W; c.height = EGG_H;
    const g = c.getContext('2d');
    if (!g) return '';
    const img = g.createImageData(EGG_W, EGG_H);
    img.data.set(eggPixels(state));
    g.putImageData(img, 0, 0);
    u = c.toDataURL();
    urls.set(state, u);
  }
  return u;
}

/** The moon egg: rocks once it has knocked back, harder with every knock; a knock just now makes it jump. */
export function Egg({ state, className, knockKey }: { state: EggState; className?: string; /** changes at each new knock (it jumps) */ knockKey?: number }) {
  return <img key={knockKey} className={['pixel', 'egg', className].filter(Boolean).join(' ')} data-egg={state} src={eggUrl(state)} width={EGG_W} height={EGG_H} alt="" />;
}

/** The Starwatcher: ancient Bóbr in his night cloak (domain/rig/starCloak.ts). Null until his pictures are loaded. */
export const useStarwatcher = (motion: Motion) => useRigSprite('ancient', motion, true);

/**
 * The pen before Bóbr hatches: the Starwatcher stands in the meadow with the egg at his feet. It takes Bóbr's place (and his ground line,
 * the same way BobrView sets it), so the pen looks the same around them.
 */
export function EggPen({ knocks, knockKey, talking }: { knocks: number; knockKey: number; talking?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const src = useStarwatcher(talking ? 'talk' : 'idle');
  const { width, height } = useMemo(() => penSize('ancient'), []), k = SPRITE_SCALE.ancient;
  useLayoutEffect(() => {
    const card = root.current?.closest<HTMLElement>('.pen-card');
    if (!card) return;
    const nh = height * k;
    card.style.setProperty('--nh', String(nh));
    card.dataset.nh = String(nh);
    card.style.setProperty('--g', String((PEN_STAND_Y + nh / 2) / FIELD_H));
  }, [height, k]);
  return (
    <div className="pen egg-pen" ref={root} data-act="idle">
      <div className="bobr">
        <div className="bobr-top" />
        <div className="egg-pair">
          {src ? <img className="pixel bobr-img starwatcher" style={{ ['--nw' as string]: width * k }} src={src} alt="" role="img" aria-label="Starwatcher" />
            : <img className="pixel bobr-img starwatcher" style={{ ['--nw' as string]: width * k }} src="/assets/raw/bobr_ancient.png" alt="Starwatcher" />}
          <Egg state={Math.min(5, knocks) as EggState} knockKey={knockKey} className="pen-egg" />
        </div>
      </div>
    </div>
  );
}
