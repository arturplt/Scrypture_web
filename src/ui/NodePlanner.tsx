/**
 * The manoeuvre planner window: the orbit the plane is on, a node on it (when, how much prograde and radial delta-v), the orbit the burn would leave it on, and the buttons that
 * fly it (the `node` SAS mode, sas.ts). All the maths is in domain/nodes.ts; this reads the glider a few times a second and draws a small pixel diagram.
 */
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Glider } from '../domain/glider';
import { ORBIT, circularSpeed, orbitElements } from '../domain/orbit';
import { burnSeconds, circulariseAt, circulariseNode, kepOf, moonTransferNode, newNode, nodeAtApsis, nodeDv, orbitPoints, predictNode, stateAfter, stateOf, type Node } from '../domain/nodes';
import type { Sas } from '../domain/sas';
import { BODIES } from '../domain/bodies';
import { node3Of, previewPath, transferWindow } from '../domain/nodes3';
import type { SpaceState } from '../domain/space';
import { PixelFrame } from './PixelFrame';
import { PixelButton } from './PixelButton';
import { PixelSlider } from './PixelSlider';
import type { Key } from '../i18n';

type T = (k: Key, p?: Record<string, string | number>) => string;
const W = 264, H = 168, CX = W / 2, CY = H / 2;
const clock = (s: number) => { const m = Math.floor(Math.max(0, s) / 60); return `${m}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`; };

