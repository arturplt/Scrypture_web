import { describe, expect, it } from 'vitest';
import { generatePlant, type Stage } from './generate';

describe('procedural flora recipes', () => {
  it('places the requested number of lily pads', () => {
    for (let count = 1; count <= 6; count++) {
      const lily = generatePlant('white_water_lily', 12, { count });
      expect(lily.parts.filter(p => p.name.startsWith('pad_'))).toHaveLength(count);
    }
  });

  it('hangs late cotton heads from individual stalklets', () => {
    const plant = generatePlant('cotton_grass', 17, { count: 3, stage: 2 });
    const heads = plant.parts.filter(p => p.name === 'head_loose');
    expect(heads).toHaveLength(6);
    expect(new Set(heads.map(p => p.parent)).size).toBe(6);
    expect(heads.every(p => plant.parts[p.parent].name === 'stalklet')).toBe(true);
  });

  it('retains bilberry branches and leaves as the fruit ripens', () => {
    for (const seed of [1, 4, 17, 31]) {
      const structure = (stage: Stage) => {
        const { parts } = generatePlant('bilberry', seed, { stage, count: 5 });
        return parts.filter(p => !['flower', 'berry_green', 'berry_ripe'].includes(p.name))
          .map(p => [p.name, p.flip, p.x - parts[0].x, p.y - parts[0].y]);
      };
      expect(structure(0)).toEqual(structure(1));
      expect(structure(1)).toEqual(structure(2));
    }
  });
});
