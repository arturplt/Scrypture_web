import { useEffect, useMemo, useRef, useState } from 'react';
import { openReviews, readReviews, saveReview, type RecordValue } from '../data/spriteReview';
import { firstPending, pending, restoreQueue, reviewCounts, reviewCsv, statuses, verdicts, type Review, type Reviews, type Status } from '../domain/spriteReview';
import type { Indexed, Library } from '../domain/spriteLibrary';
import { useT } from '../i18n/useT';
import { CatalogDialog } from './CatalogAtlas';
import { PenUsage, sectionKey } from './LibraryFilters';

export const reviewKeys = { pending: 'crPending', keep: 'crKeep', fix: 'crFix', remove: 'crRemove' } as const;
interface Session { queue: Indexed[]; start: number }

export function useSpriteReview(rows: Indexed[], filtered: Indexed[]) {
  const db = useRef<IDBDatabase>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [marks, setMarks] = useState<Reviews>(new Map());
  const [status, setStatus] = useState<Status | ''>('');
  const [session, setSession] = useState<Session | null>(null);
  const [bookmark, setBookmark] = useState({ ids: [] as string[], cursor: '' });
  useEffect(() => {
    let active = true;
    openReviews().then(async connection => {
      if (!active) { connection.close(); return; }
      db.current = connection;
      const saved = await readReviews(connection);
      if (active) {
        setMarks(saved.marks);
        setBookmark({ ids: saved.ids, cursor: saved.cursor });
      }
    }).catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setReady(true); });
    return () => { active = false; db.current?.close(); db.current = undefined; };
  }, []);
  const list = useMemo(() => status ? filtered.filter(({ e }) => (marks.get(e.id) ?? pending).status === status) : filtered, [filtered, marks, status]);
  const counts = useMemo(() => reviewCounts(filtered, marks), [filtered, marks]);
  const saved = useMemo(() => bookmark.cursor ? restoreQueue(rows, bookmark.ids, bookmark.cursor) : null, [rows, bookmark]);
  const write = (...records: RecordValue[]) =>
    saveReview(db.current, () => setFailed(true), ...records);
  function begin(id?: string) {
    if (!ready || !list.length) return;
    const start = Math.max(0, id ? list.findIndex(r => r.e.id === id) : firstPending(list, marks));
    const ids = list.map(r => r.e.id), cursor = ids[start];
    write({ id: '@queue', ids }, { id: '@cursor', cursor });
    setBookmark({ ids, cursor });
    setSession({ queue: list, start });
  }
  function close(updated: Reviews, cursor: string) {
    setMarks(updated);
    setBookmark(b => ({ ...b, cursor }));
    setSession(null);
  }
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([reviewCsv(list, marks)], { type: 'text/csv;charset=utf-8' }));
    link.download = 'Scrypture-Sprite-Review.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return { ready, failed, list, marks, counts, status, setStatus, session, begin, close, download,
    resume: saved?.queue.length ? () => setSession(saved) : undefined,
    navigate: (cursor: string) => write({ id: '@cursor', cursor }),
    save: (id: string, mark: Review) => write({ id, mark }) };
}

type ReviewState = ReturnType<typeof useSpriteReview>;

export function ReviewBar({ review: r }: { review: ReviewState }) {
  const t = useT();
  const done = r.counts.keep + r.counts.fix + r.counts.remove;
  return <div className="cr-bar">
    <div className="row wrap bd-tools">
      <button type="button" className="ct-mini cr-start" disabled={!r.ready || !r.list.length} onClick={() => r.begin()}>{t('crStart')} · {r.list.length}</button>
      {r.resume && <button type="button" className="ct-mini" onClick={r.resume}>{t('crResume')}</button>}
      <button type="button" className="ct-mini" disabled={!r.ready || !r.list.length} onClick={r.download}>{t('crCsv')}</button>
      <span className="small">{t('crCount', { n: done, all: done + r.counts.pending })}</span>
    </div>
    <div className="row wrap bd-tools">
      <button type="button" className="ct-mini" aria-pressed={!r.status} onClick={() => r.setStatus('')}>{t('bdAll')}</button>
      {statuses.map(s => <button key={s} type="button" className={'ct-mini cr-' + s} aria-pressed={r.status === s}
        onClick={() => r.setStatus(s)}>{t(reviewKeys[s])} · {r.counts[s]}</button>)}
    </div>
    {r.failed && <span role="alert" className="small bd-note">{t('crFailed')}</span>}
  </div>;
}

function Artwork({ row, catalog, normal, zoom, background, loaded }: {
  row: Indexed; catalog: Library; normal: boolean; zoom: number; background: string; loaded: (id: string) => void;
}) {
  const t = useT();
  const { e } = row;
  const [x, y, w, h] = e.rect;
  const src = (normal && catalog.normals[e.shelf][e.page]) || catalog.pages[e.shelf][e.page];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'ready' | 'loading' | 'failed'>('loading');
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const el = canvas.current!, stage = el.parentElement!;
    const resize = () => {
      const scale = Math.min(stage.clientWidth / w, stage.clientHeight / h);
      setFit(scale < 1 ? scale : Math.min(16, Math.floor(scale)));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [w, h]);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const g = canvas.current?.getContext('2d');
      if (!g) { setState('failed'); return; }
      g.imageSmoothingEnabled = false;
      g.drawImage(img, x, y, w, h, 0, 0, w, h);
      setState('ready');
      loaded(e.id);
    };
    img.onerror = () => setState('failed');
    img.src = src;
    return () => { img.onload = img.onerror = null; };
  }, [src, x, y, w, h, e.id, loaded]);
  return <div className={'cr-stage cr-bg-' + background}>
    {state !== 'ready' && <span className="small" role="status">{t(state === 'loading' ? 'loading' : 'crImageFailed')}</span>}
    <canvas ref={canvas} className="pixel" width={w} height={h} role="img" aria-label={row.name}
      style={{ display: state === 'ready' ? 'block' : 'none', width: w * (zoom || fit), height: h * (zoom || fit) }} />
  </div>;
}

