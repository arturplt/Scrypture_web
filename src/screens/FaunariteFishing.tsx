import { useState } from 'react';
import { FISHING, FISH_KINDS, fishUrl, type FishItem, type FishKind } from '../domain/fishingBook';
import { fishCaught, FISH } from '../domain/fishing';
import { useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { prefersReducedMotion } from '../ui/reducedMotion';

/** Faunarite's Fishing: the Fishing Bank's catalogue (domain/fishingBook.ts, generated), with what was caught in the pen (domain/fishing.ts). A strip of several frames (a fish swimming, a splash, a cast) plays in a loop; a one-frame one is a still. */
type Kind = FishKind | 'all';
const ZOOMS = [1, 2, 3] as const;
const fps = (n: number) => (n >= 12 ? 10 : 6);

function Strip({ f, level, scale, still }: { f: FishItem; level: 0 | 1 | 2; scale: number; still: boolean }) {
  const w = (level === 2 ? f.cell[0] / 4 : f.cell[level]) * scale, h = (level === 2 ? f.h[0] / 4 : f.h[level]) * scale;
  return <div className="wb-sprite" role="img" aria-label={f.name} style={{ width: w, height: h, backgroundImage: `url(${fishUrl(f.id, level)})`, backgroundSize: `${f.n * w}px ${h}px`, ['--n' as string]: f.n, ['--end' as string]: `${-f.n * w}px`, ['--dur' as string]: `${f.n / fps(f.n)}s`, animationName: still || f.n < 2 ? 'none' : undefined }} />;
}

export function FaunariteFishing() {
  const { t } = useI18n();
  const reduce = prefersReducedMotion(), book = useAppState(s => s.fish);
  const [kind, setKind] = useState<Kind>('Freshwater and migratory fish'), [pick, setPick] = useState('FISH-001'), [zoom, setZoom] = useState<number>(2);
  const [detail, setDetail] = useState<0 | 1 | 2>(0);
  const list = FISHING.filter(f => kind === 'all' || f.kind === kind);
  const f = FISHING.find(x => x.id === pick) ?? FISHING[0];
  const count = (k: Kind) => (k === 'all' ? FISHING.length : FISHING.filter(x => x.kind === k).length);
  const wide = f.cell[0] * zoom > 330 ? 1 : zoom;   // (a long rod strip is shown at the largest size that fits)
  return (
    <>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{f.name}</b><span className="small">{f.kind}{f.n > 1 ? ` · ${f.n}` : ''}</span></div>
        <div className="wb-close"><Strip key={`${f.id}${wide}`} f={f} level={f.id.startsWith('FISH-') ? detail : 0} scale={wide} still={reduce} /></div>
        {f.id.startsWith('FISH-') && <p className="small">{book[f.id] ? t('fnFishTimes', { n: book[f.id].n, cm: book[f.id].cm }) : t('fnFishNone')}</p>}
        <div className="row fn-buttons">
          {f.id.startsWith('FISH-') && ([0, 1, 2] as const).map(l => <PixelButton key={`level-${l}`} scale={1} size="compact" className={detail === l ? 'fn-on' : ''} aria-pressed={detail === l} onClick={() => setDetail(l)}>L{l}</PixelButton>)}
          {ZOOMS.map(z => <PixelButton key={z} scale={1} size="compact" className={z === zoom ? 'fn-on' : ''} aria-pressed={z === zoom} aria-label={`${t('fnScale')} ${z}x`} onClick={() => setZoom(z)}>{z}x</PixelButton>)}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row fn-buttons">
          {(['all', ...FISH_KINDS] as const).map(k => <PixelButton key={k} scale={1} size="compact" className={k === kind ? 'fn-on' : ''} aria-pressed={k === kind} onClick={() => setKind(k)}>{k === 'all' ? t('fnGAll') : k} {count(k)}</PixelButton>)}
        </div>
        <p className="small">{t('fnFishBook', { n: fishCaught(book), all: FISH.length })}</p>
        <div className="wb-grid">
          {list.map(x => (
            <button key={x.id} type="button" className={`wb-tile${x.id === pick ? ' wb-on' : ''}`} aria-pressed={x.id === pick} onClick={() => setPick(x.id)}>
              <div className="wb-sprite ls-strip fb-thumb" role="img" aria-label={x.name} style={{ aspectRatio: `${x.cell[1]} / ${x.h[1]}`, backgroundImage: `url(${fishUrl(x.id, 1)})`, backgroundSize: `${x.n * 100}% 100%` }} />
              <span className="wb-name">{x.name}{book[x.id] ? ` · ${book[x.id].n}x` : ''}</span>
            </button>
          ))}
        </div>
      </PixelFrame>
    </>
  );
}
