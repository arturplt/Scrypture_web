import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../data/hooks';
import { ITEM_IDS, ITEM_LABEL, type ItemId } from '../domain/bobr';
import { CATEGORIES, loadCatalog, SHELVES, type Catalog as CatalogData, type CatalogCategory, type CatalogEntry, type Shelf } from '../domain/catalog';
import type { Key } from '../i18n';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { createLighter } from '../ui/catalogLight';
import { Slot } from '../ui/Inventory';
import { penLight, type PenLight } from '../ui/penLight';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { BUILD_PICK, Cost, entryName, SHELF_KEY, Thumb } from './Build';
import './valley.css';

const PAGE = 48;

/** the lights the preview can be shown in: the sun low in the east, high, low in the west, and the full moon by night */
const LIGHTS: readonly { key: Key; light: PenLight; night?: boolean }[] = [
  { key: 'ctMorning', light: penLight({ x: 0.12, up: 0.2 }, { x: 0, up: -1 }, 0, 0) },
  { key: 'ctNoon', light: penLight({ x: 0.5, up: 1 }, { x: 0, up: -1 }, 0, 0) },
  { key: 'ctEvening', light: penLight({ x: 0.88, up: 0.15 }, { x: 0, up: -1 }, 0, 0) },
  { key: 'ctMoon', light: penLight({ x: 0.5, up: -1 }, { x: 0.3, up: 0.7 }, 1, 1), night: true },
];

/** where each of Bóbr's items comes from */
const ITEM_FROM: Record<ItemId, Key> = { bcoin: 'ctFromBcoin', stone: 'ctFromStone', hay: 'ctFromHay', stick: 'ctFromStick', berry: 'ctFromBerry', moonrock: 'ctFromMoonrock' };

/** /apps/catalog: every object that can be built in the valley, on its three shelves, and the six items in Bóbr's bag that pay for them. */
export function Catalog() {
  const { t } = useI18n();
  const inv = useAppState(s => s.inventory), placed = useAppState(s => s.valley.placed);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; loadCatalog().then(c => { if (on) setCatalog(c); }).catch(() => { if (on) setFailed(true); }); return () => { on = false; }; }, []);
  const [shelf, setShelf] = useState<Shelf | 'all'>('all');
  const [cat, setCat] = useState<CatalogCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [onlyBuilt, setOnlyBuilt] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [pick, setPick] = useState<CatalogEntry | null>(null);
  const built = useMemo(() => { const m = new Map<string, number>(); for (const b of placed) m.set(b.entry, (m.get(b.entry) ?? 0) + 1); return m; }, [placed]);
  const usedBy = useMemo(() => { const m = new Map<ItemId, number>(); for (const e of catalog?.entries ?? []) for (const id of ITEM_IDS) if (e.cost[id]) m.set(id, (m.get(id) ?? 0) + 1); return m; }, [catalog]);
  const list = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLowerCase();
    return catalog.entries.filter(e => (shelf === 'all' || e.shelf === shelf) && (cat === 'all' || e.category === cat) && (!onlyBuilt || built.has(e.id)) && (!q || entryName(e, t).toLowerCase().includes(q) || e.name.toLowerCase().includes(q)));
  }, [catalog, shelf, cat, query, onlyBuilt, built, t]);
  const cats = useMemo(() => CATEGORIES.filter(c => catalog?.entries.some(e => (shelf === 'all' || e.shelf === shelf) && e.category === c)), [catalog, shelf]);
  useEffect(() => { setShown(PAGE); }, [shelf, cat, query, onlyBuilt]);
  useEffect(() => { if (cat !== 'all' && catalog && !cats.includes(cat)) setCat('all'); }, [cats, cat, catalog]);
  const kinds = useMemo(() => new Set(placed.map(b => b.entry)).size, [placed]);

  return (
    <div className="screen bd">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('catalog')}</h1>
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <h2 className="small">{t('ctItems')}</h2>
        <div className="ct-items">
          {ITEM_IDS.map(id => (
            <div key={id} className="ct-item">
              <Slot id={id} n={inv[id] ?? 0} />
              <div><b>{ITEM_LABEL[id]}</b><div className="small">{t(ITEM_FROM[id])}</div>{catalog && <div className="small ct-dim">{t('ctUsedBy', { n: usedBy.get(id) ?? 0 })}</div>}</div>
            </div>
          ))}
        </div>
      </PixelFrame>
      {pick && catalog && <Detail e={pick} catalog={catalog} built={built.get(pick.id) ?? 0} onClose={() => setPick(null)} />}
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <div className="row between small"><h2 className="small">{t('ctObjects')}</h2>{catalog && <span>{t('ctBuiltKinds', { n: kinds, all: catalog.entries.length })}</span>}</div>
        <div className="row wrap fn-buttons">
          {(['all', ...SHELVES] as const).map(s => <PixelButton key={s} scale={1} size="compact" className={s === shelf ? 'fn-on' : ''} aria-pressed={s === shelf} onClick={() => setShelf(s)}>{s === 'all' ? t('bdAll') : t(SHELF_KEY[s])}</PixelButton>)}
        </div>
        <div className="row wrap fn-buttons">
          {(['all', ...cats] as const).map(c => <PixelButton key={c} scale={1} size="compact" className={c === cat ? 'fn-on' : ''} aria-pressed={c === cat} onClick={() => setCat(c)}>{c === 'all' ? t('bdAll') : t(`catg.${c}` as Key)}</PixelButton>)}
          <PixelButton scale={1} size="compact" className={onlyBuilt ? 'fn-on' : ''} aria-pressed={onlyBuilt} onClick={() => setOnlyBuilt(v => !v)}>{t('ctOnlyBuilt')}</PixelButton>
        </div>
        <input className="input" type="search" placeholder={t('bdSearch')} aria-label={t('bdSearch')} value={query} onChange={e => setQuery(e.target.value)} />
        <div className="small">{failed ? t('ctFailed') : catalog ? (list.length ? t('bdCount', { n: list.length }) : t('bdNone')) : '…'}</div>
        <div className="bd-list">
          {catalog && list.slice(0, shown).map(e => (
            <button key={e.id} type="button" className={`bd-entry${pick?.id === e.id ? ' fn-on' : ''}`} aria-pressed={pick?.id === e.id} onClick={() => { setPick(pick?.id === e.id ? null : e); if (pick?.id !== e.id) window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              <Thumb e={e} url={catalog.pages[e.shelf][e.page]} />
              <span className="bd-name">{entryName(e, t)}{built.has(e.id) && <span className="ct-built"> ×{built.get(e.id)}</span>}</span>
              <Cost cost={e.cost} />
            </button>
          ))}
        </div>
        {list.length > shown && <PixelButton scale={1} size="compact" onClick={() => setShown(n => n + PAGE)}>{t('bdMore')}</PixelButton>}
      </PixelFrame>
    </div>
  );
}