export function SpriteReview({ review: r, session, catalog }: { review: ReviewState; session: Session; catalog: Library }) {
  const t = useT();
  const { queue } = session;
  const [index, setIndex] = useState(session.start);
  const [marks] = useState(() => new Map(r.marks));
  const [left, setLeft] = useState(() => reviewCounts(queue, marks).pending);
  const [zoom, setZoom] = useState(0);
  const [bg, setBg] = useState('grid');
  const [normal, setNormal] = useState(false);
  const [loaded, setLoaded] = useState('');
  const finished = index >= queue.length;
  const row = queue[Math.min(index, queue.length - 1)];
  const { e } = row;
  const [current, setCurrent] = useState(marks.get(e.id) ?? pending);
  const map = normal && !!catalog.normals[e.shelf][e.page];
  const nextPending = () => queue[firstPending(queue, marks)]?.e.id ?? '';
  const close = () => r.close(marks, finished ? nextPending() : e.id);
  function move(to: number) {
    if (to < 0 || to > queue.length) return;
    setLoaded('');
    setIndex(to);
    if (to < queue.length) {
      const id = queue[to].e.id;
      setCurrent(marks.get(id) ?? pending);
      r.navigate(id);
    } else r.navigate(nextPending());
  }
  function update(mark: Review) {
    marks.set(e.id, mark);
    setCurrent(mark);
    r.save(e.id, mark);
  }
  function decide(status: Status) {
    if (status !== 'pending' && loaded !== e.id) return;
    setLeft(n => n + Number(status === 'pending') - Number(current.status === 'pending'));
    update({ ...current, status });
    if (status !== 'pending') move(index + 1);
  }
  return <CatalogDialog label={t('crStart')} close={close}>
    <section className="cr-panel" onKeyDown={ev => {
      if (ev.target instanceof HTMLTextAreaElement || ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat) return;
      if (ev.key === 'ArrowLeft') move(index - 1);
      else if (!finished && ev.key === 'ArrowRight') move(index + 1);
      else if (!finished && ['1','2','3'].includes(ev.key)) decide(verdicts[Number(ev.key) - 1]);
      else return;
      ev.preventDefault();
    }}>
      <div className="row between bd-tools">
        <span className="small">{t('crCount', { n: queue.length - left, all: queue.length })}</span>
        <button type="button" className="ct-mini" onClick={close}>{t('close')}</button>
      </div>
      <progress max={queue.length} value={queue.length - left} aria-label={t('crStart')} />
      {r.failed && <span role="alert" className="small bd-note">{t('crFailed')}</span>}
      {finished ? <>
        <b>{t('crEnd')} · {t('crPending')} {left}</b>
        <div className="row wrap bd-tools">
          <button type="button" className="ct-mini" onClick={() => move(index - 1)}>{t('previous')}</button>
          {left > 0 && <button type="button" className="ct-mini" onClick={() => move(firstPending(queue, marks))}>{t('crPending')}</button>}
        </div>
      </> : <>
        <div aria-live="polite">
          <b>{index + 1}/{queue.length} · {row.name}</b>
          <div className="small">{t(sectionKey(row.section))} · {row.kind} · {e.rect[2]}×{e.rect[3]} px · {t(reviewKeys[current.status])}</div>
        </div>
        <Artwork key={e.id + '/' + map} row={row} catalog={catalog} normal={map} zoom={zoom} background={bg} loaded={setLoaded} />
        <div className="row wrap bd-tools cr-tools">
          {[0, 1, 2, 4, 8, 16].map(z => <button key={z} type="button" className="ct-mini" aria-pressed={zoom === z} onClick={() => setZoom(z)}>{z ? z + '×' : t('crFit')}</button>)}
          {(['grid','light','dark'] as const).map((v, i) => <button type="button" key={v} className={'ct-mini cr-swatch cr-bg-' + v}
            aria-label={t((['crGrid','crLight','crDark'] as const)[i])} aria-pressed={bg === v} onClick={() => setBg(v)} />)}
          {catalog.normals[e.shelf][e.page] && <button type="button" className="ct-mini" aria-pressed={map} onClick={() => { setLoaded(''); setNormal(!map); }}>{t('ctNormal')}</button>}
        </div>
        <span className="small ct-dim">{row.source} · {e.id}</span>
        <PenUsage usage={row.usage} />
        <textarea rows={2} maxLength={2000} aria-label={t('notes')} placeholder={t('notes')} value={current.note}
          onChange={ev => update({ ...current, note: ev.target.value })} />
        <div className="cr-choices">
          {verdicts.map((s, i) => <button type="button" key={s} className={'ct-mini cr-' + s} aria-disabled={loaded !== e.id} aria-pressed={current.status === s}
            onClick={() => decide(s)}>{i + 1} · {t(reviewKeys[s])}</button>)}
        </div>
        <div className="row between bd-tools">
          <button type="button" className="ct-mini" disabled={!index} onClick={() => move(index - 1)}>{t('previous')}</button>
          <button type="button" className="ct-mini" disabled={current.status === 'pending'} onClick={() => decide('pending')}>{t('crUndo')}</button>
          <button type="button" className="ct-mini" onClick={() => move(index + 1)}>{t('next')}</button>
        </div>
        <span className="small ct-dim">{t('crHint')}</span>
      </>}
    </section>
  </CatalogDialog>;
}
