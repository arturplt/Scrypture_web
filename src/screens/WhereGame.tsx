import { uiPlay } from '../audio/uiSound';
import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { loadGeo, type GeoData } from '../quiz/geo';
import { loadMap, type MapData } from '../quiz/maps';
import { CLOSE_KM, cluesOf, kmBetween, MAX_POINTS, pickPlaces, placesOf, ROUNDS, scoreFor, type Place } from '../quiz/where';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { Flag } from './quizinputs';
import { QuizMapInput } from './QuizMap';
import { useReveal, useScrollTop } from './useReveal';

const STONE = 'grey_stone_chiseld';
interface Game { places: Place[]; n: number; shown: number; guess: string | null; km: number; pts: number; total: number; close: number; done: number; over: boolean }

/**
 * Where in the World?: a hidden city or capital, shown by clues: first what kind of place it is, then the flag of its country. Put a pin on the world map; the nearer the pin
 * and the fewer clues you asked for, the more points (up to 5000 a round). The map and pin are the ones the pin questions use.
 */
export function WhereGame({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const best = useAppState(s => s.quiz.best.where ?? 0);
  const [geo, setGeo] = useState<GeoData | null>(null), [map, setMap] = useState<MapData | null>(null), [failed, setFailed] = useState(false);
  const [g, setG] = useState<Game | null>(null), [paid, setPaid] = useState<number | null>(null);
  const saved = useRef(false), prevBest = useRef(0);
  useEffect(() => { Promise.all([loadGeo(), loadMap()]).then(([a, b]) => { setGeo(a); setMap(b); }).catch(() => setFailed(true)); }, []);
  useScrollTop(g?.n);
  const resultRef = useReveal<HTMLDivElement>(!!g?.guess);   // after a guess, scroll so the result and Next are on screen

  const byId = geo ? new Map(geo.countries.map(c => [c.id, c])) : null;
  const begin = () => { saved.current = false; setPaid(null); prevBest.current = best; setG({ places: pickPlaces(placesOf(geo!.countries, map!), `${Date.now()}`), n: 0, shown: 1, guess: null, km: 0, pts: 0, total: 0, close: 0, done: 0, over: false }); };

  const save = (x: Game) => {
    if (saved.current || x.done === 0) return;
    saved.current = true;
    const xp = actions.finishQuiz({ mode: 'where', score: x.total, answered: x.done, correct: x.close, bestStreak: x.close, tally: { 'where.place': [x.done, x.close] } });
    setPaid(xp); actions.bobrSays(t('chatQuizDone', { correct: x.close, n: x.done, xp }));
  };
  const guess = (input: string) => {
    if (!g || g.guess) return;
    const p = input.split(',').map(Number), place = g.places[g.n], km = kmBetween(place, p[0], p[1]), pts = scoreFor(km, g.shown);
    uiPlay(km <= CLOSE_KM ? 'right' : 'wrong', pts / MAX_POINTS[0]);
    setG({ ...g, guess: input, km, pts, total: g.total + pts, close: g.close + (km <= CLOSE_KM ? 1 : 0), done: g.done + 1 });
  };
  const next = () => {
    if (!g?.guess) return;
    if (g.n + 1 >= ROUNDS) { const f = { ...g, over: true }; setG(f); save(f); return; }
    setG({ ...g, n: g.n + 1, shown: 1, guess: null, km: 0, pts: 0 });
  };
  const leave = () => onExit();   // (leaving a game that is not over pays nothing)
  const ref = useRef(next); ref.current = next;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); ref.current(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const place = g && !g.over ? g.places[g.n] : null, clues = place && byId ? cluesOf(place, byId) : [];
  return (
    <div className={`screen qz ${g?.guess && !g.over ? 'qz-has-bar' : ''}`}>
      <div className="row between qz-top">
        <PixelButton scale={1} variant="red" onClick={leave}>{t('back')}</PixelButton>
        {g && !g.over && <span className="qz-hud">{t('qzScore', { n: g.total })}</span>}
      </div>
      {!g && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <h1 className="title">{t('qzWhere')}</h1>
          <p className="small">{t('qzWhereIntro', { n: ROUNDS, max: MAX_POINTS[0] })}</p>
          {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
          {!geo && !failed && <p className="small" role="status">{t('qzLoading')}</p>}
          {best > 0 && <p className="small">{t('qzBest', { n: best })}</p>}
          <PixelButton scale={1} disabled={!geo || !map} onClick={begin}>{t('qzStart')}</PixelButton>
        </PixelFrame>
      )}
      {g && place && map && (
        <PixelFrame theme={STONE} scale={1} className="qz-card">
          <div className="qz-hud"><span>{t('qzWhereRound', { n: g.n + 1, total: ROUNDS })}</span><span>{g.guess ? '' : t('qzMysteryWorth', { n: MAX_POINTS[g.shown - 1] })}</span></div>
          <ol className="qz-clues">
            {clues.slice(0, g.shown).map((c, i) => <li key={i}>{c.kind === 'text' ? c.text : <Flag id={c.id} label={t('qzFlag')} />}</li>)}
          </ol>
          {!g.guess && <div className="row"><PixelButton scale={1} variant="red" disabled={g.shown >= clues.length} onClick={() => setG({ ...g, shown: g.shown + 1 })}>{t('qzMysteryClue')}</PixelButton></div>}
          <QuizMapInput key={`${g.n}`} a={{ kind: 'pin', lat: place.lat, lon: place.lon, tolKm: 0, label: place.name, region: g.shown >= 3 ? place.country.cont : 'WORLD' }}   /* (the continent is the third clue: from then on "Region" takes you there) */ map={map} disabled={!!g.guess} given={g.guess ?? ''} onSubmit={guess} />
          {g.guess && (
            <div className="qz-card qz-feedback" role="status" ref={resultRef}>
              <p className={`qz-fb ${g.km <= CLOSE_KM ? 'ok' : 'no'}`}>{g.km <= CLOSE_KM ? '✓ ' : '✗ '}{t('qzWhereAway', { km: Math.round(g.km).toLocaleString('en'), pts: g.pts })}</p>
              <p className="qz-why">{t('qzWhereWas', { place: place.name, country: place.country.name })}</p>
            </div>
          )}
        </PixelFrame>
      )}
      {g?.over && (
        <PixelFrame theme={STONE} scale={1} className="qz-card" role="status">
          <h1 className="title">{t('qzDone')}</h1>
          <div className="qz-sum">
            <span>{t('qzWhereTotal', { n: g.total, max: MAX_POINTS[0] * ROUNDS })}</span>
            <span>{t('qzWhereClose', { n: g.close, total: ROUNDS, km: CLOSE_KM })}</span>
            {paid !== null && paid > 0 && <span className="qz-gold">{t('qzXpPaid', { xp: paid })}</span>}
            {g.total > prevBest.current && <span className="qz-gold">{t('qzNewBest')}</span>}
          </div>
          <div className="row"><PixelButton scale={1} onClick={begin}>{t('qzAgain')}</PixelButton><PixelButton scale={1} variant="red" onClick={onExit}>{t('qzMenu')}</PixelButton></div>
        </PixelFrame>
      )}
      {g?.guess && !g.over && <div className="qz-nextbar"><PixelButton scale={1} onClick={next}>{g.n + 1 >= ROUNDS ? t('qzDone') : t('qzNext')}</PixelButton></div>}
    </div>
  );
}
