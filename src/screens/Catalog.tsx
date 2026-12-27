import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../data/hooks';
import { ITEM_IDS, ITEM_LABEL, type ItemId } from '../domain/bobr';
import { loadCatalog, type CatalogEntry } from '../domain/catalog';
import { createLibrary, defaults, filterLibrary, fitsAtlas, scopeLibrary, searchIndex, type Library as CatalogData, type LibraryIndex } from '../domain/spriteLibrary';
import { LibraryFilters, PenUsage, sectionKey } from './LibraryFilters';
import { withPlacements } from '../domain/penUsage';
import { onFarViews, shownFarView } from '../data/farViews';
import { VALE_REGIONS } from '../domain/vale';
import { ReviewBar, reviewKeys, SpriteReview, useSpriteReview } from './SpriteReview';
import { compatible, hasNormals } from '../domain/catalogAtlas';
import { hatched, sceneDue } from '../domain';
import { requestBuild } from '../ui/penRequest';
import { penFlags } from '../ui/penPerf';
import { CatalogAtlas, CatalogDialog } from './CatalogAtlas';
import type { Key, TFn } from '../i18n';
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
const DRAFT = 'scrypture:catalogAtlas';
function readDraft(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(DRAFT) ?? '[]');
    if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === 'string'));
  } catch { /* Private browsing or an invalid old draft. */ }
  return new Set();
}

function description(e: CatalogEntry, c: CatalogData, t: TFn) {
  const [, , w, h] = e.rect;
  const meta = c.info.get(e.id)!;
  return [t('ctDescription', { kind: meta.kind, shelf: e.shelf === 'library' ? meta.source : t(SHELF_KEY[e.shelf]), material: e.mat }), `${w} × ${h} px`,
    hasNormals(c, e) ? t('ctNormal') : t('ctFlat'), e.emits && t('ctEmits'),
    e.lod1 && 'LOD1', e.lod2 && 'LOD2'].filter(Boolean).join(' · ');
}

/** the lights the preview can be shown in: the sun low in the east, high, low in the west, and the full moon by night */
const LIGHTS: readonly { key: Key; light: PenLight; night?: boolean }[] = [
  { key: 'ctMorning', light: penLight({ x: 0.12, up: 0.2 }, { x: 0, up: -1 }, 0, 0) },
  { key: 'ctNoon', light: penLight({ x: 0.5, up: 1 }, { x: 0, up: -1 }, 0, 0) },
  { key: 'ctEvening', light: penLight({ x: 0.88, up: 0.15 }, { x: 0, up: -1 }, 0, 0) },
  { key: 'ctMoon', light: penLight({ x: 0.5, up: -1 }, { x: 0.3, up: 0.7 }, 1, 1), night: true },
];

/** where each of Bóbr's items comes from */
const ITEM_FROM: Record<ItemId, Key> = { bcoin: 'ctFromBcoin', stone: 'ctFromStone', hay: 'ctFromHay', stick: 'ctFromStick', berry: 'ctFromBerry', moonrock: 'ctFromMoonrock' };

