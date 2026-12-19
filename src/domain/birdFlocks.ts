import type { BirdSpecies } from './birds';

type Pattern = 'wedge' | 'cloud' | 'party' | 'glide';

/** seconds of wingbeats, then of gliding, over and over */
const RHYTHM: Record<Pattern, readonly [flap: number, glide: number]> = { wedge: [2.6, 1.3], cloud: [1.3, 0.5], party: [0.9, 0.6], glide: [0.9, 2.2] };

function patternFor(b: BirdSpecies, any = false): Pattern | undefined {
  if (['b69', 'b70', 'b71', 'b72'].includes(b.id)) return 'wedge';
  if (b.id === 'b13') return 'cloud';
  if (['b05', 'b06', 'b07', 'b15', 'b18', 'b32', 'b33', 'b36', 'b48'].includes(b.id)) return 'party';
  if (b.group === 'gulls') return 'glide';
  if (any) return 'party';   // (a flock of any other kind: a loose party)
}

/** A flock crossing the stage; `any`: every species may flock (a loose party when it has no pattern of its own), not only those that do. */
/** `howMany`: a fixed number of birds in the flock (1: a bird flying alone). */
export function createFlyby(visible: readonly BirdSpecies[], rnd = Math.random, any = false, howMany?: number, heading?: -1 | 1) {
  const candidates = visible.flatMap(bird => {
    const pattern = patternFor(bird, any);
    return pattern ? [{ bird, pattern }] : [];
  });
  if (!candidates.length) return;
  const { bird, pattern } = candidates[Math.floor(rnd() * candidates.length)];
  const flip = rnd() < 0.5 ? -1 : 1, direction = heading ?? flip;
  const count = howMany ?? (pattern === 'wedge' ? 7 : pattern === 'cloud' ? 16 : 3 + Math.floor(rnd() * 4));
  const slots = Array.from({ length: count }, (_, i) => {
    const rank = Math.ceil(i / 2);
    const side = i % 2 ? -1 : 1;
    const behind = pattern === 'wedge' ? rank * 22 : pattern === 'cloud' ? Math.floor(i / 4) * 13 + (i % 4) * 3 : i * 16;
    const across = pattern === 'wedge' ? side * rank * 7 : pattern === 'cloud' ? (i % 4 - 1.5) * 7 : (rnd() - 0.5) * 15;
    return { behind, across, phase: rnd() * 4 };
  });
  let distance = 0, age = 0;
  return {
    bird,
    step(dt: number, width: number) {
      age += dt;
      distance += dt * Math.max(pattern === 'cloud' ? 62 : 46, width / (pattern === 'cloud' ? 6 : 7.5));   // (a crossing takes some seven seconds, whatever the screen: it was a slow drift on a wide one)
      return distance < width + slots[count - 1].behind + bird.frame;
    },
    /** puts the flock `progress` (0..1) of the way across the stage, in step with something else (the sun): it still beats its wings, but its place is not its own. False once it has crossed */
    place(dt: number, width: number, progress: number) {
      age += dt;
      distance = progress * (width + slots[count - 1].behind + bird.frame);
      return progress < 1;
    },
    positions(width: number) {
      return slots.map(({ behind, across, phase }) => {
        const wave = Math.sin(age * 1.6 - behind / 24);
        const x = distance - bird.frame / 2 - behind;
        const y = 40 + across * (pattern === 'cloud' ? 1 + 0.23 * wave : 1)
          + wave * (pattern === 'cloud' ? 6 : pattern === 'party' ? 4 : 1);
        // the flock beats its wings in bursts and glides between them, together (each bird a hair behind the one in front); geese beat slowly and long, gulls glide most of the time
        const [flap, glide] = RHYTHM[pattern], at = ((age - behind / 90 + phase * 0.04) % (flap + glide) + flap + glide) % (flap + glide);
        const frame = at > flap ? 3 : [2, 3, 4, 3][Math.floor(at * (pattern === 'wedge' ? 6 : 11) + phase) % 4];
        return { x: Math.round(direction === 1 ? x : width - x), y: Math.round(y), direction, frame };
      });
    },
  };
}
