import { describe, expect, it } from 'vitest';
import { sanitizeAppearance } from '../domain/look';
import { designs, drawRecipe, readRecipe, recipeName } from './frameGenerator';
import { frameOr, resolveFrame } from './themes';

describe('runtime frames', () => {
  it('keeps generated themes through preset storage and app inheritance', () => {
    for (const design of designs) {
      const name = recipeName(design), frameTheme = name + '~300:::64';
      expect(readRecipe(name)).toEqual(design);
      expect(frameOr(sanitizeAppearance({ frameTheme }).frameTheme, 'app')).toBe(frameTheme);
      expect(resolveFrame('app', frameTheme, 'repeat', 'clean')).toMatchObject({ name, scale: 64, hue: 300 });
      expect(frameOr(name.slice(0,-1) + '9', 'app')).toBe('app');
    }
  });

  it('moves light without moving geometry or tinting the centre', () => {
    const a = drawRecipe(designs[0]), b = drawRecipe({ ...designs[0], light: 3 });
    expect(a.normals).toEqual(b.normals);
    expect(a.color).not.toEqual(b.color);
    const mid = 4 * (24 * 48 + 24);
    expect(a.color.slice(mid, mid+4)).toEqual(b.color.slice(mid, mid+4));
    expect([...a.normals.slice(mid, mid+4)]).toEqual([128,128,255,255]);
    expect(a.color[3]).toBe(0);
    expect(drawRecipe({ ...designs[0], relief: 0 }).color).toEqual(drawRecipe({ ...designs[0], relief: 0, light: 3 }).color);
  });

  it('matches both ends of every tile and keeps binary alpha', () => {
    for (const design of designs) for (const edge of ['repeat','mirror','random','stretch']) {
      const { color, normals } = drawRecipe(design, true, edge);
      for (const map of [color, normals]) {
        const pixels = new Uint32Array(map.buffer);
        for (let i = 0; i < 48; i++) {
          expect(pixels[48*i+16]).toEqual(pixels[48*i+31]);
          expect(pixels[48*16+i]).toEqual(pixels[48*31+i]);
        }
        expect(map.every((v,i) => i%4 !== 3 || v === 0 || v === 255)).toBe(true);
      }
    }
  });
});