/** one entry, large: its picture in the chosen light (lit by its normal map, if it has one), what it is and what it costs */
function Detail({ e, catalog, built, onClose }: { e: CatalogEntry; catalog: CatalogData; built: number; onClose: () => void }) {
  const { t } = useI18n();
  const [lightK, setLightK] = useState(1);
  const cv = useRef<HTMLCanvasElement>(null);
  const lighter = useMemo(() => createLighter(8), []);
  const [imgs, setImgs] = useState<{ a: HTMLImageElement; n: HTMLImageElement | null } | null>(null);
  const normalUrl = catalog.normals[e.shelf][e.page];
  useEffect(() => {
    let on = true;
    const load = (u: string) => new Promise<HTMLImageElement | null>(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; });
    setImgs(null);
    Promise.all([load(catalog.pages[e.shelf][e.page]), normalUrl ? load(normalUrl) : Promise.resolve(null)]).then(([a, n]) => { if (on && a) setImgs({ a, n }); });
    return () => { on = false; };
  }, [e, catalog, normalUrl]);
  const [, , w, h] = e.rect, zoom = Math.max(1, Math.min(4, Math.floor(220 / Math.max(w, h)))) || 1;
  const L = LIGHTS[lightK];
  useEffect(() => {
    const c = cv.current, g = c?.getContext('2d');
    if (!c || !g || !imgs) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    const lit = imgs.n ? lighter.lit(e, imgs.a, imgs.n, L.light, false) : null;
    if (lit) g.drawImage(lit, 0, 0, w, h, 0, 0, w * zoom, h * zoom);
    else g.drawImage(imgs.a, e.rect[0], e.rect[1], w, h, 0, 0, w * zoom, h * zoom);
  }, [imgs, e, L, lighter, w, h, zoom]);
  useEffect(() => () => lighter.clear(), [lighter]);
  const pickToBuild = () => { try { sessionStorage.setItem(BUILD_PICK, e.id); } catch { /* (no storage: /build opens with nothing picked) */ } navigate('/build'); };
  return (
    <PixelFrame theme="gold_thick" scale={1} className="card bd-panel ct-detail">
      <div className="row between"><b>{entryName(e, t)}</b><PixelButton scale={1} size="compact" variant="red" onClick={onClose}>{t('close')}</PixelButton></div>
      <div className={`ct-stage${L.night ? ' ct-night' : ''}`}>
        <canvas ref={cv} className="pixel" width={w * zoom} height={h * zoom} role="img" aria-label={entryName(e, t)} />
      </div>
      {normalUrl ? (
        <div className="row wrap fn-buttons">{LIGHTS.map((l, k) => <PixelButton key={l.key} scale={1} size="compact" className={k === lightK ? 'fn-on' : ''} aria-pressed={k === lightK} onClick={() => setLightK(k)}>{t(l.key)}</PixelButton>)}</div>
      ) : <div className="small ct-dim">{t('ctUnlit')}</div>}
      <dl className="ct-facts small">
        <dt>{t('ctShelf')}</dt><dd>{t(SHELF_KEY[e.shelf])}</dd>
        <dt>{t('ctKind')}</dt><dd>{t(`catg.${e.category}` as Key)}</dd>
        <dt>{t('ctSize')}</dt><dd>{w} × {h}</dd>
        <dt>{t('ctCost')}</dt><dd><Cost cost={e.cost} /></dd>
        <dt>{t('ctBuilt')}</dt><dd>{built}</dd>
      </dl>
      <PixelButton scale={1} onClick={pickToBuild}>{t('ctBuildIt')}</PixelButton>
    </PixelFrame>
  );
}
