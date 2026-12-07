/**
 * The Paperplane HUD layout: which controls are shown and how far each is moved from where the stylesheet puts it, kept per preset (Classic, Acrobatics, Flying hoops, Spaceflight) and per
 * screen orientation. Offsets are fractions of the viewport (so a layout fits another phone), applied with the CSS `translate` property, which composes with the transforms the HUD
 * already uses. A preset is a base layout; the player's edits are stored beside it and win item by item. Pure: WorldMap/useHudLayout turn it into CSS, LayoutEditor writes the edits.
 */
/** The screen's orientation (p portrait, l landscape) and the view it is for (flying: nothing added; the free view `:free`; on foot `:foot`): the key a layout is kept under. */
export type Ctx = 'fly' | 'free' | 'foot' | 'hide' | 'fpv';
export type Orient = string;
export const HUD_IDS = ['exit', 'menu', 'minimap', 'eye', 'sky', 'node', 'lock', 'chase', 'rocket', 'rocketauto', 'gauge', 'keys', 'pattern', 'sas', 'acro', 'boost', 'throw', 'orbitreadout', 'altbar', 'guide', 'fps', 'photo', 'stickL', 'stickR', 'zoomsl', 'tiltsl', 'score', 'best', 'height'] as const;
export type HudId = typeof HUD_IDS[number];
/** `dx`, `dy`: fractions of the viewport's width and height; `hidden`: the control is left out. Missing = as the stylesheet has it. */
export interface Item { dx?: number; dy?: number; hidden?: boolean; /** laid on its side (the altitude bar runs across the screen) */ h?: boolean }
export type Layout = Partial<Record<HudId, Item>>;
export type PresetId = 'classic' | 'acro' | 'hoops' | 'space';
export const PRESET_IDS: readonly PresetId[] = ['classic', 'acro', 'hoops', 'space'];
export type PerOrient = Record<string, Layout>;
/** `v`: 2 once the layouts are kept per view (flying, free, walking, hidden, FPV): what was saved before that was one shared set for them all, and does not fit any of them. */
export interface LayoutPrefs { active: PresetId; edits: Record<PresetId, PerOrient>; v?: number }
export const LAYOUT_VERSION = 2;

const hide = (...ids: HudId[]): Layout => Object.fromEntries(ids.map(i => [i, { hidden: true }])) as Layout;
const both = (l: Layout): PerOrient => ({ p: l, l: { ...l } });
/** The presets' own layouts. Classic is the game as it always was; the others leave out what the kind of flying does not use (the player moves things on from there). */
export const PRESETS: Record<PresetId, PerOrient> = {
  classic: both({}),
  acro: both(hide('sky', 'node', 'rocketauto', 'altbar', 'guide', 'orbitreadout', 'fps')),
  hoops: both(hide('sky', 'node', 'rocket', 'rocketauto', 'altbar', 'guide', 'orbitreadout', 'fps')),
  space: both({ ...hide('acro', 'pattern', 'keys', 'boost', 'fps', 'minimap', 'score', 'best'), altbar: { h: true } }),   // (spaceflight: no minimap and no hoop count, the altitude bar runs across the top in their place)
};

export const orientOf = (vw: number, vh: number, ctx: Ctx = 'fly'): Orient => `${vw < vh ? 'p' : 'l'}${ctx === 'fly' ? '' : `:${ctx}`}`;
const KEY_RE = /^[pl](:free|:foot|:hide|:fpv)?$/;
export const emptyEdits = (): Record<PresetId, PerOrient> => ({ classic: { p: {}, l: {} }, acro: { p: {}, l: {} }, hoops: { p: {}, l: {} }, space: { p: {}, l: {} } });
export const defaultLayoutPrefs = (): LayoutPrefs => ({ active: 'classic', edits: emptyEdits(), v: LAYOUT_VERSION });

const isId = (k: string): k is HudId => (HUD_IDS as readonly string[]).includes(k);
const frac = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : undefined);
function cleanLayout(raw: unknown): Layout {
  const out: Layout = {}; if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isId(k) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>, it: Item = {}, dx = frac(r.dx), dy = frac(r.dy);
    if (dx !== undefined) it.dx = dx; if (dy !== undefined) it.dy = dy; if (typeof r.hidden === 'boolean') it.hidden = r.hidden; if (typeof r.h === 'boolean') it.h = r.h;
    if (Object.keys(it).length) out[k] = it;
  }
  return out;
}
/** What came out of localStorage, made safe: unknown presets / controls dropped, offsets kept within one screen. */
export function sanitizeLayoutPrefs(raw: unknown): LayoutPrefs {
  const out = defaultLayoutPrefs(); if (!raw || typeof raw !== 'object') return out;
  const r = raw as { active?: unknown; edits?: unknown };
  if (typeof r.active === 'string' && (PRESET_IDS as readonly string[]).includes(r.active)) out.active = r.active as PresetId;
  if ((raw as { v?: unknown }).v !== LAYOUT_VERSION) return out;   // (an old shared layout is dropped once: its places were chosen for another view and now lie over the wrong controls; the preset stays)
  if (r.edits && typeof r.edits === 'object') for (const id of PRESET_IDS) { const e = (r.edits as Record<string, unknown>)[id]; if (e && typeof e === 'object') for (const [k, v] of Object.entries(e as Record<string, unknown>)) if (KEY_RE.test(k)) out.edits[id][k] = cleanLayout(v); }
  return out;
}

