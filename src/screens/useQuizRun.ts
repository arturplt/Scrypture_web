import { uiPlay } from '../audio/uiSound';
import { eventHeld } from '../ui/eventHold';
import { useEffect, useRef, useState } from 'react';
import { actions, store, useAppState } from '../data/hooks';
import { dayBefore, masteryWeights } from '../domain';
import { useNow } from '../hooks';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import { loadWords, wordTemplates } from '../quiz/words';
import { loadMap, mapTemplates } from '../quiz/maps';
import { geoTemplates, loadGeo } from '../quiz/geo';
import { FALLACIES_TOPIC, GENERAL, SCIENCE, THINKING_TOPIC } from '../quiz/generate';
import { unitById } from '../quiz/lore/curriculum';
import { dailyWeights } from '../quiz/daily';
import { clearRun, loadRun, restore, saveRun, snapshot } from '../quiz/resume';
import { MATH } from '../quiz/math';
import type { Template } from '../quiz/types';
import { answerText, finish, mineText, questionKey, SEEN_MAX, SUBJECTS_MAX, modeOf, next, startSession, submit, type ModeId, type Session, type Verdict } from '../quiz/session';

export const UNIT_QUESTIONS = 10;   // a unit quiz counts only when all ten are answered
export type Topic = 'mix' | 'math' | 'geo' | 'science' | 'general' | 'fallacies' | 'thinking' | 'words';
const readTopic = (): Topic => { try { const v = localStorage.getItem('quizTopic'); return v === 'math' || v === 'geo' || v === 'science' || v === 'general' || v === 'fallacies' || v === 'thinking' || v === 'words' || v === 'mix' ? v : 'general'; } catch { return 'general'; } };

/** The subjects asked in earlier rounds (see the session): kept on this device, so what you have answered comes up less often next time. */
const readSubjects = (): number[] => { try { const v = JSON.parse(localStorage.getItem('quizSubjects') ?? '[]'); return Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'number').slice(-SUBJECTS_MAX) : []; } catch { return []; } };
const readSeen = (): number[] => { try { const v = JSON.parse(localStorage.getItem('quizSeen') ?? '[]'); return Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'number').slice(-SEEN_MAX) : []; } catch { return []; } };
export const NAME: Record<ModeId, [Key, Key]> = { classic: ['qzModeClassic', 'qzModeClassicD'], last: ['qzModeLast', 'qzModeLastD'], quick: ['qzModeQuick', 'qzModeQuickD'], dont: ['qzModeDont', 'qzModeDontD'], daily: ['qzDaily', 'qzDailyD'], review: ['qzReview', 'qzReviewD'] };

/** A quiz round: the session, the verdict, the clock, saving and resuming. Used by Mind Arcade and by the pen. */
export function useQuizRun() {
  const { t } = useI18n();
  const level = useAppState(s => s.stats.level);
  const save = useAppState(s => s.quiz);
  const now = useNow(250);
  const [s, setS] = useState<Session | null>(null);
  const [fb, setFb] = useState<{ v: Verdict; text: string; mine: string; raw: string } | null>(null);   // the verdict on the current question, until Next
  const [typed, setTyped] = useState('');
  const [topic, setTopicState] = useState<Topic>(readTopic);
  const [uq, setUq] = useState<{ id: string; counts: boolean } | null>(null), uqRef = useRef<{ id: string; counts: boolean } | null>(null);   // the course unit whose quiz is being played; `counts`: its result counts toward the course
  const [loading, setLoading] = useState(false), [loadErr, setLoadErr] = useState(false);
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
    const h = () => { if (document.hidden || eventHeld()) hiddenAt ||= Date.now(); else if (hiddenAt) { if (!pausedAt.current) pausedMs.current += Date.now() - hiddenAt; hiddenAt = 0; } };   // (also while an achievement or level-up is on the screen)
    document.addEventListener('visibilitychange', h);
    const off = store.subscribe(h);
    return () => { document.removeEventListener('visibilitychange', h); off(); };
  }, []);

  const answer = (input: string) => {
    if (!s || !s.q || fb || s.over) return;
    const r = submit(s, input, save.accept[String(questionKey(s.q))]);
    uiPlay(r.verdict === 'right' ? 'right' : 'wrong', r.s.streak / 8);
    pausedAt.current = Date.now();
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();   // (an answered, now disabled, button must not keep the keys)
    const mine = mineText(s.q.answer, input);   // what the player gave, as text
    setFb({ v: r.verdict, text: answerText(s.q), mine, raw: input });
    setS(r.s);
    setTyped('');
  };
  const goNext = () => { if (!s) return; if (fb && pausedAt.current) { pausedMs.current += Date.now() - pausedAt.current; pausedAt.current = 0; } setFb(null); if (!s.over) setS(next(s)); };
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

  const toMenu = (): { id: string; counts: boolean } | null => { const unit = uqRef.current; clearRun(); setS(null); uqRef.current = null; setUq(null); return unit; };

  return { save, s, setS, fb, setFb, typed, setTyped, topic, setTopic, loading, loadErr, uq, paid, prevBest, inputRef, mode, utcDay, streakNow, begin, beginUnit, timeLeft, saveRound, answer, goNext, q, toMenu };
}
