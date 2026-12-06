/**
 * The ascent guide: while the rocket flies itself to orbit (the `auto` assist: the To orbit button, the O key, the planner's ASCEND) a panel says in plain words which step the flight is
 * on, what the plane is doing and why, how far it has to go, and what to do next. Four steps: turn east, climb, coast to the top, burn sideways to stay up. When the orbit is reached
 * it says what to try next (the planner's Moon window); when the fuel or the path fails it says what to do. It reads the flight a few times a second and never takes a click away.
 */
import { useEffect, useRef, useState } from 'react';
import { usePhoneLayout } from './usePhone';
import type { Key } from '../i18n';

type T = (k: Key, p?: Record<string, string | number>) => string;
export interface AscentRead { on: boolean; phase: 'align' | 'climb' | 'coast' | 'insert' | 'done' | 'fail'; landed: boolean; alt: number; apo: number; peri: number; fuel: number; goal: number; warp: number }
const STEPS = ['align', 'climb', 'coast', 'insert'] as const;
const km = (m: number) => (!Number.isFinite(m) ? '--' : Math.abs(m) >= 10000 ? `${(m / 1000).toFixed(1)}K` : String(Math.round(m)));

export function AscentGuide({ read, t, covered }: { read: () => AscentRead; t: T; covered?: boolean }) {
  const [d, setD] = useState<AscentRead | null>(null), [hidden, setHidden] = useState(false), [open, setOpen] = useState(false), seen = useRef(''), phone = usePhoneLayout() !== 'float';
  useEffect(() => {
    const id = setInterval(() => {
      const r = read(), key = r.on ? (r.landed ? 'wait' : r.phase) : '';
      if (key !== seen.current) { seen.current = key; setHidden(false); setOpen(false); }   // (a new step, or a new ascent: show it again)
      setD(r.on ? r : null);
    }, 250);
    return () => clearInterval(id);
  }, [read]);
  useEffect(() => { if (d?.phase !== 'done') return; const id = setTimeout(() => setHidden(true), 25000); return () => clearTimeout(id); }, [d?.phase]);
  if (!d || hidden || (covered && phone)) return null;   // (a sheet over the picture hides it on a phone)
  const step = d.landed ? -1 : STEPS.indexOf(d.phase as typeof STEPS[number]), word = d.landed ? 'wait' : d.phase;
  const live = d.landed ? '' : `${t('guideAlt')} ${km(d.alt)} · ${t('worldApo')} ${km(d.apo)} · ${t('worldPeri')} ${km(d.peri)} · ${t('worldFuel')} ${d.fuel.toFixed(1)}`;
  const end = d.phase === 'done' || d.phase === 'fail', expanded = !phone || open || end || d.landed;   // (on a phone it is a strip: tap it to read the explanation; the end and the wait show it in full)
  return (
    <div className="wui wui-guide" role="status" aria-live="polite" data-phase={word} data-phone={phone ? 'true' : 'false'} data-open={expanded ? 'true' : 'false'} onPointerDown={phone && !end ? () => setOpen(o => !o) : undefined}>
      <div className="wui-guidehead"><b>{t('guideTitle')}</b>{phone && step >= 0 && !end && <span className="wui-guidenow">{step + 1}/{STEPS.length} {t(`guide_${word}_t` as Key)}</span>}<button type="button" aria-label={t('close')} onPointerDown={e => { e.stopPropagation(); setHidden(true); }}>x</button></div>
      {!end && <div className="wui-guidebar" aria-hidden="true">{STEPS.map((s, i) => <i key={s} data-on={i < step ? 'done' : i === step ? 'now' : 'next'} />)}</div>}
      {expanded && <div className="wui-guidestep">{step >= 0 ? t('guideStep', { n: step + 1, m: STEPS.length }) : ''} {t(`guide_${word}_t` as Key)}</div>}
      {expanded && <div className="wui-guidetext">{t(`guide_${word}` as Key, { goal: km(d.goal), apo: km(d.apo), peri: km(d.peri) })}</div>}
      {live && <div className="wui-guidelive">{live}{d.warp > 1 ? ` · x${d.warp}` : ''}</div>}
      {expanded && !end && !d.landed && <div className="wui-guidetip">{t('guideWarpTip')}</div>}
    </div>
  );
}
