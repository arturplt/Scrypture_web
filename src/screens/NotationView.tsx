import type { ReactNode } from 'react';
import { layoutBar, type NotationBar, type Piece } from '../rhythm/notation';
import { parseBar } from '../rhythm/bars';
import type { Groove } from '../rhythm/patterns';

const INK = '#f2d04a';

/**
 * Notation as SVG nodes on a one-line percussion staff at height `y`. `x(step)` is the centre of a step, `cell` the width of a step, `r` the note head size.
 * The same coordinates as the dot lanes, so a playhead drawn over either lines up. Drawn with paths: the pixel font has no music symbols.
 */
export function notationNodes(nb: NotationBar, x: (step: number) => number, cell: number, y: number, r: number, ink = INK): ReactNode[] {
  const out: ReactNode[] = [];
  const stemH = r * 3.4, sw = Math.max(1.2, r * 0.22);
  const cx = (p: Piece) => (p.kind === 'note' ? x(p.step) : x(p.step) + ((p.steps - 1) * cell) / 2);
  const notes = nb.pieces.filter(p => p.kind === 'note');
  // bar lines
  for (let s = nb.barSteps; s < nb.steps; s += nb.barSteps) out.push(<line key={`bl${s}`} x1={x(s) - cell / 2} x2={x(s) - cell / 2} y1={y - stemH - r} y2={y + r * 2} stroke={ink} strokeOpacity={0.6} strokeWidth={sw} />);
  nb.pieces.forEach((p, i) => {
    const px = cx(p), k = `p${i}`;
    if (p.kind === 'rest') {
      const rs = { stroke: ink, strokeWidth: sw * 1.4, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
      if (p.val === 'quarter') out.push(<path key={k} d={`M${px - r * 0.4} ${y - r * 1.6} L${px + r * 0.5} ${y - r * 0.6} L${px - r * 0.4} ${y + r * 0.4} L${px + r * 0.4} ${y + r * 1.4}`} {...rs} />);
      else if (p.val === 'half') out.push(<rect key={k} x={px - r * 0.9} y={y - r * 0.7} width={r * 1.8} height={r * 0.7} fill={ink} />);
      else if (p.val === 'whole') out.push(<rect key={k} x={px - r * 0.9} y={y} width={r * 1.8} height={r * 0.7} fill={ink} />);
      else {
        const n = p.val === 'sixteenth' ? 2 : 1;
        for (let j = 0; j < n; j++) out.push(<circle key={`${k}d${j}`} cx={px - r * 0.4 + j * r * 0.2} cy={y - r * 0.9 + j * r * 1.1} r={r * 0.35} fill={ink} />);
        out.push(<path key={k} d={`M${px + r * 0.5} ${y - r * 1.2} L${px - r * 0.3 - (n - 1) * r * 0.1} ${y + r * (n === 2 ? 1.6 : 1.1)}`} {...rs} />);
      }
      if (p.dots) out.push(<circle key={`${k}dot`} cx={px + r * 1.2} cy={y - r * 0.5} r={r * 0.25} fill={ink} />);
      return;
    }
    const hollow = p.val === 'half' || p.val === 'whole';
    out.push(<ellipse key={k} cx={px} cy={y} rx={r * 0.95} ry={r * 0.7} fill={hollow ? 'none' : ink} stroke={ink} strokeWidth={sw} transform={`rotate(-20 ${px} ${y})`} />);
    if (p.val !== 'whole') out.push(<line key={`${k}s`} x1={px + r * 0.85} x2={px + r * 0.85} y1={y - r * 0.2} y2={y - stemH} stroke={ink} strokeWidth={sw} />);
    if (p.dots) out.push(<circle key={`${k}dot`} cx={px + r * 1.9} cy={y - r * 0.2} r={r * 0.25} fill={ink} />);
    if (p.beam < 0 && (p.val === 'eighth' || p.val === 'sixteenth')) {
      const n = p.val === 'sixteenth' ? 2 : 1, sx = px + r * 0.85;
      for (let j = 0; j < n; j++) out.push(<path key={`${k}f${j}`} d={`M${sx} ${y - stemH + j * r * 0.9} q${r * 1.3} ${r * 0.8} ${r * 0.6} ${r * 2.2}`} stroke={ink} strokeWidth={sw * 1.2} fill="none" strokeLinecap="round" />);
    }
    if (p.tieNext) {
      const next = notes[notes.indexOf(p) + 1];
      if (next) out.push(<path key={`${k}t`} d={`M${px + r * 0.3} ${y + r * 1.1} Q${(px + cx(next)) / 2} ${y + r * 2.7} ${cx(next) - r * 0.3} ${y + r * 1.1}`} stroke={ink} strokeWidth={sw} fill="none" />);
    }
  });
  // beams: one bar across each group's stems, a second between neighbouring sixteenths (a stub for a lone one)
  const groups = new Map<number, Piece[]>();
  for (const p of notes) if (p.beam >= 0) groups.set(p.beam, [...(groups.get(p.beam) ?? []), p]);
  groups.forEach((g, id) => {
    const sx = (p: Piece) => cx(p) + r * 0.85, top = y - stemH, th = r * 0.5;
    out.push(<line key={`b${id}`} x1={sx(g[0]) - sw / 2} x2={sx(g[g.length - 1]) + sw / 2} y1={top + th / 2} y2={top + th / 2} stroke={ink} strokeWidth={th} />);
    g.forEach((p, j) => {
      if (p.val !== 'sixteenth') return;
      const nxt = g[j + 1], prv = g[j - 1], y2 = top + th * 2;
      if (nxt && nxt.val === 'sixteenth') out.push(<line key={`b2${id}-${j}`} x1={sx(p)} x2={sx(nxt)} y1={y2} y2={y2} stroke={ink} strokeWidth={th} />);
      else if (!(prv && prv.val === 'sixteenth')) out.push(<line key={`b2${id}-${j}`} x1={sx(p)} x2={sx(p) + (j < g.length - 1 ? r * 1.2 : -r * 1.2)} y1={y2} y2={y2} stroke={ink} strokeWidth={th} />);
    });
  });
  if (nb.triplets) {
    for (let s = 0; s < nb.steps; s += nb.group) out.push(<text key={`tr${s}`} x={x(s) + ((nb.group - 1) * cell) / 2} y={y - stemH - r * 0.6} textAnchor="middle" fontSize={r * 1.4} fill={ink} fillOpacity={0.8}>3</text>);
  }
  return out;
}

/** A bar written out, with its time signature and a row of dots (where the taps go) under it. `null` when this meter is not drawn: then only the dots show. */
export function StaticBar({ bar, groove, className }: { bar: string; groove: Groove; className?: string }) {
  const nb = layoutBar(bar, groove), { onsets } = parseBar(bar);
  const cell = Math.max(14, Math.min(26, 640 / groove.steps)), left = 36, W = left + groove.steps * cell + 8, H = 120, y = 62, r = 7;
  const x = (s: number) => left + (s + 0.5) * cell;
  const [num, den] = groove.sig.split(',')[0].split('/');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className ?? 'rh-static'} role="img" aria-label={groove.sig}>
      {nb && <><line x1={left - 6} x2={W - 4} y1={y} y2={y} stroke="#fff4" /><line x1={left - 6} x2={left - 6} y1={y - 26} y2={y + 16} stroke="#f2d04a" strokeOpacity={0.6} /></>}
      {nb && den && <><text x={14} y={y - 3} textAnchor="middle" fontSize="14" fill="#f2d04a">{num}</text><text x={14} y={y + 15} textAnchor="middle" fontSize="14" fill="#f2d04a">{den}</text></>}
      {nb ? notationNodes(nb, x, cell, y, r) : <text x={W / 2} y={y} textAnchor="middle" fontSize="12" fill="#fff8">· · ·</text>}
      <line x1={left - 6} x2={W - 4} y1={102} y2={102} stroke="#fff3" />
      {Array.from({ length: groove.steps }, (_, s) => <line key={`g${s}`} x1={x(s)} x2={x(s)} y1={s % groove.ppulse === 0 ? 94 : 98} y2={110} stroke="#fff2" />)}
      {onsets.map(s => <circle key={`o${s}`} cx={x(s)} cy={102} r={5} fill="#f2d04a" />)}
    </svg>
  );
}
