import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { brickSprite } from '../breakrite/draw';
import { commit, exportLevel, floodCells, history, importLevel, paint, rectCells, redo, toGrid, trimRows, undo, type Cell, type History } from '../breakrite/editor';
import { BRICKS, validateRows } from '../breakrite/levels';
import { COLS, MAX_ROWS, type Level } from '../breakrite/types';

export interface Draft { id: string; name: string; rows: string[] }
const newDraft = (): Draft => ({ id: `c-${Date.now().toString(36)}`, name: '', rows: toGrid([]) });
const layoutOf = (d: Draft): Level => ({ name: d.name, rows: trimRows(d.rows), speed: 310, dropChance: 0.16 });

const pictures = new Map<string, string>();
const picture = (ch: string) => {
  let url = pictures.get(ch);
  if (!url) { url = `url(${brickSprite(BRICKS[ch].kind, 0).toDataURL()})`; pictures.set(ch, url); }
  return url;
};

type Tool = 'paint' | 'rect' | 'fill';

export function Editor({ initial, onBack, onPlay }: { initial?: Draft; onBack: () => void; onPlay: (draft: Draft, layout: Level) => void }) {
  const { t } = useI18n();
  const shelf = useAppState(s => s.breakrite.custom);
  const [draft, setDraft] = useState<Draft | null>(initial ?? null);
  const [h, setH] = useState<History>(() => history(initial?.rows ?? toGrid([])));
  const [brick, setBrick] = useState('1');
  const [tool, setTool] = useState<Tool>('paint');
  const [mirror, setMirror] = useState(true);
  const [preview, setPreview] = useState<string[] | null>(null);
  const [note, setNote] = useState('');
  const [json, setJson] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const stroke = useRef<{ from: Cell; rows: string[] } | null>(null);

  const open = (d: Draft) => { setDraft(d); setH(history(d.rows)); setNote(''); };
  useEffect(() => { setNote(''); }, [h]);

  if (!draft) return (
    <div className="screen">
      <div className="row between"><PixelButton scale={1} variant="red" onClick={onBack}>{t('back')}</PixelButton></div>
      <h1 className="title">{t('brEditor')}</h1>
      <PixelButton scale={1} onClick={() => open(newDraft())}>{t('brNewLevel')}</PixelButton>
      {!shelf.length && <p className="muted small">{t('brNoLevels')}</p>}
      {shelf.map((c, i) => {
        const d = { id: c.id, name: c.name, rows: toGrid(c.rows) };
        return (
          <div key={c.id} className="br-shelf">
            <span className="small">{c.name || `#${i + 1}`}</span>
            <PixelButton scale={1} size="compact" onClick={() => onPlay(d, layoutOf(d))} disabled={!!validateRows(c.rows)}>{t('brPlayIt')}</PixelButton>
            <PixelButton scale={1} size="compact" onClick={() => open(d)}>{t('brEdit')}</PixelButton>
            <PixelButton scale={1} size="compact" variant="red" onClick={() => setDoomed(c.id)}>{t('brDelete')}</PixelButton>
          </div>
        );
      })}
      <Modal open={!!doomed} onClose={() => setDoomed(null)} title={t('brSure')}>
        <div className="col-actions">
          <PixelButton scale={1} variant="red" onClick={() => { actions.removeBreakriteLevel(doomed!); setDoomed(null); }}>{t('brDelete')}</PixelButton>
          <PixelButton scale={1} onClick={() => setDoomed(null)}>{t('back')}</PixelButton>
        </div>
      </Modal>
    </div>
  );

  const shown = preview ?? h.now;
  const current: Draft = { ...draft, rows: h.now };
  const problem = validateRows(trimRows(h.now));
  const cellAt = (e: PointerEvent): Cell => {
    const r = grid.current!.getBoundingClientRect();
    return { col: Math.max(0, Math.min(COLS - 1, Math.floor((e.clientX - r.left) / r.width * COLS))), row: Math.max(0, Math.min(MAX_ROWS - 1, Math.floor((e.clientY - r.top) / r.height * MAX_ROWS))) };
  };
  const apply = (at: Cell) => {
    const s = stroke.current!;
    if (tool === 'paint') s.rows = paint(s.rows, [at], brick, mirror);
    const next = tool === 'rect' ? paint(s.rows, rectCells(s.from, at), brick, mirror) : tool === 'fill' ? paint(s.rows, floodCells(s.rows, s.from), brick, mirror) : s.rows;
    setPreview(next);
    return next;
  };
  const down = (e: PointerEvent) => { if (e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); const at = cellAt(e); stroke.current = { from: at, rows: h.now }; apply(at); };
  const move = (e: PointerEvent) => { if (stroke.current) apply(cellAt(e)); };
  const up = (e: PointerEvent) => {
    if (!stroke.current) return;
    const next = apply(cellAt(e));
    stroke.current = null; setPreview(null); setH(commit(h, next));
  };
  const store = () => setNote(actions.saveBreakriteLevel({ id: draft.id, name: draft.name, rows: trimRows(h.now) }) ? t('brSaved') : t('brShelfFull'));
  const read = () => {
    const got = importLevel(json ?? '');
    if ('problem' in got) { setNote(got.problem === 'json' ? t('brBadJson') : t(`brProblem_${got.problem}`)); return; }
    setDraft({ ...draft, name: got.name || draft.name }); setH(commit(h, toGrid(got.rows))); setJson(null);
  };

  return (
    <div className="screen br-editor">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => setDraft(null)}>{t('back')}</PixelButton>
        <PixelButton scale={1} onClick={store} disabled={!!problem}>{t('brSave')}</PixelButton>
        <PixelButton scale={1} onClick={() => onPlay(current, layoutOf(current))} disabled={!!problem}>{t('brTest')}</PixelButton>
      </div>
      <input className="br-name" value={draft.name} maxLength={24} placeholder={t('brName')} aria-label={t('brName')} onChange={e => setDraft({ ...draft, name: e.target.value })} />
      <div className="br-palette">
        {[...Object.keys(BRICKS), '0'].map(ch => (
          <button key={ch} type="button" aria-pressed={brick === ch} aria-label={ch === '0' ? t('brErase') : t(`brBrick_${BRICKS[ch].kind}`)} title={ch === '0' ? t('brErase') : t(`brBrick_${BRICKS[ch].kind}`)}
            style={ch === '0' ? undefined : { backgroundImage: picture(ch) }} onClick={() => setBrick(ch)}>{ch === '0' ? 'X' : ''}</button>
        ))}
      </div>
      <p className="muted small br-help">{brick === '0' ? t('brErase') : t(`brBrick_${BRICKS[brick].kind}`)}</p>
      <div className="br-modes">
        {(['paint', 'rect', 'fill'] as const).map(k => <PixelButton key={k} scale={1} size="compact" aria-pressed={tool === k} className={tool === k ? '' : 'br-off'} onClick={() => setTool(k)}>{t(`brTool_${k}`)}</PixelButton>)}
        <PixelButton scale={1} size="compact" aria-pressed={mirror} className={mirror ? '' : 'br-off'} onClick={() => setMirror(m => !m)}>{t('brMirror')}</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => setH(undo)} disabled={!h.past.length}>{t('brUndo')}</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => setH(redo)} disabled={!h.next.length}>{t('brRedo')}</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => setH(commit(h, toGrid([])))}>{t('brClearAll')}</PixelButton>
      </div>
      <div className="br-grid" ref={grid} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { stroke.current = null; setPreview(null); }}>
        {shown.flatMap((line, row) => [...line].map((ch, col) => <i key={`${row}-${col}`} style={ch === '0' ? undefined : { backgroundImage: picture(ch) }} />))}
      </div>
      <p className="small br-help" role="status">{note || (problem ? t(`brProblem_${problem}`) : '')}</p>
      <div className="br-modes">
        <PixelButton scale={1} size="compact" onClick={() => setJson(exportLevel(draft.name, h.now))}>{t('brExport')}</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => setJson('')}>{t('brImport')}</PixelButton>
      </div>
      <Modal open={json !== null} onClose={() => setJson(null)} title={t('brJson')}>
        <textarea className="br-json" value={json ?? ''} onChange={e => setJson(e.target.value)} aria-label={t('brJson')} rows={10} spellCheck={false} />
        <p className="small" role="status">{note}</p>
        <div className="col-actions">
          <PixelButton scale={1} onClick={read}>{t('brImport')}</PixelButton>
          <PixelButton scale={1} variant="red" onClick={() => setJson(null)}>{t('back')}</PixelButton>
        </div>
      </Modal>
    </div>
  );
}
