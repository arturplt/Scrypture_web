import type { Habit, Task } from './types';

/**
 * Your own task categories (Career, Home, Garden...): a name and a frame colour for the task cards. They only group tasks;
 * the stat a task trains is still chosen by its Body / Mind / Soul category and attributes.
 */
export interface CustomCategory { id: string; name: string; frame: string; updatedAt?: number }
export const MAX_CATEGORIES = 12, MAX_CATEGORY_NAME = 16;
/** The frames a category can use: the pixel-art frames that read well on a card. */
export const CATEGORY_FRAMES: readonly string[] = [
  // with ornate borders first, then the plain colours
  'blue_ornate', 'green_ornate', 'gold_ornate', 'green_gold_ornamental', 'wood_gold_gem', 'wood_steel', 'wood_tiger', 'tech', 'space', 'blue_steel', 'blue_turq',
  'blue_purple', 'grey_gun', 'grey_stone_chiseld', 'stone_block', 'mossy_stone_pixel_frame', 'red_gold', 'gold_thick', 'red_thick', 'bronze',
  'blue', 'green', 'orange', 'gold', 'red',
];
/** The frame id a chip or swatch draws: the sprite as drawn (not stretched or repeated), so the pixel art shows. */
export const categoryFrameId = (frame: string, corner: 8 | 16 = 16) => `${frame}:stretch:clean:${corner}`;
export const DEFAULT_CATEGORY_FRAME = 'blue_ornate';

export const cleanCategoryName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX_CATEGORY_NAME);
export const isCategoryFrame = (f: unknown): f is string => typeof f === 'string' && CATEGORY_FRAMES.includes(f);

/** Saved categories, checked: junk and duplicates dropped, a bad frame replaced, at most MAX_CATEGORIES. */
export function sanitizeCategories(raw: unknown): CustomCategory[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>(), names = new Set<string>(), out: CustomCategory[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.name !== 'string') continue;
    const name = cleanCategoryName(c.name), key = name.toLowerCase();
    if (!name || ids.has(c.id) || names.has(key) || out.length >= MAX_CATEGORIES) continue;
    ids.add(c.id); names.add(key);
    out.push({ id: c.id, name, frame: isCategoryFrame(c.frame) ? c.frame : DEFAULT_CATEGORY_FRAME, ...(typeof c.updatedAt === 'number' && Number.isFinite(c.updatedAt) ? { updatedAt: c.updatedAt } : {}) });
  }
  return out;
}

/** Is this name free (ignoring case), apart from the category `except`? */
export const categoryNameFree = (list: readonly CustomCategory[], name: string, except?: string) =>
  !!cleanCategoryName(name) && !list.some(c => c.id !== except && c.name.toLowerCase() === cleanCategoryName(name).toLowerCase());

/** How many tasks and habits each category holds, in list order. */
export const categoryCounts = (list: readonly CustomCategory[], tasks: readonly Pick<Task, 'groups'>[], habits: readonly Pick<Habit, 'groups'>[] = []) =>
  list.map(c => ({ ...c, count: tasks.filter(t => t.groups?.includes(c.id)).length + habits.filter(h => h.groups?.includes(c.id)).length }));

/** The ids of a saved item's categories: the list, or the single `group` older saves kept; repeats dropped. Empty = none. */
export const groupsFrom = (raw: { groups?: unknown; group?: unknown }): string[] => {
  const list = Array.isArray(raw.groups) ? raw.groups : typeof raw.group === 'string' ? [raw.group] : [];
  return [...new Set(list.filter((g): g is string => typeof g === 'string'))].slice(0, MAX_CATEGORIES);
};
/** Drop one category from a list of ids (undefined when nothing is left, so the field is not saved). */
export const withoutGroup = (groups: readonly string[] | undefined, id: string): string[] | undefined => {
  const next = (groups ?? []).filter(g => g !== id);
  return next.length ? next : undefined;
};
