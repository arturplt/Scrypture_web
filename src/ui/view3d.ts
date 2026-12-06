/**
 * A small interactive 3D view for the planner and the sky overview, drawn on a 2D canvas: an orthographic camera that turns about a reference plane (drag), zooms (wheel) and goes back
 * to its start on a double tap. Depth is shown three ways: farther lines are fainter and thinner, key points drop a dotted line to the reference plane (so above and below can be told
 * apart) and the reference plane itself is drawn as a ring with spokes.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { add, cross, dot, mul, type V3 } from '../domain/kepler';

export interface Cam { yaw: number; pitch: number; zoom: number }
export const defaultCam = (): Cam => ({ yaw: 0.55, pitch: 0.8, zoom: 1 });
export interface Scene {
  W: number; H: number;
  /** Metres from the centre to the edge of the picture at zoom 1. */
  reach: number;
  /** The reference plane's axes (unit): `ex` along the picture's start direction, `n` its normal. */
  ex: V3; n: V3;
  body: { R: number; color: string; dark?: string; sun?: V3 };
  paths: { pts: V3[]; color: string; width?: number; dash?: boolean }[];
  marks: { p: V3; color: string; label?: string; size?: number; drop?: boolean }[];
  /** Spheres drawn as circles: a sphere of influence, a body. */
  balls: { c: V3; r: number; color: string; fill?: string; dash?: boolean; minPx?: number }[];
  /** An arrow from the edge towards the centre (the sun): a unit direction. */
  arrow?: { dir: V3; color: string };
}

export function drawScene(c: CanvasRenderingContext2D, s: Scene, cam: Cam) {
  const { W, H } = s, CX = W / 2, CY = H / 2, ey = cross(s.n, s.ex), sc = (Math.min(W, H) / 2 - 10) * cam.zoom / s.reach;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  /** screen x, screen y (down) and depth (larger = farther) of a point. */
  const P = (p: V3): [number, number, number] => {
    const x = dot(p, s.ex), y = dot(p, ey), z = dot(p, s.n), x1 = x * cy - y * sy, y1 = x * sy + y * cy;
    return [CX + x1 * sc, CY - (y1 * sp + z * cp) * sc, y1 * cp - z * sp];
  };
  const fade = (d: number) => Math.max(0.28, Math.min(1, 0.65 - (d / s.reach) * 0.35 / Math.max(0.2, cam.zoom)));   // (nearer: brighter)
  c.imageSmoothingEnabled = false; c.clearRect(0, 0, W, H); c.fillStyle = '#070b18'; c.fillRect(0, 0, W, H);
  // the reference plane: a ring and spokes (the planet's grid)
  { const ring = (r: number, a: number) => { c.globalAlpha = a; c.strokeStyle = '#3a4a78'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i <= 72; i++) { const t = (i / 72) * Math.PI * 2, q = P(add(mul(s.ex, Math.cos(t) * r), mul(ey, Math.sin(t) * r))); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke(); };
    ring(s.reach * 0.98, 0.5); ring(s.reach * 0.5, 0.28);
    c.globalAlpha = 0.28; c.beginPath(); for (let k = 0; k < 4; k++) { const a = P(mul(add(mul(s.ex, Math.cos(k * Math.PI / 2)), mul(ey, Math.sin(k * Math.PI / 2))), s.reach * 0.98)), o = P([0, 0, 0]); c.moveTo(o[0], o[1]); c.lineTo(a[0], a[1]); } c.stroke(); c.globalAlpha = 1; }
  type Item = { d: number; draw: () => void };
  const items: Item[] = [];
  // the body: a ball, its lit half towards the sun
  { const o = P([0, 0, 0]), r = Math.max(4, s.body.R * sc);
    items.push({ d: 0, draw: () => {
      c.fillStyle = s.body.dark ?? '#16405a'; c.beginPath(); c.arc(o[0], o[1], r, 0, Math.PI * 2); c.fill();
      if (s.body.sun) { const q = P(s.body.sun), a = Math.atan2(q[1] - o[1], q[0] - o[0]); c.fillStyle = s.body.color; c.beginPath(); c.arc(o[0], o[1], r, a - Math.PI / 2, a + Math.PI / 2); c.closePath(); c.fill(); }
      else { c.fillStyle = s.body.color; c.beginPath(); c.arc(o[0], o[1], r, 0, Math.PI * 2); c.fill(); }
    } }); }
  for (const b of s.balls) { const q = P(b.c), r = Math.max(b.minPx ?? 2, b.r * sc); items.push({ d: q[2], draw: () => { c.strokeStyle = b.color; c.lineWidth = 1; c.setLineDash(b.dash ? [3, 3] : []); if (b.fill) { c.fillStyle = b.fill; c.beginPath(); c.arc(q[0], q[1], r, 0, Math.PI * 2); c.fill(); } else { c.beginPath(); c.arc(q[0], q[1], r, 0, Math.PI * 2); c.stroke(); } c.setLineDash([]); } }); }
  for (const pa of s.paths) {
    const q = pa.pts.map(P);
    for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], d = (a[2] + b[2]) / 2; items.push({ d, draw: () => { c.globalAlpha = fade(d); c.strokeStyle = pa.color; c.lineWidth = (pa.width ?? 2) * (d > 0 ? 1 : 1.0); if (pa.dash && i % 2) c.globalAlpha = 0; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.globalAlpha = 1; } }); }
  }
  for (const m of s.marks) {
    const q = P(m.p);
    const flat = P(add(m.p, mul(s.n, -dot(m.p, s.n))));   // (the point straight down on the plane)
    items.push({ d: q[2] - 0.001, draw: () => {
      if (m.drop && Math.hypot(flat[0] - q[0], flat[1] - q[1]) > 3) { c.globalAlpha = 0.6; c.strokeStyle = m.color; c.lineWidth = 1; c.setLineDash([1, 2]); c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(flat[0], flat[1]); c.stroke(); c.setLineDash([]); c.fillStyle = m.color; c.fillRect(Math.round(flat[0]) - 1, Math.round(flat[1]) - 1, 3, 3); c.globalAlpha = 1; }
      const z = m.size ?? 5; c.fillStyle = m.color; c.fillRect(Math.round(q[0] - z / 2), Math.round(q[1] - z / 2), z, z);
      if (m.label) { c.font = '8px "Press Start 2P", monospace'; c.fillStyle = '#000'; c.fillText(m.label, Math.round(q[0]) + 6, Math.round(q[1]) - 3); c.fillStyle = m.color; c.fillText(m.label, Math.round(q[0]) + 5, Math.round(q[1]) - 4); }
    } });
  }
  items.sort((a, b) => b.d - a.d);   // (far first)
  for (const it of items) it.draw();
  if (s.arrow) { const q = P(s.arrow.dir), o = P([0, 0, 0]), a = Math.atan2(q[1] - o[1], q[0] - o[0]), R = Math.min(W, H) / 2 - 6; c.strokeStyle = s.arrow.color; c.fillStyle = s.arrow.color; c.lineWidth = 2; c.beginPath(); c.moveTo(CX + Math.cos(a) * R, CY + Math.sin(a) * R); c.lineTo(CX + Math.cos(a) * (R - 18), CY + Math.sin(a) * (R - 18)); c.stroke(); c.fillRect(Math.round(CX + Math.cos(a) * R) - 3, Math.round(CY + Math.sin(a) * R) - 3, 7, 7); }
}