/** The layout in force: offsets in px and the hidden ones. The player's edit of a control replaces the preset's value for the fields it sets. */
export function resolveLayout(prefs: LayoutPrefs, orient: Orient, vw: number, vh: number): { offsets: Partial<Record<HudId, [number, number]>>; hidden: HudId[]; horiz: HudId[] } {
  const foot = orient.endsWith(':foot') || orient.endsWith(':hide'), fpv = orient.endsWith(':fpv');
  const base: Layout = foot ? {} : fpv ? { ...PRESETS[prefs.active][orient[0]], ...hide('gauge') } : PRESETS[prefs.active][orient[0]], edit = prefs.edits[prefs.active][orient] ?? {}, offsets: Partial<Record<HudId, [number, number]>> = {}, hidden: HudId[] = [], horiz: HudId[] = [];   // (in the FPV view the attitude instrument is left out: the view is its own)
  for (const id of HUD_IDS) {
    const it: Item = { ...base[id], ...edit[id] };
    if (it.dx || it.dy) offsets[id] = [Math.round((it.dx ?? 0) * vw), Math.round((it.dy ?? 0) * vh)];
    if (it.hidden) hidden.push(id);
    if (it.h) horiz.push(id);
  }
  return { offsets, hidden, horiz };
}
/** The offset (px) of one control now. */
export const offsetOf = (prefs: LayoutPrefs, id: HudId, orient: Orient, vw: number, vh: number): [number, number] => resolveLayout(prefs, orient, vw, vh).offsets[id] ?? [0, 0];
export const isHidden = (prefs: LayoutPrefs, id: HudId, orient: Orient): boolean => resolveLayout(prefs, orient, 1, 1).hidden.includes(id);

/** Keep a control on the screen: `rect` is where it is now (with its present offset), `off` the offset wanted; returns the offset that keeps `margin` px of it on screen on every side. */
export function clampOffset(rect: { x: number; y: number; w: number; h: number }, cur: [number, number], off: [number, number], vw: number, vh: number, margin = 0): [number, number] {
  const bx = rect.x - cur[0], by = rect.y - cur[1];   // (where it would stand with no offset)
  return [Math.round(Math.max(margin - bx, Math.min(vw - margin - rect.w - bx, off[0]))), Math.round(Math.max(margin - by, Math.min(vh - margin - rect.h - by, off[1])))];
}

const withEdit = (prefs: LayoutPrefs, orient: Orient, f: (l: Layout) => Layout): LayoutPrefs => ({ ...prefs, edits: { ...prefs.edits, [prefs.active]: { ...prefs.edits[prefs.active], [orient]: f(prefs.edits[prefs.active][orient] ?? {}) } } });
/** Move a control to the offset `[px, py]` (px; stored as fractions) in the active preset. */
export const moveItem = (prefs: LayoutPrefs, id: HudId, orient: Orient, px: number, py: number, vw: number, vh: number): LayoutPrefs => withEdit(prefs, orient, l => ({ ...l, [id]: { ...l[id], dx: px / vw, dy: py / vh } }));
/** Lay a control on its side (or upright again) in the active preset. */
export const turnItem = (prefs: LayoutPrefs, id: HudId, orient: Orient, h: boolean): LayoutPrefs => withEdit(prefs, orient, l => ({ ...l, [id]: { ...l[id], h } }));
export const isHoriz = (prefs: LayoutPrefs, id: HudId, orient: Orient): boolean => resolveLayout(prefs, orient, 1, 1).horiz.includes(id);
export const hideItem = (prefs: LayoutPrefs, id: HudId, orient: Orient, hidden: boolean): LayoutPrefs => withEdit(prefs, orient, l => ({ ...l, [id]: { ...l[id], hidden } }));
export const resetItem = (prefs: LayoutPrefs, id: HudId, orient: Orient): LayoutPrefs => withEdit(prefs, orient, l => { const n = { ...l }; delete n[id]; return n; });
export const resetPreset = (prefs: LayoutPrefs, orient: Orient): LayoutPrefs => withEdit(prefs, orient, () => ({}));
export const setActive = (prefs: LayoutPrefs, id: PresetId): LayoutPrefs => ({ ...prefs, active: id });
export const nextPreset = (id: PresetId): PresetId => PRESET_IDS[(PRESET_IDS.indexOf(id) + 1) % PRESET_IDS.length];
