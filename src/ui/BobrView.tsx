import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EMOTICONS, FIELD_H, MOOD_ENTER, faceFor, faceForAct, flourishFor, stageFor, type Act, type BobrStage, type Emotion } from '../domain';
import { useUi } from './useUi';
import { motionForAct } from '../domain/rig/motions';
import { rigStageOf, useRigSprite } from './rigSprites';
import { PixelFrame } from './PixelFrame';

/** Chance, at the end of each round of his frames, that he holds something up unasked. */
const STAGE_RANDOM = 0.08;

export function Emoticon({ emotion }: { emotion: Emotion }) {
  const { frames, ms } = EMOTICONS[emotion];
  const [i, setI] = useState(0);
  // Now and then, at the end of a round of his frames, he flashes a face from the neighbouring feelings (his repertoire).
  const [flash, setFlash] = useState<{ face: string; fancy: boolean } | null>(null);
  // In the pen, what he is doing (walking, sitting, startled, sulking ...) puts its own face up, and a change of mood flashes a moment's face.
  const root = useRef<HTMLDivElement>(null), seen = useRef<Emotion>(emotion);
  const [actFace, setActFace] = useState<{ face: string; fancy: boolean } | null>(null);
  useEffect(() => {
    const pen = root.current?.closest<HTMLElement>('.pen');
    if (!pen) return;
    let last = pen.dataset.act;
    const ob = new MutationObserver(() => {
      const a = pen.dataset.act;
      if (a === last) return;
      last = a;
      const f = faceForAct(a as Act);
      setActFace(f ? { face: f.face, fancy: !!f.fancy } : null);
    });
    ob.observe(pen, { attributes: true, attributeFilter: ['data-act'] });
    return () => ob.disconnect();
  }, []);
  // Tap the bubble (in the pen) and he holds up one to three things from the library; now and then he does it on his own.
  const [stage, setStage] = useState<{ text: string; title: string } | null>(null), stageTimer = useRef<ReturnType<typeof setTimeout>>();
  const showStage = () => {
    const st = stageFor();
    setStage({ text: st.text, title: [st.theme, ...st.pieces.map(p => p.names[0])].filter(Boolean).join(' · ') });
    clearTimeout(stageTimer.current); stageTimer.current = setTimeout(() => setStage(null), 1800 + st.pieces.length * 700);
  };
  const showStageRef = useRef(showStage); showStageRef.current = showStage;
  useEffect(() => () => clearTimeout(stageTimer.current), []);
  useEffect(() => {
    if (seen.current === emotion) return;
    seen.current = emotion;
    const f = faceFor(MOOD_ENTER[emotion]);
    if (!f) return;
    setActFace({ face: f.face, fancy: !!f.fancy });
    const id = setTimeout(() => setActFace(null), 2000);
    return () => clearTimeout(id);
  }, [emotion]);
  useEffect(() => {
    setI(0); setFlash(null);
    let n = 0;
    const t = setInterval(() => {
      n = (n + 1) % frames.length;
      if (n === 0 && Math.random() < STAGE_RANDOM) showStageRef.current();
      else if (n === 0 && Math.random() < 0.5) { const f = flourishFor(emotion); setFlash({ face: f.face, fancy: !!f.fancy }); }
      else setFlash(null);
      setI(n);
    }, ms);
    return () => clearInterval(t);
  }, [emotion, frames.length, ms]);
  const textRef = useRef<HTMLSpanElement>(null);
  const label = stage ? stage.text : actFace ? actFace.face : flash ? flash.face : frames[i % frames.length];
  // In the pen the box is a fixed size and the face fills it: the type is as big as lets the whole face fit the width (and the height), in whole pixels.
  useLayoutEffect(() => {
    const box = root.current, t = textRef.current;
    if (!box || !t || !box.closest('.pen')) return;
    const fit = () => {
      t.style.fontSize = '100px';
      const per = t.getBoundingClientRect().width / 100, cs = getComputedStyle(box), inner = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      t.style.fontSize = per > 0 ? `${Math.max(6, Math.min(Math.floor(box.clientHeight * 0.6), Math.floor(inner / per)))}px` : '';
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [label]);
  const shown = stage ? { face: stage.text, fancy: /[^\x20-\x7e]/.test(stage.text) } : actFace ?? flash;
  return (
    <div className="emoticon" aria-label={emotion.toLowerCase()} ref={root} title={stage?.title}
      onClick={e => { if (!root.current?.closest('.pen')) return; e.stopPropagation(); showStage(); }}>
      <PixelFrame theme="app" scale={1} className="emoticon-bg" aria-hidden />
      <span ref={textRef} className={`emoticon-text${shown?.fancy ? ' fancy-face' : ''}${shown && [...shown.face].length > 10 ? ' long-face' : ''}${shown && [...shown.face].length > 18 ? ' longer-face' : ''}`}>{shown ? shown.face : frames[i % frames.length]}</span>
    </div>
  );
}

/** In his pen the centre of his sprite stands here (field units) when he is at the back of the meadow: his feet, and so the horizon, follow from it. */
const PEN_STAND_Y = FIELD_H * 0.63;

const FILE: Record<BobrStage, string> = { HATCHLING: 'bobr_hatchling', YOUNG: 'bobr_young', MATURE: 'bobr_mature' };

export function BobrView({ stage, emotion, talking }: { stage: BobrStage; emotion: Emotion; talking?: boolean }) {
  const { px } = useUi();
  // the moving Bóbr's body follows what he does in the pen
  const root = useRef<HTMLDivElement>(null);
  const [act, setAct] = useState('idle');
  useEffect(() => {
    const pen = root.current?.closest<HTMLElement>('.pen');
    if (!pen) return;
    const read = () => setAct(pen.dataset.act ?? 'idle');
    read();
    const ob = new MutationObserver(read);
    ob.observe(pen, { attributes: true, attributeFilter: ['data-act'] });
    return () => ob.disconnect();
  }, []);
  const rig = rigStageOf(stage), moving = useRigSprite(rig, motionForAct(act, !!talking, emotion === 'SLEEPY'));
  return (
    <div className="bobr" ref={root}>
      <div className="bobr-top"><Emoticon emotion={emotion} /></div>
      <img className="pixel bobr-img" data-rig={moving ? rig : undefined} src={moving ?? `/assets/raw/${FILE[stage]}.png`} width={px(220)} height={px(220)} alt="Bóbr" onLoad={e => {   // in the pen he is drawn at the size he has in the rock game, and his feet are where the game puts them
        const img = e.currentTarget, card = img.closest<HTMLElement>('.pen-card');
        if (!card) return;
        img.style.setProperty('--nw', String(img.naturalWidth));
        card.style.setProperty('--nh', String(img.naturalHeight));
        card.dataset.nh = String(img.naturalHeight);
        card.style.setProperty('--g', String((PEN_STAND_Y + img.naturalHeight / 2) / FIELD_H));
      }} />
    </div>
  );
}
