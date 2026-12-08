import { describe, expect, it } from 'vitest';
import { blankRows, commit, exportLevel, floodCells, history, importLevel, paint, rectCells, redo, toGrid, trimRows, undo } from './editor';

describe('editor', () => {
  const blank = blankRows(4);
  it('paints, mirrors, boxes and floods', () => {
    expect(paint(blank, [{ col: 0, row: 0 }], '1', true)[0]).toBe('100000000001');
    const box = paint(blank, rectCells({ col: 1, row: 1 }, { col: 3, row: 2 }), 'X', false);
    expect(box.slice(1, 3)).toEqual(['0XXX00000000', '0XXX00000000']);
    expect(floodCells(box, { col: 2, row: 1 })).toHaveLength(6);
    expect(floodCells(box, { col: 0, row: 0 })).toHaveLength(48 - 6);
  });
  it('undoes and redoes', () => {
    const h = commit(history(blank), paint(blank, [{ col: 0, row: 0 }], '1', false));
    expect(undo(h).now).toEqual(blank);
    expect(redo(undo(h)).now).toEqual(h.now);
  });
  it('round-trips JSON and refuses rubbish', () => {
    const rows = toGrid(['000000000000', '111111111111']);
    expect(trimRows(rows)).toHaveLength(2);
    expect(importLevel(exportLevel('a', rows))).toEqual({ name: 'a', rows: trimRows(rows) });
    expect(importLevel('{')).toEqual({ problem: 'json' });
    expect(importLevel('{"rows":["111111111111","XXXXXXXXXXXX"]}')).toEqual({ problem: 'sealed' });
  });
});
