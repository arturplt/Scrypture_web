import { navigate } from '../router';
import soilNames from '../../art/living06/names.json';
import burrowNames from '../../art/living07/names.json';
import { DIG, ENTRANCE, habitats } from '../domain/penExcavation';
import { useEffect, useMemo, useState } from 'react';
import { type Catalog, type CatalogEntry, loadCatalog, type Shelf, SHELVES } from '../domain/catalog';
import { entryName, SHELF_KEY } from '../screens/Build';
import type { Key } from '../i18n';
import { useT } from '../i18n/useT';
import { penView } from './penView';

const PAGE = 60;
type Tree = Map<string, Map<string, Map<string, CatalogEntry[]>>>;

// Shelf, then category, then the set the entry belongs to: nothing is one long list.
function group(catalog: Catalog): Tree {
  const tree: Tree = new Map();
  for (const shelf of SHELVES) tree.set(shelf, new Map());
  for (const e of catalog.entries) {
    const cats = tree.get(e.shelf)!, sub = (e.set ?? e.form ?? e.type ?? '').trim();
    if (!cats.has(e.category)) cats.set(e.category, new Map());
    const sets = cats.get(e.category)!;
    if (!sets.has(sub)) sets.set(sub, []);
    sets.get(sub)!.push(e);
  }
  return tree;
}

// Vale forms are ids like 'birchBroken': use their translated name, else spell the id out.
function setName(set: string, t: (k: Key) => string) {
  if (!set) return t('bdAll');
  const k = ('cat.' + set) as Key, n = t(k);
  return n !== k ? n : set.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}

function Fold({ title, count, children, level, icon }: { title: string; count: number; level: number; icon?: React.ReactNode; children: () => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={'pb-fold pb-l' + level}>
      <button type='button' className='pb-head' title={title} aria-label={title} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className='pb-ico'>{icon}</span>
        <span className='pb-n'>{open ? '▾' : count}</span>
      </button>
      {open && <div className='pb-body'>{children()}</div>}
    </div>
  );
}