/** Browse the valley shelves, send a sprite to the Pen or pack a custom atlas. */
export function Catalog() {
  const { t } = useI18n();
  const inv = useAppState(s => s.inventory), placed = useAppState(s => s.valley.placed);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState(defaults);
  const [partial, setPartial] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [pick, setPick] = useState<CatalogEntry | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(readDraft);
  useEffect(() => {
    let on = true;
    const extra = fetch('/assets/atlas/library.json')
      .then(res => { if (!res.ok) throw new Error('Index'); return res.json() as Promise<LibraryIndex>; })
      .catch(() => null);
    Promise.all([loadCatalog(), extra]).then(([base, index]) => {
      if (!on) return;
      setPartial(!index);
      const c = createLibrary(base, index ?? { files: [], frames: [], groups: {} });
      setCatalog(c);
      // Collapse a saved selection containing both versions into one removable chip.
      setDraft(old => new Set([...old].map(id => c.byId.get(id)?.id ?? id)));
    }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, []);
  const [maker, setMaker] = useState(false);
  const [related, setRelated] = useState<CatalogEntry | null>(null);
  const rooms = useAppState(s => s.valley.rooms);
  const indexed = useMemo(() => catalog ? searchIndex(catalog, e => entryName(e, t), s => t(sectionKey(s))) : [], [catalog, t]);
  const [viewRevision, refreshViews] = useState(0);
  useEffect(() => onFarViews(() => refreshViews(n => n + 1)), []);
  const rows = useMemo(() => {
    if (!catalog) return indexed;
    const overrides = new Set<string>();
    VALE_REGIONS.forEach((_, i) => {
      if (shownFarView(i,'ranges')) overrides.add(i + '/distant');
      if (shownFarView(i,'land')) overrides.add(i + '/far');
    });
    return withPlacements(indexed, catalog, placed, rooms, overrides);
  }, [catalog, indexed, placed, rooms, viewRevision]);
  const matches = useMemo(() => {
    if (!catalog || !related) return rows;
    const byId = new Map(rows.map(row => [row.e.id, row]));
    return compatible(catalog, related).map(e => byId.get(e.id)!);
  }, [catalog, related, rows]);
  const entries = useMemo(() => [...draft].flatMap(id => catalog?.byId.get(id) ?? []), [draft, catalog]);
  useEffect(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify([...draft])); } catch { /* still available this visit */ }
  }, [draft]);
  const toggle = (id: string) => setDraft(old => {
    const next = new Set(old);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const story = useAppState(s => s.story), level = useAppState(s => s.stats.level);
  const native = hatched(story) && sceneDue(story, level) !== 'firstWords' && !penFlags.has('classic');
  const build = (e: CatalogEntry) => {
    if (native) {
      requestBuild(e);
      navigate('/');
    } else {
      try { sessionStorage.setItem(BUILD_PICK, e.id); } catch { /* standalone builder still available */ }
      navigate('/build');
    }
  };
  const built = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of placed) {
      const id = catalog?.byId.get(b.entry)?.id ?? b.entry;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [placed, catalog]);
  const usedBy = useMemo(() => { const m = new Map<ItemId, number>(); for (const e of catalog?.entries ?? []) for (const id of ITEM_IDS) if (e.cost[id]) m.set(id, (m.get(id) ?? 0) + 1); return m; }, [catalog]);
  const scoped = useMemo(() => scopeLibrary(matches, filters.scope, built, draft), [matches, filters.scope, built, draft]);
  const filtered = useMemo(() => filterLibrary(scoped, filters), [scoped, filters]);
  const review = useSpriteReview(rows, filtered);
  const { list } = review;
  const visible = list.slice(0, shown);
  const packable = visible.filter(r => fitsAtlas(r.e));
  useEffect(() => { setShown(PAGE); }, [filters, related, review.status]);
  const buildable = useMemo(() => rows.filter(r => r.e.shelf !== 'library').length, [rows]);
  const kinds = built.size;

  return (
    <div className="screen bd ct-screen">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('catalog')}</h1>
        <PixelButton scale={1} size="compact" onClick={() => setMaker(true)} disabled={!catalog}>{t('ctAtlas')} · {entries.length}</PixelButton>
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <details><summary className="small">{t('ctItems')}</summary>
        <div className="ct-items">
          {ITEM_IDS.map(id => (
            <div key={id} className="ct-item">
              <Slot id={id} n={inv[id] ?? 0} />
              <div><b>{ITEM_LABEL[id]}</b><div className="small">{t(ITEM_FROM[id])}</div>{catalog && <div className="small ct-dim">{t('ctUsedBy', { n: usedBy.get(id) ?? 0 })}</div>}</div>
            </div>
          ))}
        </div></details>
      </PixelFrame>
      {maker && catalog && <CatalogAtlas catalog={catalog} entries={entries} remove={toggle} clear={() => setDraft(new Set())} close={() => setMaker(false)} />}
      {review.session && catalog && <SpriteReview session={review.session} review={review} catalog={catalog} />}
      {pick && catalog && <CatalogDialog label={entryName(pick, t)} close={() => setPick(null)}>
        <Detail e={pick} catalog={catalog} built={built.get(pick.id) ?? 0} onClose={() => setPick(null)}>
          <PenUsage usage={rows.find(row => row.e.id === pick.id)?.usage} />
          <div className="row wrap bd-tools">
            <PixelButton scale={1} size="compact" disabled={!review.ready} onClick={() => { review.begin(pick.id); setPick(null); }}>{t('crHere')}</PixelButton>
            {pick.shelf !== 'library' && <PixelButton scale={1} size="compact" onClick={() => build(pick)}>{native ? t('ctPen') : t('ctBuildIt')}</PixelButton>}
            {fitsAtlas(pick) ? <PixelButton scale={1} size="compact" aria-pressed={draft.has(pick.id)} onClick={() => toggle(pick.id)}>{draft.has(pick.id) ? t('ctDrop') : t('ctAdd')}</PixelButton> : <span className="small">{t('ctLarge')}</span>}
            <PixelButton scale={1} size="compact" onClick={() => {
              setRelated(pick); setPick(null); review.setStatus(''); setFilters({ ...defaults, scope: catalog.info.get(pick.id)?.file ? 'ctSources' : 'ctSprites' });
              requestAnimationFrame(() => results.current?.scrollIntoView({ block: 'start' }));
            }}>{t('ctRelated')}</PixelButton>
          </div>
        </Detail>
      </CatalogDialog>}
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <div className="row between small"><h2 className="small">{t('ctLibrary')}</h2>{catalog && <span>{t('ctBuiltKinds', { n: kinds, all: buildable })}</span>}</div>
        {partial && <span className="small bd-note" role="status">{t('ctPartial')}</span>}
        <LibraryFilters rows={scoped} filters={filters} change={next => {
          if (next.scope !== filters.scope) setRelated(null);
          setFilters(next);
        }} reset={() => { setRelated(null); setFilters(defaults); review.setStatus(''); }} />
        <ReviewBar review={review} />
        <div className="small">{failed ? t('ctFailed') : catalog ? (list.length ? t('bdCount', { n: list.length }) : t('bdNone')) : '…'}</div>
        <div ref={results} className="ct-actions row wrap bd-tools">
          {related && <button type="button" className="ct-mini" onClick={() => setRelated(null)}>{t('ctRelated')} · {entryName(related, t)} ×</button>}
          <button type="button" className="ct-mini" disabled={!packable.length} onClick={() => setDraft(old => new Set([...old, ...packable.map(r => r.e.id)]))}>
            {t('ctAddShown', { n: packable.length })}
          </button>
          <button type="button" className="ct-mini" disabled={!catalog} onClick={() => setMaker(true)}>{t('ctAtlas')} · {entries.length}</button>
        </div>
        {related && <span className="small">{t('ctMatchHint')}</span>}
        <div className="ct-grid">
          {catalog && visible.map(({ e, name, kind, usage }) => {
            const added = draft.has(e.id);
            const mark = review.marks.get(e.id);
            return <article key={e.id} className={added ? 'ct-tile ct-added' : 'ct-tile'}>
              <button type="button" className="ct-inspect" onClick={() => setPick(e)} aria-describedby={'about-' + e.id}>
                <span className="ct-art"><Thumb limit={100} e={e} url={catalog.pages[e.shelf][e.page]} /></span>
                <span className="bd-name">{name}{built.has(e.id) && <span className="ct-built"> ×{built.get(e.id)}</span>}</span>
                <span className="ct-meta">{kind} · {e.rect[2]}×{e.rect[3]}</span>
                <PenUsage usage={usage} compact />
                {mark && (mark.status !== 'pending' || mark.note) && <span className={'ct-meta cr-' + mark.status}>{t(reviewKeys[mark.status])}{mark.note && ' · ' + t('notes')}</span>}
                {e.shelf !== 'library' && <Cost cost={e.cost} />}
                <span className="ct-tip" role="tooltip" id={'about-' + e.id}>{description(e, catalog, t)}</span>
              </button>
              <div className="ct-tile-tools">
                {e.shelf !== 'library' && <button type="button" className="ct-mini" title={native ? t('ctPen') : t('ctBuildIt')} aria-label={t('build') + ' ' + name} onClick={() => build(e)}>{t('build')}</button>}
                {fitsAtlas(e) ? <button type="button" className="ct-mini" aria-pressed={added} title={added ? t('ctDrop') : t('ctAdd')} aria-label={(added ? t('ctDrop') : t('ctAdd')) + ' ' + name} onClick={() => toggle(e.id)}>
                  {added ? '−' : '+'} {t('ctAtlas')}
                </button> : <button type="button" className="ct-mini" onClick={() => setPick(e)}>{t('ctOriginal')}</button>}
              </div>
            </article>;
          })}
        </div>
        {list.length > shown && <PixelButton scale={1} size="compact" onClick={() => setShown(n => n + PAGE)}>{t('bdMore')}</PixelButton>}
      </PixelFrame>
    </div>
  );
}

