import { describe, expect, it } from 'vitest';
import { MEADOW_SPAN } from './penMeadow';
import { createSkyTorch, heightOf, HOP, jump, newParty, partyAt, perform, RUN, setDrowsy, shownAct, TICKS, stepParty, useCrate, WALK, walkTo, type Party } from './arthur';

const STILL = { dx: 0, dz: 0, run: false };
const run = (p: Party, seconds: number, steer = STILL, front = MEADOW_SPAN, stay = false) => { for (let i = 0; i < seconds * 60; i++) stepParty(p, 1 / 60, steer, front, stay); };
const at = () => newParty(1000, 60);

describe('Arthur in the pen', () => {
  it('walks to where he is sent, at his own pace, and stops there', () => {
    const p = at();
    walkTo(p, { x: 1000 + WALK, y: 60 });
    run(p, .5);
    expect(p.arthur.act).toBe('Walk');
    run(p, 1);
    expect(p.arthur).toMatchObject({ act: 'Idle', y: 60 });
    expect(p.arthur.x).toBeCloseTo(1000 + WALK, 1);
  });

  it('steers without an edge along the valley, but stays on the grass', () => {
    const p = at();
    run(p, 10, { dx: -1, dz: 0, run: true });
    expect(p.arthur.x).toBeLessThan(1000 - RUN * 9.5);
    run(p, 10, { dx: 0, dz: 1, run: true });
    expect(p.arthur.y).toBe(MEADOW_SPAN);
    run(p, 10, { dx: 0, dz: -1, run: true });
    expect(p.arthur.y).toBe(0);
  });

  it('steering takes over from where he was sent', () => {
    const p = at();
    walkTo(p, { x: 1300, y: 60 });
    run(p, .2, { dx: -1, dz: 0, run: false });
    expect(p.target).toBeNull();
  });

  it('fetches the crate, carries it and sets it down where he is told', () => {
    const p = at();
    useCrate(p);
    run(p, 6);
    expect(p.holding).toBe(true);
    expect(p.arthur.act).toBe('Hold');
    useCrate(p, { x: 900, y: 30 });
    run(p, .5);
    expect(p.arthur.act).toBe('Carry');
    run(p, 10);
    expect(p.holding).toBe(false);
    expect(Math.abs(p.crate.x - 900)).toBeLessThan(1);
    expect(Math.abs(p.crate.y - 30)).toBeLessThan(1);
  });

  it('can always reach the crate, at either edge of the grass and when the ground is cut short by the zoom', () => {
    for (const front of [0, 20, MEADOW_SPAN]) for (const y of [0, front]) {
      const p = newParty(1000, y, front);
      p.crate.y = y;
      useCrate(p);
      run(p, 6, STILL, front);
      expect(p.holding, `front ${front}, y ${y}`).toBe(true);
      useCrate(p);
      run(p, 6, STILL, front);
      expect(p.holding).toBe(false);
      expect(p.crate.y).toBeGreaterThanOrEqual(0);
      expect(p.crate.y).toBeLessThanOrEqual(front);
    }
  });

  it('brings everyone back onto the ground when it is cut short', () => {
    const p = newParty(1000, MEADOW_SPAN);
    walkTo(p, { x: 1200, y: MEADOW_SPAN });
    stepParty(p, 1 / 60, STILL, 25);
    for (const q of [p.arthur, p.bobr, p.crate, p.target!]) expect(q.y).toBeLessThanOrEqual(25);
  });

  it('jumps on the spot, bends his knees and is still where he was', () => {
    const p = at();
    let top = 0;
    const acts = new Set<string>();
    expect(jump(p)).toBe(true);
    expect(jump(p)).toBe(false);   // (not again in the air)
    for (let i = 0; i < 60; i++) { stepParty(p, 1 / 60, STILL); top = Math.max(top, heightOf(p)); acts.add(p.arthur.act); }
    expect(top).toBeGreaterThan(HOP * .95);
    expect([...acts]).toEqual(['Jump', 'Land', 'Idle']);
    expect(p.arthur).toMatchObject({ x: 1000, y: 60 });
    expect(heightOf(p)).toBe(0);
  });

  it('a running jump loses no ground, and he runs straight on', () => {
    const a = at(), b = at(), right = { dx: 1, dz: 0, run: true };
    run(a, .5, right); run(b, .5, right);
    jump(a);
    run(a, .7, right); run(b, .7, right);
    expect(a.arthur.x).toBeCloseTo(b.arthur.x, 6);
    expect(a.arthur.act).toBe('Run');
    expect(Math.abs(a.bobr.x - b.bobr.x)).toBeLessThan(1);   // (Bóbr does not fall behind for it)
  });

  it('does not jump with the crate, and lands before he bends for it', () => {
    const p = at();
    useCrate(p);
    while (Math.hypot(p.arthur.x - p.target!.x, p.arthur.y - p.target!.y) > 4) stepParty(p, 1 / 60, STILL);
    jump(p);
    for (let i = 0; i < 30; i++) { stepParty(p, 1 / 60, STILL); expect(p.busy && p.hop !== null).toBeFalsy(); }
    run(p, 2);
    expect(p.holding).toBe(true);
    expect(jump(p)).toBe(false);
  });

  it('Bóbr keeps up, stays while he talks, and catches up after', () => {
    const p = at(), gap = () => Math.hypot(p.arthur.x - p.bobr.x, 2 * (p.arthur.y - p.bobr.y));
    run(p, 6, { dx: 1, dz: 0, run: true });
    expect(gap()).toBeLessThan(140);
    const was = p.bobr.x;
    run(p, 3, { dx: 1, dz: 0, run: false }, MEADOW_SPAN, true);
    expect(p.bobr.x).toBe(was);
    run(p, 6);
    expect(gap()).toBeLessThan(80);
    expect(gap()).toBeGreaterThan(20);   // (beside him, not inside him)
  });

  it('knows who was tapped', () => {
    const p = at();
    expect(partyAt(p, { x: p.arthur.x, y: p.arthur.y - 24 })).toBe('arthur');
    expect(partyAt(p, { x: p.bobr.x, y: p.bobr.y - 10 })).toBe('bobr');
    expect(partyAt(p, { x: p.crate.x, y: p.crate.y - 7 })).toBe('crate');
    expect(partyAt(p, { x: p.arthur.x - 60, y: p.arthur.y })).toBeNull();
  });
});

