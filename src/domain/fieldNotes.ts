// Faunarite's field notebook: what the player has actually watched each animal do in the Pen.
// Kept in the valley save, by species id; every note only ever grows, so two devices merge by union.
export interface FieldNote {
  /** how many times it was observed */
  seen: number;
  /** the kinds of behaviour or evidence recorded for it, from FIELD_ACTS */
  acts: string[];
  first: number;
  /** a rare kind (RARE_SPECIES) */
  rare?: true;
}
export type Field = Record<string, FieldNote>;

export const FIELD_ACTS = ['feeding', 'drinking', 'sleeping', 'grooming', 'stretching', 'stalking', 'chasing', 'fleeing', 'alert', 'digging', 'roaming', 'resting', 'perching', 'flying', 'tracks', 'burrow', 'young', 'larder'] as const;
export type FieldAct = typeof FIELD_ACTS[number];
export const MAX_SPECIES = 400;

/** What an animal's activity is called in the notebook. */
export const actOf = (state: string): FieldAct | null => ({
  feed: 'feeding', forage: 'feeding', sleep: 'sleeping', groom: 'grooming', stretch: 'stretching', stalk: 'stalking', chase: 'chasing',
  flee: 'fleeing', alert: 'alert', dig: 'digging', roam: 'roaming', rest: 'resting', perch: 'perching', fly: 'flying', swim: 'roaming',
} as Record<string, FieldAct>)[state] ?? null;

/** Species that are seldom seen: the hunters, the shy and the big. */
export const RARE_SPECIES = /otter|beaver|wildcat|marten|polecat|stoat|golden eagle|osprey|peregrine|merlin|red kite|short-eared|long-eared|ptarmigan|puffin|adder|smooth snake|sand lizard|dormouse|natterjack|great crested newt|wild boar|red deer/i;

export function addNote(field: Field | undefined, species: string, act: FieldAct | null, now: number, rare = false): Field {
  const old = field?.[species];
  if (!old && Object.keys(field ?? {}).length >= MAX_SPECIES) return field ?? {};
  const acts = act && !old?.acts.includes(act) ? [...(old?.acts ?? []), act] : old?.acts ?? [];
  return { ...field, [species]: { seen: Math.min(1e6, (old?.seen ?? 0) + 1), acts, first: old?.first ?? now, ...(rare || old?.rare ? { rare: true as const } : {}) } };
}

export function sanitizeField(raw: unknown): Field {
  const out: Field = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_SPECIES)) {
    if (!/^[A-Za-z0-9-]{1,24}$/.test(id) || typeof v !== 'object' || v === null) continue;
    const n = v as Record<string, unknown>;
    const acts = Array.isArray(n.acts) ? [...new Set(n.acts.filter((a): a is FieldAct => (FIELD_ACTS as readonly unknown[]).includes(a)))] : [];
    const seen = typeof n.seen === 'number' && Number.isFinite(n.seen) ? Math.max(1, Math.min(1e6, Math.floor(n.seen))) : 1;
    out[id] = { seen, acts, first: typeof n.first === 'number' && Number.isFinite(n.first) ? n.first : 0, ...(n.rare === true ? { rare: true as const } : {}) };
  }
  return out;
}

export function mergeField(a: Field | undefined, b: Field | undefined): Field {
  const out: Field = { ...a };
  for (const [id, n] of Object.entries(b ?? {})) {
    const m = out[id];
    out[id] = m ? { seen: Math.max(m.seen, n.seen), acts: [...new Set([...m.acts, ...n.acts])], first: Math.min(m.first || n.first, n.first || m.first), ...(m.rare || n.rare ? { rare: true as const } : {}) } : n;
  }
  return out;
}

/** The counts the trophies look at. */
export function fieldStats(field: Field | undefined) {
  const f = field ?? {}, ids = Object.keys(f);
  return {
    species: ids.length,
    pairs: ids.reduce((n, id) => n + f[id].acts.length, 0),
    tracked: ids.filter((id) => f[id].acts.includes('tracks')).length,
    dens: ids.filter((id) => f[id].acts.includes('burrow')).length,
    young: ids.filter((id) => f[id].acts.includes('young')).length,
    hunts: ids.filter((id) => f[id].acts.includes('chasing') || f[id].acts.includes('stalking')).length,
  };
}
