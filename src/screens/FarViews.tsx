import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../data/hooks';
import { deleteFarView, farView, loadFarViews, onFarViews, saveFarView } from '../data/farViews';
import { FAR_DEFAULT, FAR_STYLES, bakeView, clearSky, farWidth, shapeView, type FarKind, type FarShape } from '../domain/farView';
import { SCATTER_GROUPS, scatterDefault, scatterGroup, scatterView, type FarScatter, type ScatterSprite } from '../domain/farScatter';
import { loadCatalog, lodUrl } from '../domain/catalog';
import { extractPalette } from '../domain/pixelite';
import { extract, type Pixels } from '../domain/pixeledit';
import { VALE_REGION_COUNT, VALE_ROWS, valeNameKey, valeUrls } from '../domain/vale';
import { LAND_PX_PER_PW, RANGES_PX_PER_PW, REGION_PW, regionAt } from '../domain/valley';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { Modal } from '../ui/Modal';
import { NudgeRange } from '../ui/NudgeRange';
import { createValleyPainter, type ValleyPainter } from '../ui/penValley';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelCheckbox } from '../ui/misc';
import { PixelEditor } from './PixelEditor';
import './pixelite.css';
import './valley.css';

const SKY = ['#3b95ca', '#75c4df', '#d1f2eb'], VIEW_W = 400, VIEW_H = 150;
const HOW = ['shape', 'scatter', 'paint', 'picture'] as const;
type How = (typeof HOW)[number];
interface Loaded { img: HTMLImageElement; name: string; size: number; up: number; sky: number }

const canvasOf = (p: Pixels) => { const c = document.createElement('canvas'); c.width = p.width; c.height = p.height; c.getContext('2d')!.putImageData(new ImageData(p.data, p.width, p.height), 0, 0); return c; };
const pixelsOf = (src: CanvasImageSource, w: number, h: number): Pixels => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 0, 0); return { width: w, height: h, data: g.getImageData(0, 0, w, h).data }; };
const loadImage = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });

let small: Promise<ScatterSprite[]> | null = null;
/** the Vale's small trees, rocks and houses, cut from its reduced sprite pages (once; tried again after a failure) */
const loadSmall = () => small ??= (async () => {
  const c = await loadCatalog(), pages = new Map<string, Promise<Pixels>>();
  const page = (u: string) => { let p = pages.get(u); if (!p) pages.set(u, p = loadImage(u).then(i => pixelsOf(i, i.naturalWidth, i.naturalHeight))); return p; };
  const out: ScatterSprite[] = [];
  for (const e of c.entries) {
    const group = scatterGroup(e);
    if (!group) continue;
    const tiers: ScatterSprite['tiers'] = [];
    for (const [tier, scale] of [['lod2', 1], ['lod1', 2]] as const) {
      const f = e[tier]; if (!f) continue;
      const [, x, y, w, h] = f;
      tiers.push({ scale, art: extract(await page(lodUrl(c, e, tier, f)), { x, y, w, h }), foot: [e.pivot[0] * w / e.rect[2], e.pivot[1] * h / e.rect[3]] });
    }
    out.push({ id: e.id, group, tiers });
  }
  return out;
})().catch(e => { small = null; throw e; });

/** A loaded picture laid into the view: as wide as the region at size 100, standing on the bottom edge, `up` pixels higher, its sky cleared. */
function placed(l: Loaded, W: number): Pixels {
  const c = document.createElement('canvas'); c.width = W; c.height = VALE_ROWS;
  const g = c.getContext('2d', { willReadFrequently: true })!, w = Math.round(W * l.size / 100), h = Math.max(1, Math.round(l.img.naturalHeight * w / l.img.naturalWidth));
  g.imageSmoothingEnabled = w < l.img.naturalWidth; g.imageSmoothingQuality = 'high';
  for (let x = Math.round((W - w) / 2) - (w < W ? w * Math.ceil((W - w) / 2 / w) : 0); x < W; x += w) g.drawImage(l.img, x, VALE_ROWS - h + l.up, w, h);   // (a small one is repeated: no straight side in the middle of the view)
  const p: Pixels = { width: W, height: VALE_ROWS, data: g.getImageData(0, 0, W, VALE_ROWS).data };
  for (let i = 3; i < p.data.length; i += 4) p.data[i] = p.data[i] < 128 ? 0 : 255;
  clearSky(p, l.sky);
  return p;
}