export function PenBuilder() {
  const t = useT();
  const [tab, setTab] = useState<'pbObjects' | 'pbSoil' | 'pbBurrow'>('pbObjects');
  const [open, setOpen] = useState(false), [catalog, setCatalog] = useState<Catalog | null>(null);
  const [tool, setTool] = useState<string | null>(null), [row, setRow] = useState(1), [query, setQuery] = useState('');
  useEffect(() => {
    if (open && tab !== 'pbObjects') penView.build.underground?.();
  }, [open, tab]);
  useEffect(() => {
    if (open && tab === 'pbObjects' && !catalog) loadCatalog().then(setCatalog, () => {});
  }, [open, tab, catalog]);
  useEffect(() => {
    penView.build.tool = open ? tool : null;
    penView.build.open = open;
    if (!open || tool) penView.build.selected = null;
    penView.build.row = row;
  }, [open, tool, row]);
  useEffect(() => () => {
    penView.build.tool = null;
    penView.build.open = false;
    penView.build.selected = null;
  }, []);
  const tree = useMemo(() => (catalog ? group(catalog) : null), [catalog]);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!catalog || q.length < 2) return null;
    return catalog.entries.filter((e) => e.name.toLowerCase().includes(q) || entryName(e, t).toLowerCase().includes(q));
  }, [catalog, query, t]);
  const pick = (id: string) => setTool(tool === id ? null : id);
  const cell = (e: CatalogEntry) => (
    <button
      key={e.id}
      type='button'
      className={'bd-entry' + (tool === e.id ? ' fn-on' : '')}
      title={entryName(e, t)}
      aria-label={entryName(e, t)}
      aria-pressed={tool === e.id}
      onClick={() => pick(e.id)}
    >
      <Sprite e={e} url={catalog!.pages[e.shelf][e.page]} />
    </button>
  );
  const icon = (list?: CatalogEntry[]) => list?.[0] && <Sprite e={list[0]} url={catalog!.pages[list[0].shelf][list[0].page]} />;
  const first = (cats: Map<string, Map<string, CatalogEntry[]>>) => [...cats.values()][0]?.values().next().value;
  const items = (list: CatalogEntry[]) => <ItemGrid list={list} cell={cell} />;
  return (
    <div className='pen-build'>
      <button type='button' className='pen-full-mark pen-quick-mark' title={t('build')} aria-label={t('build')} aria-expanded={open} aria-pressed={open} style={open ? { opacity: 1 } : undefined} onClick={() => setOpen(!open)}>
        <svg viewBox='0 0 12 12' shapeRendering='crispEdges' aria-hidden='true'><path d='M1 2h10v3H1zm0 4h4v4H1zm5 0h5v4H6z' fill='currentColor' /></svg>
      </button>
      {open && (
        <div className='pb-panel'>
          <div className='pb-bar'>
            {(['pbObjects', 'pbSoil', 'pbBurrow'] as const).map(key =>
              <button type='button' key={key} aria-pressed={tab === key} className={tab === key ? 'fn-on' : ''}
                onClick={() => { if (key === 'pbObjects' && tab !== key) penView.build.surface?.(); setTab(key); setTool(null); }}>{t(key)}</button>)}
          </div>
          {tab !== 'pbObjects' ? <Underground burrows={tab === 'pbBurrow'} tool={tool} pick={pick}/> : <>
          <div className='pb-bar'>
            <button type='button' className={tool === 'erase' ? 'fn-on' : ''} title={t('bdRemove')} aria-label={t('bdRemove')} aria-pressed={tool === 'erase'} onClick={() => pick('erase')}>
              ✕
            </button>
            {[0, 1, 2, 3].map((r) => (
              <button key={r} type='button' className={row === r ? 'fn-on' : ''} title={r === 0 ? t('bdFarther') : r === 3 ? t('bdNearer') : String(r + 1)} aria-label={r === 0 ? t('bdFarther') : r === 3 ? t('bdNearer') : String(r + 1)} aria-pressed={row === r} onClick={() => setRow(r)}>
                {r + 1}
              </button>
            ))}
          </div>
          <input className='input' type='search' placeholder='⌕' aria-label={t('bdSearch')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {!tree ? <div className='pb-note'>…</div> : found ? items(found) : [...tree].map(([shelf, cats]) => (
            <Fold key={shelf} level={0} icon={icon(first(cats))} title={t(SHELF_KEY[shelf as Shelf])} count={[...cats.values()].reduce((n, s) => n + [...s.values()].reduce((m, l) => m + l.length, 0), 0)}>
              {() => [...cats].map(([cat, sets]) => (
                <Fold key={cat} level={1} icon={icon([...sets.values()][0])} title={t(`catg.${cat}` as Key)} count={[...sets.values()].reduce((n, l) => n + l.length, 0)}>
                  {() => sets.size === 1 ? items([...sets.values()][0]) : [...sets].map(([set, list]) => (
                    <Fold key={set} level={2} icon={icon(list)} title={setName(set, t)} count={list.length}>{() => items(list)}</Fold>
                  ))}
                </Fold>
              ))}
            </Fold>
          ))}
          </>}
        </div>
      )}
    </div>
  );
}

function ItemGrid({ list, cell }: { list: CatalogEntry[]; cell: (e: CatalogEntry) => React.ReactNode }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <div className='pb-grid'>
      {list.slice(0, shown).map(cell)}
      {list.length > shown && <button type='button' className='pb-more' onClick={() => setShown(shown + PAGE)}>+{list.length - shown}</button>}
    </div>
  );
}

// A sprite from its page, shrunk to fit a 40 px cell (crisp, nearest-neighbour).
function Sprite({ e, url }: { e: CatalogEntry; url: string }) {
  const [x, y, w, h] = e.rect, k = Math.min(1, 40 / Math.max(w, h));
  return (
    <span aria-hidden style={{ display: 'block', width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), overflow: 'hidden' }}>
      <span
        className='pixel'
        style={{ display: 'block', width: w, height: h, backgroundImage: `url(${url})`, backgroundPosition: `-${x}px -${y}px`, transform: `scale(${k})`, transformOrigin: '0 0', imageRendering: 'pixelated' }}
      />
    </span>
  );
}

