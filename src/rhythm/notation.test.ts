import { describe, expect, it } from 'vitest';
import { layoutBar, coveredSteps } from './notation';
import { GROOVES, grooveById } from './patterns';

const rock = grooveById('rock');
const kinds = (bar: string, g = rock) => layoutBar(bar, g)!.pieces.map(p => `${p.kind[0]}${p.val[0]}${p.dots ? '.' : ''}${p.tieNext ? '~' : ''}@${p.step}`);

describe('notation layout', () => {
  it('writes quarter notes, halves and rests', () => {
    expect(kinds('x---x---x---x---')).toEqual(['nq@0', 'nq@4', 'nq@8', 'nq@12']);
    expect(kinds('x-------x---....')).toEqual(['nh@0', 'nq@8', 'rq@12']);
    expect(kinds('....x---x-------')).toEqual(['rq@0', 'nq@4', 'nh@8']);
  });
  it('writes dotted notes and eighths', () => {
    expect(kinds('x-----x-x-----x-')).toEqual(['nq.@0', 'ne@6', 'nq.@8', 'ne@14']);
    expect(kinds('x-x-x-x-x-x-x-x-')).toEqual(Array.from({ length: 8 }, (_, i) => `ne@${i * 2}`));
  });
  it('ties a note that crosses a beat unless it is a clean long note', () => {
    expect(kinds('x-x---x-x-x---x-')[1]).toBe('ne~@2');   // eighth + eighth across beat 1-2
    expect(kinds('x-x-----x-------')).toEqual(['ne@0', 'ne~@2', 'nq@4', 'nh@8']);
    expect(kinds('x---x-------x---')).toEqual(['nq@0', 'nh@4', 'nq@12']);
  });
  it('beams eighths and sixteenths inside a beat', () => {
    const nb = layoutBar('x-x-xxxxx-x-x-x-', rock)!;
    const beams = nb.pieces.filter(p => p.beam >= 0);
    expect(beams.length).toBeGreaterThan(4);
    for (const id of new Set(beams.map(p => p.beam))) { const g = beams.filter(p => p.beam === id); expect(new Set(g.map(p => Math.floor(p.step / 4))).size).toBe(1); }
    expect(layoutBar('x---x---x---x---', rock)!.pieces.every(p => p.beam === -1)).toBe(true);
  });
  it('covers the whole bar for every groove it supports', () => {
    for (const g of GROOVES) {
      const bar = g.kick.replace(/\./g, '.').split('').map((c, i) => (c === 'x' ? 'x' : (i > 0 && g.kick[i - 1] !== '.' ? '-' : '.'))).join('');
      const nb = layoutBar(g.kick, g);
      if (g.sig === 'shared cycle' || g.steps === 14) { expect(nb, g.id).toBeNull(); continue; }
      expect(nb, g.id).not.toBeNull(); expect(coveredSteps(nb!), g.id).toBe(g.steps);
      void bar;
    }
  });
  it('never lets a piece cross a bar line', () => {
    const nb = layoutBar('x---------------x---------------', grooveById('clave23'))!;
    for (const p of nb.pieces) expect(Math.floor(p.step / nb.barSteps)).toBe(Math.floor((p.step + p.steps - 1) / nb.barSteps));
  });
  it('rejects a wrong length', () => { expect(layoutBar('x---', rock)).toBeNull(); });
});
