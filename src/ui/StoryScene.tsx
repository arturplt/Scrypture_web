import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NEXT_KEEPER, STORY, syllable, type SceneId, type Speaker } from '../domain';
import { useT } from '../i18n/useT';
import type { Key } from '../i18n';
import { PixelFrame } from './PixelFrame';
import { PixelButton } from './PixelButton';
import { PenScene } from './PenScene';
import { Egg } from './Egg';
import { rigStageOf, SPRITE_SCALE, useRigSprite } from './rigSprites';

/** The words of a story bubble with the names filled in: yours, in capitals, the first syllable, or the next keeper's. */
export function storyParams(name: string, toNext = false) {
  const who = toNext ? NEXT_KEEPER : name;
  return { name: who, NAME: who.toLocaleUpperCase(), syllable: syllable(who) };
}

/** Who stands in the meadow while a bubble is said: the Starwatcher, or Bóbr at a stage (at the end he is the Starwatcher himself). */
function Speaker({ who, star }: { who: Speaker; star: boolean }) {
  const rig = who === 'STARWATCHER' ? 'ancient' : rigStageOf(who);
  const src = useRigSprite(rig, 'talk', who === 'STARWATCHER' || star);
  // (the bubble stands just over whoever is speaking: the frame learns how tall they are drawn)
  const fit = (img: HTMLImageElement) => { img.style.setProperty('--nw', String(img.naturalWidth / SPRITE_SCALE[rig])); requestAnimationFrame(() => img.closest<HTMLElement>('.ob-sprite')?.style.setProperty('--bh', `${img.getBoundingClientRect().height}px`)); };
  return src ? <img className="pixel ob-bobr" src={src} alt="" onLoad={e => fit(e.currentTarget)} /> : null;
}

/**
 * One scene of Between the Knocks over the whole screen: the meadow, who is speaking, their bubble; a tap (or Next) goes on, and the
 * last bubble ends it (`onDone`, which marks it seen). Laid out like the onboarding, which is where the story starts.
 */
export function StoryScene({ scene, name, onDone }: { scene: SceneId; name: string; onDone: () => void }) {
  const t = useT();
  const bubbles = STORY[scene];
  const [i, setI] = useState(0);
  const b = bubbles[i], last = i === bubbles.length - 1;
  const next = () => (last ? onDone() : setI(i + 1));
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); next(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const who = b.who === 'STARWATCHER' ? t('storyStarwatcher') : 'Bóbr';
  // the egg is in the meadow when it hatches, and again when he hands the next one on
  const egg = scene === 'firstWords' ? 5 : scene === 'newStarwatcher' && b.toNext ? 0 : null;
  return createPortal(
    <div className="story-overlay" role="dialog" aria-modal="true" aria-label={who}>
      <div className="onboarding">
        <PixelFrame theme="green_bev" scale={1} className="ob-sprite" onClick={next}>
          <PenScene intro={scene === 'newStarwatcher'} />
          <PixelFrame theme="green_bev" scale={1} className="ob-bubble story-bubble" role="status">
            <span className="story-who">{who}</span>
            <span className="story-line">{t(b.key as Key, storyParams(name, b.toNext))}</span>
          </PixelFrame>
          <Speaker who={b.who} star={scene === 'newStarwatcher'} />
          {egg !== null && <Egg state={egg} className="story-egg" />}
          <div className="ob-grass" aria-hidden />
        </PixelFrame>
        <div className="row between">
          <div className="dots" aria-hidden>{bubbles.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}</div>
          <PixelButton scale={1} size="compact" onClick={next}>{last ? t('close') : t('next')}</PixelButton>
        </div>
      </div>
    </div>,
    document.body,
  );
}