/** one entry, large: its picture in the chosen light (lit by its normal map, if it has one), what it is and what it costs */
function Detail({ e, catalog, built, onClose, children }: { children: React.ReactNode; e: CatalogEntry; catalog: CatalogData; built: number; onClose: () => void }) {
  const { t } = useI18n();
  const [lightK, setLightK] = useState(1);
  const [exportFailed, setExportFailed] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const lighter = useMemo(() => createLighter(8), []);
  const [imgs, setImgs] = useState<{ a: HTMLImageElement; n: HTMLImageElement | null } | null>(null);
  const meta = catalog.info.get(e.id)!;
  // Whole sheets can contain millions of pixels. Shade just the individual sprites.
  const normalUrl = meta.file ? undefined : catalog.normals[e.shelf][e.page];
  const source = catalog.pages[e.shelf][e.page];
  useEffect(() => {
    let on = true;
    const load = (u: string) => new Promise<HTMLImageElement | null>(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; });
    setImgs(null);
    Promise.all([load(catalog.pages[e.shelf][e.page]), normalUrl ? load(normalUrl) : Promise.resolve(null)]).then(([a, n]) => { if (on && a) setImgs({ a, n }); });
    return () => { on = false; };
  }, [e, catalog, normalUrl]);
  const [, , w, h] = e.rect;
  const zoom = Math.min(640 / Math.max(w, h), Math.max(1, Math.min(4, Math.floor(220 / Math.max(w, h)))));
  const L = LIGHTS[lightK];
  const saveSprite = () => {
    if (!imgs) return;
    try {
      // Always export the original transparent art at 1x, independent of the preview lighting.
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      if (!g) throw new Error('Canvas');
      g.drawImage(imgs.a, ...e.rect, 0, 0, w, h);
      const link = document.createElement('a');
      link.href = c.toDataURL('image/png');
      link.download = e.id.split('/').join('-') + '.png';
      link.click();
      setExportFailed(false);
    } catch { setExportFailed(true); }
  };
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
  return (
    <PixelFrame theme="gold_thick" scale={1} className="card bd-panel ct-detail">
      <div className="row between"><b>{entryName(e, t)}</b><PixelButton scale={1} size="compact" variant="red" onClick={onClose}>{t('close')}</PixelButton></div>
      <div className={`ct-stage${L.night ? ' ct-night' : ''}`}>
        <canvas ref={cv} className="pixel" width={w * zoom} height={h * zoom} role="img" aria-label={entryName(e, t)} />
      </div>
      {normalUrl ? (
        <div className="row wrap fn-buttons">{LIGHTS.map((l, k) => <PixelButton key={l.key} scale={1} size="compact" className={k === lightK ? 'fn-on' : ''} aria-pressed={k === lightK} onClick={() => setLightK(k)}>{t(l.key)}</PixelButton>)}</div>
      ) : !meta.file && <div className="small ct-dim">{t('ctUnlit')}</div>}
      {children}
      <dl className="ct-facts small">
        <dt>{t('ctSource')}</dt><dd>{e.shelf === 'library' ? meta.source : t(SHELF_KEY[e.shelf])}</dd>
        <dt>{t('ctKind')}</dt><dd>{t(sectionKey(meta.section))} · {meta.kind}</dd>
        <dt>{t('ctSize')}</dt><dd>{w} × {h}</dd>
        {e.shelf !== 'library' && <><dt>{t('ctCost')}</dt><dd><Cost cost={e.cost} /></dd>
        <dt>{t('ctBuilt')}</dt><dd>{built}</dd></>}
      </dl>
      <div className="small">{description(e, catalog, t)}</div>
      {!!meta.tags.length && <span className="small ct-dim">{meta.tags.join(' · ')}</span>}
      <a className="small ct-path" href={source} download>{t('ctOriginal')} · {source}</a>
      <PixelButton scale={1} size="compact" disabled={!imgs} onClick={saveSprite}>{t('feExport')}</PixelButton>
      {exportFailed && <span role="alert">{t('ctFailed')}</span>}
    </PixelFrame>
  );
}