/** Turning and zooming the view: one finger or the mouse drags to turn it, two fingers pinch to zoom, the wheel zooms, a double tap resets. `paint` redraws the last scene. */
export function useCamControls(cv: RefObject<HTMLCanvasElement | null>, cam: { current: Cam }, paint: () => void, onReset?: () => void) {
  const pts = useRef(new Map<number, { x: number; y: number }>()), base = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null), pinch = useRef<{ d: number; zoom: number } | null>(null);
  useEffect(() => {
    const el = cv.current; if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); cam.current.zoom = Math.max(0.3, Math.min(8, cam.current.zoom * Math.exp(-e.deltaY * 0.0015))); paint(); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [cv, cam, paint]);
  const rebase = () => {   // (the drag starts again from where the remaining finger is, so the view does not jump when a finger goes or comes)
    const first = [...pts.current.values()][0];
    base.current = first ? { x: first.x, y: first.y, yaw: cam.current.yaw, pitch: cam.current.pitch } : null;
    const two = [...pts.current.values()];
    pinch.current = two.length >= 2 ? { d: Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y) || 1, zoom: cam.current.zoom } : null;
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => { pts.current.delete(e.pointerId); rebase(); };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => { pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); rebase(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* gone */ } },
    onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!pts.current.has(e.pointerId)) return; pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const two = [...pts.current.values()];
      if (two.length >= 2 && pinch.current) { cam.current.zoom = Math.max(0.3, Math.min(8, pinch.current.zoom * (Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y) / pinch.current.d))); paint(); return; }
      const d = base.current; if (!d) return;
      cam.current.yaw = d.yaw + (e.clientX - d.x) * 0.012; cam.current.pitch = Math.max(-1.55, Math.min(1.55, d.pitch + (e.clientY - d.y) * 0.012)); paint();
    },
    onPointerUp: up, onPointerCancel: up,
    onDoubleClick: () => { Object.assign(cam.current, defaultCam()); onReset?.(); paint(); },
    style: { touchAction: 'none', cursor: 'grab' } as React.CSSProperties,
  };
}

/** A window that can be made big (a wider picture): the choice is remembered. Returns the flag, a toggle and the picture's size. On a phone the picture is fitted to the sheet instead. */
export function useBigView(key: string, small: [number, number], big: [number, number], layout: 'bottom' | 'side' | 'float' = 'float') {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(`scrypture:win:${key}:big`) === '1'; } catch { return false; } });
  const toggle = () => setOn(v => { try { localStorage.setItem(`scrypture:win:${key}:big`, v ? '0' : '1'); } catch { /* no storage */ } return !v; });
  const [W, H] = layout === 'bottom' ? [360, 250] : layout === 'side' ? [360, 220] : on ? big : small;
  return { on: on && layout === 'float', toggle, W, H, phone: layout !== 'float' };
}
