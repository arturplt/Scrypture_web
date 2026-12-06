/**
 * The solar-system overview: a small pixel diagram of the sky seen from above the ecliptic. The planet is in the middle, lit on the side that faces the sun, the moon goes round on
 * its dashed path with its sphere of influence ringed, the sun is an arrow at the edge, and the plane's own orbit (and the one a planned node would leave it on) is drawn in its true
 * plane, turned as the game's inertial frame has it (celestial.ts toInertial). Click the picture to change how far out it looks: the plane's orbit, the way to the moon, the whole sky.
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { eclipticXY, sunLongitude, spinAngle, sunInPlanetFrame, type EyeAxes } from '../domain/celestial';
import { moonState } from '../domain/ephemeris';
import { MOON_ORBIT, MOON_SOI_R, MOON, PLANET } from '../domain/bodies';
import { DAY_SECONDS } from '../domain/sky';
import { ORBIT } from '../domain/orbit';
import { kepOf, predictNode, stateAfter, stateOf, type Node } from '../domain/nodes';
import { previewPath, node3Of } from '../domain/nodes3';
import type { SpaceState } from '../domain/space';
import { useFloatingWindow } from './useDragWindow';
import { useCoarse } from './usePhone';
import { defaultCam, drawScene, useBigView, useCamControls, type Cam, type Scene } from './view3d';
import { buildOrbitScene, type Focus } from './orbitScene';
import { PixelButton } from './PixelButton';
import { PixelFrame } from './PixelFrame';
import type { Key } from '../i18n';

type T = (k: Key, p?: Record<string, string | number>) => string;
const W = 264, H = 220, CX = W / 2, CY = H / 2;
const FOCI: Focus[] = ['orbit', 'moon', 'sky'];
export interface OverviewState { days: number; spinDays: number; eye: EyeAxes; psi: number; h: number; vh: number; vz: number; fuel: number }
const ZOOMS = ['nodeZoomOrbit', 'nodeZoomMoon', 'nodeZoomSky'] as const;

export function SolarOverview({ state, space, nodeRef, onClose, t }: { state: () => OverviewState | null; space: () => SpaceState | null; nodeRef: MutableRefObject<Node | null>; onClose: () => void; t: T }) {
  const coarse = useCoarse(), win3 = useFloatingWindow('overview'), big = useBigView('overview', [276, 250], [500, 400], win3.layout), W3 = big.W, H3 = big.H, [, tick] = useState(0), [zoom, setZoom] = useState(1), cv = useRef<HTMLCanvasElement>(null), camRef = useRef<Cam>(defaultCam()), sceneRef = useRef<Scene | null>(null);
  const paint = useCallback(() => { const c = cv.current?.getContext('2d'); if (c && sceneRef.current) drawScene(c, sceneRef.current, camRef.current); }, []);
  const camCtl = useCamControls(cv, camRef, paint, () => setZoom(1)), sp0 = space();
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 250); return () => clearInterval(id); }, []);
  useEffect(() => {
    const c = cv.current?.getContext('2d'), s = state(); if (!c || !s) return;
    const sp = space();
    if (sp) {   // in space the picture is the interactive 3D one (view3d.ts): the real orbit, the burn's path, the moon and where it will be
      const node = nodeRef.current, pv = previewPath(sp, node ? node3Of(node) : null);
      sceneRef.current = buildOrbitScene(sp, pv, { W: W3, H: H3, focus: FOCI[zoom], sun: sunInPlanetFrame(s.days, s.spinDays) }); paint(); return;
    }
    c.imageSmoothingEnabled = false; c.fillStyle = '#070b18'; c.fillRect(0, 0, W, H);
    const R = ORBIT.R, moonR = MOON_ORBIT.a * (R / PLANET.R), k = kepOf(stateOf(s.h, s.vh, s.vz));
    const reach = zoom === 0 ? Math.max(R * 1.5, k ? k.a * (1 + k.e) * 1.1 : R * 3) : zoom === 1 ? moonR * 1.25 : moonR * 3;
    const sc = (Math.min(W, H) / 2 - 10) / reach, X = (x: number) => Math.round(CX + x * sc), Y = (y: number) => Math.round(CY - y * sc);
    const sunL = sunLongitude(s.days) - spinAngle(s.spinDays), sun: [number, number] = [Math.cos(sunL), Math.sin(sunL)], mm = moonState(s.days * DAY_SECONDS).r, [mx, my] = eclipticXY(mm.map(c => c / MOON_ORBIT.a));   // (all in the planet-fixed frame the orbits are flown in: the sun goes round it once a day, the moon on its Kepler orbit)
    // the sun: an arrow from the edge, and the planet's lit side
    const sl = Math.hypot(sun[0], sun[1]) || 1, ux = sun[0] / sl, uy = sun[1] / sl;
    c.strokeStyle = '#ffd54f'; c.lineWidth = 2; c.beginPath(); c.moveTo(CX + ux * (H / 2 - 4), CY - uy * (H / 2 - 4)); c.lineTo(CX + ux * (H / 2 - 22), CY - uy * (H / 2 - 22)); c.stroke();
    c.fillStyle = '#ffd54f'; c.fillRect(Math.round(CX + ux * (H / 2 - 4)) - 3, Math.round(CY - uy * (H / 2 - 4)) - 3, 7, 7);
    const pr = Math.max(4, R * sc);
    c.fillStyle = '#16405a'; c.beginPath(); c.arc(CX, CY, pr, 0, Math.PI * 2); c.fill();   // the dark side
    c.fillStyle = '#3aa655'; c.beginPath(); c.arc(CX, CY, pr, Math.atan2(-uy, ux) - Math.PI / 2, Math.atan2(-uy, ux) + Math.PI / 2); c.closePath(); c.fill();   // the lit half
    // the moon's path, its sphere of influence and the moon
    c.strokeStyle = '#2a3350'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.arc(CX, CY, moonR * sc, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    const moX = X(mx * moonR), moY = Y(my * moonR);
    c.strokeStyle = '#4a5a80'; c.beginPath(); c.arc(moX, moY, Math.max(3, MOON_SOI_R * (R / PLANET.R) * sc), 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#d8d8e8'; c.beginPath(); c.arc(moX, moY, Math.max(2, MOON.R * (R / PLANET.R) * sc), 0, Math.PI * 2); c.fill();
    // the plane's orbit in its own plane, and a node's
    const up = s.eye.up, tv = [0, 1, 2].map(i => s.eye.east[i] * Math.cos(s.psi) - s.eye.south[i] * Math.sin(s.psi));   // (the planet-fixed frame: the ground is the physics' inertial frame)
    const at = (r: number, th: number): [number, number] => { const [x, y] = eclipticXY([r * (Math.cos(th) * up[0] + Math.sin(th) * tv[0]), r * (Math.cos(th) * up[1] + Math.sin(th) * tv[1]), 0]); return [X(x), Y(y)]; };
    const ring = (kk: NonNullable<ReturnType<typeof kepOf>>, nu0: number, col: string) => {
      c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i <= 120; i++) { const nu = (i / 120) * Math.PI * 2, r = kk.a * (1 - kk.e * kk.e) / (1 + kk.e * Math.cos(nu)), [px, py] = at(r, nu - nu0); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke();
    };
    if (k) {
      const me = stateAfter(k, 0); ring(k, me.nu, '#4fd0ff');
      const node = nodeRef.current;
      if (node) {
        const p = predictNode(stateOf(s.h, s.vh, s.vz), node, s.fuel);
        if (p.at) {
          const v = Math.hypot(p.at.vr, p.at.vt) || 1, post = kepOf({ r: p.at.r, vr: p.at.vr + (node.pro * p.at.vr) / v + node.rad, vt: Math.max(1e-6, p.at.vt + (node.pro * p.at.vt) / v) });
          if (post) ring(post, stateAfter(post, 0).nu - (p.at.nu - me.nu), '#ffb347');
          const [nx, ny] = at(p.at.r, p.at.nu - me.nu); c.fillStyle = '#ffd54f'; c.fillRect(nx - 3, ny - 3, 7, 7);
        }
      }
      const [px, py] = at(me.r, 0); c.fillStyle = '#fff'; c.fillRect(px - 2, py - 2, 5, 5);
    } else { c.fillStyle = '#ffb4a3'; c.font = '8px "Press Start 2P", monospace'; c.fillText(t('nodeEscape'), 8, 14); }
  });
  return (
    <PixelFrame ref={win3.ref} style={win3.style} theme="bevelled_stone_and_gold_pixel_frame" scale={1} className={`eco-win np-win so-win ${big.on ? 'np-big' : ''} ${win3.className}`} role="dialog" aria-label={t('sysTitle')}>
      {win3.handle && <div className="np-handle" {...win3.handle} aria-hidden="true"><i /></div>}
      <div {...win3.head} onDoubleClick={win3.reset}><h2>{t('sysTitle')}</h2><button type="button" className="eco-x" onClick={onClose} aria-label={t('close')}>x</button></div>
      <div className="eco-body">
        <canvas ref={cv} width={sp0 ? W3 : W} height={sp0 ? H3 : H} className="np-cv" {...(sp0 ? camCtl : { onClick: () => setZoom(z => (z + 1) % ZOOMS.length) })} role="img" aria-label={t(ZOOMS[zoom])} />
        {sp0 && <div className="np-btns">
          {(['viewOrbit', 'viewMoon', 'viewSky'] as const).map((z, i) => <PixelButton key={z} size="compact" scale={1} variant={zoom === i ? 'green' : 'red'} onClick={() => setZoom(i)}>{t(z)}</PixelButton>)}
          <PixelButton size="compact" scale={1} onClick={() => { camRef.current.pitch = Math.PI / 2; camRef.current.yaw = 0; paint(); }}>{t('viewTop')}</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => { camRef.current.zoom = Math.min(8, camRef.current.zoom * 1.4); paint(); }}>+</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => { camRef.current.zoom = Math.max(0.3, camRef.current.zoom / 1.4); paint(); }}>-</PixelButton>
          {!big.phone && <PixelButton size="compact" scale={1} variant={big.on ? 'green' : 'red'} onClick={big.toggle}>{t('viewSize')}</PixelButton>}
        </div>}
        <div className="np-line">{sp0 ? (coarse ? t('viewHintTouch') : t('viewHint')) : `${t(ZOOMS[zoom])} · ${t('sysHint')}`}</div>
      </div>
    </PixelFrame>
  );
}
