import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { dayBefore, finishMind, masteryWeights } from '../domain';
import { useNow } from '../hooks';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import { navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { ArcadeLoading } from './ArcadeLoading';
import { Fit } from '../ui/Fit';
import { PixelButton } from '../ui/PixelButton';
import { loadWords, wordTemplates } from '../quiz/words';
import { ChainGame } from './ChainGame';
import { Learn } from './Learn';
import { MysteryGame } from './MysteryGame';
import { NameThemAll } from './NameThemAll';
import { WhereGame } from './WhereGame';
import { WordClimb } from './WordClimb';
import { WordNumber } from './wn/WordNumber';
import { Flag, TapInput } from './quizinputs';
import { MapGuard, QuizMapInput, ShapeView } from './QuizMap';
import { useReveal, useScrollTop } from './useReveal';
import { loadMap, mapData, mapTemplates } from '../quiz/maps';
import { ChallengeReview } from './ChallengeReview';
import { QuizChallenge } from './QuizChallenge';
import { canon } from '../quiz/check';
import { geoTemplates, loadGeo } from '../quiz/geo';
import { FALLACIES_TOPIC, GENERAL, SCIENCE, THINKING_TOPIC } from '../quiz/generate';
import { PASS_PCT, unitById } from '../quiz/lore/curriculum';
import { dailyWeights } from '../quiz/daily';
import { hintFor } from '../quiz/hints';
import { Notepad } from './Notepad';
import { clearRun, loadRun, restore, saveRun, snapshot } from '../quiz/resume';
import { MATH } from '../quiz/math';
import type { Answer, Template } from '../quiz/types';
import { answerText, finish, forgive, mineText, MODES, questionKey, promptKey, SEEN_MAX, SUBJECTS_MAX, modeOf, next, startSession, submit, type ModeId, type Session, type Verdict } from '../quiz/session';
import './mindarcade.css';

const STONE = 'grey_stone_chiseld';
const UNIT_QUESTIONS = 10;   // a unit quiz counts only when all ten are answered
type Topic = 'mix' | 'math' | 'geo' | 'science' | 'general' | 'fallacies' | 'thinking' | 'words';
const TOPICS: [Topic, Key][] = [['mix', 'qzTopicMix'], ['math', 'qzTopicMath'], ['geo', 'qzTopicGeo'], ['science', 'qzTopicSci'], ['general', 'qzTopicGen'], ['fallacies', 'qzTopicFal'], ['thinking', 'qzTopicThink'], ['words', 'qzTopicWords']];
const readTopic = (): Topic => { try { const v = localStorage.getItem('quizTopic'); return v === 'math' || v === 'geo' || v === 'science' || v === 'general' || v === 'fallacies' || v === 'thinking' || v === 'words' || v === 'mix' ? v : 'general'; } catch { return 'general'; } };

/** The subjects asked in earlier rounds (see the session): kept on this device, so what you have answered comes up less often next time. */
const readSubjects = (): number[] => { try { const v = JSON.parse(localStorage.getItem('quizSubjects') ?? '[]'); return Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'number').slice(-SUBJECTS_MAX) : []; } catch { return []; } };
const readSeen = (): number[] => { try { const v = JSON.parse(localStorage.getItem('quizSeen') ?? '[]'); return Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'number').slice(-SEEN_MAX) : []; } catch { return []; } };
/** An answer made of digits only (a number, or a set of whole numbers such as the primes): the field asks for the big number pad. */
const wantsNumber = (a: Answer) => a.kind === 'number' || (a.kind === 'set' && a.valid.every(v => /^\d+$/.test(v)));
/** Answers the player types (a challenge "my answer is also right" only makes sense for those). */
const typedKind = (a: Answer) => a.kind === 'set' || a.kind === 'number' || a.kind === 'word';
const NAME: Record<ModeId, [Key, Key]> = { classic: ['qzModeClassic', 'qzModeClassicD'], last: ['qzModeLast', 'qzModeLastD'], quick: ['qzModeQuick', 'qzModeQuickD'], dont: ['qzModeDont', 'qzModeDontD'], daily: ['qzDaily', 'qzDailyD'], review: ['qzReview', 'qzReviewD'] };

