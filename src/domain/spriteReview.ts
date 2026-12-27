import type { Indexed } from './spriteLibrary';

export const verdicts = ['keep', 'fix', 'remove'] as const;
export const statuses = ['pending', ...verdicts] as const;
export type Status = typeof statuses[number];
export interface Review { status: Status; note: string }
export type Reviews = Map<string, Review>;
export const pending: Review = { status: 'pending', note: '' };

export function reviewCounts(rows: Indexed[], marks: Reviews) {
  const counts = { pending: 0, keep: 0, fix: 0, remove: 0 };
  for (const { e } of rows) counts[marks.get(e.id)?.status ?? 'pending']++;
  return counts;
}

export function firstPending(rows: Indexed[], marks: Reviews) {
  return rows.findIndex(({ e }) => (marks.get(e.id)?.status ?? 'pending') === 'pending');
}

/** Hold the order fixed while reviewing, even when a decision changes which cards match. */
export function restoreQueue(rows: Indexed[], ids: string[], cursor: string) {
  const byId = new Map(rows.map(row => [row.e.id, row]));
  const queue: Indexed[] = [];
  let start = 0;
  for (const id of ids) {
    if (id === cursor) start = queue.length;
    const row = byId.get(id);
    if (row) queue.push(row);
  }
  return { queue, start: Math.max(0, Math.min(start, queue.length - 1)) };
}

function cell(value: string | number) {
  const text = String(value);
  // Names and user notes are plain text, including when opened in a spreadsheet.
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function reviewCsv(rows: Indexed[], marks: Reviews) {
  const lines = ['id,name,section,kind,collection,width,height,status,notes'];
  for (const { e, name, section, kind, source } of rows) {
    const { status, note } = marks.get(e.id) ?? pending;
    lines.push([e.id, name, section, kind, source, e.rect[2], e.rect[3], status, note].map(cell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}
