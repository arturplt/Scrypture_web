import { useCallback, useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { DrumAudio } from '../audio/drums';
import { useI18n } from '../i18n/useT';
import { RHYTHM_COURSE, checkOpen, lessonsRead, unitOpen, unitPassed, type RCard, type RUnit } from '../rhythm/course';
import { playBar } from '../rhythm/playbar';
import { grooveById } from '../rhythm/patterns';
import { layoutBar } from '../rhythm/notation';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { RhythmDrill } from './RhythmDrill';
import { StaticBar } from './NotationView';
import { STONE } from './RhythmView';
import './rhythm.css';

/** The Rhythm course: the unit list, a unit (its lessons and its Check), and the lesson reader. Back goes one step up. */
export function RhythmCourse({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const course = useAppState(s => s.quiz.course);
  const volume = useAppState(s => s.settings.volume);
  const offsetMs = useAppState(s => s.rhythm.offsetMs);
  const [uid, setUid] = useState<string | null>(null);
  const [lesson, setLesson] = useState<{ n: number; i: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [hearing, setHearing] = useState(false);
  const audio = useRef<DrumAudio | null>(null);
  const getAudio = useCallback(() => { if (!audio.current) audio.current = new DrumAudio(); const a = audio.current; a.ensure(); a.setVolume(volume); a.offsetMs = offsetMs; return a; }, [volume, offsetMs]);
  useEffect(() => () => { audio.current?.close(); audio.current = null; }, []);

  const index = uid ? RHYTHM_COURSE.findIndex(u => u.id === uid) : -1, unit: RUnit | null = index >= 0 ? RHYTHM_COURSE[index] : null;
  const preview = unit ? !unitOpen(course, index) : false;   // a locked unit can be read and tried, but nothing is saved
  const back = () => {
    audio.current?.stopAll(); setHearing(false);
    if (lesson) setLesson(null); else if (checking) setChecking(false); else if (unit) setUid(null); else onExit();
  };

  const hear = (c: RCard, u: RUnit) => {
    const a = getAudio();
    if (!a.ctx || !c.hear || hearing) return;
    const g = grooveById(c.groove ?? u.groove);
    const dur = playBar(a, g, c.hear, u.bpm);
    setHearing(true); window.setTimeout(() => setHearing(false), dur * 1000);
  };

  let body;
  if (!unit) {
    body = (
      <div className="rhc-list">
        {RHYTHM_COURSE.map((u, i) => {
          const open = unitOpen(course, i), passed = unitPassed(course, u.id), best = course[u.id]?.[1] ?? 0;
          return (
            <PixelButton key={u.id} scale={1} size="compact" variant={passed ? 'green' : 'red'} className="rhc-unit" onClick={() => setUid(u.id)} aria-label={u.title}>
              <span className="rhc-mark">{passed ? '✓' : open ? i + 1 : '#'}</span>
              <span className="rhc-title">{u.title}</span>
              <span className="rhc-best">{best ? `${best}%` : ''}</span>
            </PixelButton>
          );
        })}
      </div>
    );
  } else if (checking) {
    body = (
      <div className="rhc-body">
        {preview && <div className="muted small">{t('rhPreviewNote')}</div>}
        <RhythmDrill groove={unit.groove} bpm={unit.bpm} drill={unit.check} graded audio={getAudio} notation
          onDone={pct => { if (!preview) actions.finishRhythmUnit(unit.id, pct); }} />
      </div>
    );
  } else if (lesson) {
    const cards = unit.lessons[lesson.n - 1] ?? [], c = cards[lesson.i], last = lesson.i === cards.length - 1;
    const g = c ? grooveById(c.groove ?? unit.groove) : null;
    body = c && g ? (
      <div className="rhc-body">
        <PixelFrame theme={STONE} scale={1} className="card rhc-card rhc-split">
          <div className="rhc-text">
            <h2 className="subtitle">{c.name}</h2>
            <p className="rhc-def">{c.def}</p>
            {c.ex && <p className="muted small">{c.ex}</p>}
            {c.tip && <p className="rhc-tip small">{c.tip}</p>}
          </div>
          <div className="rhc-widget">
          {c.hear && (
            <div className="rhc-hear">
              <StaticBar bar={c.hear} groove={g} />
              {!layoutBar(c.hear, g) && <div className="muted small">{t('rhDotsOnly')}</div>}
              <PixelButton scale={1} size="compact" variant={hearing ? 'red' : 'green'} onClick={() => hear(c, unit)} aria-label={t('rhHear')}>
                <svg viewBox="0 0 10 10" width="1em" height="1em" aria-hidden><path d="M2 1 L9 5 L2 9 Z" fill="currentColor" /></svg> {t('rhHear')}
              </PixelButton>
            </div>
          )}
          {c.try && <RhythmDrill key={`${unit.id}-${lesson.n}-${lesson.i}`} groove={c.groove ?? unit.groove} bpm={unit.bpm} drill={c.try} graded={false} audio={getAudio} notation />}
          </div>
        </PixelFrame>
        <div className="rhc-nav">
          <PixelButton scale={1} size="compact" disabled={lesson.i === 0} onClick={() => setLesson({ n: lesson.n, i: lesson.i - 1 })}>{t('rhPrev')}</PixelButton>
          <span className="small">{lesson.i + 1}/{cards.length}</span>
          {last
            ? <PixelButton scale={1} size="compact" onClick={() => { if (!preview) actions.readLesson(unit.id, lesson.n - 1, unit.lessons.length); setLesson(null); }}>{t('rhFinish')}</PixelButton>
            : <PixelButton scale={1} size="compact" onClick={() => setLesson({ n: lesson.n, i: lesson.i + 1 })}>{t('rhNext')}</PixelButton>}
        </div>
      </div>
    ) : null;
  } else {
    const read = lessonsRead(course, unit), ready = preview || checkOpen(course, unit);
    body = (
      <div className="rhc-body">
        <PixelFrame theme={STONE} scale={1} className="card rhc-card rhc-intro">
          <p className="rhc-def">{unit.intro}</p>
          <div className="muted small">{t('rhLessonsRead', { n: read, total: unit.lessons.length })}</div>
          {preview && <div className="muted small">{t('rhLocked', { n: index })}. {t('rhPreviewNote')}</div>}
        </PixelFrame>
        <div className="rhc-unitbtns">
          {unit.lessons.map((l, n) => (
            <PixelButton key={n} scale={1} size="compact" variant={n < read ? 'green' : 'red'} onClick={() => setLesson({ n: n + 1, i: 0 })}>
              {n < read ? '✓ ' : ''}{t('rhLessonN', { n: n + 1 })}: {l.map(c => c.name).join(', ')}
            </PixelButton>
          ))}
          <PixelButton scale={1} size="compact" disabled={!ready} onClick={() => setChecking(true)}>{t('rhCheck')}{course[unit.id]?.[1] ? ` · ${course[unit.id][1]}%` : ''}</PixelButton>
        </div>
      </div>
    );
  }

  return (
    <div className="screen rh rhc">
      <div className="rh-top">
        <PixelButton scale={1} size="compact" variant="red" onClick={back}>{t('back')}</PixelButton>
        <h1 className="title">{unit ? unit.title : t('rhCourse')}</h1>
      </div>
      {body}
    </div>
  );
}
