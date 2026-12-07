/**
 * The altitude bar: a thin vertical strip that shows how high the plane is inside the air. The strip is shaded by the air's density at each height (bright and blue at the ground,
 * black where the air gives out), a line marks the top of the air (an orbit above it counts), a pointer rides at the plane's height and the figures say the height and how thick the
 * air is there. On a world with no air (the moon) the strip is plain dark and says so. Reads the live orbit constants (`ORBIT`, they change with the body) a few times a second.
 */
import { useEffect, useState } from 'react';
import { ORBIT, airDensity } from '../domain/orbit';
import type { Key } from '../i18n';

type T = (k: Key, p?: Record<string, string | number>) => string;
const fmt = (m: number) => (Math.abs(m) >= 10000 ? `${(m / 1000).toFixed(0)}K` : Math.abs(m) >= 1000 ? `${(m / 1000).toFixed(1)}K` : String(Math.round(m)));

/** The bar's shading as a CSS gradient (bottom = ground): sky blue fading to black as the air thins over `max` metres. */
function shade(max: number, airless: boolean): string {   // (the colour stops, ground first: the track's CSS gives the direction, up or across)
  if (airless) return '#2a2a32, #0a0a10';
  const stops: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const k = airDensity((i / 10) * max), a = Math.sqrt(k);   // (the eye sees thin air as quickly gone: a square root keeps the middle visible)
    const r = Math.round(10 + 80 * a), g = Math.round(14 + 150 * a), b = Math.round(32 + 200 * a);
    stops.push(`rgb(${r}, ${g}, ${b}) ${i * 10}%`);
  }
  return stops.join(', ');
}

export function AltitudeBar({ alt, show, t }: { alt: () => number; show: () => boolean; t: T }) {
  const [h, setH] = useState(0), [on, setOn] = useState(false);
  useEffect(() => { const id = setInterval(() => { setH(Math.round(alt())); setOn(show()); }, 150); return () => clearInterval(id); }, [alt, show]);
  if (!on) return null;
  const airless = airDensity(0) === 0;
  const top = Math.max(ORBIT.TOP, 1), max = top * 1.25, p = Math.max(0, Math.min(1, h / max)), edge = (top / max) * 100;
  const dens = Math.round(airDensity(Math.max(0, h)) * 100);
  return (
    <div className="wui wui-altbar" role="img" aria-label={`${t('altBar')} ${h} m`}>
      <span className="wui-altlab">{t('altBar')}</span>
      <div className="wui-alttrack" style={{ ['--stops' as string]: shade(max, airless) }}>
        <i className="wui-altedge" style={{ ['--at' as string]: `${edge}%` }}><small>{airless ? '' : t('altSpace')}</small></i>
        <i className="wui-altptr" style={{ ['--at' as string]: `${p * 100}%` }} data-over={h > max ? 'true' : 'false'} />
      </div>
      <span className="wui-altval">{fmt(h)} m</span>
      <span className="wui-altair">{airless ? t('altNoAir') : `${t('altAir')} ${dens}%`}</span>
    </div>
  );
}
