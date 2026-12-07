import { describe, it, expect } from 'vitest';
import { photoEvents, type PhotoShot } from './photoachieve';

const base: PhotoShot = { moonWorld: false, landed: true, inOrbit: false, z: 0, hour: 12, pitch: 0, sun: null, other: null, eclipse: 0, layer: 0, bareFrom: 60 };
const shot = (o: Partial<PhotoShot>): string[] => photoEvents({ ...base, ...o });

describe('photo events', () => {
  it('every picture counts as a photo', () => expect(shot({})).toEqual(['ev:photo']));
  it('a low sun in the frame is a sunrise in the morning and a sunset in the evening', () => {
    expect(shot({ hour: 6, sun: { inFrame: true, alt: 3 } })).toContain('ev:photo_sunrise');
    expect(shot({ hour: 18, sun: { inFrame: true, alt: 3 } })).toContain('ev:photo_sunset');
    expect(shot({ hour: 6, sun: { inFrame: false, alt: 3 } })).not.toContain('ev:photo_sunrise');
    expect(shot({ hour: 12, sun: { inFrame: true, alt: 70 } })).toEqual(['ev:photo']);
  });
  it('an eclipse needs the sun in the frame and nearly covered', () => {
    expect(shot({ sun: { inFrame: true, alt: 40 }, eclipse: 0.95 })).toContain('ev:photo_eclipse');
    expect(shot({ sun: { inFrame: true, alt: 40 }, eclipse: 0.5 })).not.toContain('ev:photo_eclipse');
  });
  it('the moon in a night sky; the moon from orbit; the planet looking down from orbit', () => {
    expect(shot({ sun: { inFrame: false, alt: -30 }, other: { inFrame: true, alt: 30 } })).toContain('ev:photo_moon');
    expect(shot({ landed: false, inOrbit: true, other: { inFrame: true, alt: 10 } })).toContain('ev:photo_moon_orbit');
    expect(shot({ landed: false, inOrbit: true, pitch: -1.4 })).toContain('ev:photo_planet_orbit');
    expect(shot({ landed: false, inOrbit: true, pitch: 0 })).not.toContain('ev:photo_planet_orbit');
  });
  it('the ground under a landed or low plane: hill, mountain, peak', () => {
    expect(shot({ layer: 3 })).toEqual(['ev:photo']);
    expect(shot({ layer: 12 })).toContain('ev:photo_hill');
    expect(shot({ layer: 70 })).toContain('ev:photo_mountain');
    expect(shot({ layer: 130 })).toContain('ev:photo_peak');
    expect(shot({ landed: false, z: 900, layer: 130 })).toEqual(['ev:photo']);   // (high in the air is not a picture of the peak)
  });
  it('on the moon the planet in the frame is the shot', () => {
    expect(shot({ moonWorld: true, other: { inFrame: true, alt: 20 } })).toContain('ev:photo_earth_moon');
    expect(shot({ moonWorld: true, landed: false, z: 4000, other: { inFrame: true, alt: 20 } })).toContain('ev:photo_earth_lunar_orbit');
    expect(shot({ moonWorld: true })).toEqual(['ev:photo']);
  });
});