/** One game in the menu: a one-line button (the name; a best score, streak or points on a line of their own under it), its description under it when the title's "i" is on, and extra lines only where a game has live numbers (the Daily's streak and points). */
function ModeRow({ title, best, lines, desc, showDesc, onClick, disabled }: { title: string; best?: string; lines?: string[]; desc: string; showDesc: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="qz-mrow">
      <PixelButton scale={1} className="qz-mode" disabled={disabled} onClick={onClick}>
        <Fit className="qz-mode-line"><span>{title}</span></Fit>
        {[...(lines ?? []), ...(best ? [best] : [])].map((l, i) => <Fit as="small" key={i}>{l}</Fit>)}
      </PixelButton>
      {showDesc && <Fit as="p" className="small qz-desc">{desc}</Fit>}
    </div>
  );
}

/** Mind Arcade: quick questions with Bóbr. The engine (src/quiz) is loaded with this screen, not with the app. */
export function MindArcade() {
  const { t } = useI18n();
  const level = useAppState(s => s.stats.level);
  const save = useAppState(s => s.quiz);
  const now = useNow(250);
  const [s, setS] = useState<Session | null>(null);
  const [fb, setFb] = useState<{ v: Verdict; text: string; mine: string; raw: string } | null>(null);   // the verdict on the current question, until Next
  const [typed, setTyped] = useState('');
  const [padId, setPadId] = useState<string | null>(null);   // the question whose scratch pad is open
  const [hintId, setHintId] = useState<string | null>(null);   // the question whose [i] hint is open (free: it is not part of the score)
  const [topic, setTopicState] = useState<Topic>(readTopic);
  const [view, setView] = useState<null | 'climb' | 'wn' | 'nameall' | 'chain' | 'mystery' | 'where' | 'challenges' | 'learn' | 'learnMath'>(null);
  const [uq, setUq] = useState<{ id: string; counts: boolean } | null>(null), uqRef = useRef<{ id: string; counts: boolean } | null>(null);   // the course unit whose quiz is being played; `counts`: its result counts toward the course
  useScrollTop(s?.index);   // a new question starts at the top
  const nextRow = useReveal<HTMLDivElement>(!!fb);   // after an answer, scroll so the Next button is on screen
  const [challenging, setChallenging] = useState(false), [challenged, setChallenged] = useState<string | null>(null);   // the games that are screens of their own
  const [loading, setLoading] = useState(false), [loadErr, setLoadErr] = useState(false);
  const [info, setInfo] = useState(() => { try { return localStorage.getItem('quizInfo') === '1'; } catch { return false; } });   // the menu's descriptions, all on or all off
  // The topic row scrolls sideways: the mouse wheel and a mouse drag move it too (touch already does), and it opens with the chosen topic in view (once, not on every render)
  const topicRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = topicRow.current;
    if (!row) return;
    row.querySelector<HTMLElement>('.seg.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const wheel = (e: WheelEvent) => { if (row.scrollWidth > row.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); } };
    let down = 0, from = 0, moved = false;
    const pd = (e: PointerEvent) => { if (e.pointerType === 'mouse') { down = e.clientX; from = row.scrollLeft; moved = false; } };
    const pm = (e: PointerEvent) => { if (down && e.buttons) { const d = e.clientX - down; if (Math.abs(d) > 4) moved = true; row.scrollLeft = from - d; } };
    const pu = () => { down = 0; };
    const click = (e: MouseEvent) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };   // (a drag is not a pick)
    row.addEventListener('wheel', wheel, { passive: false });
    row.addEventListener('pointerdown', pd); row.addEventListener('pointermove', pm); addEventListener('pointerup', pu);
    row.addEventListener('click', click, true);
    return () => { row.removeEventListener('wheel', wheel); row.removeEventListener('pointerdown', pd); row.removeEventListener('pointermove', pm); removeEventListener('pointerup', pu); row.removeEventListener('click', click, true); };
  }, [s === null]);   // (the row exists only on the menu)
  const toggleInfo = () => setInfo(v => { try { localStorage.setItem('quizInfo', v ? '0' : '1'); } catch { /* private mode */ } return !v; });
  const setTopic = (v: Topic) => { setTopicState(v); try { localStorage.setItem('quizTopic', v); } catch { /* private mode */ } };
  const [paid, setPaid] = useState<number | null>(null);
  const tpRef = useRef<string>('mix');   // the topic the running game was built from (kept with it, see resume)
  const t0 = useRef(0), pausedMs = useRef(0), pausedAt = useRef(0), saved = useRef(false), prevBest = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const mode = s ? modeOf(s.mode) : null;

  const utcDay = new Date().toISOString().slice(0, 10);
  const streakNow = save.dayDone === utcDay || save.dayDone === dayBefore(utcDay) ? save.streak : 0;   // a day missed has ended the streak
  /** The questions of a topic. Geography and words are fetched once and then kept for offline play; `strict` (the Daily Challenge) fails when the map is missing, since it has to be the same ten questions on every device. */
  const buildTemplates = async (tp: Topic, strict: boolean): Promise<Template[]> => {
    const local: Record<Exclude<Topic, 'geo' | 'words'>, Template[]> = { math: MATH, science: SCIENCE, general: GENERAL, fallacies: FALLACIES_TOPIC, thinking: THINKING_TOPIC, mix: [...MATH, ...SCIENCE, ...GENERAL, ...FALLACIES_TOPIC, ...THINKING_TOPIC] };
    let templates: Template[] = tp === 'geo' || tp === 'words' ? [] : local[tp];
    if (tp === 'geo' || tp === 'words' || tp === 'mix') {
      if (tp !== 'words') {
        const geo = await loadGeo(), g = geoTemplates(geo);
        const map = await loadMap().catch(() => { if (strict) throw new Error('map'); return null; });   // (the map is part of geography, and optional otherwise)
        templates = [...templates, ...g, ...(map ? mapTemplates(geo, map) : [])];
      }
      if (tp !== 'geo') { const w = wordTemplates(await loadWords()); templates = [...templates, ...w]; }
    }
    return templates;
  };
  const begin = async (id: ModeId) => {
    const tp: Topic = id === 'daily' ? 'mix' : topic;   // the Daily Challenge draws on every topic, so it is the same for everyone
    setLoading(true); setLoadErr(false);
    let templates: Template[];
    try { templates = await buildTemplates(tp, id === 'daily'); }
    catch { setLoading(false); setLoadErr(true); return; }
    setLoading(false);
    uqRef.current = null; setUq(null); tpRef.current = tp;
    saved.current = false; setPaid(null); setFb(null); setTyped('');
    prevBest.current = save.best[id] ?? 0;
    t0.current = Date.now(); pausedMs.current = 0; pausedAt.current = 0;
    // one seed per UTC day and one difficulty for all: nothing personal, so everyone gets the same ten questions, and every topic of the library has the same chance in them
    if (id === 'daily') setS(startSession(id, `daily-${utcDay}`, 3, templates, [], dailyWeights(templates), save.fixes));
    else setS(startSession(id, `${Date.now()}`, Math.min(4, Math.floor((level - 1) / 2)), templates, readSeen(), masteryWeights(save.mastery, id === 'review' ? 4 : 1), save.fixes, readSubjects()));
  };
  /** A quiz on one course unit (ten questions on just that unit). From the course its result counts toward opening the next unit; from the glossary it is practice. */
  const beginUnit = (id: string, counts: boolean) => {
    const u = unitById(id);
    if (!u) return;
    saved.current = false; setPaid(null); setFb(null); setTyped('');
    setUq({ id, counts }); uqRef.current = { id, counts }; tpRef.current = 'unit';
    prevBest.current = save.best.classic ?? 0;
    t0.current = Date.now(); pausedMs.current = 0; pausedAt.current = 0;
    setView(null);
    setS(startSession('classic', `${Date.now()}`, Math.min(3, Math.floor((level - 1) / 2)), u.templates, [], undefined, save.fixes, readSubjects()));
  };
  // Quickfire: the clock stands still from the answer until Next, and runs again when the new question appears
  const timeLeft = mode?.timeMs && s && !s.over ? Math.max(0, mode.timeMs - ((fb ? pausedAt.current : now) - t0.current - pausedMs.current)) : null;
  useEffect(() => { if (s && !s.over && timeLeft === 0) setS(finish(s)); }, [timeLeft]);   // eslint-disable-line react-hooks/exhaustive-deps
  // the round is paid once, when it is over and its last verdict has been read (a challenge on that last answer may still carry the game on)
  const saveRound = (x: Session) => {
    if (saved.current || !x.over) return;
    saved.current = true; clearRun();
    const xp = actions.finishQuiz({ mode: x.mode, score: x.score, answered: x.answered, correct: x.correct, bestStreak: x.bestStreak, tally: x.tally });
    setPaid(xp);
    if (uqRef.current?.counts && x.answered >= UNIT_QUESTIONS) actions.finishUnit(uqRef.current.id, x.answered, x.correct);
    if (x.answered > 0) actions.bobrSays(t('chatQuizDone', { correct: x.correct, n: x.answered, xp }));
  };
  useEffect(() => { if (s?.over && !fb) saveRound(s); }, [s?.over, fb]);   // eslint-disable-line react-hooks/exhaustive-deps
  // questions asked are remembered, so the next round does not repeat them either
  useEffect(() => { if (s && s.mode !== 'daily' && !uqRef.current) try { localStorage.setItem('quizSeen', JSON.stringify(s.seen)); } catch { /* private mode */ } }, [s?.seen]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s && s.mode !== 'daily') try { localStorage.setItem('quizSubjects', JSON.stringify(s.subjects)); } catch { /* private mode */ } }, [s?.subjects]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!fb) inputRef.current?.focus(); }, [s?.index, fb, s?.q]);

  // A game in progress is kept as it was when its question was dealt, so a page that is reloaded (a phone that dropped the tab, another app in between) goes on where it was
  useEffect(() => {
    if (!s || s.over) return;
    saveRun(snapshot(s, tpRef.current, uqRef.current, mode?.timeMs ? Date.now() - t0.current - pausedMs.current : 0));
  }, [s?.index, s?.mode, s?.over]);   // eslint-disable-line react-hooks/exhaustive-deps
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    const run = loadRun(utcDay);
    if (!run) return;
    (async () => {
      setLoading(true);
      try {
        const unit = run.unit ? unitById(run.unit.id) : undefined;
        if (run.unit && !unit) throw new Error('unit');
        const templates = unit ? unit.templates : await buildTemplates(run.tp as Topic, run.s.mode === 'daily');
        const back = restore(run, templates);
        saved.current = false; setPaid(null); setFb(null); setTyped('');
        uqRef.current = run.unit; setUq(run.unit); tpRef.current = run.tp;
        prevBest.current = save.best[run.s.mode] ?? 0;
        t0.current = Date.now() - run.elapsed; pausedMs.current = 0; pausedAt.current = 0;
        setS(back);
      } catch { clearRun(); }
      setLoading(false);
    })();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // the Quickfire clock stands still while the page is out of sight
  useEffect(() => {
    let hiddenAt = 0;
    const h = () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt) { if (!pausedAt.current) pausedMs.current += Date.now() - hiddenAt; hiddenAt = 0; } };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);

  const answer = (input: string) => {
    if (!s || !s.q || fb || s.over) return;
    const r = submit(s, input, save.accept[String(questionKey(s.q))]);
    pausedAt.current = Date.now();
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();   // (an answered, now disabled, button must not keep the keys)
    const mine = mineText(s.q.answer, input);   // what the player gave, as text
    setFb({ v: r.verdict, text: answerText(s.q), mine, raw: input });
    setS(r.s);
    setTyped('');
  };
  const sendChallenge = (v: 'also' | 'wrong' | 'unclear', note: string) => {
    if (!s?.q || !fb) return;
    const typed = typedKind(s.q.answer) && fb.v === 'wrong' && v === 'also';
    actions.challengeQuiz({ f: promptKey(s.q), k: questionKey(s.q), t: s.q.templateId, p: s.q.prompt.slice(0, 140), a: fb.text.slice(0, 100), m: fb.mine.slice(0, 80), v, n: note }, typed ? canon(fb.mine) : undefined);
    setChallenging(false); setChallenged(v);
    if (typed) { setS(forgive(s)); setFb({ ...fb, v: 'right' }); }   // "my answer is also right": the miss is taken back
  };
  const goNext = () => { if (!s) return; setChallenged(null); if (fb && pausedAt.current) { pausedMs.current += Date.now() - pausedAt.current; pausedAt.current = 0; } setFb(null); if (!s.over) setS(next(s)); };
  const q = s?.q;
  const onKey = (e: KeyboardEvent) => {   // 1-9 pick a choice; Enter moves on after an answer (focus is nowhere once the field is disabled, so this listens on the window)
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Enter always moves on after an answer, wherever focus is (a button that was just clicked is disabled but may keep focus in some browsers); preventDefault stops a focused Next button or the form from also reacting
    if (fb && e.key === 'Enter') { e.preventDefault(); goNext(); return; }
    if (!fb && q?.answer.kind === 'choice' && /^[1-9]$/.test(e.key) && +e.key <= q.answer.options.length) answer(String(+e.key - 1));
  };
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => { const h = (e: KeyboardEvent) => keyRef.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const toMenu = () => { clearRun(); setS(null); if (uqRef.current) setView(uqRef.current.id.startsWith('ma-') ? 'learnMath' : 'learn'); uqRef.current = null; setUq(null); };
  // Back: a round that is over is paid first; a round still running is quit, and a quit round pays nothing (no Mind points, no XP, nothing saved)
  const back = () => { if (s && s.over) saveRound(s); if (s) toMenu(); else navigate('/apps'); };
  const over = !!s?.over && !fb;   // the verdict on the last question is read first

  if (view === 'wn') return <WordNumber onExit={() => setView(null)} />;
  if (view === 'climb') return <WordClimb onExit={() => setView(null)} />;
  if (view === 'nameall') return <NameThemAll onExit={() => setView(null)} />;
  if (view === 'where') return <WhereGame onExit={() => setView(null)} />;
  if (view === 'chain') return <ChainGame onExit={() => setView(null)} />;
  if (view === 'mystery') return <MysteryGame onExit={() => setView(null)} />;
  if (view === 'challenges') return <ChallengeReview onExit={() => setView(null)} />;
  if (view === 'learn') return <Learn onExit={() => setView(null)} onQuiz={beginUnit} />;
  if (view === 'learnMath') return <Learn math onExit={() => setView(null)} onQuiz={beginUnit} />;
  return (
    <div className={`screen qz ${fb ? 'qz-has-bar' : ''}`}>
      {s && <div className="row between qz-top">   {/* (the menu has no Back at the top: it is at the end of the list) */}
        <PixelButton scale={1} variant="red" onClick={back}>{t('back')}</PixelButton>
        {!s.over && <span className="qz-hud" aria-live="off">{t('qzScore', { n: s.score })} · {t('qzStreak', { n: s.streak })}</span>}
      </div>}

      {!s && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-titlerow"><h1 className="title">{t('quiz')}</h1><PixelButton scale={1} size="compact" variant={info ? 'red' : 'green'} className="qz-info" aria-label={t('qzInfo')} aria-pressed={info} onClick={toggleInfo}>i</PixelButton></div>
          {info && <Fit as="p" className="small">{t('qzIntro')}</Fit>}
          <PixelFrame as="section" theme="gold_thin" scale={1} className="qz-sec qz-sec-topic" aria-labelledby="qz-sec-topic">
            <h2 id="qz-sec-topic" className="qz-sec-h">{t('qzSecTopics')}</h2>
            {info && <Fit as="p" className="small qz-sec-d">{t('qzSecTopicsD')}</Fit>}
            <PixelFrame theme="gold_thin" scale={1} className="qz-topicbar">   {/* (all the topics in one row that scrolls sideways, in a frame of its own that reaches past the group's frame) */}
              <div className="qz-topics" role="group" aria-label={t('qzTopic')} ref={topicRow}>
                {TOPICS.map(([v, k]) => <button type="button" key={v} className={`seg ${v === topic ? 'on' : ''}`} aria-pressed={v === topic} onClick={() => setTopic(v)}>{t(k)}</button>)}
              </div>
            </PixelFrame>
            {loading && <ArcadeLoading />}
            {loadErr && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
            <div className="qz-modes">
              {MODES.filter(m => m.id !== 'daily').map(m => (
                <ModeRow key={m.id} title={t(NAME[m.id][0])} best={save.best[m.id] ? t('qzBest', { n: save.best[m.id] }) : undefined} desc={t(NAME[m.id][1])} showDesc={info} disabled={loading} onClick={() => begin(m.id)} />
              ))}
            </div>
          </PixelFrame>

          <PixelFrame as="section" theme="grey_gun" scale={1} className="qz-sec qz-sec-other" aria-labelledby="qz-sec-other">
            <h2 id="qz-sec-other" className="qz-sec-h">{t('qzSecOther')}</h2>
            {info && <Fit as="p" className="small qz-sec-d">{t('qzSecOtherD')}</Fit>}
            <div className="qz-modes">
              <ModeRow title={t('qzDaily')} lines={[...(streakNow > 0 ? [t('qzStreak', { n: streakNow })] : []), ...(save.dayDone === utcDay ? [t('qzDailyPts', { n: save.dayScore })] : [])]} desc={t('qzDailyD')} showDesc={info} disabled={loading} onClick={() => begin('daily')} />
              <ModeRow title={t('qzClimb')} best={save.best.wordle ? t('qzBest', { n: save.best.wordle }) : undefined} desc={t('qzClimbD')} showDesc={info} disabled={loading} onClick={() => setView('climb')} />
              <ModeRow title={t('wnMenu')} best={Object.keys(save.best).some(k => k.startsWith('wn-')) ? t('qzBest', { n: Math.max(...Object.entries(save.best).filter(([k]) => k.startsWith('wn-')).map(([, v]) => v)) }) : undefined} desc={t('wnMenuD')} showDesc={info} onClick={() => setView('wn')} />
              {([['nameall', 'qzNameAll', 'qzNameAllD'], ['chain', 'qzChain', 'qzChainD'], ['mystery', 'qzMystery', 'qzMysteryD'], ['where', 'qzWhere', 'qzWhereD']] as const).map(([v, n, d]) => (
                <ModeRow key={v} title={t(n)} best={save.best[v] ? t('qzBest', { n: save.best[v] }) : undefined} desc={t(d)} showDesc={info} disabled={loading} onClick={() => setView(v)} />
              ))}
              <ModeRow title={t('lrnMenu')} desc={t('lrnMenuD', { n: Object.keys(save.course).filter(k => !k.startsWith('ma-') && !k.startsWith('rh-') && (save.course[k]?.[1] ?? 0) >= PASS_PCT).length })} showDesc={info} disabled={loading} onClick={() => setView('learn')} />
              <ModeRow title={t('lrnMathMenu')} desc={t('lrnMathMenuD', { n: Object.keys(save.course).filter(k => k.startsWith('ma-') && (save.course[k]?.[1] ?? 0) >= PASS_PCT).length })} showDesc={info} disabled={loading} onClick={() => setView('learnMath')} />
              {save.flags.length > 0 && <ModeRow title={t('qzChMenu', { n: save.flags.filter(c => c.s === 'open').length })} desc={t('qzChReviewHint')} showDesc={info} onClick={() => setView('challenges')} />}
            </div>
          </PixelFrame>
          <PixelButton scale={1} variant="red" className="qz-back-bottom" onClick={back}>{t('back')}</PixelButton>   {/* (the list is long: Back is also at its end) */}
        </PixelFrame>
      )}

      {s && q && !over && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          {timeLeft !== null && mode?.timeMs && <div className="qz-clock" role="timer" aria-label={t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}><i style={{ width: `${(timeLeft / mode.timeMs) * 100}%` }} /></div>}
          <div className="qz-hud"><span>{mode?.rounds ? t('qzQuestionOf', { n: s.index, total: mode.rounds }) : t('qzQuestion', { n: s.index })}</span>{timeLeft !== null && <span>{t('qzTimeLeft', { n: Math.ceil(timeLeft / 1000) })}</span>}
            {!fb && q.domain === 'math' && <PixelButton scale={1} size="compact" variant={padId === q.id ? 'red' : 'green'} aria-label={t('qzPad')} aria-pressed={padId === q.id} onClick={() => setPadId(padId === q.id ? null : q.id)}>{t('qzPad')}</PixelButton>}
            {!fb && hintFor(q) && <PixelButton scale={1} size="compact" variant={hintId === q.id ? 'red' : 'green'} className="qz-info" aria-label={t('qzHint')} aria-pressed={hintId === q.id} onClick={() => setHintId(hintId === q.id ? null : q.id)}>i</PixelButton>}
          </div>
          <p className="qz-prompt" role="heading" aria-level={2}>{q.prompt}</p>
          {!fb && hintId === q.id && <p className="qz-hint" role="note">{hintFor(q)}</p>}
          {!fb && padId === q.id && <Notepad key={q.id} />}
          {q.stimulus?.kind === 'flag' && <Flag id={q.stimulus.id} label={t('qzFlag')} />}
          {q.stimulus?.kind === 'shape' && mapData() && <ShapeView id={q.stimulus.id} map={mapData()!} label={t('qzShape')} />}
          {mode?.dont && !fb && <p className="qz-bobr">{t('qzBobrHidden')}</p>}

          {q.answer.kind === 'choice' ? (
            <div className="qz-choices" role="group" aria-label={q.prompt}>
              {(() => {
                // after the answer: the right option is marked (and outlined), a wrong pick is red; the marks are written too, not only coloured
                const ca = q.answer, chosen = fb ? Number(fb.raw) : -1, right = (i: number) => !!fb && i === ca.correct, wrong = (i: number) => !!fb && i === chosen && i !== ca.correct;
                const look = (i: number) => ({ variant: wrong(i) ? 'red' as const : 'green' as const, className: right(i) ? 'qz-right' : '', 'aria-disabled': fb ? true as const : undefined, 'aria-label': ca.flags ? `${right(i) ? t('qzCorrect') + ' ' : wrong(i) ? t('qzWrong') + ' ' : ''}${t('qzOption', { n: i + 1 })}` : undefined });
                return ca.flags
                  ? ca.flags.map((f, i) => { const l = look(i); return <PixelButton key={f} scale={1} variant={l.variant} className={`qz-flagbtn ${l.className}`} aria-disabled={l['aria-disabled']} aria-label={l['aria-label']} onClick={() => answer(String(i))}><span>{right(i) ? '✓' : wrong(i) ? '✗' : ''}{i + 1}.</span><Flag id={f} /></PixelButton>; })
                  : ca.options.map((o, i) => { const l = look(i); return <PixelButton key={o} scale={1} variant={l.variant} className={l.className} aria-disabled={l['aria-disabled']} onClick={() => answer(String(i))}>{`${right(i) ? '✓ ' : wrong(i) ? '✗ ' : ''}${i + 1}. ${o}`}</PixelButton>; });
              })()}
            </div>
          ) : (q.answer.kind === 'country' || q.answer.kind === 'pin') && mapData() ? (
            <MapGuard key={q.id} fallback={<div className="qz-ch"><p className="qz-fb no" role="alert">{t('qzMapBroke')}</p><PixelButton scale={1} disabled={!!fb} onClick={() => answer('')}>{t('qzMapSkip')}</PixelButton></div>}><QuizMapInput key={q.id} a={q.answer} map={mapData()!} disabled={!!fb} given={fb?.raw ?? ''} onSubmit={answer} /></MapGuard>
          ) : q.answer.kind === 'multi' || q.answer.kind === 'order' || q.answer.kind === 'match' ? (
            <TapInput key={q.id} a={q.answer} disabled={!!fb} given={fb?.raw ?? ''} onSubmit={answer} />
          ) : (
            <form className="qz-form" onSubmit={e => { e.preventDefault(); if (fb) goNext(); else if (typed.trim()) answer(typed); }}>
              <input ref={inputRef} className="qz-input" value={typed} onChange={e => setTyped(e.target.value)} readOnly={!!fb} aria-label={t('qzTypeHere')} placeholder={t('qzTypeHere')}
                inputMode={wantsNumber(q.answer) ? 'numeric' : 'text'} key={q.id} autoComplete="off" autoCapitalize="off" spellCheck={false} data-predict="off" />
              <PixelButton scale={1} type="submit" disabled={!!fb || !typed.trim()}>{t('qzCheck')}</PixelButton>
            </form>
          )}

          {fb && (
            <div role="status" aria-live="polite" className="qz-card qz-feedback" ref={nextRow}>
              <div className="row between qz-verdict">
                <p className={`qz-fb ${fb.v === 'right' ? 'ok' : 'no'}`}>{fb.v === 'right' ? `✓ ${t('qzCorrect')}` : fb.v === 'matched' ? `✗ ${t('qzMatched')}` : `✗ ${t('qzWrong')}`}</p>
                {fb.v !== 'right' && !challenged && <PixelButton scale={1} variant="red" size="compact" onClick={() => setChallenging(true)}>{t('qzChallenge')}</PixelButton>}
              </div>
              {fb.v !== 'right' && fb.mine && <p className="qz-fb">{t('qzYourAnswer', { a: fb.mine })}</p>}
              {fb.v !== 'right' && fb.v !== 'matched' && <p className="qz-fb">{t(q.answer.kind === 'word' ? 'qzForExample' : 'qzAnswerWas', { a: fb.text })}</p>}
              {s.q && mode?.dont && s.bobrPick && <p className="qz-bobr">{t('qzBobrPicked', { a: q.answer.kind === 'set' ? (q.answer.show?.[s.bobrPick] ?? s.bobrPick) : s.bobrPick })}</p>}
              <p className="qz-why">{q.explanation}</p>
              {challenged && <p className="small qz-bobr">{t(challenged === 'also' ? 'qzChAlsoDone' : 'qzChSaved')}</p>}
              <div className="qz-nextbar">
                <PixelButton scale={1} onClick={goNext}>{s.over ? t('qzDone') : t('qzNext')}</PixelButton>
              </div>
              <QuizChallenge key={q.id} open={challenging} q={q} shown={fb.text} mine={fb.mine} canAlso={typedKind(q.answer) && fb.v === 'wrong'} onClose={() => setChallenging(false)} onSend={sendChallenge} />
            </div>
          )}
        </PixelFrame>
      )}

      {s?.over && !fb && (
        <PixelFrame theme={STONE} scale={1} className="qz-card" role="status">
          <h1 className="title">{t('qzDone')}</h1>
          <div className="qz-sum">
            <span>{t('qzSummary', { correct: s.correct, n: s.answered })}</span>
            <span>{t('qzScore', { n: s.score })}</span>
            <span>{t('qzStreak', { n: s.bestStreak })}</span>
            {paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}
            {paid !== null && finishMind(s) > 0 && <span className="qz-gold">{t('qzMindPaid', { n: finishMind(s) })}</span>}
            {s.score > prevBest.current && s.score > 0 && <span className="qz-gold">{t('qzNewBest')}</span>}
            {uq?.counts && s.answered >= UNIT_QUESTIONS && (() => { const pct = Math.round((100 * s.correct) / s.answered); return <span className={`qz-fb ${pct >= PASS_PCT ? 'ok' : 'no'}`}>{pct >= PASS_PCT ? t('lrnPassed', { n: pct }) : t('lrnFailed', { n: pct, pass: PASS_PCT })}</span>; })()}
          </div>
          <div className="row">
            <PixelButton scale={1} onClick={() => (uq ? beginUnit(uq.id, uq.counts) : begin(s.mode === 'daily' ? 'classic' : s.mode))}>{t('qzAgain')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={toMenu}>{t('qzMenu')}</PixelButton>
          </div>
        </PixelFrame>
      )}
    </div>
  );
}
