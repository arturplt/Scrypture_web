import { describe, expect, it } from 'vitest';
import { ROWS, rowOf } from '../ui/penValley';
import { VALLEY_PW } from './valley';
import { VALLEY_ROWS, rowOfDepth } from './valleyIndex';
import { buildSocketIndex, claim, freeSlots, nearestSocket, reconcile, release, removeHabitat, socketsOf, type Habitat, type Occupancy } from './habitat';

const dam: Habitat = { id: 'dam1', type: 'dam', x: 10, depth: 0.5, sockets: [{ kind: 'entrance', dx: 0, dd: 0, capacity: 1 }, { kind: 'perch', dx: 0.3, dd: 0.05, capacity: 2 }, { kind: 'shelter', dx: -0.2, dd: 0, capacity: 3 }] };
const nest: Habitat = { id: 'nest1', type: 'nest', x: VALLEY_PW - 0.1, depth: 0.2, sockets: [{ kind: 'shelter', dx: 0, dd: 0, capacity: 1 }, { kind: 'feeding', dx: 0.4, dd: 0, capacity: 2 }] };

describe('habitat sockets', () => {
  it('keeps the row constants the valley uses', () => {
    expect(VALLEY_ROWS).toBe(ROWS);
    for (let d = -0.1; d <= 1.1; d += 0.013) expect(rowOfDepth(d)).toBe(rowOf(d));
  });
  it('places sockets from offsets, wrapped round the loop and kept in depth', () => {
    const s = socketsOf(nest);
    expect(s.map(x => x.id)).toEqual(['nest1#0', 'nest1#1']);
    expect(s[1].x).toBeCloseTo(0.3, 9);   // (the loop's end is its start)
    expect(socketsOf({ ...dam, depth: 0.98 }).every(x => x.depth <= 1)).toBe(true);
  });
  it('finds the nearest free socket of a kind, the same way every time, and across the loop seam', () => {
    const si = buildSocketIndex([dam, nest]), occ: Occupancy = new Map();
    expect(nearestSocket(si, occ, 'entrance', 10.4, 0.5, 1)?.id).toBe('dam1#0');
    expect(nearestSocket(si, occ, 'entrance', 10.4, 0.5, 0.2)).toBeNull();            // (out of reach)
    expect(nearestSocket(si, occ, 'feeding', 0.1, 0.2, 1)?.id).toBe('nest1#1');       // (found across the seam)
    expect(nearestSocket(si, occ, 'shelter', 10, 0.5, 1)?.id).toBe('dam1#2');
  });
  it('lets a socket hold only its capacity, and a repeat claim changes nothing', () => {
    const si = buildSocketIndex([dam]), occ: Occupancy = new Map();
    expect(claim(si, occ, 'dam1#0', 'a')).toBe(true);
    expect(claim(si, occ, 'dam1#0', 'a')).toBe(false);
    expect(claim(si, occ, 'dam1#0', 'b')).toBe(false);
    expect(nearestSocket(si, occ, 'entrance', 10, 0.5, 1)).toBeNull();                 // (full)
    expect(nearestSocket(si, occ, 'entrance', 10, 0.5, 1, false)?.id).toBe('dam1#0');  // (asked about any)
    release(occ, 'dam1#0', 'a'); expect(freeSlots(occ, si.byId.get('dam1#0')!)).toBe(1); expect(occ.size).toBe(0);
    expect(claim(si, occ, 'nope', 'a')).toBe(false);
  });
  it('releases every animal when a habitat is removed, and drops places that no longer exist', () => {
    const si = buildSocketIndex([dam, nest]), occ: Occupancy = new Map();
    claim(si, occ, 'dam1#1', 'a'); claim(si, occ, 'dam1#1', 'b'); claim(si, occ, 'dam1#2', 'c'); claim(si, occ, 'nest1#0', 'd');
    expect(removeHabitat(occ, 'dam1').sort()).toEqual(['a', 'b', 'c']);
    expect([...occ.keys()]).toEqual(['nest1#0']);
    claim(si, occ, 'nest1#1', 'e');
    const smaller = buildSocketIndex([{ ...nest, sockets: [nest.sockets[0]] }]);       // (an edit took the feeding place away)
    expect(reconcile(smaller, occ)).toEqual(['e']);
    expect([...occ.keys()]).toEqual(['nest1#0']);
    const tight = buildSocketIndex([{ ...nest, sockets: [{ ...nest.sockets[0], capacity: 1 }] }]);
    occ.set('nest1#0', ['d', 'x']);
    expect(reconcile(tight, occ)).toEqual(['x']);
  });
});