function Underground({burrows, tool, pick}: {burrows: boolean; tool: string | null; pick: (id: string) => void}) {
  const t = useT();
  const range = (start: number, n: number) => Array.from({length: n}, (_, i) => start + i);
  const ids = burrows ? [...range(54,12), ...range(39,15)] : [...range(1,16), ...range(29,10)];
  const name = (id: number) => id === DIG ? t('pbDig') : id === ENTRANCE ? t('pbEntrance') : (burrows ? burrowNames : soilNames)[id - 1];
  const selected = Number(tool?.slice(5));
  return <>
    <div className='pb-bar'>
      <button type='button' title={t('undo')} aria-label={t('undo')} onClick={() => penView.build.undo?.()}>↶</button>
      <button type='button' title={t('pbRedo')} aria-label={t('pbRedo')} onClick={() => penView.build.redo?.()}>↷</button>
      <button type='button' title={t('bdRemove')} aria-label={t('bdRemove')} className={tool === 'soil:0' ? 'fn-on' : ''} onClick={() => pick('soil:0')}>✕</button>
      <button type='button' className={tool === 'soil:inspect' ? 'fn-on' : ''} onClick={() => pick('soil:inspect')}>{t('pbRoutes')}</button>
    </div>
    <div className='pb-bar'>
      {[DIG, ENTRANCE].map(id => <button type='button' key={id} className={selected === id ? 'fn-on' : ''} onClick={() => pick('soil:' + id)}>{name(id)}</button>)}
    </div>
    <div className='pb-note'>{selected ? name(selected) : t(burrows ? 'pbBurrowHint' : 'pbSoilHint')}</div>
    <div className='pb-grid'>
      {ids.map(id => {
        const k = (id >= 54 ? habitats[id-54][0] : id) - 1;
        const active = tool === 'soil:' + id;
        return <button type='button' className={'bd-entry pb-brush' + (active ? ' fn-on' : '')} key={id}
          title={name(id)} aria-label={name(id)} aria-pressed={active} onClick={() => pick('soil:' + id)}>
          <span style={{width:32, height:32, backgroundImage:'url(/assets/terrain/living0' + (burrows ? 7 : 6) + '/lod1-albedo.png)',
            backgroundPosition: (-2 - k%8*36) + 'px ' + (-2 - Math.floor(k/8)*36) + 'px'}}/>
          {id >= 54 && <small>{name(id)}</small>}
        </button>;
      })}
    </div>
  </>;
}

/** The chosen sprite stays in hand when switching between placement and editing. */
export function CatalogTools({ entry, close }: { entry: CatalogEntry; close: () => void }) {
  const t = useT();
  const [row, setRow] = useState(1);
  const [mode, setMode] = useState<'ctPlace' | 'ctMove' | 'ctRemove'>('ctPlace');
  useEffect(() => {
    const b = penView.build;
    b.open = true;
    b.onRow = setRow;
    return () => {
      b.tool = b.selected = null;
      b.open = false;
      delete b.onRow;
    };
  }, []);
  useEffect(() => {
    penView.build.tool = mode === 'ctPlace' ? entry.id : mode === 'ctRemove' ? 'erase' : null;
    penView.build.selected = null;
  }, [mode, entry]);
  useEffect(() => { penView.build.row = row; }, [row]);
  const step = (d: number) => {
    const next = row + d;
    setRow(next);
    penView.build.changeRow?.(next);
  };
  return <div className="pen-build">
    <div className="pb-quick" role="group" aria-label={t('build')}>
      <div className="pb-bar">
        <button type="button" onClick={() => navigate('/apps/catalog')}>{t('catalog')}</button>
        <b>{entryName(entry, t)}</b>
        <button type="button" aria-label={t('close')} title={t('close')} onClick={close}>×</button>
      </div>
      <div className="pb-bar">
        <button type="button" disabled={!row || mode === 'ctRemove'} onClick={() => step(-1)} title={t('bdFarther')} aria-label={t('bdFarther')}>Z−</button>
        <output>{row + 1}/4</output>
        <button type="button" disabled={row === 3 || mode === 'ctRemove'} onClick={() => step(1)} title={t('bdNearer')} aria-label={t('bdNearer')}>Z+</button>
        <button type="button" onClick={() => penView.build.undo?.()} aria-label={t('undo')} title={t('undo')}>↶</button>
      </div>
      <div className="pb-bar">
        {(['ctPlace', 'ctMove', 'ctRemove'] as const).map(m => <button type="button" key={m} aria-pressed={mode === m} className={mode === m ? 'fn-on' : ''} onClick={() => setMode(m)}>{t(m)}</button>)}
      </div>
      <span>{t(mode === 'ctPlace' ? 'ctPlaceHint' : mode === 'ctMove' ? 'ctMoveHint' : 'ctRemoveHint')}</span>
    </div>
  </div>;
}
