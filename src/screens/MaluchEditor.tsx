import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { actions, useAppState, store } from '../data/hooks';
import { MALUCH_MAX_CUSTOM, MALUCH_NAME, type MaluchCustom } from '../domain';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { isCoarse } from '../ui/usePhone';
import { draw, loadArt, type Art } from '../maluch/draw';
import { addTrack, drag, emptyDraft, EXAMPLES, exampleMap, fits, gripAt, makeLevel, problems, readDraft, stamp, tap, STAMPS, type Example, type Stamp, type Draft, type Grip, type Tool } from '../maluch/editor';
import { millis, newGame, tick, type Game } from '../maluch/game';
import type { Point } from '../maluch/levels';
import { specOf } from '../maluch/spec';
import { PX } from '../maluch/tuning';
import { GAPS, TRACK, TRACK_IDS, type GapId, type PieceId } from '../maluch/trackParts';
import { DriveScreen, useDrive, type Drive } from './MaluchDrive';
import { seconds } from './MaluchPlay';
import './maluchrite.css';

const STORE = 'maluchDraft', STORE_OF = 'maluchDraftOf';
/** What is on the board: the map, and which saved level it is, if any. */
interface Work { draft: Draft; id: string | null }
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
const load = (): Work => { try { return { draft: readDraft(localStorage.getItem(STORE)), id: localStorage.getItem(STORE_OF) }; } catch { return { draft: emptyDraft(), id: null }; } };
const keep = ({ draft, id }: Work) => { try { localStorage.setItem(STORE, JSON.stringify(draft)); if (id) localStorage.setItem(STORE_OF, id); else localStorage.removeItem(STORE_OF); } catch { /* no storage */ } };
/** Would opening a saved level in the editor throw away work that is nowhere else? */
export function unsavedWork(custom: readonly MaluchCustom[]): boolean {
  const { draft, id } = load(), saved = custom.find(c => c.id === id);
  return !same(draft, saved ? saved.map : emptyDraft());
}
/** Put a saved level on the board. */
export const openInEditor = (c: MaluchCustom) => keep({ draft: c.map, id: c.id });
const TOOLS = { ground: 'mlGround', platform: 'mlPlatform', cone: 'mlCone', spike: 'mlSpike', target: 'mlTarget', start: 'mlStart', erase: 'mlErase' } as const;
const PIECES = { hill: 'mlHillPiece', ramp: 'mlRampPiece', pit: 'mlPit', bumps: 'mlBumps', wall: 'mlWall', meadow: 'mlT_meadow', gentle: 'mlT_gentle', steepSlope: 'mlT_steepSlope', knoll: 'mlT_knoll', rolling: 'mlT_rolling', valley: 'mlT_valley', terraces: 'mlT_terraces', crest: 'mlT_crest', rough: 'mlT_rough', lopsided: 'mlT_lopsided', stairs: 'mlT_stairs', bowl: 'mlT_bowl' } as const;
const ZOOMS = [0.25, 0.4, 0.6, 1];
/** How far right of the start the view opens: less on a phone, so the car is on screen. */
const ahead = () => (window.innerWidth < 600 ? 3 : 6);
interface View { x: number; y: number; zoom: number }
interface History { past: Work[]; future: Work[] }

/** Draw a map: tap to place, drag to move things, drag the sky to look around. */
export function MaluchEditor({ onMenu }: { onMenu: () => void }) {
  const [work, setWork] = useState(load);
  const draft = work.draft;
  const [testing, setTesting] = useState(false);
  const view = useRef<View>({ x: draft.start[0] + ahead(), y: draft.start[1], zoom: 0.6 });
  const history = useRef<History>({ past: [], future: [] });
  useEffect(() => keep(work), [work]);
  if (testing) return <TestDrive draft={draft} onBack={() => setTesting(false)} />;
  return <Board work={work} setWork={setWork} view={view.current} history={history.current} onMenu={onMenu} onTest={() => setTesting(true)} />;
}

