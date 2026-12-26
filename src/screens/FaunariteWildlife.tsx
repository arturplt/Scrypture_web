import { useEffect, useRef, useState } from 'react';
import { WILDLIFE, WILD_CATEGORIES, wildUrl, type WildAnimal, type WildCategory } from '../domain/wildlifeBook';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { prefersReducedMotion } from '../ui/reducedMotion';

/** Faunarite's Wildlife: every animal with walk and run clips (domain/wildlifeBook.ts, generated from the gait archive), browse-only: the animals play their walk in a grid, and one picked out plays walk or run close up. */
type Cat = WildCategory | 'all';
const CAT_LABEL = { all: 'fnGAll', Mammals: 'fnWMammals', Amphibians: 'fnWAmphibians', Reptiles: 'fnWReptiles', Insects: 'fnWInsects', Invertebrates: 'fnWInvertebrates' } as const;
const ZOOMS = [1, 2, 3] as const;

/** true once the element has been on screen (the strips of a long grid load as it is scrolled to) */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver !== 'function');
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/** one clip of one animal, played from its strip by stepping the background (no script per frame); still on its first frame with reduced motion */
export function WildSprite({ a, clip, level, scale, still }: { a: WildAnimal; clip: 'walk' | 'run'; level: 0 | 1 | 2; scale: number; still: boolean }) {
  const c = a.clips[clip], [w, h] = level === 2 ? c.cell[0].map(v => v / 4) : c.cell[level];
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    <div ref={ref} className="wb-sprite" role="img" aria-label={a.name}
      style={{ width: w * scale, height: h * scale, ...(seen ? { backgroundImage: `url(${wildUrl(a.id, clip, level)})`, backgroundSize: `${c.n * w * scale}px ${h * scale}px`, ['--n' as string]: c.n, ['--end' as string]: `${-c.n * w * scale}px`, ['--dur' as string]: `${c.n / c.fps}s`, animationName: still ? 'none' : undefined } : undefined) }} />
  );
}

export function FaunariteWildlife() {
  const { t } = useI18n();
  const reduce = prefersReducedMotion();
  const [cat, setCat] = useState<Cat>('Mammals'), [pick, setPick] = useState('ACT-M03-10');
  const [clip, setClip] = useState<'walk' | 'run' | 'poses'>('walk'), [zoom, setZoom] = useState<number>(2);
  const [detail, setDetail] = useState<0 | 1 | 2>(0);
  const list = WILDLIFE.filter(a => cat === 'all' || a.category === cat);
  const a = WILDLIFE.find(x => x.id === pick) ?? WILDLIFE[0];
  const count = (c: Cat) => (c === 'all' ? WILDLIFE.length : WILDLIFE.filter(x => x.category === c).length);
  return (
    <>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{a.name}</b><span className="small">{a.group}</span></div>
        {clip === 'poses' && a.poses ? (
          <div className="ls-steps">
            {a.poses.labels.map((label, i) => (
              <div key={i} className="ls-step">
                <div className="wb-close ls-pic" style={{ width: a.poses!.cell[0] * zoom / (1 << detail), height: a.poses!.h[0] * zoom / (1 << detail) }}>
                  <div className="wb-sprite wb-still" style={{ width: a.poses!.cell[0] * zoom / (1 << detail), height: a.poses!.h[0] * zoom / (1 << detail), backgroundImage: `url(${wildUrl(a.id, 'poses', detail)})`, backgroundSize: `${a.poses!.cell[0] * zoom / (1 << detail) * 4}px ${a.poses!.h[0] * zoom / (1 << detail)}px`, backgroundPositionX: -i * a.poses!.cell[0] * zoom / (1 << detail) }} />
                </div>
                <span className="wb-name">{label}</span>
              </div>
            ))}
          </div>
        ) : <div className="wb-close"><WildSprite key={`${a.id}${clip}${zoom}`} a={a} clip={clip === 'poses' ? 'walk' : clip} level={detail} scale={zoom} still={reduce} /></div>}
        <div className="row fn-buttons">
          {(a.poses ? ['walk', 'run', 'poses'] as const : ['walk', 'run'] as const).map(k => <PixelButton key={k} scale={1} size="compact" className={k === clip ? 'fn-on' : ''} aria-pressed={k === clip} onClick={() => setClip(k)}>{t(k === 'walk' ? 'fnWWalk' : k === 'run' ? 'fnWRun' : 'fnWPoses')}</PixelButton>)}
          {([0, 1, 2] as const).map(l => <PixelButton key={`level-${l}`} scale={1} size="compact" className={detail === l ? 'fn-on' : ''} aria-pressed={detail === l} onClick={() => setDetail(l)}>L{l}</PixelButton>)}
          {ZOOMS.map(z => <PixelButton key={z} scale={1} size="compact" className={z === zoom ? 'fn-on' : ''} aria-pressed={z === zoom} aria-label={`${t('fnScale')} ${z}x`} onClick={() => setZoom(z)}>{z}x</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row fn-buttons">
          {(['all', ...WILD_CATEGORIES] as const).map(c => <PixelButton key={c} scale={1} size="compact" className={c === cat ? 'fn-on' : ''} aria-pressed={c === cat} onClick={() => setCat(c)}>{t(CAT_LABEL[c])} {count(c)}</PixelButton>)}
        </div>
        <div className="small">{t('fnWildlife')} ({list.length})</div>
        <div className="wb-grid">
          {list.map(x => (
            <button key={x.id} type="button" className={`wb-tile${x.id === pick ? ' wb-on' : ''}`} aria-pressed={x.id === pick} onClick={() => setPick(x.id)}>
              <WildSprite a={x} clip="walk" level={1} scale={1} still={reduce} />
              <span className="wb-name">{x.name}</span>
            </button>
          ))}
        </div>
      </PixelFrame>
    </>
  );
}
