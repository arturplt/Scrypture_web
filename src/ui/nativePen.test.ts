import { afterEach, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { type Activity, generateChunk, residents, roster } from '../domain/penWorld';
import { actorFrame } from './penResidents';
import { penView } from './penView';
import { actions } from '../data/hooks';
import { mountNativePen } from './NativePen';
import { LOOK_MS } from './penLook';

const placed = vi.hoisted(() => [] as { id: string; entry: string; x: number; depth: number }[]);
const settings = vi.hoisted(() => ({ pen: { clock: 'fixed', minutes: 0, birds: true, wind: false } }));
vi.mock(
  '../data/hooks',
  () => ({
    actions: { buildPlace: vi.fn(() => 'new'), buildMove: vi.fn(), buildRemove: vi.fn(() => true), editSoil: vi.fn(() => true), savePenColonies: vi.fn(), fieldNote: vi.fn(), caughtBird: vi.fn() },
    store: { getState: () => ({ settings, valley: { trip: 0, placed } }) },
  }),
);
vi.mock('./PenScope', () => ({ scopeIsOn: () => false, setScope: vi.fn() }));
vi.mock('../i18n/useT', () => ({ useT: () => {} }));
vi.mock('./penValley', () => ({ createValleyPainter: () => ({
  catalog: { byId: new Map([['t-pip', { id: 't-pip', rect: [0, 0, 60, 64], pivot: [30, 64] }]]) },
  things: () => [], page: () => ({}), backdrop() {}, destroy() {},
}) }));
vi.mock('./penSurface', () => ({ createSurface: () => () => new Map(), GROUND_EXTRA: 46, GROUND_H: 107, ROW_FEET: [-100, -72, -42, -8] }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('can draw every animal pose at 1× without sampling outside a file', async () => {
  const base = residents(generateChunk(44))[0];
  const frames = new Map<string, { w: number; h: number }>();
  for (const species of roster) {
    for (const state of ['feed', 'alert', 'sleep', 'roam', 'flee', 'fly'] as Activity[]) {
      const f = actorFrame({ ...base, state, species, phase: .999, target: { x: 0, y: 0 } }, .25);
      if (state === 'sleep') expect(actorFrame({ ...base, state, species }, 3.5)).toEqual(f);
      const bounds = frames.get(f.url);
      frames.set(f.url, { w: Math.max(f.sx + f.w, bounds?.w ?? 0), h: Math.max(f.sy + f.h, bounds?.h ?? 0) });
    }
  }
  for (const [file, rect] of frames) {
    const m = await sharp('public' + file).metadata();
    expect(m.width, file).toBeGreaterThanOrEqual(rect.w);
    expect(m.height, file).toBeGreaterThanOrEqual(rect.h);
  }
}, 30000);

it('navigates the cottage and tunnel cutaway without moving the saved anchor, then releases the scene', () => {
  // (who lives where changes with the day, and who has flown south with the month: it is always the same day here)
  vi.setSystemTime(new Date(2026, 11, 22, 12));
  const listeners = new Map<string, (e: unknown) => void>();
  const events = {
    addEventListener: (name: string, fn: (e: unknown) => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const style = { setProperty() {} };
  const rect = () => ({ left: 0, top: 0, right: 0, bottom: 0 });
  const avatar = { width: 48, height: 44, style: {}, isConnected: true, getBoundingClientRect: rect };
  const card = { ...events, style, dataset: {}, toggleAttribute() {}, querySelector: () => avatar };
  const host = { clientWidth: 400, clientHeight: 400, getBoundingClientRect: rect, closest: () => card };
  const drawImage = vi.fn();
  let marks = 0;
  const context = {
    drawImage,
    fillStyle: '',
    fillText() {},
    measureText: () => ({ width: 40 }),
    fillRect(_x: number, _y: number, w: number, h: number) {
      if (this.fillStyle === '#f7e7b0' && w === 5 && h === 1) marks++;
    },
    save() {},
    restore() {},
    translate() {},
    clearRect() {},
    beginPath() {},
    rect() {},
    clip() {},
    scale() {},
    // (the lamps' light works on pixels: penLamps.ts)
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const cv = { parentElement: host, style, getBoundingClientRect: rect, getContext: () => context };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  vi.stubGlobal('window', events);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'Image',
    class {
      complete = true;
      naturalWidth = 1;
      naturalHeight = 1;
    },
  );
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('ImageData', class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  const leave = { current: () => {} }, look = { current: (_dir: 1 | -1) => {} }, places: string[] = [], ends: number[] = [];
  penView.pos = 44;
  const stop = mountNativePen(cv as unknown as HTMLCanvasElement, (v) => places.push(v), leave, look, (v) => ends.push(v));
  try {
    penView.depth = 0;
    penView.apply!(1000);
    const back = parseFloat((avatar.style as CSSStyleDeclaration).top);
    penView.depth = 1;
    penView.apply!(1010);
    const front = parseFloat((avatar.style as CSSStyleDeclaration).top);
    penView.depth = 0;
    expect(front - back).toBe(87);
    expect(front + avatar.height).toBe(298 - 3);
    expect(avatar.style).toMatchObject({ width: '48px' });
    // Nighttime still has the rabbits, sleeping in the burrow, and birds on roosts.
    const seen = penView.scopeBirds!();
    expect(seen.some((a) => a.key.startsWith('43-') && a.key.endsWith('ACT-M02-02'))).toBe(true);
    expect(seen.some((a) => /^44-\d+-b/.test(a.key))).toBe(true);
    expect(marks).toBeGreaterThan(0);

    const click = (clientX: number, clientY: number) =>
      listeners.get('click')!({ clientX, clientY, target: { closest: () => false } });
    // Arthur is drawn from the ground's own place. A tap is his company's first, then the scenery's; bare grass is somewhere to walk.
    const arthur = { live: true, indoors: false, opening: null, wet: false, angling: false, fish: () => false, go: () => false, draw: vi.fn(), tap: vi.fn((x: number) => x === 7), walk: vi.fn(), head: () => ({ x: 0, y: 0 }) };
    penView.actors = arthur;
    penView.apply!(1020);
    expect(arthur.draw).toHaveBeenLastCalledWith(expect.objectContaining({ unit: 1, W: 400, H: 400, left: 44 * 256 - 200, floor: 298, room: '', cover: expect.any(Array) }));
    click(7, 276);
    expect(arthur.walk).not.toHaveBeenCalled();
    click(120, 292);
    expect(arthur.walk).toHaveBeenLastCalledWith(120, 292);
    penView.build.open = true;
    click(120, 292);
    penView.build.tool = 't-pip';
    penView.build.row = 2;
    click(200, 250);
    expect(actions.buildPlace).toHaveBeenCalledWith('t-pip', {}, 44, .625);
    penView.build.undo?.();
    expect(actions.buildRemove).toHaveBeenCalledWith('new');

    // At the same X coordinate pick by Y and depth. A click on empty sky does nothing.
    placed.push({ id: 'near', entry: 't-pip', x: 44, depth: .875 }, { id: 'far', entry: 't-pip', x: 44, depth: .625 });
    const oldRead = context.getImageData;
    context.getImageData = (x, y, w, h) => ({ ...oldRead(x, y, w, h), data: new Uint8ClampedArray(w * h * 4).fill(255) });
    penView.build.tool = 'erase';
    click(200, 40);
    expect(actions.buildRemove).toHaveBeenCalledTimes(1);
    click(200, 210);
    expect(actions.buildRemove).toHaveBeenLastCalledWith('far');
    click(200, 237);
    expect(actions.buildRemove).toHaveBeenLastCalledWith('near');
    penView.build.tool = null;
    penView.build.onRow = vi.fn();
    listeners.get('pointerdown')!({ clientX: 200, clientY: 237, target: { closest: () => false }, preventDefault() {}, stopPropagation() {} });
    expect(penView.build.selected).toBe('near');
    expect(penView.build.onRow).toHaveBeenCalledWith(3);
    listeners.get('pointerup')!({});
    click(200, 237);
    penView.build.changeRow?.(0);
    expect(actions.buildMove).toHaveBeenLastCalledWith('near', 44, .125);
    penView.build.undo?.();
    expect(actions.buildMove).toHaveBeenLastCalledWith('near', 44, .875);
    context.getImageData = oldRead;
    placed.length = 0;
    delete penView.build.onRow;
    penView.build.selected = null;
    penView.build.row = 1;
    penView.build.open = false;
    expect(arthur.walk).toHaveBeenCalledTimes(1);
    expect(places).toEqual([]);
    penView.actors = null;

    click(278, 197 + 46);
    expect(places[places.length - 1]).toBe('cottage');
    penView.apply!(1100);
    leave.current();
    penView.apply!(1200);
    click(200 + generateChunk(44).route[0].x, 252 + 46);
    expect(places[places.length - 1]).toBe('below');
    penView.pan?.(200);
    penView.panX?.(60);
    penView.apply!(1300);
    // Back takes the view up smoothly, and what it had gone sideways too.
    leave.current();
    penView.apply!(1400);
    penView.apply!(1400 + LOOK_MS / 2);
    expect(penView.exploring).toBe(true);
    penView.apply!(1400 + LOOK_MS * 2);
    expect(penView.exploring).toBe(false);
    expect(places[places.length - 1]).toBe('');
    // The stone arrows: up to the sky, no further, and down again to the ground, then into the soil.
    let t = 1400 + LOOK_MS * 2;
    const glide = () => { penView.apply!(t += 10); penView.apply!(t += LOOK_MS * 2); };
    look.current(-1); glide();
    expect([places[places.length - 1], ends[ends.length - 1]]).toEqual(['above', -1]);
    look.current(-1); glide();
    expect(places[places.length - 1]).toBe('above');
    look.current(1); glide();
    expect([places[places.length - 1], ends[ends.length - 1]]).toEqual(['', 0]);
    look.current(1); glide();
    expect([places[places.length - 1], ends[ends.length - 1]]).toEqual(['below', 0]);
    // On down through the layers to the middle of the planet, and one press of Back returns from there.
    let stops = 0;
    while (ends[ends.length - 1] !== 1 && stops < 30) { look.current(1); glide(); stops++; }
    expect(stops).toBe(13);
    expect(places[places.length - 1]).toBe('deep');
    click(3, 330); glide();
    expect(places[places.length - 1]).toBe('deep');
    leave.current(); penView.apply!(t += 10); penView.apply!(t += 5000);
    expect([places[places.length - 1], penView.exploring]).toEqual(['', false]);
    look.current(1); glide();
    look.current(-1); glide();
    expect(penView.exploring).toBe(false);
    // A tap on the ground, or on the soil under it, brings the view back.
    look.current(1); glide();
    click(3, 330); glide();
    expect([places[places.length - 1], penView.exploring]).toEqual(['', false]);
    // An underground tap is measured relative to the scrolled soil, not the viewport.
    penView.build.underground?.();
    penView.apply!(t += 20);
    penView.build.tool = 'soil:56';
    click(280, 304);
    expect(actions.editSoil).toHaveBeenLastCalledWith(44, [{x:80,y:220,tool:56}]);
    penView.build.undo?.();
    expect(actions.editSoil).toHaveBeenLastCalledWith(44, []);
    penView.build.redo?.();
    expect(actions.editSoil).toHaveBeenLastCalledWith(44, [{x:80,y:220,tool:56}]);
    penView.build.tool = null;
    penView.build.surface?.();
    // Evict the starting chunks, revisit, and exercise fractional device-pixel scaling.
    penView.pos = 60;
    penView.apply!(t += 80);
    vi.stubGlobal('devicePixelRatio', 2.625);
    penView.pos = 44;
    penView.apply!(t += 100);
    expect(avatar.style).toMatchObject({ width: '48px' });
    expect(penView.scopeBirds!().some((a) => a.key.startsWith('43-') && a.key.endsWith('ACT-M02-02'))).toBe(true);
    expect(penView.exploring).toBe(false);
    expect(penView.pos).toBe(44);
    expect(drawImage.mock.calls.length).toBeGreaterThan(20);
    for (const call of drawImage.mock.calls) {
      expect(call.slice(1).every(Number.isInteger)).toBe(true);
      if (call.length === 9) expect(call.slice(3, 5)).toEqual(call.slice(7, 9));
    }
  } finally {
    penView.build.tool = null;
    stop();
    penView.pos = 0;
  }
  expect(penView.apply).toBeNull();
  expect(listeners.size).toBe(0);
});