describe('Arthur in a room', () => {
  const room = () => { const p = newParty(-30, 28, 56); p.minX = -100; p.maxX = 100; return p; };

  it('stops at the walls, and so does Bóbr', () => {
    const p = room();
    run(p, 6, { dx: 1, dz: 0, run: true }, 56);
    expect(p.arthur.x).toBe(100);
    expect(p.bobr.x).toBeLessThanOrEqual(100);
    walkTo(p, { x: -900, y: 28 });
    run(p, 10, STILL, 56);
    expect(p.arthur.x).toBeCloseTo(-100, 0);
  });

  it('has no crate to tap or fetch when it was left elsewhere', () => {
    const p = room();
    p.crateHere = false;
    useCrate(p);
    expect(p.target).toBeNull();
    expect(partyAt(p, p.crate)).not.toBe('crate');
  });
});

describe('the workshop movements', () => {
  it('plays a chain to its end and goes back to standing', () => {
    const p = at();
    expect(perform(p, 'Nap')).toBe(true);
    run(p, 3);
    expect(p.arthur.act).toBe('Sleep');
    run(p, 9);
    expect(p.arthur.act).toBe('Idle');
    expect(p.seq).toEqual([]);
  });

  it('is left off as soon as he is steered', () => {
    const p = at();
    perform(p, 'Wave');
    run(p, .2, { dx: 1, dz: 0, run: false });
    expect(p.seq).toEqual([]);
    expect(p.arthur.act).toBe('Walk');
  });

  it('brings Bóbr over before he is hugged', () => {
    const p = at();
    perform(p, 'Hug Bóbr');
    run(p, 1.5);
    expect(p.arthur.act).toBe('Hug Bóbr');
    expect(Math.abs(Math.abs(p.bobr.x - p.arthur.x) - 24)).toBeLessThan(1);
  });

  it('crouches, creeps, rises, and slides out of a run', () => {
    const p = at();
    perform(p, 'Crouch');
    run(p, 1, { dx: 1, dz: 0, run: false });
    expect(p.arthur.act).toBe('Crouch walk');
    perform(p, 'Crouch');
    run(p, 1, { dx: 1, dz: 0, run: true });
    expect(p.arthur.act).toBe('Run');
    perform(p, 'Crouch');
    run(p, .1);
    expect(p.arthur.act).toBe('Slide');
    run(p, 1);
    expect(p.arthur.act).toBe('Crouch');
  });

  it('rolls forward', () => {
    const p = at(), x = p.arthur.x;
    perform(p, 'Roll');
    run(p, 1);
    expect(p.arthur.x).toBeGreaterThan(x + 30);
  });

  for (const [kind, way] of [['Push', 1], ['Pull', -1], ['Drag', -1]] as const) it(`${kind.toLowerCase()}s the crate`, () => {
    const p = at(), x = p.crate.x;
    expect(perform(p, kind)).toBe(true);
    run(p, 8);
    expect(p.haul).toBeNull();
    expect(p.crate.x - x).toBeCloseTo(48 * way, 0);
  });

  it('does none of it with the crate in his arms', () => {
    const p = at();
    useCrate(p); run(p, 6);
    expect(perform(p, 'Wave')).toBe(false);
  });
});

