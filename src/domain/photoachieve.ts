/**
 * Photo-mode achievements: what a picture shows when the shutter is pressed. A pure function from what the camera sees (the sun and the moon, or on the moon the planet, in the frame or not, how
 * high they stand), where the plane is (landed, in orbit, which world) and the ground under it, to the events the achievements read (stored like the other `ev:` events, see achievements.ts).
 */
export interface PhotoBody { inFrame: boolean; alt: number }   // alt: degrees above the horizon
export interface PhotoShot {
  moonWorld: boolean; landed: boolean; inOrbit: boolean; z: number;   // inOrbit: above the air, on rails
  hour: number;                                                       // the local solar time, hours
  pitch: number;                                                      // the camera's pitch, rad (negative: down)
  sun: PhotoBody | null; other: PhotoBody | null;                     // other: the moon seen from the planet, the planet seen from the moon
  eclipse: number;                                                    // how much of the sun the moon hides now, 0..1
  layer: number; bareFrom: number;                                    // the terrain layer under the plane and where the bare rock begins
}
export const SUN_RISE_ALT: readonly [number, number] = [-4, 14];
export const HILL_LAYER = 8;
/** The events a picture earns (always `ev:photo`, the first). */
export function photoEvents(p: PhotoShot): string[] {
  const out = ['ev:photo'], low = p.landed || (!p.inOrbit && p.z < 120);
  if (!p.moonWorld) {
    if (p.sun?.inFrame && p.sun.alt >= SUN_RISE_ALT[0] && p.sun.alt <= SUN_RISE_ALT[1]) out.push(p.hour < 12 ? 'ev:photo_sunrise' : 'ev:photo_sunset');
    if (p.sun?.inFrame && p.eclipse >= 0.9) out.push('ev:photo_eclipse');
    if (p.other?.inFrame && p.other.alt > 0 && p.sun && p.sun.alt < -3) out.push('ev:photo_moon');
    if (p.other?.inFrame && p.inOrbit) out.push('ev:photo_moon_orbit');
    if (p.inOrbit && p.pitch < -0.6) out.push('ev:photo_planet_orbit');
    if (low) {
      if (p.layer >= p.bareFrom + 55) out.push('ev:photo_peak');
      else if (p.layer >= p.bareFrom) out.push('ev:photo_mountain');
      else if (p.layer >= HILL_LAYER) out.push('ev:photo_hill');
    }
  } else if (p.other?.inFrame) {
    out.push(p.landed ? 'ev:photo_earth_moon' : p.z > 300 ? 'ev:photo_earth_lunar_orbit' : 'ev:photo_earth_moon');
  }
  return out;
}
