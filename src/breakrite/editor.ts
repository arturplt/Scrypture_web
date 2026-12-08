/** The level editor's pure operations on rows of COLS characters, and the JSON it reads and writes. */
import { validateRows, type Problem } from './levels';
import { COLS, MAX_ROWS } from './types';

export const blankRows = (n = 12): string[] => Array.from({ length: n }, () => '0'.repeat(COLS));
/** The editor always shows MAX_ROWS rows. */
export const toGrid = (rows: readonly string[]): string[] => [...rows, ...blankRows(MAX_ROWS)].slice(0, MAX_ROWS);
/** Drop the empty rows at the bottom (empty rows above bricks are part of the layout). */
export function trimRows(rows: readonly string[]): string[] {
  let n = rows.length;
  while (n > 1 && /^0+$/.test(rows[n - 1])) n--;
  return rows.slice(0, n);
}
const put = (line: string, col: number, ch: string) => line.slice(0, col) + ch + line.slice(col + 1);
export interface Cell { col: number; row: number }

export function paint(rows: readonly string[], cells: readonly Cell[], ch: string, mirror: boolean): string[] {
  const out = [...rows];
  for (const { col, row } of cells) {
    if (row < 0 || row >= out.length || col < 0 || col >= COLS) continue;
    out[row] = put(out[row], col, ch);
    if (mirror) out[row] = put(out[row], COLS - 1 - col, ch);
  }
  return out;
}

export function rectCells(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  for (let row = Math.min(a.row, b.row); row <= Math.max(a.row, b.row); row++) for (let col = Math.min(a.col, b.col); col <= Math.max(a.col, b.col); col++) out.push({ col, row });
  return out;
}

/** The connected area of the same character as the starting cell. */
export function floodCells(rows: readonly string[], at: Cell): Cell[] {
  const target = rows[at.row]?.[at.col], seen = new Set<number>(), todo = [at], out: Cell[] = [];
  while (todo.length) {
    const c = todo.pop()!, key = c.row * COLS + c.col;
    if (c.col < 0 || c.col >= COLS || seen.has(key) || rows[c.row]?.[c.col] !== target) continue;
    seen.add(key); out.push(c);
    todo.push({ col: c.col + 1, row: c.row }, { col: c.col - 1, row: c.row }, { col: c.col, row: c.row + 1 }, { col: c.col, row: c.row - 1 });
  }
  return out;
}

export interface History { past: string[][]; now: string[]; next: string[][] }
export const history = (rows: string[]): History => ({ past: [], now: rows, next: [] });
export const commit = (h: History, rows: string[]): History => (rows.join() === h.now.join() ? h : { past: [...h.past.slice(-99), h.now], now: rows, next: [] });
export const undo = (h: History): History => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], next: [h.now, ...h.next] } : h);
export const redo = (h: History): History => (h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h);

export const exportLevel = (name: string, rows: readonly string[]): string => JSON.stringify({ name, columns: COLS, rows: trimRows(rows) }, null, 1);

export function importLevel(text: string): { name: string; rows: string[] } | { problem: Problem | 'json' } {
  let raw: unknown;
  try { raw = JSON.parse(text.slice(0, 20000)); } catch { return { problem: 'json' }; }
  const o = raw as { name?: unknown; rows?: unknown };
  if (!o || !Array.isArray(o.rows) || !o.rows.every(r => typeof r === 'string')) return { problem: 'json' };
  const problem = validateRows(o.rows as string[]);
  return problem ? { problem } : { name: typeof o.name === 'string' ? o.name.slice(0, 24) : '', rows: o.rows as string[] };
}