describe('bedtime', () => {
  const asleep = () => { const p = at(); setDrowsy(p, true); run(p, 8); return p; };

  it('sits, lies down and sleeps on, with Bóbr beside him', () => {
    const p = at();
    setDrowsy(p, true);
    const seen: string[] = [];
    for (let i = 0; i < 60 * 30; i++) { stepParty(p, 1 / 60, STILL, MEADOW_SPAN, false); if (seen[seen.length - 1] !== p.arthur.act) seen.push(p.arthur.act); }
    expect(seen).toEqual(['Idle', 'Sit down', 'Lie down', 'Sleep']);
    expect(p.bobr.act).toBe('Sleep');
  });

  it('wakes when steered, and lies down again once left alone', () => {
    const p = asleep();
    run(p, 1, { dx: 1, dz: 0, run: false });
    expect(p.arthur.act).toBe('Walk');
    run(p, 20);
    expect(p.arthur.act).toBe('Sleep');
  });

  it('wakes and gets up when bedtime is over', () => {
    const p = asleep();
    setDrowsy(p, false);
    run(p, 0.1);
    expect(p.arthur.act).toBe('Wake up');
    run(p, (TICKS['Wake up'] + TICKS['Stand up']) / 10);
    expect(p.arthur.act).toBe('Idle');
  });

  it('stays up in the daytime', () => {
    const p = at();
    run(p, 40);
    expect(p.arthur.act).toBe('Idle');
  });
});

describe('Bóbr fetching', () => {
  it('runs to what lies near, and comes back to Arthur after', () => {
    const p = at();
    p.loot = { x: 1150, y: 40 };
    for (let i = 0; i < 180 && !p.found; i++) stepParty(p, 1 / 60, STILL, MEADOW_SPAN, false);
    expect(p.found).toBe(true);
    expect(Math.abs(p.bobr.x - 1150)).toBeLessThan(3);
    p.loot = null;
    run(p, 4);
    expect(Math.abs(p.bobr.x - p.arthur.x)).toBeLessThan(60);
  });

  it('stays where he is while he is held', () => {
    const p = at(), was = p.bobr.x;
    p.loot = { x: 1150, y: 40 };
    run(p, 2, STILL, MEADOW_SPAN, true);
    expect(p.bobr.x).toBe(was);
    expect(p.found).toBe(false);
  });
});

describe('the torch', () => {
  it('raises on a night start, respects a manual toggle and lowers at dawn', () => {
    const p = at(), sky = createSkyTorch();
    sky(p, 1, false); run(p, .1);
    expect(shownAct(p)).toBe('Raise torch');
    run(p, 1); perform(p, 'Torch'); run(p, 1);
    sky(p, 1, false); sky(p, .5, false);
    expect(p.torch).toBe(false);
    sky(p, 0, false); sky(p, .6, false); run(p, 1);
    expect(shownAct(p)).toBe('Hold torch');
    sky(p, .4, false); run(p, .1);
    expect(shownAct(p)).toBe('Lower torch');
  });

  it('waits for free hands and keeps the walking destination', () => {
    const p = at(), sky = createSkyTorch();
    p.holding = true; sky(p, 1, false);
    expect(p.torch).toBe(false);
    p.holding = false;
    walkTo(p, { x: 1100, y: 60 });
    sky(p, 1, false); run(p, .2);
    expect(shownAct(p)).toBe('Torch walk');
    expect(p.target?.x).toBe(1100);
  });

  it('is raised, stays in his hand as he goes about, and is lowered again', () => {
    const p = at();
    expect(perform(p, 'Torch')).toBe(true);
    run(p, .3);
    expect(shownAct(p)).toBe('Raise torch');
    run(p, 1);
    expect(shownAct(p)).toBe('Hold torch');
    run(p, .5, { dx: 1, dz: 0, run: false });
    expect(shownAct(p)).toBe('Torch walk');
    run(p, .5, { dx: 1, dz: 0, run: true });
    expect(shownAct(p)).toBe('Torch run');
    jump(p); run(p, .1);
    expect(shownAct(p)).toBe('Torch jump');
    run(p, 2);
    perform(p, 'Crouch'); run(p, 1);
    expect(shownAct(p)).toBe('Torch crouch');
    perform(p, 'Crouch'); run(p, 1);
    perform(p, 'Torch'); run(p, .3);
    expect(shownAct(p)).toBe('Lower torch');
    run(p, 1);
    expect(shownAct(p)).toBe('Idle');
  });

  it('is put away for work and for the crate, and comes back after', () => {
    const p = at();
    perform(p, 'Torch'); run(p, 1);
    perform(p, 'Dig'); run(p, .5);
    expect(shownAct(p)).toBe('Dig');
    run(p, 3);
    expect(shownAct(p)).toBe('Hold torch');
    useCrate(p); run(p, 6);
    expect(shownAct(p)).toBe('Hold');
  });

  it('is taken out first when he is to search with it', () => {
    const p = at();
    perform(p, 'Torch inspect'); run(p, .3);
    expect(shownAct(p)).toBe('Raise torch');
    run(p, 1);
    expect(shownAct(p)).toBe('Torch inspect');
    run(p, 3);
    expect(shownAct(p)).toBe('Hold torch');
  });
});