/** Make your own far views for the pen: one region's far hills or the land before them, shaped with sliders, painted, or from a picture. Kept as you go. */
export function FarViews({ start }: { /** the region to open; the one Bóbr is in if there is none */ start?: number }) {
  const { t } = useI18n();
  const pos = useAppState(s => s.valley.pos), buildings = useAppState(s => s.settings.pen?.valeBuildings ?? true);
  const [region, setRegion] = useState(() => (start !== undefined && start >= 0 && start < VALE_REGION_COUNT ? start : regionAt(pos).region));
  const [kind, setKind] = useState<FarKind>('ranges');
  const [how, setHow] = useState<How>('shape');
  const [across, setAcross] = useState(50);
  const [own, setOwn] = useState<Pixels | null>(null);   // the Vale's picture
  const [art, setArt] = useState<Pixels | null>(null);   // what is being made (the Vale's own to begin with)
  const [mine, setMine] = useState(false), [on, setOn] = useState(true);
  const [shape, setShape] = useState<FarShape>(FAR_DEFAULT.ranges);
  const [pic, setPic] = useState<Loaded | null>(null);
  const [before, setBefore] = useState<{ art: Pixels; mine: boolean } | null>(null);   // what a new shape or picture took the place of
  const [scatter, setScatter] = useState<FarScatter>(() => scatterDefault(region, 'ranges'));
  const [under, setUnder] = useState<Pixels | null>(null);   // the view below the scattered things, while they can still be rearranged
  const [sprites, setSprites] = useState<ScatterSprite[] | null>(null);
  const [round, setRound] = useState(0);   // up each time the painter must start over
  const [note, setNote] = useState<'' | 'fvSaved' | 'fvNotKept' | 'pxLoadFailed' | 'fvNoSprites'>('');
  const [asking, setAsking] = useState(false);
  const [painter, setPainter] = useState<ValleyPainter | null>(null), [ready, setReady] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const W = farWidth(kind);
  useEffect(() => { const p = createValleyPainter(() => setReady(n => n + 1)); setPainter(p); return () => p.destroy(); }, []);

  // the region's picture, and the view already made for it
  useEffect(() => {
    let gone = false;
    setArt(null); setOwn(null); setBefore(null); setPic(null); setNote(''); setShape(FAR_DEFAULT[kind]); setScatter(scatterDefault(region, kind)); setUnder(null);
    const u = valeUrls(region, buildings);
    Promise.all([loadImage(kind === 'land' ? u.land : u.ranges), loadFarViews()]).then(([img]) => {
      if (gone) return;
      const o = pixelsOf(img, farWidth(kind), VALE_ROWS), v = farView(region, kind);
      setOwn(o); setMine(!!v); setOn(v?.on ?? true); setArt(v ? pixelsOf(v.art, farWidth(kind), VALE_ROWS) : o); setRound(n => n + 1);
    }, () => { if (!gone) setNote('pxLoadFailed'); });
    return () => { gone = true; };
  }, [region, kind, buildings]);

  const baked = useMemo(() => (art && own && mine ? canvasOf(bakeView(kind, art, own)) : null), [art, own, mine, kind]);
  // kept a moment after the last change, and at once when leaving or changing region
  const pending = useRef<null | (() => void)>(null);
  const flush = useCallback(() => { const f = pending.current; pending.current = null; f?.(); }, []);
  useEffect(() => {
    if (!pending.current || !baked || !art) return;
    const r = region, k = kind, v = { art: canvasOf(art), pen: baked, on };
    pending.current = () => { saveFarView(r, k, v).then(() => setNote('fvSaved'), () => setNote('fvNotKept')); };
    const id = setTimeout(flush, 500);
    return () => clearTimeout(id);
  }, [baked, on]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); flush(); };
  }, [flush]);
  const touched = () => { pending.current ??= () => {}; setMine(true); setNote(''); };
  const paint = useCallback((f: (a: Pixels[]) => Pixels[]) => { touched(); setBefore(null); setUnder(null); setArt(a => (a ? f([a])[0] : a)); }, []);
  /** a whole new picture: the one it takes the place of can be brought back */
  const replace = (p: Pixels) => { if (art && !before) setBefore({ art, mine }); touched(); setArt(p); setRound(n => n + 1); };
  /** new hills or a new picture: what was scattered stands on them too */
  const ground = (p: Pixels) => { if (under && sprites) { setUnder(p); replace(scatterView(kind, p, scatter, sprites)); } else replace(p); };
  const strew = (n: FarScatter, from = under ?? art) => { setScatter(n); if (!sprites || !from) return; setUnder(from); replace(scatterView(kind, from, n, sprites)); };
  useEffect(() => {
    if (how !== 'scatter' || sprites) return;
    let gone = false;
    loadSmall().then(s => { if (!gone) setSprites(s); }, () => { if (!gone) setNote('fvNoSprites'); });
    return () => { gone = true; };
  }, [how, sprites]);
  const bringBack = () => {
    if (!before) return;
    setUnder(null);
    if (before.mine) { touched(); setArt(before.art); setBefore(null); setRound(n => n + 1); setPic(null); } else drop();
  };
  const drop = () => { pending.current = null; setAsking(false); setBefore(null); setUnder(null); setPic(null); setMine(false); setOn(true); setNote(''); setArt(own); setRound(n => n + 1); deleteFarView(region, kind).catch(() => setNote('fvNotKept')); };
  const go = (r: number, k: FarKind) => { flush(); setRegion((r + VALE_REGION_COUNT) % VALE_REGION_COUNT); setKind(k); };
  const reshape = (s: Partial<FarShape>) => { const n = { ...shape, ...s }; setShape(n); setPic(null); ground(shapeView(kind, n)); };
  const lay = (l: Loaded) => { setPic(l); ground(placed(l, W)); };
  const load = async (f: File) => {
    const url = URL.createObjectURL(f);
    try { const img = await loadImage(url); lay({ img, name: f.name, size: 100, up: 0, sky: 0 }); } catch { setNote('pxLoadFailed'); } finally { URL.revokeObjectURL(url); }
  };
  const download = () => { if (!art) return; const a = document.createElement('a'); a.href = canvasOf(art).toDataURL('image/png'); a.download = `far-view-${region}-${kind}.png`; a.click(); };

  // as the pen shows it: both layers slide at their own speeds past the middle
  const [stored, setStored] = useState(0);
  useEffect(() => onFarViews(() => setStored(n => n + 1)), []);
  useEffect(() => {
    const g = cv.current?.getContext('2d');
    if (!g || !painter) return;
    const off = document.createElement('canvas'); off.width = VIEW_W; off.height = VALE_ROWS;
    const og = off.getContext('2d')!, at = (region + across / 100) * REGION_PW, y = VIEW_H - VALE_ROWS;
    const sky = g.createLinearGradient(0, 0, 0, VIEW_H); SKY.forEach((s, k) => sky.addColorStop(k / (SKY.length - 1), s));
    g.fillStyle = sky; g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (const k of ['ranges', 'land'] as const) {
      const s0 = Math.round(at * (k === 'land' ? LAND_PX_PER_PW : RANGES_PX_PER_PW) - VIEW_W / 2), x = region * farWidth(k) - s0;
      painter.backdrop(og, k, s0, VIEW_W, buildings);
      if (k === kind && art) { og.clearRect(x, 0, farWidth(k), VALE_ROWS); og.drawImage(baked && on ? baked : canvasOf(own ?? art), x, 0); }
      g.drawImage(off, 0, y);
    }
  }, [painter, ready, stored, region, kind, across, buildings, baked, on, art, own]);
  // the painting board follows the same place
  useEffect(() => { const s = stage.current?.querySelector<HTMLElement>('.fe-stage'); if (s) s.scrollLeft = (s.scrollWidth * across) / 100 - s.clientWidth / 2; }, [across, how, round, !art]);   // eslint-disable-line react-hooks/exhaustive-deps

  const frames = useMemo(() => (art ? [art] : []), [art]);
  const palette = useMemo(() => (own ? extractPalette(own.data) : []), [own]);
  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void) => <label className="field px-field">{label}: {value}<NudgeRange label={label} min={min} max={max} value={value} onChange={set} /></label>;
  return (
    <div className="screen vm fv">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => { flush(); navigate('/apps/valley'); }}>{t('back')}</PixelButton>
        <h1 className="title">{t('fvTitle')}</h1>
      </div>
      <canvas ref={cv} className="fv-view" width={VIEW_W} height={VIEW_H} role="img" aria-label={t('fvPreview')} />
      <PixelFrame theme="gold_thick" scale={1} className="card vm-panel">
        <div className="row between fv-where">
          <PixelButton scale={1} size="compact" aria-label={t('fvPrev')} onClick={() => go(region - 1, kind)}>{'<'}</PixelButton>
          <b>{t(valeNameKey(region))}</b>
          <PixelButton scale={1} size="compact" aria-label={t('fvNext')} onClick={() => go(region + 1, kind)}>{'>'}</PixelButton>
        </div>
        {slider(t('fvAlong'), across, 0, 100, setAcross)}
        <div className="row wrap vm-stops">
          {(['ranges', 'land'] as const).map(k => <PixelButton key={k} scale={1} size="compact" className={kind === k ? 'fn-on' : ''} aria-pressed={kind === k} onClick={() => { if (k !== kind) go(region, k); }}>{t(k === 'ranges' ? 'fvRanges' : 'fvLand')}</PixelButton>)}
        </div>
        {mine && <PixelCheckbox checked={on} onChange={v => { touched(); setOn(v); }} label={t('fvShow')} />}
        <div className="small" role="status">{note ? t(note) : t(mine ? 'fvMine' : 'fvVale')}</div>
        <div className="row wrap vm-stops">
          {before && <PixelButton scale={1} size="compact" onClick={bringBack}>{t('fvBringBack')}</PixelButton>}
          {mine && <PixelButton scale={1} size="compact" onClick={download}>{t('fvDownload')}</PixelButton>}
          {mine && <PixelButton scale={1} size="compact" variant="red" onClick={() => setAsking(true)}>{t('fvDelete')}</PixelButton>}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card vm-panel">
        <div className="row wrap vm-stops">
          {HOW.map(h => <PixelButton key={h} scale={1} size="compact" className={how === h ? 'fn-on' : ''} aria-pressed={how === h} onClick={() => setHow(h)}>{t(h === 'shape' ? 'fvShape' : h === 'scatter' ? 'fvScatter' : h === 'paint' ? 'fvPaint' : 'fvPicture')}</PixelButton>)}
        </div>
        {!art ? null : how === 'shape' ? <>
          <div className="row wrap vm-stops">
            {FAR_STYLES.map(s => <PixelButton key={s} scale={1} size="compact" className={shape.style === s ? 'fn-on' : ''} aria-pressed={shape.style === s} onClick={() => reshape({ style: s })}>{t(`fvStyle.${s}`)}</PixelButton>)}
          </div>
          {slider(t('fvHeight'), shape.height, 5, 100, v => reshape({ height: v }))}
          {slider(t('fvRough'), shape.rough, 0, 100, v => reshape({ rough: v }))}
          {slider(t('fvLayers'), shape.layers, 1, 4, v => reshape({ layers: v }))}
          <div className="row wrap">
            <label className="field px-field">{t('fvNear')}<input type="color" value={shape.near} onChange={e => reshape({ near: e.target.value })} /></label>
            <label className="field px-field">{t('fvFar')}<input type="color" value={shape.far} onChange={e => reshape({ far: e.target.value })} /></label>
          </div>
          <PixelCheckbox checked={shape.snow} onChange={v => reshape({ snow: v })} label={t('fvSnow')} />
          <PixelButton scale={1} size="compact" onClick={() => reshape({ seed: 1 + Math.floor(Math.random() * 99999) })}>{t('fvAgain')}</PixelButton>
        </> : how === 'scatter' ? <>
          <div className="small">{t(sprites ? 'fvScatterHint' : 'fvLoading')}</div>
          <div className="row wrap vm-stops">
            {SCATTER_GROUPS.map(g => { const has = scatter.groups.includes(g); return <PixelButton key={g} scale={1} size="compact" aria-pressed={has} disabled={!sprites} onClick={() => strew({ ...scatter, groups: has ? scatter.groups.filter(x => x !== g) : [...scatter.groups, g] })}>{t(`fvThing.${g}`)}</PixelButton>; })}
          </div>
          <PixelButton scale={1} size="compact" disabled={!sprites || !scatter.groups.length} onClick={() => strew(under ? { ...scatter, seed: 1 + Math.floor(Math.random() * 99999) } : scatter)}>{t(under ? 'fvRearrange' : 'fvScatterNow')}</PixelButton>
          {under && <>
            {slider(t('fvMany'), scatter.many, 0, 100, v => strew({ ...scatter, many: v }))}
            {slider(t('fvSize'), scatter.size, 20, 200, v => strew({ ...scatter, size: v }))}
            {slider(t('fvClumps'), scatter.clumps, 0, 100, v => strew({ ...scatter, clumps: v }))}
            {slider(t('fvHaze'), scatter.haze, 0, 90, v => strew({ ...scatter, haze: v }))}
            <div className="row wrap vm-stops">
              <PixelButton scale={1} size="compact" onClick={() => strew({ ...scatter, seed: 1 + Math.floor(Math.random() * 99999) }, art)}>{t('fvAddMore')}</PixelButton>
              <PixelButton scale={1} size="compact" variant="red" onClick={() => { const u = under; setUnder(null); replace(u); }}>{t('fvClearThings')}</PixelButton>
            </div>
          </>}
        </> : how === 'paint' ? <div ref={stage} className="fv-stage">
          <PixelEditor key={`${region}${kind}${round}`} art={frames} shown={frames} cur={0} setArt={paint} setCur={() => {}} palette={palette} zoom={3} single />
        </div> : <>
          <div className="small">{t('fvPictureHint', { w: W, h: VALE_ROWS })}</div>
          <input ref={file} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f); }} />
          <PixelButton scale={1} size="compact" onClick={() => file.current?.click()}>{t('fvChoose')}</PixelButton>
          {pic && <>
            <div className="small fv-name">{pic.name}</div>
            {slider(t('fvSize'), pic.size, 10, 300, v => lay({ ...pic, size: v }))}
            {slider(t('fvDown'), pic.up, -VALE_ROWS, 2 * W, v => lay({ ...pic, up: v }))}
            {slider(t('fvSky'), pic.sky, 0, 60, v => lay({ ...pic, sky: v }))}
          </>}
        </>}
      </PixelFrame>
      <Modal open={asking} onClose={() => setAsking(false)} title={t('fvDelete')}>
        <p>{t('fvDeleteAsk')}</p>
        <div className="row between">
          <PixelButton scale={1} onClick={() => setAsking(false)}>{t('cancel')}</PixelButton>
          <PixelButton scale={1} variant="red" onClick={drop}>{t('delete')}</PixelButton>
        </div>
      </Modal>
    </div>
  );
}
