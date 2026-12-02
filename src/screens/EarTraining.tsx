import { useEffect, useState } from 'react';
import type { DrumAudio } from '../audio/drums';
import { useI18n } from '../i18n/useT';
import { barOf, makeDictation, makeSpot, scoreDictation, type Dictation, type DictationScore, type Spot } from '../rhythm/ear';
import { grooveBpm, grooveById } from '../rhythm/patterns';
import { playBar } from '../rhythm/playbar';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { StaticBar } from './NotationView';
import { Stepper } from './RhythmUi';
import { STONE } from './RhythmView';

const LevelRow = ({ level, set }: { level: number; set: (n: number) => void }) => {
  const { t } = useI18n();
  return <div className="ear-level"><Stepper label="-" onStep={() => set(Math.max(1, level - 1))} /><span className="small">{t('rhLevel', { n: level })}</span><Stepper label="+" onStep={() => set(Math.min(12, level + 1))} /></div>;
};

/** Rhythm dictation: hear a bar, then mark where the notes are on the grid. */
export function Dictation({ groove, audio }: { groove: string; audio: () => DrumAudio }) {
  const { t } = useI18n();
  const g = grooveById(groove), bpm = grooveBpm(g, 80);
  const [level, setLevel] = useState(3);
  const [d, setD] = useState<Dictation>(() => makeDictation(g, 3));
  const [ans, setAns] = useState<Set<number>>(new Set());
  const [res, setRes] = useState<DictationScore | null>(null);
  const [stats, setStats] = useState({ n: 0, sum: 0 });
  const fresh = () => { setD(makeDictation(g, level)); setAns(new Set()); setRes(null); };
  useEffect(() => { fresh(); }, [groove, level]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hear = () => { const a = audio(); if (a.ctx) playBar(a, g, barOf(g, d.level, d.onsets), bpm); };
  const toggle = (c: number) => { if (res) return; setAns(s => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; }); };
  const check = () => { const r = scoreDictation(d, ans); setRes(r); setStats(s => ({ n: s.n + 1, sum: s.sum + r.pct })); };
  const want = new Set(d.onsets.map(s => Math.round(s / d.grid)));
  return (
    <div className="ear">
      <LevelRow level={level} set={setLevel} />
      <PixelFrame theme={STONE} scale={1} className="card ear-card">
        <div className="ear-grid" style={{ gridTemplateColumns: `repeat(${d.cells}, minmax(0, 1fr))` }}>
          {Array.from({ length: d.cells }, (_, c) => {
            const on = ans.has(c), kind = res ? (on && want.has(c) ? 'right' : on ? 'extra' : want.has(c) ? 'missed' : '') : on ? 'on' : '';
            return <button key={c} type="button" className={`ear-cell ${kind} ${(c * d.grid) % g.ppulse === 0 ? 'beat' : ''}`} aria-pressed={on} aria-label={`${c + 1}`} onClick={() => toggle(c)} />;
          })}
        </div>
        {res && <StaticBar bar={barOf(g, d.level, d.onsets)} groove={g} />}
        {res && <div className={`small ${res.pct >= 70 ? 'rhd-ok' : 'rhd-no'}`}>{t('rhScore', { pct: res.pct })}</div>}
        {stats.n > 0 && <div className="muted small">{t('rhSession')}: {Math.round(stats.sum / stats.n)}% · {stats.n}</div>}
      </PixelFrame>
      <div className="rh-ctl">
        <PixelButton scale={1} size="compact" onClick={hear}>{t('rhHear')}</PixelButton>
        {res ? <PixelButton scale={1} size="compact" onClick={fresh}>{t('rhNextBar')}</PixelButton> : <PixelButton scale={1} size="compact" disabled={ans.size === 0} onClick={check}>{t('rhCheck')}</PixelButton>}
      </div>
    </div>
  );
}

/** Spot the difference: two bars, one after the other. Are they the same? */
export function SpotDifference({ groove, audio }: { groove: string; audio: () => DrumAudio }) {
  const { t } = useI18n();
  const g = grooveById(groove), bpm = grooveBpm(g, 80);
  const [level, setLevel] = useState(3);
  const [spot, setSpot] = useState<Spot>(() => makeSpot(g, 3));
  const [guess, setGuess] = useState<boolean | null>(null);
  const [stats, setStats] = useState({ n: 0, right: 0, streak: 0 });
  const fresh = () => { setSpot(makeSpot(g, level)); setGuess(null); };
  useEffect(() => { fresh(); }, [groove, level]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hear = () => {
    const a = audio();
    if (!a.ctx) return;
    const stepDur = 60 / bpm / g.ppulse, t0 = a.now() + 0.15, dur = g.steps * stepDur;
    playBar(a, g, barOf(g, level, spot.a), bpm, { at: t0 });
    playBar(a, g, barOf(g, level, spot.b), bpm, { at: t0 + dur + 0.4 });
  };
  const answer = (same: boolean) => { if (guess !== null) return; const ok = same === spot.same; setGuess(same); setStats(s => ({ n: s.n + 1, right: s.right + (ok ? 1 : 0), streak: ok ? s.streak + 1 : 0 })); };
  const ok = guess !== null && guess === spot.same;
  return (
    <div className="ear">
      <LevelRow level={level} set={setLevel} />
      <PixelFrame theme={STONE} scale={1} className="card ear-card">
        {guess === null ? <div className="ear-hint small">A → B</div> : (
          <>
            <div className={ok ? 'rhd-ok' : 'rhd-no'}>{t(ok ? 'rhCorrect' : 'rhNotQuite')} {spot.same ? `(${t('rhSame')})` : `(${t('rhDifferent')})`}</div>
            <StaticBar bar={barOf(g, level, spot.a)} groove={g} />
            <StaticBar bar={barOf(g, level, spot.b)} groove={g} />
          </>
        )}
        <div className="muted small">{stats.right}/{stats.n} · {t('rhStreakN', { n: stats.streak })}</div>
      </PixelFrame>
      <div className="rh-ctl">
        <PixelButton scale={1} size="compact" onClick={hear}>{t('rhHear')}</PixelButton>
        {guess === null ? <>
          <PixelButton scale={1} size="compact" onClick={() => answer(true)}>{t('rhSame')}</PixelButton>
          <PixelButton scale={1} size="compact" onClick={() => answer(false)}>{t('rhDifferent')}</PixelButton>
        </> : <PixelButton scale={1} size="compact" onClick={fresh}>{t('rhNextBar')}</PixelButton>}
      </div>
    </div>
  );
}
