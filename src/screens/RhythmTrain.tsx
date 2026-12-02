import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../data/hooks';
import { DrumAudio } from '../audio/drums';
import { useI18n } from '../i18n/useT';
import type { Key } from '../i18n';
import type { Drill } from '../rhythm/course';
import { pulseBar } from '../rhythm/ear';
import { tempoName } from '../rhythm/levels';
import { grooveById } from '../rhythm/patterns';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { Dictation, SpotDifference } from './EarTraining';
import { RhythmDrill } from './RhythmDrill';
import { GroovePicker, InfoButton, Stepper, useInfo } from './RhythmUi';
import { STONE } from './RhythmView';
import { TwoDrill } from './TwoDrill';
import './rhythm.css';

type Ex = 'dictation' | 'spot' | 'clock' | 'two' | 'ramp';
const EXERCISES: { id: Ex; name: Key; hint: Key }[] = [
  { id: 'dictation', name: 'rhDictation', hint: 'rhDictationHint' },
  { id: 'spot', name: 'rhSpot', hint: 'rhSpotHint' },
  { id: 'clock', name: 'rhClock', hint: 'rhClockHint' },
  { id: 'two', name: 'rhTwo', hint: 'rhTwoHint' },
  { id: 'ramp', name: 'rhRamp', hint: 'rhRampHint' },
];
const CLOCK_BARS = 12, CLOCK_LOUD = 4, RAMP_BARS = 8, RAMP_SPAN = 30;

/** Ear and feel training: dictation, spot the difference, inner clock, two hands, tempo change. One list, one exercise at a time. */
export function RhythmTrain({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const volume = useAppState(s => s.settings.volume);
  const offsetMs = useAppState(s => s.rhythm.offsetMs);
  const [ex, setEx] = useState<Ex | null>(null);
  const [groove, setGroove] = useState('rock');
  const [bpm, setBpm] = useState(80);
  const [faster, setFaster] = useState(true);
  const [clickStays, setClickStays] = useState(true);
  const [info, toggleInfo] = useInfo();
  const audio = useRef<DrumAudio | null>(null);
  const getAudio = useCallback(() => { if (!audio.current) audio.current = new DrumAudio(); const a = audio.current; a.ensure(); a.setVolume(volume); a.offsetMs = offsetMs; return a; }, [volume, offsetMs]);
  useEffect(() => () => { audio.current?.close(); audio.current = null; }, []);
  const gr = grooveById(groove);

  const drill: Drill | null = useMemo(() => {
    const bar = pulseBar(gr);
    if (ex === 'clock') return { bars: Array(CLOCK_BARS).fill(bar), listen: false, silentFrom: CLOCK_LOUD };
    if (ex === 'ramp') {
      const to = Math.max(40, Math.min(200, faster ? bpm + RAMP_SPAN : bpm - RAMP_SPAN));
      return { bars: Array(RAMP_BARS).fill(bar), listen: false, ramp: [bpm, to] as [number, number], ...(clickStays ? {} : { silentFrom: 3 }) };
    }
    return null;
  }, [ex, gr, bpm, faster, clickStays]);

  const back = () => { audio.current?.stopAll(); if (ex) setEx(null); else onExit(); };
  const hint = ex ? EXERCISES.find(e => e.id === ex)!.hint : null;
  const tempo = (ex === 'clock' || ex === 'ramp') && (
    <div className="rh-steppers rh-practice">
      <div className="rh-stepper">
        <span className="small rh-tempo">{tempoName(bpm)}</span>
        <div className="rh-stepbtns"><Stepper label="-" onStep={() => setBpm(b => Math.max(40, b - 1))} /><Stepper label="+" onStep={() => setBpm(b => Math.min(200, b + 1))} /></div>
        <span className="small">{t('rhBpm', { n: bpm })}</span>
      </div>
      {ex === 'ramp' && (
        <div className="rh-stepper">
          <div className="rh-cues">
            <button className={`seg ${faster ? 'on' : ''}`} onClick={() => setFaster(true)}>{t('rhFaster')}</button>
            <button className={`seg ${!faster ? 'on' : ''}`} onClick={() => setFaster(false)}>{t('rhSlower')}</button>
          </div>
          <div className="rh-cues">
            <button className={`seg ${clickStays ? 'on' : ''}`} onClick={() => setClickStays(true)}>{t('rhClickStays')}</button>
            <button className={`seg ${!clickStays ? 'on' : ''}`} onClick={() => setClickStays(false)}>{t('rhClickFades')}</button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="screen rh rhc">
      <div className="rh-top">
        <PixelButton scale={1} size="compact" variant="red" onClick={back}>{t('back')}</PixelButton>
        <h1 className="title">{ex ? t(EXERCISES.find(e => e.id === ex)!.name) : t('rhTrain')}</h1>
        <InfoButton info={info} toggle={toggleInfo} />
      </div>
      {info && <div className="muted small">{hint ? t(hint) : t('rhTrainHint')}</div>}
      {!ex ? (
        <div className="rhc-body">
          <PixelFrame theme={STONE} scale={1} className="card rh-menu">
            <GroovePicker value={groove} onChange={setGroove} label={t('rhGroove')} />
            {EXERCISES.map(e => (
              <div key={e.id} className="rh-mode">
                <div className="rh-modehead"><h2 className="subtitle">{t(e.name)}</h2><PixelButton scale={1} size="compact" onClick={() => setEx(e.id)}>{t('rhStart')}</PixelButton></div>
                {info && <div className="muted small">{t(e.hint)}</div>}
              </div>
            ))}
          </PixelFrame>
        </div>
      ) : (
        <div className="rhc-body">
          {tempo}
          {ex === 'dictation' && <Dictation groove={groove} audio={getAudio} />}
          {ex === 'spot' && <SpotDifference groove={groove} audio={getAudio} />}
          {ex === 'two' && <TwoDrill groove={groove} bpm={Math.min(gr.bpm[1], Math.max(gr.bpm[0], 70))} audio={getAudio} />}
          {drill && <RhythmDrill groove={groove} bpm={bpm} drill={drill} graded={false} audio={getAudio} />}
        </div>
      )}
    </div>
  );
}
