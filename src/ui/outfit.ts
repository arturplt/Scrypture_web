import { OUTFITS } from './arthurActors';

/** What Arthur wears, kept on this device. */
const KEY = 'scrypture:outfit';
export function savedOutfit(): string {
  try { const v = localStorage.getItem(KEY); if (v && OUTFITS.includes(v)) return v; } catch { /* no storage */ }
  return 'Ranger';
}
export function saveOutfit(name: string) { try { localStorage.setItem(KEY, name); } catch { /* no storage */ } }
