import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EMOTICONS, FIELD_H, MOOD_ENTER, faceFor, faceForAct, flourishFor, stageFor, type Act, type BobrStage, type Emotion } from '../domain';
import { penCanvas, penSize } from './penBobr';
import { penView } from './penView';
import { useAppState, useReaction } from '../data/hooks';
import { CHUNK } from '../domain/penWorld';
import { RIGS } from '../domain/rig/rig';
import { motionForAct, stride, FRAMES, SECONDS } from '../domain/rig/motions';
import { frameAt, rigStageOf } from './rigSprites';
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
export const PEN_STAND_Y = FIELD_H * 0.79;

const FILE: Record<BobrStage, string> = { HATCHLING: 'bobr_hatchling', YOUNG: 'bobr_young', MATURE: 'bobr_mature', ANCIENT: 'bobr_ancient' };

export function BobrView({ stage, emotion, talking }: { stage: BobrStage; emotion: Emotion; talking?: boolean }) {
  const rig = rigStageOf(stage, useAppState(s => s.stats.level)), { width, height } = penSize(rig);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState<BobrStage>();
  const reaction = useReaction();
  const state = useRef({ talking, emotion, reaction }); state.current = { talking, emotion, reaction };
  useLayoutEffect(() => {
    const c = canvas.current, card = c?.closest<HTMLElement>('.pen-card'), pen = c?.closest<HTMLElement>('.pen');
    if (!c || !card || !pen) return;
    // Native canvas, same footprint as the field sprite. Only a stage change moves the ground.
    const nh = height;
    card.style.setProperty('--nh', String(nh));
    card.dataset.nh = String(nh);
    card.style.setProperty('--g', String((PEN_STAND_Y + nh / 2) / FIELD_H));
    let live = true, previous = '', start = 0, origin = 0;
    let draw: typeof penView.paintBobr = null;
    void penCanvas(rig, c).then(paint => {
      if (!live) return;
      draw = (now, still) => {
        const { talking, emotion, reaction } = state.current;
        const cue = reaction && Date.now() - reaction.at < 1400 ? reaction.cue : '';
        const door = penView.transition;
        const doorway = door?.entering ? 'enter' : 'turn';
        const action = door && performance.now() - door.at < SECONDS[doorway] * 1000 ? doorway
          : cue === 'berry' ? 'eat' : cue === 'hay' ? 'chew' : cue === 'levelUp' ? 'magic'
          : cue === 'stick' ? 'carry' : cue === 'stone' ? 'lift' : null;
        const motion = still ? (emotion === 'SLEEPY' ? 'sleep' : 'rest') : action ?? motionForAct(pen.dataset.act ?? 'idle', !!talking, emotion === 'SLEEPY');
        if (motion !== previous) { previous = motion; start = now; origin = penView.pos; }
        const travel = Math.abs(penView.pos - origin) * CHUNK * penView.worldUnit;
        const frame = still ? 0 : motion === 'walk' && penView.worldUnit && travel > 0
          ? Math.round(travel * FRAMES.walk / stride(RIGS[rig])) : frameAt(motion, now - start);
        paint(motion, frame, pen.dataset.face === '-1' ? -1 : 1, penView.light);
      };
      penView.paintBobr = draw;
    }).catch(() => { if (live) setFailed(stage); });
    return () => { live = false; if (penView.paintBobr === draw) penView.paintBobr = null; };
  }, [rig, stage, height]);
  const size = { '--nw': width } as React.CSSProperties;
  return (
    <div className="bobr">
      <div className="bobr-top"><Emoticon emotion={emotion} /></div>
      {failed === stage
        ? <img className="pixel bobr-img" style={size} src={'/assets/raw/' + FILE[stage] + '.png'} alt="Bóbr" />
        : <canvas key={rig} className="pixel bobr-img" ref={canvas} style={size} data-rig={rig} width={width} height={height} role="img" aria-label="Bóbr" />}
    </div>
  );
}
