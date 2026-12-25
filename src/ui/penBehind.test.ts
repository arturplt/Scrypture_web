import { expect, it, vi } from 'vitest';
import { createBehind, nearerThan } from './penBehind';

const thing = (foot: number, x0 = 0, x1 = 50) => ({ foot, span: [x0, x1] as const, rise: [0, 100] as const, draw: vi.fn() });

it('hides a bird only behind what stands nearer and reaches over it', () => {
  const far = thing(40), near = thing(80), aside = thing(80, 200, 260), high = { ...thing(80), rise: [-90, -20] as const };
  expect(nearerThan([far, near, aside, high], 60, 10, 10, 58, 58)).toEqual([near]);
  expect(nearerThan([far, near], -1e9, 10, 10, 58, 58)).toEqual([far, near]);
});

it('draws straight into the scene when nothing is in front', () => {
  const g = {} as CanvasRenderingContext2D, draw = vi.fn(), far = thing(40);
  const behind = createBehind();
  behind.add({ foot: 60, x: 10, y: 10, w: 48, h: 48, draw });
  behind.flush(g, [far]);
  expect(draw).toHaveBeenCalledWith(g);
  expect(far.draw).not.toHaveBeenCalled();
});
