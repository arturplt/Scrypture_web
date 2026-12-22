import { valleyDelta, wrapValley } from './valley';
import { buildIndex, queryIndex, rowOfDepth as rowOf, VALLEY_ROWS as ROWS, type PlaceIndex } from './valleyIndex';

/**
 * Habitat structures and their sockets (docs/archive/PEN_ENVIRONMENT_ROADMAP.md, phase 4): a dam, a nest, a burrow, a log. Each has points where an
 * animal can use it (an entrance to go in by, a perch to sit on, a shelter to rest in, a place to feed). A habitat is a record with socket OFFSETS;
 * who is using which socket (`Occupancy`) is runtime state, never saved and never in a filename, so a save, a reload or an edit cannot leave an
 * animal "inside" something that is gone. Pure: positions are pen widths along the valley and depth 0 (far) .. 1 (near), like the rest.
 */
export type SocketKind = 'entrance' | 'perch' | 'shelter' | 'feeding';
export interface SocketSpec { kind: SocketKind; /** pen widths from the habitat's own x */ dx: number; /** depth from its own depth */ dd: number; /** how many may use it at once */ capacity: number }
export interface Habitat { id: string; /** what it is: 'dam' | 'nest' | 'burrow' | 'deadwood' | ... */ type: string; x: number; depth: number; sockets: readonly SocketSpec[] }
export interface Socket { /** `habitatId#index`: stable while the habitat is */ id: string; habitat: string; kind: SocketKind; x: number; depth: number; capacity: number }

/** the sockets of one habitat, in the world */
export const socketsOf = (h: Habitat): Socket[] => h.sockets.map((s, i) => ({ id: `${h.id}#${i}`, habitat: h.id, kind: s.kind, x: wrapValley(h.x + s.dx), depth: Math.min(1, Math.max(0, h.depth + s.dd)), capacity: Math.max(1, Math.floor(s.capacity)) }));

/** every socket of a set of habitats, indexed by place (the same cells as the valley's placements) */
export interface SocketIndex { sockets: readonly Socket[]; ix: PlaceIndex<Socket>; byId: Map<string, Socket> }
export function buildSocketIndex(habitats: readonly Habitat[]): SocketIndex {
  const sockets = habitats.flatMap(socketsOf);
  return { sockets, ix: buildIndex(sockets, s => s.x, s => s.depth, rowOf, ROWS), byId: new Map(sockets.map(s => [s.id, s])) };
}

/** Who uses which socket: socket id -> occupant ids. Runtime only. */
export type Occupancy = Map<string, string[]>;
export const freeSlots = (o: Occupancy, s: Socket) => s.capacity - (o.get(s.id)?.length ?? 0);

/**
 * The nearest socket of `kind` within `radius` pen widths of (x, depth) that has room (or any, with `free: false`), nearest first by distance
 * with the socket id as the tie-break so two animals asking the same question get the same answer. Looks at the rows the radius can reach.
 */
export function nearestSocket(si: SocketIndex, o: Occupancy, kind: SocketKind, x: number, depth: number, radius: number, free = true): Socket | null {
  let best: Socket | null = null, bd = Infinity;
  const r0 = rowOf(Math.max(0, depth - radius)), r1 = rowOf(Math.min(1, depth + radius));
  for (let row = r0; row <= r1; row++) {
    for (const i of queryIndex(si.ix, row, x, radius)) {
      const s = si.sockets[i];
      if (s.kind !== kind || (free && freeSlots(o, s) <= 0)) continue;
      const d = Math.hypot(valleyDelta(s.x, x), (s.depth - depth) * 1);
      if (d > radius) continue;
      if (d < bd || (d === bd && best && s.id < best.id)) { best = s; bd = d; }
    }
  }
  return best;
}

/** Takes a place at a socket. False when it has no room, is unknown, or the animal already holds it (so a repeat changes nothing). */
export function claim(si: SocketIndex, o: Occupancy, socketId: string, who: string): boolean {
  const s = si.byId.get(socketId); if (!s) return false;
  const list = o.get(socketId) ?? [];
  if (list.includes(who) || list.length >= s.capacity) return false;
  o.set(socketId, [...list, who]);
  return true;
}
export function release(o: Occupancy, socketId: string, who: string): void {
  const list = o.get(socketId); if (!list) return;
  const rest = list.filter(w => w !== who);
  if (rest.length) o.set(socketId, rest); else o.delete(socketId);
}

/** A habitat is removed: every animal using any of its sockets is released and returned (so each can be sent somewhere else), and nothing of it stays in the occupancy. */
export function removeHabitat(o: Occupancy, habitatId: string): string[] {
  const out: string[] = [];
  for (const [id, who] of [...o]) if (id.startsWith(`${habitatId}#`)) { out.push(...who); o.delete(id); }
  return out;
}

/** The occupancy kept after the habitats changed (an edit, a reload): only places that still exist, and no more than their room. Returns who lost their place. */
export function reconcile(si: SocketIndex, o: Occupancy): string[] {
  const lost: string[] = [];
  for (const [id, who] of [...o]) {
    const s = si.byId.get(id);
    if (!s) { lost.push(...who); o.delete(id); continue; }
    if (who.length > s.capacity) { lost.push(...who.slice(s.capacity)); o.set(id, who.slice(0, s.capacity)); }
  }
  return lost;
}
