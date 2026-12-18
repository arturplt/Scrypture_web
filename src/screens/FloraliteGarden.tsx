import { useMemo, useState, type ReactNode } from 'react';
import { actions, useAppState } from '../data/hooks';
import { GROWTH, SEASON_NAMES, ageAt, calendarDay, harvestReady, plant as startGrowth, poseAt, seasonOf, type GrowState } from '../domain/flora/growth';
import { LIFE_STAGES, stageUrl } from '../domain/lifeStages';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelSlider } from '../ui/PixelSlider';
import './floralite.css';

/** What picking each harvest plant gives (once each time it is ripe): fruit is a berry, the others hay. */
const REWARD: Record<string, 'berry' | 'hay'> = { 'GROW-005': 'berry', 'GROW-006': 'berry', 'GROW-007': 'berry', 'GROW-008': 'berry', 'GROW-014': 'hay', 'GROW-015': 'hay' };
const ART = new Map(LIFE_STAGES.map(s => [s.id, s]));
const NONE: Record<string, GrowState> = {};

/** Floralite's garden: the pack's sixteen growth-stage plants. Plant one, and it grows by the calendar (only in the seasons it grows in); a ripe one can be picked once. */
export function FloraliteGarden({ modes }: { modes: ReactNode }) {
  const { t } = useI18n();
  const growth = useAppState(s => s.settings.pen?.growth) ?? NONE;
  const today = calendarDay(Date.now()), [ahead, setAhead] = useState(0);
  const day = today + ahead, season = seasonOf(day);   // (`ahead` days: a look into the future, nothing is saved)
  const rows = useMemo(() => GROWTH, []);
  return (
    <div className="screen fl">
      {modes}
      <PixelFrame theme="gold_thick" scale={1} className="card fl-panel">
        <div className="small">{t('flGSeason', { s: SEASON_NAMES[season] })}</div>
        <div className="fl-row">
          <div className="row between small"><span>{t('flGAhead')}</span><b>{ahead === 0 ? t('flGToday') : t('flGDays', { n: ahead })}</b></div>
          <PixelSlider min={0} max={365} step={1} value={ahead} onChange={setAhead} label={t('flGAhead')} valueText={String(ahead)} />
        </div>
        {ahead > 0 && <div className="small">{t('flGPreview')}</div>}
      </PixelFrame>
      {rows.map(spec => {
        const saved = growth[spec.id], s = saved ?? (ahead > 0 ? startGrowth(today) : undefined), art = ART.get(spec.id);
        const pose = s ? poseAt(spec, s, day) : 0, ripe = !!saved && ahead === 0 && harvestReady(spec, saved, day), asleep = !spec.grows.includes(season);
        const age = s ? ageAt(spec, s, day) : 0, lo = pose === 0 ? 0 : spec.days[pose - 1], hi = pose === 3 ? spec.days[2] : spec.days[pose];
        const next = s && pose < 3 ? hi - age : 0, frac = pose === 3 ? 1 : Math.max(0, Math.min(1, (age - lo) / (hi - lo)));
        return (
          <PixelFrame key={spec.id} theme="gold_thick" scale={1} className="card fl-panel">
            <div className="row between"><b>{spec.name}</b><span className="small">{saved ? t('flGAge', { n: ageAt(spec, saved, today) }) : s ? t('flGIfPlanted') : t('flGNone')}</span></div>
            {art && (
              <div className="gd-poses">
                {spec.poses.map((label, i) => (
                  <div key={i} className={`gd-pose${s && i === pose ? ' gd-now' : ''}${!s || i > pose ? ' gd-later' : ''}`}>
                    <div className="wb-sprite wb-still" role="img" aria-label={label} style={{ width: art.cell[0] * 2, height: art.h[0] * 2, backgroundImage: `url(${stageUrl(spec.id, 0)})`, backgroundSize: `${art.cell[0] * 8}px ${art.h[0] * 2}px`, backgroundPositionX: -i * art.cell[0] * 2 }} />
                    <span className="wb-name">{label}</span>
                  </div>
                ))}
              </div>
            )}
            {s && <div className="gd-bar" role="progressbar" aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${frac * 100}%` }} /></div>}
            <div className="small">{s && next > 0 ? (asleep ? t('flGResting') : t('flGNext', { n: next })) : s ? t('flGGrown') : ''}</div>
            <div className="row fl-buttons">
              {!saved && <PixelButton scale={1} size="compact" onClick={() => actions.plantGrowth(spec.id)}>{t('flGPlant')}</PixelButton>}
              {saved && spec.harvest && <PixelButton scale={1} size="compact" variant={ripe ? 'green' : 'red'} disabled={!ripe} onClick={() => { if (actions.pickGrowth(spec.id)) actions.addItem(REWARD[spec.id] ?? 'hay', 1); }}>{t('flGPick')}</PixelButton>}
            </div>
          </PixelFrame>
        );
      })}
    </div>
  );
}