const deg = (psi: number) => (((90 - (psi * 180) / Math.PI) % 360) + 360) % 360, psiOf = (compass: number) => ((90 - compass) * Math.PI) / 180;   // (the chart's heading and the compass's)
export function NodePlanner({ glider, space, nodeRef, sas, moonAlt, onFly, onWarpTo, autoWarp, onAutoWarp, onAscend, onClose, t }: {
  glider: () => Glider | null; space: () => SpaceState | null; nodeRef: MutableRefObject<Node | null>; sas: () => Sas; moonAlt: number; onFly: () => void; onWarpTo: (kind: 'ap' | 'pe' | 'soi') => void; autoWarp: boolean; onAutoWarp: (on: boolean) => void;
  onAscend: (apo: number, psi: number) => void; onClose: () => void; t: T;
}) {
  const [asc, setAsc] = useState<{ h: number; hd: number } | null>(null);   // the ascent's height and compass heading being chosen
  const [, tick] = useState(0), cv = useRef<HTMLCanvasElement>(null), [win, setWin] = useState<'none' | null>(null);   // (`none`: the last search for a moon window found nothing)
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 200); return () => clearInterval(id); }, []);
  const g = glider(), node = nodeRef.current, s = sas();
  const h = g ? g.z + (g.gnd ?? 0) : 0, vh = g ? Math.hypot(g.vx, g.vy) : 0, vz = g ? g.vz : 0, fuel = g ? g.fuel : 0;
  const now = stateOf(h, vh, vz), k = kepOf(now), el = orbitElements(h, vh, vz);
  const pred = node && k ? predictNode(now, node, fuel) : null;
  const dvMax = Math.max(40, Math.round(ORBIT.THRUST * Math.max(fuel, 3)));
  const sp = space(), pv = sp ? previewPath(sp, node ? node3Of(node) : null) : null;
  const burning = s.mode === 'node' && s.burning, armed = s.mode === 'node' && !!s.node;

  useEffect(() => {   // the diagram
    const c = cv.current?.getContext('2d'); if (!c) return;
    c.clearRect(0, 0, W, H); c.imageSmoothingEnabled = false;
    c.fillStyle = '#0a1020'; c.fillRect(0, 0, W, H);
    const sp = space();
    if (sp) {   // the path in 3D as seen from above the orbit's plane: the orbit, the burn's new orbit, the moon and where it will be at the encounter
      const pv = previewPath(sp, node ? node3Of(node) : null), body = BODIES[sp.body], reach = Math.max(pv.reach, body.R * 1.4) * 1.05;
      const sc = (Math.min(W, H) / 2 - 8) / reach, X = (x: number) => Math.round(CX + x * sc), Y = (y: number) => Math.round(CY - y * sc);
      c.fillStyle = '#2e7d3a'; c.beginPath(); c.arc(CX, CY, Math.max(4, body.R * sc), 0, Math.PI * 2); c.fill();
      const path = (pts: [number, number][], col: string) => { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); pts.forEach(([x, y], i) => { if (i) c.lineTo(X(x), Y(y)); else c.moveTo(X(x), Y(y)); }); c.stroke(); };
      const m = pv.moonAt ?? pv.moon;
      if (m && Math.hypot(m[0], m[1]) <= reach) {   // (the moon with its sphere of influence: where it will be at the encounter, else where it is now)
        c.strokeStyle = '#4a5a80'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.arc(X(m[0]), Y(m[1]), Math.max(3, pv.soi * sc), 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        c.fillStyle = '#d8d8e8'; c.beginPath(); c.arc(X(m[0]), Y(m[1]), Math.max(2, BODIES.moon.R * sc), 0, Math.PI * 2); c.fill();
      }
      path(pv.cur, '#4fd0ff'); if (pv.post.length) path(pv.post, pv.event.kind === 'soi-in' ? '#7dff9a' : '#ffb347');
      if (pv.node) { c.fillStyle = '#ffd54f'; c.fillRect(X(pv.node[0]) - 3, Y(pv.node[1]) - 3, 7, 7); }
      if (pv.event.kind === 'soi-in' && pv.post.length) { const e = pv.post[pv.post.length - 1]; c.fillStyle = '#7dff9a'; c.fillRect(X(e[0]) - 2, Y(e[1]) - 2, 5, 5); }
      c.fillStyle = '#fff'; c.fillRect(X(pv.me[0]) - 2, Y(pv.me[1]) - 2, 5, 5);
      return;
    }
    const kk = kepOf(stateOf(h, vh, vz)); if (!kk) { c.fillStyle = '#ffb4a3'; c.font = '8px "Press Start 2P", monospace'; c.fillText(t('nodeEscape'), 8, 20); return; }
    const p = node ? predictNode(stateOf(h, vh, vz), node, fuel) : null, after = p?.after && Number.isFinite(p.after.apo) ? p.after.apo + ORBIT.R : p?.after || (p && !p.after) ? (moonAlt > 0 ? moonAlt + ORBIT.R : ORBIT.R * 4) : 0, reach = Math.max(kk.a * (1 + kk.e), after, ORBIT.R * 1.4);   // (an escape path: the view reaches out to the moon's distance)
    const sc = (Math.min(W, H) / 2 - 8) / reach, X = (x: number) => Math.round(CX + x * sc), Y = (y: number) => Math.round(CY - y * sc);
    c.fillStyle = '#2e7d3a'; c.beginPath(); c.arc(CX, CY, Math.max(4, ORBIT.R * sc), 0, Math.PI * 2); c.fill();   // the planet
    c.strokeStyle = '#335'; c.lineWidth = 1; if (moonAlt > 0) { c.setLineDash([3, 3]); c.beginPath(); c.arc(CX, CY, (ORBIT.R + moonAlt) * sc, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }   // (where the moon's pull takes over)
    const line = (pts: [number, number][], rot: number, col: string) => { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); pts.forEach(([x, y], i) => { const rx = x * Math.cos(rot) - y * Math.sin(rot), ry = x * Math.sin(rot) + y * Math.cos(rot); if (i) c.lineTo(X(rx), Y(ry)); else c.moveTo(X(rx), Y(ry)); }); c.closePath(); c.stroke(); };
    line(orbitPoints(kk, 120), 0, '#4fd0ff');
    const me = stateAfter(kk, 0); c.fillStyle = '#fff'; c.fillRect(X(me.r * Math.cos(me.nu)) - 2, Y(me.r * Math.sin(me.nu)) - 2, 5, 5);   // the plane
    if (p?.at) {
      const nu = p.at.nu; let rot = 0;
      if (p.after) {   // the orbit after the burn shares the node's point and is turned so that it passes through it
        const post = kepOf({ r: p.at.r, vr: p.at.vr + (node!.pro * p.at.vr) / (Math.hypot(p.at.vr, p.at.vt) || 1) + node!.rad, vt: Math.max(1e-6, p.at.vt + (node!.pro * p.at.vt) / (Math.hypot(p.at.vr, p.at.vt) || 1)) });
        if (post) { rot = nu - stateAfter(post, 0).nu; line(orbitPoints(post, 120), rot, '#ffb347'); }
      }
      c.fillStyle = '#ffd54f'; const nx = X(p.at.r * Math.cos(nu)), ny = Y(p.at.r * Math.sin(nu)); c.fillRect(nx - 3, ny - 3, 7, 7);   // the node
    }
  });

  const setAt = (secs: number) => { nodeRef.current = { ...(nodeRef.current ?? newNode()), t: secs }; tick(n => n + 1); };
  const nudge = (d: number) => { const n = nodeRef.current; if (n) { n.t = Math.max(1, n.t + d); tick(n2 => n2 + 1); } };
  const circ = (which: 'ap' | 'pe' | 'now') => { const n = which === 'now' ? circulariseNode(now, 5) : circulariseAt(now, which); if (n) { nodeRef.current = n; tick(x => x + 1); } };
  const transfer = moonAlt > 0 && k ? moonTransferNode(now, moonAlt) : null;
  const ascentH = asc?.h ?? Math.round(Math.min(ORBIT.CEILING * 0.5, ORBIT.TOP * 1.8)), ascentHd = asc?.hd ?? Math.round(deg(g?.psi ?? 0));
  const ascentDv = circularSpeed(ascentH) * 1.3, ascentOk = ORBIT.THRUST * Math.max(fuel, 0) >= ascentDv;   // (a rough budget: the circular speed and what the climb loses on the way)
  const place = () => { nodeRef.current = newNode(Math.max(20, Math.min(60, (el.period || 120) / 6))); tick(n => n + 1); };
  const reachesMoon = pv ? pv.event.kind === 'soi-in' : !!pred?.after && moonAlt > 0 && pred.apo >= moonAlt * 0.92;
  const findWindow = () => {   // the soonest burn from this orbit that meets the moon (a real search: the moon's place and the orbit's phase both count)
    if (!sp) return; const w = transferWindow(sp, Math.max(600, Math.min(6000, (el.period || 600) * 1.5)), 5000);
    if (!w) { setWin('none'); return; }
    setWin(null); nodeRef.current = { t: Math.max(5, w.node.t), pro: w.node.pro, rad: 0, nrm: 0 }; tick(x => x + 1);
  };
  const row = (label: string, value: number, min: number, max: number, step: number, text: string, on: (v: number) => void) => (
    <div className="np-row"><span className="np-lab">{label}</span><b>{text}</b><PixelSlider min={min} max={max} step={step} value={Math.max(min, Math.min(max, value))} onChange={on} label={label} valueText={text} /></div>
  );
  return (
    <PixelFrame theme="bevelled_stone_and_gold_pixel_frame" scale={1} className="eco-win np-win" role="dialog" aria-label={t('nodeTitle')}>
      <div className="eco-head"><h2>{t('nodeTitle')}</h2><button type="button" className="eco-x" onClick={onClose} aria-label={t('close')}>x</button></div>
      <div className="eco-body">
        <canvas ref={cv} width={W} height={H} className="np-cv" aria-hidden="true" />
        <div className="np-line">{t('worldApo')} {el.apo === Infinity ? '--' : Math.round(el.apo)} / {t('worldPeri')} {Math.round(el.peri)}</div>
        {k && <div className="np-line">{t('worldApo')} {clock(el.tApo)} · {t('worldPeri')} {clock(el.tPeri)}</div>}
        <div className="np-btns">
          <PixelButton size="compact" scale={1} onClick={() => setAt(nodeAtApsis(el, 'pe'))} disabled={!k}>{t('nodeAtPe')}</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => setAt(nodeAtApsis(el, 'ap'))} disabled={!k}>{t('nodeAtAp')}</PixelButton>
        </div>
        <div className="np-btns">
          <PixelButton size="compact" scale={1} onClick={() => circ('pe')} disabled={!k}>{t('nodeCircPe')}</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => circ('ap')} disabled={!k}>{t('nodeCircAp')}</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => circ('now')} disabled={!k}>{t('nodeCircNow')}</PixelButton>
        </div>
        {sp && sp.body === 'planet' && <div className="np-btns"><PixelButton size="compact" scale={1} onClick={findWindow}>{t('nodeWindow')}</PixelButton></div>}
        {win === 'none' && <div className="np-line np-warn">{t('nodeNoWindow')}</div>}
        {!sp && transfer && <><div className="np-btns"><PixelButton size="compact" scale={1} onClick={() => { nodeRef.current = transfer.node; tick(x => x + 1); }}>{t('nodeMoonXfer')}</PixelButton></div><div className="np-line">{t('nodeDv')} {Math.round(transfer.dv)} m/s · {t('nodeCoast')} {clock(transfer.coast)}</div></>}
        {sp && <div className="np-btns">
          <PixelButton size="compact" scale={1} onClick={() => onWarpTo('pe')} disabled={!k}>{t('nodeWarpPe')}</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => onWarpTo('ap')} disabled={!k}>{t('nodeWarpAp')}</PixelButton>
          <PixelButton size="compact" scale={1} onClick={() => onWarpTo('soi')}>{t('nodeWarpSoi')}</PixelButton>
        </div>}
        {!node && <PixelButton size="compact" scale={1} onClick={place} disabled={!k}>{t('nodePlace')}</PixelButton>}
        {node && <>
          {row(t('nodeTime'), node.t, 5, Math.max(60, Math.round(el.period || 600)), 1, `T-${clock(node.t)}`, v => { node.t = v; tick(n => n + 1); })}
          {row(t('nodePro'), node.pro, -dvMax, dvMax, 1, `${node.pro > 0 ? '+' : ''}${Math.round(node.pro)}`, v => { node.pro = v; tick(n => n + 1); })}
          {row(t('nodeNrm'), node.nrm ?? 0, -dvMax, dvMax, 1, `${(node.nrm ?? 0) > 0 ? '+' : ''}${Math.round(node.nrm ?? 0)}`, v => { node.nrm = v; tick(n => n + 1); })}
          {row(t('nodeRad'), node.rad, -dvMax, dvMax, 1, `${node.rad > 0 ? '+' : ''}${Math.round(node.rad)}`, v => { node.rad = v; tick(n => n + 1); })}
          <div className="np-line">{t('nodeDv')} {Math.round(nodeDv(node, pred?.at ?? now))} m/s · {t('nodeBurn')} {burnSeconds(nodeDv(node, pred?.at ?? now)).toFixed(1)} s / {t('worldFuel')} {fuel.toFixed(1)}{pred && !pred.enough ? ' !' : ''}</div>
          {pred?.after && <div className="np-line np-after">{t('nodeAfter')}: {t('worldApo')} {pred.apo === Infinity ? '--' : Math.round(pred.apo)} / {t('worldPeri')} {Math.round(pred.after.peri)}</div>}
          {pred && !pred.after && <div className="np-line np-warn">{t('nodeEscape')}</div>}
          {pv && pv.tilt > 0.002 && <div className="np-line">{t('nodeTilt')} {(pv.tilt * 180 / Math.PI).toFixed(1)}°</div>}
          {reachesMoon && <div className="np-line np-moon">{t('nodeMoon')}{pv?.eventAt != null ? ` · ${t('nodeEncounterIn')} ${clock(pv.eventAt)}` : ''}</div>}
          <div className="np-btns">
            {([-10, -1, 1, 10] as const).map(d => <PixelButton key={d} size="compact" scale={1} onClick={() => nudge(d)}>{d > 0 ? `+${d}` : d}s</PixelButton>)}
          </div>
          <div className="np-line">{t('nodeBurnIn')} {clock(node.t - burnSeconds(nodeDv(node, pred?.at ?? now)) / 2)}</div>
          <div className="np-btns">
            <PixelButton size="compact" scale={1} variant={autoWarp ? 'green' : 'red'} aria-pressed={autoWarp} onClick={() => onAutoWarp(!autoWarp)}>{t('nodeAutoWarp')}</PixelButton>
          </div>
          <div className="np-btns">
            <PixelButton size="compact" scale={1} variant={armed ? 'green' : 'red'} onClick={onFly} disabled={!pred || !pred.enough}>{burning ? t('nodeBurning') : armed ? t('nodeArmed') : t('nodeFly')}</PixelButton>
            <PixelButton size="compact" scale={1} onClick={() => { nodeRef.current = null; if (s.mode === 'node') { s.node = null; s.burning = false; } tick(n => n + 1); }}>{t('nodeClear')}</PixelButton>
          </div>
        </>}
        <div className="np-sep" />
        <div className="np-line np-after">{t('nodeAscend')}</div>
        {row(t('nodeAscHeight'), ascentH, Math.round(ORBIT.TOP * 1.15), Math.round(ORBIT.CEILING * 0.8), 100, `${ascentH}`, v => setAsc({ h: v, hd: ascentHd }))}
        {row(t('nodeAscHeading'), ascentHd, 0, 359, 1, `${ascentHd}`, v => setAsc({ h: ascentH, hd: v }))}
        <div className="np-line">{t('nodeAscDv')} ~{Math.round(ascentDv)} m/s / {Math.round(ORBIT.THRUST * fuel)}{ascentOk ? '' : ' !'}</div>
        <PixelButton size="compact" scale={1} variant={s.mode === 'auto' ? 'green' : 'red'} onClick={() => onAscend(ascentH, psiOf(ascentHd))}>{t('nodeAscend')}</PixelButton>
      </div>
    </PixelFrame>
  );
}