function Board({ work, setWork, view, history, onMenu, onTest }: { work: Work; setWork: (w: Work) => void; view: View; history: History; onMenu: () => void; onTest: () => void }) {
  const { t } = useI18n();
  const draft = work.draft, setDraft = (d: Draft) => setWork({ ...now.current, draft: d });
  const custom = useAppState(s => s.maluch.custom), build = useAppState(s => s.maluch.build), car = useAppState(s => s.maluch.car);   // (each car has its own wheelbase)
  const saved = custom.find(c => c.id === work.id);
  const [stamps, setStamps] = useState(false);
  const [track, setTrack] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('ground');
  const [, setLooked] = useState(0);
  const look = () => setLooked(n => n + 1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = useRef<Art | null>(null);
  const [lite] = useState(isCoarse);
  const now = useRef(work); now.current = work;
  const press = useRef<{ id: number; x: number; y: number; moved: boolean; grip: Grip | null; from: Point; before: Draft } | null>(null);

  const origin = (c: HTMLCanvasElement) => ({ x: Math.round(c.width / 2 - view.x * PX), y: Math.round(c.height * 0.58 - view.y * PX) });
  const paint = () => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx || !art.current) return;
    const r = c.parentElement!.getBoundingClientRect();
    const w = Math.ceil(r.width / view.zoom), h = Math.ceil(r.height / view.zoom);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const d = now.current.draft;
    draw(ctx, newGame(makeLevel(d), specOf(build, car)), view, art.current, undefined, lite ? 'lite-editor' : 'editor');
    const o = origin(c), dot = (p: Point, color: string, size: number) => { const s = Math.round(size / view.zoom); ctx.fillStyle = color; ctx.fillRect(o.x + p[0] * PX - s / 2, o.y + p[1] * PX - s / 2, s, s); };
    ctx.fillStyle = '#00000022';   // a line every metre
    for (let x = ((o.x % PX) + PX) % PX; x < w; x += PX) ctx.fillRect(x, 0, 1 / view.zoom, h);
    for (let y = ((o.y % PX) + PX) % PX; y < h; y += PX) ctx.fillRect(0, y, w, 1 / view.zoom);
    for (const p of d.ground) { dot(p, '#000', 12); dot(p, '#fff', 8); }
    for (const poly of d.platforms) for (const p of poly) { dot(p, '#000', 12); dot(p, '#ffc531', 8); }
  };
  useEffect(paint);
  useEffect(() => {
    const loaded = loadArt(look, store.getState().maluch.wheel, false, car, lite);
    art.current = loaded;
    const ro = new ResizeObserver(look);
    ro.observe(canvas.current!.parentElement!);
    return () => { ro.disconnect(); loaded.atlas?.listeners.delete(look); };
  }, [lite, car]);

  const remember = (before: Work) => { history.past.push(before); history.past.splice(0, history.past.length - 100); history.future = []; };
  const commit = (next: Draft, before = now.current.draft) => {
    if (next === before) return;
    remember({ ...now.current, draft: before });
    setDraft(next);
  };
  const clear = () => { remember(now.current); setWork({ draft: emptyDraft(), id: null }); view.x = ahead(); view.y = -0.75; };
  const undo = () => { const w = history.past.pop(); if (w) { history.future.push(now.current); setWork(w); } };
  const redo = () => { const w = history.future.pop(); if (w) { history.past.push(now.current); setWork(w); } };
  /** Add a piece and bring it into view. */
  const addPiece = (kind: Stamp) => {
    const next = stamp(now.current.draft, kind);
    if (next === now.current.draft) return;
    commit(next);
    const from = next.ground[next.ground.length - 1 - STAMPS[kind].ground.length];
    view.x = from[0] + ahead(); view.y = from[1];
  };
  /** Lay a wooden piece after the road's end and bring it into view. */
  const addWood = (id: PieceId, flip: boolean) => {
    const before = now.current.draft, next = addTrack(before, id, flip);
    if (next === before) return;
    commit(next);
    const end = next.ground[next.ground.length - 1];
    view.x = end[0] + ahead() - 3; view.y = end[1];
  };
  const loadExample = (name: Example) => { remember(now.current); setWork({ draft: exampleMap(name), id: null }); view.x = ahead(); view.y = -0.75; };
  const full = !saved && custom.length >= MALUCH_MAX_CUSTOM;
  const keepLevel = () => {
    const id = saved?.id ?? crypto.randomUUID();
    if (actions.maluchSaveLevel(id, naming ?? '', draft)) { setWork({ draft, id }); setNaming(null); }
  };
  /** the first "My level N" not yet taken */
  const freeName = () => { let n = 1; while (custom.some(c => c.name === t('mlMyName', { n }))) n++; return t('mlMyName', { n }); };
  const zoom = (step: number) => { view.zoom = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(view.zoom) + step))]; look(); };

  /** The place on the map under a pointer. */
  const place = (e: { clientX: number; clientY: number }): Point => {
    const c = canvas.current!, r = c.getBoundingClientRect(), o = origin(c);
    return [((e.clientX - r.left) * c.width / r.width - o.x) / PX, ((e.clientY - r.top) * c.height / r.height - o.y) / PX];
  };
  const reach = () => 18 / view.zoom / PX;   // a fingertip, in metres
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (press.current || e.button === 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const from = place(e);
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, grip: tool === 'erase' || e.button === 1 ? null : gripAt(draft, from, reach()), from, before: draft };
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId || (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8)) return;
    p.moved = true;
    if (p.grip) { setDraft(drag(p.before, p.grip, p.from, place(e))); return; }
    view.x -= (e.clientX - p.x) / view.zoom / PX; view.y -= (e.clientY - p.y) / view.zoom / PX;
    p.x = e.clientX; p.y = e.clientY;
    look();
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (!p.moved) commit(tap(draft, tool, p.from, reach()));
    else if (p.grip) commit(now.current.draft, p.before);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (naming === null && (e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { if (k === 'y' || e.shiftKey) redo(); else undo(); }
      else if (e.ctrlKey || e.metaKey || e.altKey || naming !== null) return;
      else if (k.startsWith('arrow')) { const s = 2 / view.zoom; view.x += k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0; view.y += k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0; look(); }
      else if (k === 'escape') onMenu();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const bad = problems(draft);
  const button = (label: string, onClick: () => void, disabled = false, name?: string) => <PixelButton scale={1} size="compact" disabled={disabled} onClick={onClick} aria-label={name}>{label}</PixelButton>;
  return (
    <div className="screen ml ml-edit">
      <div className="ml-top">
        <PixelButton scale={1} size="compact" variant="red" onClick={onMenu}>{t('back')}</PixelButton>
        {button('↶', undo, !history.past.length, t('mlUndo'))}
        {button('↷', redo, !history.future.length, t('mlRedo'))}
        {button('−', () => zoom(-1), view.zoom === ZOOMS[0], t('mlZoomOut'))}
        {button('+', () => zoom(1), view.zoom === ZOOMS[ZOOMS.length - 1], t('mlZoomIn'))}
        {button(t('mlNewMap'), clear)}
        {button(t('save'), () => setNaming(saved?.name ?? freeName()), bad.length > 0)}
        {button(t('mlTest'), onTest, bad.length > 0)}
      </div>
      <div className="ml-area">
        <canvas ref={canvas} role="application" aria-label={t('mlEditor')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onWheel={e => zoom(e.deltaY > 0 ? -1 : 1)} onContextMenu={e => e.preventDefault()} />
      </div>
      <div className="ml-bottom">
        {bad.length > 0 && <p className="ml-warn small" role="status">{t(bad[0] === 'cones' ? 'mlNeedCone' : 'mlBuried')}</p>}
        {track && <div className="ml-tools ml-track" role="group" aria-label={t('mlTrack')}>
          {(Object.keys(EXAMPLES) as Example[]).map(k => <PixelButton key={k} scale={1} size="compact" variant="red" onClick={() => loadExample(k)}>{t(k === 'rolling' ? 'mlExRolling' : k === 'summit' ? 'mlExSummit' : 'mlExStunts')}</PixelButton>)}
          {[false, true].flatMap(flip => TRACK_IDS.filter(id => !flip || (TRACK[id].rung > 0 && id !== 'curve_crest' && id !== 'curve_dip')).map(id =>
            <PixelButton key={id + flip} scale={1} size="compact" disabled={!fits(draft, id, flip)} aria-label={id + (flip ? ' down' : '')} onClick={() => addWood(id, flip)}>
              <img src={`${import.meta.env.BASE_URL}assets/maluch/track/${id}.png`} alt="" style={{ height: Math.min(26, TRACK[id].h), maxWidth: 52, objectFit: 'contain', imageRendering: 'pixelated', transform: flip ? 'scaleX(-1)' : undefined }} />
            </PixelButton>))}
          {(Object.keys(GAPS) as GapId[]).map(id => <PixelButton key={id} scale={1} size="compact" variant="red" disabled={!fits(draft, id, false)} onClick={() => addWood(id, false)}>{`${t('mlGap')} ${GAPS[id]}`}</PixelButton>)}
          <PixelButton scale={1} size="compact" variant="red" disabled={!fits(draft, 'loop', false)} onClick={() => addWood('loop', false)}>{t('mlLoop')}</PixelButton>
        </div>}
        {stamps && <div className="ml-tools" role="group" aria-label={t('mlStamps')}>
          {(Object.keys(STAMPS) as Stamp[]).map(k => <PixelButton key={k} scale={1} size="compact" variant="red" onClick={() => addPiece(k)}>{t(PIECES[k])}</PixelButton>)}
        </div>}
        <div className="ml-tools">
          <PixelButton scale={1} size="compact" aria-expanded={track} className={track ? '' : 'ml-off'} onClick={() => setTrack(!track)}>{t('mlTrack')}</PixelButton>
          <PixelButton scale={1} size="compact" aria-expanded={stamps} className={stamps ? '' : 'ml-off'} onClick={() => setStamps(!stamps)}>{t('mlStamps')}</PixelButton>
          {(Object.keys(TOOLS) as Tool[]).map(k => <PixelButton key={k} scale={1} size="compact" aria-pressed={tool === k} className={tool === k ? '' : 'ml-off'} onClick={() => setTool(k)}>{t(TOOLS[k])}</PixelButton>)}
        </div>
      </div>
      <Modal open={naming !== null} onClose={() => setNaming(null)} title={t('save')}>
        <form className="col-actions" onSubmit={e => { e.preventDefault(); keepLevel(); }}>
          {full ? <p>{t('mlFull', { n: MALUCH_MAX_CUSTOM })}</p> : <input className="input" autoFocus aria-label={t('mlName')} maxLength={MALUCH_NAME} value={naming ?? ''} onChange={e => setNaming(e.target.value)} />}
          {saved?.ms !== undefined && !same(saved.map, draft) && <p className="small">{t('mlTimeLost')}</p>}
          <PixelButton scale={1} type="submit" disabled={full || !naming?.trim()}>{t('save')}</PixelButton>
        </form>
      </Modal>
    </div>
  );
}

/** Drive the drawn map with the car as it is in the garage. Nothing is recorded or paid. */
function TestDrive({ draft, onBack }: { draft: Draft; onBack: () => void }) {
  const { t } = useI18n();
  const build = useAppState(s => s.maluch.build), car = useAppState(s => s.maluch.car);
  const game = useRef<Game>(null as unknown as Game);
  const begin = () => { game.current = newGame(makeLevel(draft), specOf(build, car)); };
  if (!game.current) begin();
  const [status, setStatus] = useState(game.current.status);
  const drive: Drive = {
    scene: () => game.current,
    step: c => tick(game.current, c),
    frame: () => { game.current.events.length = 0; game.current.tricks.length = 0; setStatus(game.current.status); },
    restart: () => { begin(); setStatus('riding'); },
    enter: () => controls.restart(),
    onMenu: onBack,
    over: status === 'won',
  };
  const controls = useDrive(drive);
  return (
    <DriveScreen drive={{ ...drive, ...controls }} message={status === 'crashed' ? t('mlCrashed') : undefined} hud={<span>{t('mlTest')}</span>}>
      <Modal open={status === 'won'} onClose={() => {}} title={t('mlDone')}>
        <div className="rock-over">
          <div className="rock-score">{seconds(millis(game.current))}</div>
          <div className="col-actions">
            <PixelButton scale={1} onClick={controls.restart}>{t('playAgain')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={onBack}>{t('back')}</PixelButton>
          </div>
        </div>
      </Modal>
    </DriveScreen>
  );
}
