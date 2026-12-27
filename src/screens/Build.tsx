import { useEffect, useMemo, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { CATEGORIES, SHELVES, type CatalogCategory, type CatalogEntry, type Shelf } from '../domain/catalog';
import { moonBody, moonLit, moonPhase, sunAt } from '../domain/skybodies';
import { ITEM_IDS, ITEM_LABEL, ITEM_SPRITE, type ItemId } from '../domain/bobr';
import { valeNameKey } from '../domain/vale';
import { groundRegion } from '../domain/ground';
import { DEPTH_ROWS, LAND_PX_PER_PW, MAX_PLACED, RANGES_PX_PER_PW, regionAt, type Built } from '../domain/valley';
import type { Key } from '../i18n';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { Slot } from '../ui/Inventory';
import { createValleyPainter, ROW_H, ROWS, rowOf, type ValleyPainter } from '../ui/penValley';
import { penLight } from '../ui/penLight';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import './valley.css';

/** The view: a stretch of the valley drawn in the Vale's own pixels (every sprite at its own size), CW wide and CH tall: the sky, the ranges and
 * the landscape behind (BACK_Y from the top), the ground, and the four rows of things with their feet on FEET. PPW pixels make a pen width. */
const CW_MAX = 720, CH = 300, BACK_Y = 56, PPW = 360;
const FEET = [196, 224, 254, 288];
const SKY = ['#3b95ca', '#99dbed', '#fff4c9'];
/** how many entries the list shows before "show more" */
const PAGE = 48;

type T = (k: Key, v?: Record<string, string | number>) => string;
/** an entry's name in the player's language: the Vale's by its form (and the leaves' colour, and which look), the Tales' by their own name; the studio's as the studio names them */
export function entryName(e: CatalogEntry, t: T): string {
  if (e.shelf === 'tales' && e.key) { const n = t(`catT.${e.key}` as Key); return n === `catT.${e.key}` ? e.name : n; }
  if (e.shelf !== 'vale' || !e.form) return e.name;
  let n = t(`cat.${e.form}` as Key);
  if (n === `cat.${e.form}`) n = e.name.split(' · ')[0];
  if (e.leaf) n += ` · ${t(`catLeaf.${e.leaf}` as Key)}`;
  if (e.variant) n += ` · ${e.variant}`;
  return n;
}

/** what the catalog screen picked to build (sessionStorage: for the very next visit to /build only) */
export const BUILD_PICK = 'scrypture:buildPick';

/** a shelf's name */
export const SHELF_KEY: Record<Shelf, Key> = { library: 'ctLibrary', vale: 'bdVale', studio: 'bdStudio', tales: 'bdTales', living: 'bdLiving', studiov2: 'bdStudioV2', world: 'bdWorld', fauna: 'bdFauna' };

/** the light over the /build view: the sun where it is now (kept in the day sky the view draws: a little up, never set) */
function viewLight() {
  const now = new Date(), s = sunAt(now);
  return penLight({ x: Math.min(0.9, Math.max(0.1, s.x)), up: Math.max(0.2, s.up) }, moonBody(now), moonLit(moonPhase(now)), 0);
}

/** /build: Bóbr's valley around where he is, and the catalog of what can be built there, paid for from his bag; what was built can be moved, turned round or taken back (all it cost comes back). */
export function Build() {
  const { t } = useI18n();
  const inv = useAppState(s => s.inventory), placed = useAppState(s => s.valley.placed), pos = useAppState(s => s.valley.pos);
  const buildings = useAppState(s => s.settings.pen?.valeBuildings ?? true);
  const [ready, setReady] = useState(0);
  const [painter, setPainter] = useState<ValleyPainter | null>(null);
  useEffect(() => { const p = createValleyPainter(() => setReady(n => n + 1)); setPainter(p); return () => p.destroy(); }, []);
  const [viewX, setViewX] = useState(pos);
  const [shelf, setShelf] = useState<Shelf>('vale');
  const [cat, setCat] = useState<CatalogCategory | 'all'>('buildings');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [tool, setTool] = useState<CatalogEntry | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const cv = useRef<HTMLCanvasElement>(null);
  const light = useMemo(viewLight, []);
  const bobrImg = useRef<HTMLImageElement | null>(null);
  useEffect(() => { const img = new Image(); img.onload = () => setReady(n => n + 1); img.src = '/assets/raw/bobr_young.png'; bobrImg.current = img; return () => { img.onload = null; }; }, []);
  const catalog = painter?.catalog ?? null;
  useEffect(() => {   // (something picked on the catalog screen: ready to place)
    if (!catalog) return;
    let id: string | null = null;
    try { id = sessionStorage.getItem(BUILD_PICK); sessionStorage.removeItem(BUILD_PICK); } catch { /* (no storage) */ }
    const e = id ? catalog.byId.get(id) : undefined;
    if (e) { setShelf(e.shelf); setCat('all'); setTool(e); }
  }, [catalog]);

  // ---- the view: shown at a whole number of device pixels to a canvas pixel (nearest-neighbour at another size doubles some pixels and not others, which looks like sub-pixel movement)
  const box = useRef<HTMLDivElement>(null);
  const [CW, setCW] = useState(CW_MAX), [shownW, setShownW] = useState(0);   // (the view is as wide as the frame, whole device pixels to a canvas pixel: it shows more or less of the valley, never a shrunken or stretched picture)
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1, avail = Math.floor(el.clientWidth * dpr);
      if (avail < 100) return;
      const k = Math.max(1, Math.ceil(avail / CW_MAX)), w = Math.floor(avail / k);
      setCW(w); setShownW((w * k) / dpr);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);

  useEffect(() => {
    const c = cv.current, g = c?.getContext('2d');
    if (!c || !g || !painter) return;
    g.imageSmoothingEnabled = false;
    const sky = g.createLinearGradient(0, 0, 0, BACK_Y + 120);
    SKY.forEach((s, k) => sky.addColorStop(k / (SKY.length - 1), s));
    g.fillStyle = sky; g.fillRect(0, 0, CW, CH);
    const off = document.createElement('canvas'); off.width = CW; off.height = ROW_H;
    const og = off.getContext('2d'); if (!og) return;
    painter.backdrop(og, 'ranges', Math.round(viewX * RANGES_PX_PER_PW - CW / 2), CW, buildings); g.drawImage(off, 0, 0, CW, ROW_H, 0, BACK_Y, CW, ROW_H);
    painter.backdrop(og, 'land', Math.round(viewX * LAND_PX_PER_PW - CW / 2), CW, buildings); g.drawImage(off, 0, 0, CW, ROW_H, 0, BACK_Y, CW, ROW_H);
    const top = BACK_Y + 113, ground = g.createLinearGradient(0, top, 0, CH);
    const [upper, lower] = groundRegion(viewX).soil;
    ground.addColorStop(0, upper); ground.addColorStop(1, lower);
    g.fillStyle = ground; g.fillRect(0, top, CW, CH - top);
    const s0 = Math.round(viewX * PPW - CW / 2);
    for (let y = top + 5; y <= CH + 6; y += 6) {
      painter.ground(g, s0, CW, PPW, y, Math.min(3, Math.floor((y - top) / 34)), light);
    }
    for (let row = 0; row < ROWS; row++) {
      if (row === 2) painter.ponds(g, s0, CW, PPW, FEET[1] - 20, 56);
      painter.row(og, row, viewX, PPW, s0, CW, ROW_H, placed, { selected: sel, light });
      g.drawImage(off, 0, 0, CW, ROW_H, 0, FEET[row] - ROW_H + 1, CW, ROW_H);
    }
    const bx = Math.round((pos - viewX) * PPW + CW / 2), bobr = bobrImg.current;   // Bóbr, where he is (over everything: he is a marker here), at a quarter of his size
    if (bobr?.complete && bobr.naturalWidth && Math.abs(bx - CW / 2) < CW) { const w = Math.round(bobr.naturalWidth / 4), h = Math.round(bobr.naturalHeight / 4); g.drawImage(bobr, bx - (w >> 1), FEET[1] - h, w, h); }
  }, [painter, ready, viewX, placed, sel, pos, buildings, light, CW]);

  /** the canvas pixel under a pointer */
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { cx: ((e.clientX - r.left) / r.width) * CW, cy: ((e.clientY - r.top) / r.height) * CH }; };
  const rowAt = (cy: number) => { const k = FEET.findIndex(f => cy <= f); return k < 0 ? ROWS - 1 : Math.max(0, k); };
  const xAt = (cx: number) => viewX + (cx - CW / 2) / PPW;
  /** something built under a point (nearest row first) */
  const hit = (cx: number, cy: number): Built | null => {
    if (!painter || !catalog) return null;
    for (let row = ROWS - 1; row >= 0; row--) {
      const things = painter.things(row, viewX, CW / PPW, placed, false).reverse();
      for (const th of things) {
        const e = catalog.byId.get(th.entry); if (!e) continue;
        const [, , sw, sh] = e.rect, [px, py] = e.pivot, fx = (th.x - viewX) * PPW + CW / 2, fy = FEET[row];
        const x = th.flip ? fx - (sw - 1 - px) : fx - px, y = fy - py;
        if (cx >= x && cx <= x + sw && cy >= y && cy <= y + sh) return placed.find(p => p.id === th.id) ?? null;
      }
    }
    return null;
  };
  const drag = useRef<{ id: string | null; x0: number; view0: number; moved: boolean; px: number } | null>(null);
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { cx, cy } = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool) {   // place what was picked
      if (placed.length >= MAX_PLACED) { setNote(t('bdFull')); return; }
      const id = actions.buildPlace(tool.id, {}, xAt(cx), DEPTH_ROWS[rowAt(cy)], false);
      if (id) { setSel(id); setNote(''); }
      return;
    }
    const b = hit(cx, cy);
    setSel(b?.id ?? null);
    drag.current = { id: b?.id ?? null, x0: cx, view0: viewX, moved: false, px: b?.x ?? 0 };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; if (!d) return;
    const { cx, cy } = at(e), dx = cx - d.x0;
    if (!d.moved && Math.abs(dx) < 4) return;
    d.moved = true;
    if (d.id) { const b = placed.find(p => p.id === d.id); if (b) actions.buildMove(b.id, d.px + dx / PPW, DEPTH_ROWS[rowAt(cy)]); }
    else setViewX(Math.round(d.view0 * PPW - dx) / PPW);   // (a whole canvas pixel at a time)
  };
  const onUp = () => { drag.current = null; };
  const selected = placed.find(p => p.id === sel) ?? null, selEntry = selected && catalog ? catalog.byId.get(selected.entry) ?? null : null;
  const nudge = (dx: number, drow = 0) => { if (!selected) return; actions.buildMove(selected.id, selected.x + dx, DEPTH_ROWS[Math.min(ROWS - 1, Math.max(0, rowOf(selected.depth) + drow))]); };

  // ---- the catalog
  const list = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLowerCase();
    return catalog.entries.filter(e => e.shelf === shelf && (cat === 'all' || e.category === cat) && (!q || entryName(e, t).toLowerCase().includes(q) || e.name.toLowerCase().includes(q)));
  }, [catalog, shelf, cat, query, t]);
  const cats = useMemo(() => CATEGORIES.filter(c => catalog?.entries.some(e => e.shelf === shelf && e.category === c)), [catalog, shelf]);
  useEffect(() => { setShown(PAGE); }, [shelf, cat, query]);
  useEffect(() => { if (cat !== 'all' && catalog && !cats.includes(cat)) setCat('all'); }, [cats, cat, catalog]);
  const here = regionAt(viewX).region;

  return (
    <div className="screen bd">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/')}>{t('back')}</PixelButton>
        <h1 className="title">{t('build')}</h1>
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <div className="row between small"><b>{t(valeNameKey(here))}</b><span>{t('vmBuilt', { n: placed.length })}</span></div>
        <div className="bd-view" ref={box}>
          <canvas ref={cv} className="pixel" style={shownW ? { width: shownW } : undefined} width={CW} height={CH} role="img" aria-label={t('bdView')} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        </div>
        <div className="row wrap bd-tools">
          <PixelButton scale={1} size="compact" aria-label={t('bdLeft')} onClick={() => setViewX(x => x - 0.5)}>&lt;</PixelButton>
          <PixelButton scale={1} size="compact" onClick={() => setViewX(pos)}>{t('bdGoBobr')}</PixelButton>
          <PixelButton scale={1} size="compact" aria-label={t('bdRight')} onClick={() => setViewX(x => x + 0.5)}>&gt;</PixelButton>
          <PixelButton scale={1} size="compact" onClick={() => navigate('/apps/valley')}>{t('vmOpen')}</PixelButton>
        </div>
        {tool ? (
          <div className="row between bd-tools"><span>{t('bdPlace', { name: entryName(tool, t) })}</span><PixelButton scale={1} size="compact" variant="red" onClick={() => setTool(null)}>{t('bdCancel')}</PixelButton></div>
        ) : selected && selEntry ? (
          <div className="bd-sel">
            <div className="row between"><b>{entryName(selEntry, t)}</b><Cost cost={selected.paid} /></div>
            <div className="row wrap bd-tools">
              <PixelButton scale={1} size="compact" aria-label={t('bdMoveLeft')} onClick={() => nudge(-0.05)}>&lt;</PixelButton>
              <PixelButton scale={1} size="compact" aria-label={t('bdMoveRight')} onClick={() => nudge(0.05)}>&gt;</PixelButton>
              <PixelButton scale={1} size="compact" onClick={() => nudge(0, -1)}>{t('bdFarther')}</PixelButton>
              <PixelButton scale={1} size="compact" onClick={() => nudge(0, 1)}>{t('bdNearer')}</PixelButton>
              <PixelButton scale={1} size="compact" onClick={() => actions.buildMove(selected.id, selected.x, selected.depth, !selected.flip)}>{t('bdFlip')}</PixelButton>
              <PixelButton scale={1} size="compact" variant="red" aria-describedby="bd-refund" onClick={() => { actions.buildRemove(selected.id); setSel(null); }}>{t('bdRemove')}</PixelButton>
            </div>
            <div className="small" id="bd-refund">{t('bdRefund')}</div>
          </div>
        ) : <div className="small">{t('bdHint')}</div>}
        {note && <div className="small bd-note" role="status">{note}</div>}
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <div className="small">{t('bdBag')}</div>
        <div className="row wrap bd-bag">{ITEM_IDS.map(id => <Slot key={id} id={id} n={inv[id] ?? 0} />)}</div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <div className="row wrap fn-buttons">
          {SHELVES.map(s => <PixelButton key={s} scale={1} size="compact" className={s === shelf ? 'fn-on' : ''} aria-pressed={s === shelf} onClick={() => setShelf(s)}>{t(SHELF_KEY[s])}</PixelButton>)}
        </div>
        <div className="row wrap fn-buttons">
          {(['all', ...cats] as const).map(c => <PixelButton key={c} scale={1} size="compact" className={c === cat ? 'fn-on' : ''} aria-pressed={c === cat} onClick={() => setCat(c)}>{c === 'all' ? t('bdAll') : t(`catg.${c}` as Key)}</PixelButton>)}
        </div>
        <input className="input" type="search" placeholder={t('bdSearch')} aria-label={t('bdSearch')} value={query} onChange={e => setQuery(e.target.value)} />
        <div className="small">{catalog ? (list.length ? t('bdCount', { n: list.length }) : t('bdNone')) : '…'}</div>
        <div className="bd-list">
          {list.slice(0, shown).map(e => {
            return (
              <button key={e.id} type="button" className={`bd-entry${tool?.id === e.id ? ' fn-on' : ''}`} title={entryName(e, t)} aria-label={entryName(e, t)} aria-pressed={tool?.id === e.id} onClick={() => { setTool(tool?.id === e.id ? null : e); setSel(null); setNote(''); }}>
                <Thumb e={e} url={catalog!.pages[e.shelf][e.page]} />
              </button>
            );
          })}
        </div>
        {list.length > shown && <PixelButton scale={1} size="compact" onClick={() => setShown(n => n + PAGE)}>{t('bdMore')}</PixelButton>}
      </PixelFrame>
    </div>
  );
}

/** a sprite from its page, fitted into the thumbnail box (whole-pixel steps where it fits, so the pixel art stays crisp) */
export function Thumb({ e, url, limit = Infinity }: { e: CatalogEntry; url: string; limit?: number }) {
  const [x, y, w, h] = e.rect, scale = Math.min(1, limit / Math.max(w, h));
  return (
    <span className="bd-thumb" aria-hidden style={{ width: Math.ceil(w * scale), height: Math.ceil(h * scale) }}>
      <span className="pixel" style={{ width: w, height: h, transform: scale < 1 ? `scale(${scale})` : undefined, backgroundImage: `url(${url})`, backgroundPosition: `-${x}px -${y}px` }} />
    </span>
  );
}

/** what something costs (or cost), as items with their counts */
export function Cost({ cost }: { cost: Partial<Record<ItemId, number>> }) {
  return (
    <span className="bd-cost">
      {ITEM_IDS.filter(id => (cost[id] ?? 0) > 0).map(id => <span key={id}><img className="pixel" src={`/assets/raw/${ITEM_SPRITE[id]}.png`} alt={ITEM_LABEL[id]} />{cost[id]}</span>)}
    </span>
  );
}
