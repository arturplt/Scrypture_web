import { useRef, useState } from 'react';
import { useI18n } from '../i18n/useT';
import type { ColSum } from '../quiz/lore/curriculum';
import { PixelButton } from '../ui/PixelButton';

const PLACE = ['ones', 'tens', 'hundreds', 'thousands', 'ten-thousands', 'hundred-thousands'];
interface Step { digit: number; /** (+) the last column ran over: a 1 goes in front */ lead?: boolean; /** a carry written over the next column (+) */ carry: boolean; /** (-) new values written over the top digits, by column */ marks: Record<number, number>; text: string }
/** Work a sum column by column, from the ones: what each step writes and says. a - b needs a >= b. */
function stepsOf(sum: ColSum): { n: number; steps: Step[] } {
  const da = [...sum.a].reverse().map(Number), db = [...sum.b].reverse().map(Number), n = Math.max(da.length, db.length), steps: Step[] = [];
  const top = Array.from({ length: n }, (_, j) => da[j] ?? 0);
  let carry = 0;
  for (let j = 0; j < n; j++) {
    const b = db[j] ?? 0, place = PLACE[j] ?? `place ${j + 1}`;
    if (sum.op === '+') {
      const a = top[j], s = a + b + carry, co = s >= 10 ? 1 : 0, last = j === n - 1;
      steps.push({ digit: s % 10, lead: last && !!co, carry: !!co && !last, marks: {}, text: `${place}: ${a} + ${b}${carry ? ' + 1' : ''} = ${s}. ${last ? `Write ${s}.` : co ? `Write ${s % 10} and carry 1 to the ${PLACE[j + 1] ?? 'next'} column.` : `Write ${s}.`}` });
      carry = co;
    } else {
      const marks: Record<number, number> = {}, a0 = top[j];
      let text: string;
      if (a0 < b) { top[j] += 10; top[j + 1] -= 1; marks[j] = top[j]; marks[j + 1] = top[j + 1]; text = `${place}: ${a0} is less than ${b}, so borrow: ${a0} becomes ${top[j]} and the ${PLACE[j + 1] ?? 'next'} digit drops by 1. ${top[j]} - ${b} = ${top[j] - b}.`; }
      else text = `${place}: ${a0} - ${b} = ${a0 - b}.`;
      steps.push({ digit: top[j] - b, carry: false, marks, text });
    }
  }
  return { n, steps };
}

/** A sum in columns, in big digits, that you work through one column at a time: Step writes the next digit (and the carry or borrow), the column just done lights up and a line says what happened. */
export function ColumnSum({ sum }: { sum: ColSum }) {
  const { t } = useI18n();
  const { n, steps } = stepsOf(sum), w = n + 1;   // (one more column for the sign, and for a last carry)
  const [k, setK] = useState(Math.min(sum.step ?? 0, n));
  const done = steps.slice(0, k), cur = k > 0 ? k - 1 : -1;
  const cell = (j: number, v: string | number | undefined, extra = '') => <span key={`${j}-${v}`} className={`ns-cell ${cur === j ? 'ns-hot' : ''} ${(cur === j || (j === n && cur === n - 1)) && v !== undefined && v !== '' ? 'ns-pop' : ''} ${extra}`}>{v ?? ''}</span>;
  const row = (cls: string, at: (j: number) => string | number | undefined, sign?: string) => (
    <div className={`ns-row ${cls}`} style={{ gridTemplateColumns: `repeat(${w}, 1fr)` }}>
      {Array.from({ length: w }, (_, c) => { const j = w - 1 - c; return c === 0 && sign ? <span key="sign" className="ns-cell">{sign}</span> : cell(j, at(j)); })}
    </div>
  );
  // what is written so far, per column
  const result = (j: number) => (j === n ? (k === n && steps[n - 1].lead ? '1' : undefined) : j < k ? String(steps[j].digit) : undefined);
  const carryAt = (j: number) => (sum.op === '+' && j >= 1 && j - 1 < k && steps[j - 1].carry ? '1' : undefined);
  const mark = (j: number) => { let v: number | undefined; for (const s of done) if (j in s.marks) v = s.marks[j]; return v === undefined ? undefined : String(v); };
  const full = k >= n, text = k === 0 ? 'Start at the right: the ones column comes first.' : steps[k - 1].text;
  return (
    <div className="ns-sum">
      <div className="ns-box" role="img" aria-label={`${sum.a} ${sum.op} ${sum.b}`}>
        {sum.op === '+' ? row('ns-carry', carryAt) : row('ns-carry', mark)}
        {row('', j => sum.a[sum.a.length - 1 - j], undefined)}
        {row('', j => sum.b[sum.b.length - 1 - j], sum.op)}
        <div className="ns-line" />
        {row('', result)}
      </div>
      <p className="ns-say" role="status" aria-live="polite">{text}</p>
      <div className="row">
        <PixelButton scale={1} size="compact" disabled={full} onClick={() => setK(k + 1)}>{t('lrnStep')}</PixelButton>
        <PixelButton scale={1} size="compact" variant="red" disabled={k === 0} onClick={() => setK(0)}>{t('lrnAgain')}</PixelButton>
      </div>
    </div>
  );
}

const ROWS = 5, COLS = 9;
/** A scratch pad for sums: a grid of cells, one character each, so you can write numbers in columns, carry, and cross things out. Nothing is checked or saved. */
export function Notepad() {
  const { t } = useI18n();
  const [cells, setCells] = useState<string[]>(() => Array(ROWS * COLS).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const go = (i: number) => refs.current[Math.max(0, Math.min(ROWS * COLS - 1, i))]?.focus();
  const set = (i: number, v: string) => setCells(c => c.map((x, k) => (k === i ? v : x)));
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const col = i % COLS;
    if (e.key === 'ArrowRight' && col < COLS - 1) { e.preventDefault(); go(i + 1); }
    else if (e.key === 'ArrowLeft' && col > 0) { e.preventDefault(); go(i - 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); go(i + COLS); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); go(i - COLS); }
    else if (e.key === 'Backspace' && !cells[i]) { e.preventDefault(); go(i - 1); }
    else if (e.key === 'Enter') e.stopPropagation();   // (Enter is Next in the quiz, not here)
  };
  return (
    <div className="ns-pad">
      <div className="ns-grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }} role="group" aria-label={t('qzPad')}>
        {cells.map((v, i) => (
          <input key={i} ref={el => { refs.current[i] = el; }} className="ns-in" value={v} maxLength={2} inputMode="numeric" autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off"
            aria-label={`${Math.floor(i / COLS) + 1}, ${(i % COLS) + 1}`}
            onChange={e => { const ch = [...e.target.value].filter(x => x !== ' ').slice(-1)[0] ?? ''; set(i, ch); if (ch && i % COLS < COLS - 1) go(i + 1); }}
            onKeyDown={e => onKey(e, i)} onFocus={e => e.target.select()} />
        ))}
      </div>
      <PixelButton scale={1} size="compact" variant="red" onClick={() => setCells(Array(ROWS * COLS).fill(''))}>{t('qzPadClear')}</PixelButton>
    </div>
  );
}
