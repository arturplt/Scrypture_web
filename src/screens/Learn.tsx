import { useMemo, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { canon } from '../quiz/check';
import { GLOSSARY, MATH_UNITS, PASS_PCT, TOPIC_LABEL, UNITS, lessonsDone, quizOpen, unitById, unitOpen, unitPassed, type Card, type TopicId } from '../quiz/lore/curriculum';
import { PixelButton } from '../ui/PixelButton';
import { ColumnSum } from './Notepad';
import { PixelFrame } from '../ui/PixelFrame';

const STONE = 'grey_stone_chiseld';
const TOPICS = (Object.keys(TOPIC_LABEL) as TopicId[]).filter(k => k !== 'arith');
const SHOWN = 40;

/** The thinking course (fallacies, biases, thinking traps, paradoxes ...): short lessons with a quiz that opens the next unit, and a glossary of everything. */
export function Learn({ onExit, onQuiz, math = false }: { onExit: () => void; /** the Math course instead of the Thinking course (no glossary) */ math?: boolean; /** `counts`: the result counts toward the course (from the course, not the glossary) */ onQuiz: (unit: string, counts: boolean) => void }) {
  const { t } = useI18n();
  const course = useAppState(s => s.quiz.course);
  const units = math ? MATH_UNITS : UNITS;
  const [tab, setTab] = useState<'course' | 'glossary'>('course');
  const [unitId, setUnitId] = useState<string | null>(null);
  const [lesson, setLesson] = useState<{ n: number; i: number } | null>(null);
  const unit = unitId ? unitById(unitId) : undefined;
  const preview = !!unit && !unitOpen(course, units.findIndex(u => u.id === unit.id), units);   // a locked unit can be read and tried, but nothing is saved

  const back = () => { if (lesson) setLesson(null); else if (unit) setUnitId(null); else onExit(); };
  const top = (
    <div className="row between qz-top">
      <PixelButton scale={1} variant="red" onClick={back}>{t('back')}</PixelButton>
      {!unit && !math && <div className="qz-topics" role="group" aria-label={t('lrnTitle')}>
        {(['course', 'glossary'] as const).map(v => <button type="button" key={v} className={`seg ${v === tab ? 'on' : ''}`} aria-pressed={v === tab} onClick={() => setTab(v)}>{t(v === 'course' ? 'lrnCourse' : 'lrnGlossary')}</button>)}
      </div>}
    </div>
  );

  // reading a lesson, one card at a time
  if (unit && lesson) {
    const cards = unit.lessons[lesson.n], c = cards[lesson.i], last = lesson.i === cards.length - 1;
    return (
      <div className="screen qz">
        {top}
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-hud"><span>{unit.title}</span><span>{t('lrnCardOf', { n: lesson.i + 1, total: cards.length })}</span></div>
          <CardView c={c} />
          <div className="row">
            <PixelButton scale={1} variant="red" disabled={lesson.i === 0} onClick={() => setLesson({ n: lesson.n, i: lesson.i - 1 })}>{t('lrnPrev')}</PixelButton>
            {last
              ? <PixelButton scale={1} onClick={() => { if (!preview) actions.readLesson(unit.id, lesson.n, unit.lessons.length); setLesson(null); }}>{t('lrnFinish')}</PixelButton>
              : <PixelButton scale={1} onClick={() => setLesson({ n: lesson.n, i: lesson.i + 1 })}>{t('lrnNext')}</PixelButton>}
          </div>
        </PixelFrame>
      </div>
    );
  }

  // a unit: its intro, its lessons and its quiz
  if (unit) {
    const done = preview ? unit.lessons.length : lessonsDone(course, unit.id), best = course[unit.id]?.[1] ?? 0, ready = preview || quizOpen(course, unit);
    return (
      <div className="screen qz">
        {top}
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{unit.title}</h1>
          <p className="small">{unit.intro}</p>
          {preview ? <p className="small qz-bobr">{t('lrnPreview')}</p> : <p className="small qz-bobr">{t('lrnProgress', { n: done, total: unit.lessons.length })}{best > 0 ? ` · ${t('lrnBest', { n: best })}` : ''}</p>}
        </PixelFrame>
        <div className="qz-modes">
          {unit.lessons.map((l, n) => {
            const can = n <= done;
            return (
              <PixelButton key={n} scale={1} className="qz-mode" aria-disabled={!can} onClick={() => can && setLesson({ n, i: 0 })}>
                <span>{n < done ? '✓ ' : ''}{t('lrnLesson', { n: n + 1 })}</span>
                <small>{l.map(c => c.name).join(', ')}</small>
              </PixelButton>
            );
          })}
          <PixelButton scale={1} variant={unitPassed(course, unit.id) ? 'green' : undefined} className="qz-mode" aria-disabled={!ready} onClick={() => ready && onQuiz(unit.id, !preview)}>
            <span>{t('lrnQuiz')}</span><small>{ready ? t('lrnQuizHint', { pass: PASS_PCT }) : t('lrnQuizLocked')}</small>
          </PixelButton>
        </div>
      </div>
    );
  }

  return (
    <div className="screen qz">
      {top}
      {tab === 'course' || math ? (
        <>
          <PixelFrame theme={STONE} scale={1} className="qz-card">
            <h1 className="title">{t(math ? 'lrnMathTitle' : 'lrnTitle')}</h1>
            <p className="small">{t(math ? 'lrnMathIntro' : 'lrnIntro')}</p>
          </PixelFrame>
          <div className="qz-modes">
            {units.map((u, i) => {
              const open = unitOpen(course, i, units), done = lessonsDone(course, u.id), best = course[u.id]?.[1] ?? 0;
              return (
                <PixelButton key={u.id} scale={1} variant={unitPassed(course, u.id) ? 'green' : undefined} className="qz-mode" onClick={() => setUnitId(u.id)}>
                  <span>{unitPassed(course, u.id) ? '✓ ' : open ? '' : '# '}{i + 1}. {u.title}</span>
                  <small>{open ? `${t('lrnProgress', { n: done, total: u.lessons.length })}${best > 0 ? ` · ${t('lrnBest', { n: best })}` : ''}` : `${t('lrnLocked', { n: i })}. ${t('lrnPreviewShort')}`}</small>
                </PixelButton>
              );
            })}
          </div>
        </>
      ) : <Glossary onQuiz={onQuiz} />}
    </div>
  );
}

/** One thing to learn: name, meaning, example and how to spot it. */
function CardView({ c }: { c: Card }) {
  const { t } = useI18n();
  return (
    <div className="qz-card lr-card">
      <p className="qz-prompt" role="heading" aria-level={2}>{c.name}</p>
      <p className="small">{TOPIC_LABEL[c.topic]}{c.alt && c.alt.length > 0 ? ` · ${t('lrnAlso', { a: c.alt.slice(0, 3).join(', ') })}` : ''}</p>
      <p className="qz-fb">{c.def}</p>
      {c.col && <ColumnSum sum={c.col} />}
      {c.ex && <p className="qz-why">{t('lrnExample', { a: c.ex })}</p>}
      {c.tip && <p className="qz-why qz-bobr">{c.topic === 'myth' ? c.tip : t('lrnSpot', { a: c.tip })}</p>}
    </div>
  );
}

function Glossary({ onQuiz }: { onQuiz: (unit: string, counts: boolean) => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState(''), [topic, setTopic] = useState<TopicId | null>(null), [open, setOpen] = useState<string | null>(null), [more, setMore] = useState(SHOWN);
  const list = useMemo(() => {
    const k = canon(q);
    return GLOSSARY.filter(c => (!topic || c.topic === topic) && (!k || canon(`${c.name} ${(c.alt ?? []).join(' ')} ${c.def}`).includes(k))).sort((a, b) => a.name.localeCompare(b.name));
  }, [q, topic]);
  return (
    <>
      <PixelFrame theme={STONE} scale={1} className="qz-card">
        <h1 className="title">{t('lrnGlossary')}</h1>
        <input className="qz-input" value={q} onChange={e => { setQ(e.target.value); setMore(SHOWN); }} aria-label={t('lrnSearch')} placeholder={t('lrnSearch')} autoComplete="off" spellCheck={false} data-predict="off" />
        <div className="qz-topics" role="group" aria-label={t('qzTopic')}>
          <button type="button" className={`seg ${topic === null ? 'on' : ''}`} aria-pressed={topic === null} onClick={() => { setTopic(null); setMore(SHOWN); }}>{t('lrnAll')}</button>
          {TOPICS.map(v => <button type="button" key={v} className={`seg ${v === topic ? 'on' : ''}`} aria-pressed={v === topic} onClick={() => { setTopic(v); setMore(SHOWN); }}>{TOPIC_LABEL[v]}</button>)}
        </div>
        <p className="small">{t('lrnCount', { n: list.length })}</p>
      </PixelFrame>
      {list.length === 0 && <p className="small" role="status">{t('lrnNone')}</p>}
      <div className="qz-modes">
        {list.slice(0, more).map(c => {
          const id = `${c.topic}/${c.name}`, on = open === id;
          return (
            <div key={id} className="lr-item">
              <PixelButton scale={1} className="qz-mode" aria-expanded={on} onClick={() => setOpen(on ? null : id)}>
                <span>{c.name}</span><small>{TOPIC_LABEL[c.topic]}</small>
              </PixelButton>
              {on && (
                <PixelFrame theme={STONE} scale={1} className="qz-card">
                  <CardView c={c} />
                  <PixelButton scale={1} onClick={() => onQuiz(c.unit, false)}>{t('lrnDrill')}</PixelButton>
                </PixelFrame>
              )}
            </div>
          );
        })}
        {list.length > more && <PixelButton scale={1} onClick={() => setMore(more + SHOWN)}>{t('lrnMore')}</PixelButton>}
      </div>
    </>
  );
}
