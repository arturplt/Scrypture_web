import { turn, type Face, type Pose, type Rig } from './rig';

// Samples per cycle and duration in seconds. Sparse holds are skipped by penPainter.
const clips = {
  rest: [1, 1],
  idle: [64, 7],
  walk: [8, 0.8],
  run: [8, 0.5],
  turn: [12, 1.2],
  sit: [16, 3],
  talk: [8, 0.8],
  wave: [10, 1],
  cheer: [12, 0.9],
  ponder: [16, 3],
  startle: [8, 0.8],
  sulk: [16, 3],
  sleep: [16, 4],
  wake: [12, 1.4],
  look: [12, 2],
  stretch: [12, 1.6],
  shiver: [8, 0.55],
  pick: [10, 0.5],
  lift: [12, 1.4],
  chew: [12, 1.4],
  eat: [12, 1.4],
  carry: [8, 0.9],
  dig: [12, 1.1],
  read: [16, 3],
  observe: [12, 2],
  swim: [12, 1.4],
  dive: [12, 1.3],
  enter: [8, 1.2],
  groom: [12, 1.5],
  slap: [10, 1],
  laugh: [10, 1.1],
  yawn: [12, 2],
  nod: [6, 0.8],
  shake: [8, 0.8],
  magic: [16, 2.2],
} as const;
export type Motion = keyof typeof clips;
export const MOTIONS = Object.keys(clips) as Motion[];
export const FRAMES = Object.fromEntries(MOTIONS.map((m) => [m, clips[m][0]])) as Record<Motion, number>;
export const SECONDS = Object.fromEntries(MOTIONS.map((m) => [m, clips[m][1]])) as Record<Motion, number>;
export interface Frame {
  pose: Pose;
  face: Face;
  view?: string;
}

export const stride = (rig: Rig) => 4 * Math.round(rig.canvas[0] / 12);

// Place the weight-bearing joints on a common ground line, parent first.
// The stride drawings use the same anchors as the standing puppet.
function groundPose(rig: Rig) {
  const parts = new Map(rig.parts.map((p) => [p.id, p]));
  const offsets = new Map<string, [number, number]>();
  const pose: Pose = {};
  function at(id: string, x: number, y: number, variant?: string) {
    const part = parts.get(id);
    if (!part) return;
    const [ox, oy] = part.parent ? (offsets.get(part.parent) ?? [0, 0]) : [0, 0];
    const dx = Math.round(x) - part.pivot_world[0],
      dy = Math.round(y) - part.pivot_world[1];
    offsets.set(id, [dx, dy]);
    pose[id] = { x: dx - ox, y: dy - oy, variant: variant ?? (part.variants.includes('stride') ? 'stride' : undefined) };
  }
  const px = (n: number) => Math.round((n * rig.canvas[0]) / 96),
    floor = rig.canvas[1] - 1;
  return { pose, at, parts, offsets, px, floor };
}

// The rib cage expands behind the stationary cheek and folded paws.
function lyingDown(rig: Rig, i: number): Frame {
  const { pose, at, parts, px, floor } = groundPose(rig);
  const inhale = i >= 3 && i <= 10 ? 1 : 0;
  const lift = inhale + (rig.canvas[0] >= 96 && i >= 5 && i <= 8 ? 1 : 0);
  for (const p of rig.parts) if (p.gear && p.id !== 'robe' && p.id !== 'scarf') pose[p.id] = { hidden: true };
  if (rig.stage === 'hatchling') {
    at('pelvis', 18, floor - 12);
    at('body', 20, floor - 14 - lift);
    at('head', 34, floor - 8);
    at('shell', 13, floor - 11);
    pose.shell.a = 38;
    at('shellBack', 18, floor - 14);
    at('nearArm', 24, floor - 7);
    at('nearForearm', 27, floor - 4);
    at('nearPaw', 35, floor - 3);
    at('backArm', 28, floor - 8);
    at('backForearm', 37, floor - 5);
    at('backPaw', 44, floor - 4);
    for (const id of ['backArm', 'backForearm', 'belly', 'tail', 'paddle']) pose[id] = { ...pose[id], hidden: true };
    pose.head.a = 7;
  } else {
    at('pelvis', px(34), floor - px(17));
    at('body', px(46), floor - px(17) - lift);
    at('belly', px(51), floor - px(8));
    at('tail', px(21), floor - px(8));
    at('paddle', px(10), floor - px(5));
    at('scarf', px(59), floor - px(15));
    at('robe', px(44), floor - px(18) - lift);
    at('head', px(72), floor - px(10));
    pose.head.a = 6;
    // The beard follows the head pivot and folds across the forepaws.
    if (parts.has('beard')) pose.beard = { variant: 'stride', y: -1 };
    for (const side of ['near', 'back']) {
      const near = side === 'near';
      at(side + 'Thigh', px(near ? 31 : 38), floor - px(13));
      at(side + 'Shin', px(near ? 32 : 40), floor - px(11));
      at(side + '-foot', px(near ? 39 : 46), parts.get(side + '-foot')!.pivot_world[1]);
      at(side + 'Arm', px(near ? 55 : 63), floor - px(13));
      at(side + 'Forearm', px(near ? 62 : 72), floor - px(11));
      at(side + 'Paw', px(near ? 72 : 86), floor);
    }
  }
  return { pose, face: 'sleep' };
}

function groundGait(rig: Rig, motion: Motion, i: number): Frame {
  const { pose, at, parts, offsets, px, floor } = groundPose(rig);
  const run = motion === 'run',
    bob = i % 4 < 2 ? 0 : -px(run ? 3 : 1);
  at('pelvis', px(34), floor - px(26) + bob);
  at('body', px(47), floor - px(27) + bob);
  at('belly', px(54), floor - px(17) + bob);
  // Duck under the lintel, then lift the chin as the forepaws clear it.
  const duck = motion === 'enter' ? px([0, 1, 3, 5, 5, 3, 1, 0][i]) : 0;
  const chin = floor - px(21) + duck + (i % 4 === 3 || i % 4 === 0 ? -1 : 0);
  at('head', px(76) + Math.round(duck / 2), chin);
  at('tail', px(21), floor - px(11) + bob);
  at('paddle', px(9) + Math.round(Math.sin((i * Math.PI) / 4)), floor - px(5));
  at('pack', px(47), floor - px(48) + bob);
  if (pose.pack) pose.pack.z = 20;
  at('bedroll', px(37), floor - px(48) + bob);
  if (pose.bedroll) pose.bedroll.z = 21;
  at('pouch', px(46), floor - px(26) + bob);
  at('scarf', px(61), floor - px(30) + bob);
  at('strap', px(54), floor - px(38) + bob);
  at('satchel', px(41), floor - px(31) + bob);
  at('robe', px(47), floor - px(30) + bob);
  at('beard', px(86) + Math.round(duck / 2), chin + px(3));
  for (const id of ['staff', 'nearCuff', 'nearSleeve', 'backCuff', 'backSleeve']) pose[id] = { hidden: true };
  // Five samples planted at ground speed, three in recovery. Each forepaw
  // lands one beat after the opposite hind foot.
  function step(phase: number) {
    const dx = Math.round((stride(rig) / 4) * [1, 0.5, 0, -0.5, -1, -0.65, 0, 0.65][phase]);
    const lift = px((run ? 7 : 4) * [0, 0, 0, 0, 0, 0.65, 1, 0.65][phase]);
    return { dx, lift };
  }
  for (const side of ['near', 'back']) {
    const near = side === 'near',
      phase = (i + (near ? 0 : 4)) % 8;
    const hind = step(phase),
      front = step((phase + 3) % 8);
    const foot = side + '-foot',
      footX = px(near ? 30 : 36) + hind.dx;
    at(side + 'Thigh', px(near ? 31 : 37) + hind.dx * 0.3, floor - px(19) + bob);
    at(side + 'Shin', footX - hind.dx * 0.26, floor - px(12) - hind.lift * 0.6);
    at(foot, footX, parts.get(foot)!.pivot_world[1] - hind.lift, phase === 5 ? 'toe' : phase > 5 ? 'lift' : undefined);
    at(side + 'Arm', px(near ? 61 : 68) + front.dx * 0.2, floor - px(21) + bob);
    at(side + 'Forearm', px(near ? 60 : 68) + front.dx * 0.62, floor - px(12) - front.lift * 0.6);
    at(side + 'Paw', px(near ? 64 : 72) + front.dx, floor - front.lift);
  }
  pose.backArm.z = 5;
  pose.backForearm.z = 6;
  pose.backPaw.z = 7;
  if (motion === 'carry') {
    const [x, y] = parts.get('mouth')!.pivot_world,
      [dx, dy] = offsets.get('head')!;
    at('stick', x + dx, y + dy + px(6));
    pose.stick.hidden = false;
    pose.stick.a = 45;
  }
  return { pose, face: 'neutral' };
}

// Turn towards the viewer. Keep the portrait intact and move both eyes and
// the glasses together, with a wider arc at the tip of the muzzle.
function turnToViewer(rig: Rig, i: number): Frame {
  const gaze = [0, 0.12, 0.33, 0.6, 0.85, 1, 1, 1, 0.85, 0.6, 0.33, 0.12][i];
  const follow = [0, 0, 0.1, 0.25, 0.55, 0.8, 1, 1, 1, 0.75, 0.4, 0.12][i];
  const part = (id: string) => rig.parts.find((p) => p.id === id)!.pivot_world;
  const centre: Record<string, number> = { hatchling: 1, baby: 2, young: 3, adult: 4, ancient: 6 };
  const cx = part('head')[0] + (centre[rig.stage] ?? 0);
  const shift = -Math.round(((part('eye')[0] + part('eyeBack')[0]) / 2 - cx) * gaze);
  const muzzle = -Math.round((part('mouth')[0] - cx - 1) * gaze);
  const sway = Math.round((rig.canvas[0] / 48) * follow);
  const dip = Math.round(2 * Math.sin(Math.PI * gaze));
  const eyeSize = gaze >= 0.8 ? 'turnFull' : gaze >= 0.3 ? 'turnHalf' : undefined;
  const pose: Pose = {
    body: { x: -sway },
    head: { x: sway - Math.round(3 * gaze), y: dip },
    eye: { x: shift, variant: eyeSize },
    eyeBack: { x: shift, variant: eyeSize, y: rig.stage === 'ancient' ? 0 : Math.round(2 * gaze) },
    glasses: { x: shift },
    mouth: { x: muzzle },
    beard: { x: shift },
    earBack: { x: Math.round(gaze * 2), y: Math.round(gaze * 2) },
    tail: { x: 2 * sway },
    paddle: { x: sway },
    nearArm: { a: Math.round(-8 * follow) },
    backArm: rig.stage === 'ancient' ? { x: sway } : { a: Math.round(8 * follow) },
  };
  return { pose, face: 'neutral' };
}

export function motionFrame(rig: Rig, motion: Motion, frame: number): Frame {
  const n = FRAMES[motion],
    i = ((Math.floor(frame) % n) + n) % n,
    t = i / n;
  const wave = Math.sin(t * Math.PI * 2),
    fast = Math.sin(t * Math.PI * 4),
    pulse = Math.sin(Math.PI * t);
  const px = (v: number) => Math.round((v * rig.canvas[0]) / 96);
  const egg = rig.stage === 'hatchling',
    elder = rig.stage === 'ancient';
  const pose: Pose = {};
  let face: Face = 'neutral';
  let rise = 0,
    bend = 0,
    tail = 0,
    hx = 0,
    hy = 0,
    breath = 0;
  // The upper arm is drawn downwards, the forearm points forward. Keep the
  // wrist in its own frame when turning the elbow.
  function arm(side: 'near' | 'back', upper: number, lower: number, variant?: string, wrist = 0) {
    const a = Math.round(upper),
      b = Math.round(lower);
    pose[side + 'Arm'] = { a };
    pose[side + 'Forearm'] = { a: b - a };
    pose[side + 'Paw'] = { a: wrist - b, variant };
  }
  const both = (angle: number, lower: number, hand = 'open') => {
    arm('near', angle, lower, hand);
    arm('back', -angle, -lower, hand);
  };
  const prop = (id: string) => {
    pose[id] = { ...pose[id], hidden: false };
  };
  // Rotate each segment about its proximal joint, compensating at the next
  // joint to keep the foot on the authored contact path.
  function leg(side: 'near' | 'back', dx: number, dy: number) {
    const thigh = side + 'Thigh',
      shin = side + 'Shin',
      foot = side + '-foot';
    const [kx, ky] = rig.parts.find((p) => p.id === shin)!.offset_from_parent_pivot!;
    const [fx, fy] = rig.parts.find((p) => p.id === foot)!.offset_from_parent_pivot!;
    const upper = Math.round((-Math.atan2(dx * 0.55 - dy * 0.45, ky) * 180) / Math.PI);
    const lower = Math.round((-Math.atan2(dx * 0.45 + dy * 0.45, fy) * 180) / Math.PI);
    const [ax, ay] = turn(kx, ky, upper),
      [bx, by] = turn(fx, fy, lower);
    const [x, y] = turn(kx + fx + dx - ax - bx, ky + fy + dy - rise - ay - by, -upper);
    pose[thigh] = { a: upper };
    pose[shin] = { a: lower - upper, x, y };
    pose[foot] = { a: -lower };
  }
  const gait = motion === 'walk' || motion === 'run' || motion === 'carry' || motion === 'enter';
  if (gait) {
    const run = motion === 'run';
    if (egg) {
      rise = -px((run ? 7 : 4) * Math.abs(wave));
      hx = 2 * wave;
      hy = 2 * Math.abs(wave);
      tail = 5 * wave;
    } else {
      return groundGait(rig, motion, i);
    }
  }
  switch (motion) {
    case 'idle':
      face = i === 10 || i === 51 ? 'blink' : 'neutral';
      breath = i % 32 >= 8 && i % 32 < 21 ? -1 : 0;
      hx = i >= 15 && i < 33 ? 2 : 0;
      tail = i >= 41 && i < 49 ? 8 * Math.sin(((i - 41) * Math.PI) / 8) : 0;
      pose.ear = { a: i === 24 || i === 25 ? -16 : 0 };
      break;
    case 'talk':
      face = fast > 0.1 ? 'open' : 'neutral';
      hy = -Math.max(0, fast) * 2;
      arm('near', -8, -15 * wave);
      break;
    case 'wave':
      face = 'happy';
      arm('near', 68 * pulse, (-115 + 22 * fast) * pulse, 'wave', -70);
      hx = 2 * wave;
      tail = 6 * pulse;
      break;
    case 'cheer':
      face = 'open';
      rise = -px(7 * pulse);
      arm('near', 76 * pulse, -108 * pulse, 'wave');
      arm('back', -36 * pulse, -76 * pulse, 'open');
      tail = 10 * pulse;
      break;
    case 'ponder':
      face = 'curious';
      arm('near', -22, -63 + 6 * wave, 'point');
      hy = 2;
      hx = -2;
      break;
    case 'startle':
      face = 'surprised';
      rise = -px(5 * pulse);
      both(48 * pulse, -50 * pulse);
      tail = 18 * pulse;
      break;
    case 'sulk':
      face = 'sad';
      hy = 4 + wave;
      both(9, 18, 'closed');
      break;
    case 'sit':
      bend = 7 * Math.min(1, pulse * 3);
      hy = wave;
      break;
    case 'sleep':
      return lyingDown(rig, i);
    case 'wake':
      face = t < 0.4 ? 'sleep' : 'happy';
      bend = 6 * (1 - t);
      hy = 4 * (1 - t);
      both(45 * pulse, -75 * pulse);
      break;
    case 'look':
      hx = 4 * wave;
      pose.ear = { a: Math.round(14 * wave) };
      face = 'curious';
      break;
    case 'stretch':
      both(70 * pulse, -98 * pulse);
      hy = -3 * pulse;
      face = 'blink';
      break;
    case 'shiver':
      hx = fast * 2;
      both(-16, -32, 'closed');
      face = 'sad';
      tail = fast * 4;
      break;
    case 'pick':
      bend = 10 * pulse;
      hy = 4 * pulse;
      hx = 4 * pulse;
      arm('near', -32 * pulse, 60 * pulse, t < 0.5 ? 'open' : 'grip');
      break;
    case 'lift':
      arm('near', -25, -65 * pulse, 'grip');
      prop('stone');
      face = 'happy';
      break;
    case 'chew':
      face = fast > 0 ? 'open' : 'happy';
      arm('near', -44, -50 + 8 * fast, 'grip');
      hy = 2 + fast;
      break;
    case 'eat':
      face = fast > 0 ? 'open' : 'happy';
      arm('near', -44, -50 + 8 * fast, 'grip');
      prop('berry');
      hy = 2 + fast;
      break;
    case 'dig':
      if (rig.stage === 'baby') pose.stick = { y: -1 };
      bend = 5 + wave * 4;
      arm('near', -20, 44 + 35 * wave, 'grip');
      prop('stick');
      tail = 10 * pulse;
      break;
    case 'read':
      arm('near', -28, -18, 'grip');
      prop('book');
      hy = 4;
      hx = wave;
      break;
    case 'observe':
      arm('near', -31, -73, 'grip');
      prop('lens');
      hy = 2;
      hx = wave * 2;
      break;
    case 'swim':
    case 'dive':
      both(40 * wave, 45 * fast);
      tail = 10 * wave;
      hy = motion === 'dive' ? 8 * pulse : 2 * wave;
      for (const s of ['near', 'back']) pose[s + 'Thigh'] = { x: px(-6), y: px(-5 + (s === 'near' ? wave : -wave) * 4) };
      break;
    case 'turn':
      return turnToViewer(rig, i);
    case 'groom':
      arm('near', 18, -94 + 20 * fast, 'open');
      hy = 3;
      face = 'blink';
      break;
    case 'slap':
      tail = t < 0.6 ? 29 * Math.sin((t / 0.6) * Math.PI) : 0;
      face = 'surprised';
      break;
    case 'laugh':
      face = fast > 0 ? 'open' : 'happy';
      hy = 2 * fast;
      both(-16, -12, 'closed');
      break;
    case 'yawn':
      face = i === 0 || i === 11 ? 'neutral' : 'sleep';
      if (i >= 2 && i <= 9) {
        const opening = Math.min(i - 2, 9 - i);
        pose.mouth = { variant: opening === 0 ? 'open' : opening === 1 ? 'yawnHalf' : 'yawnWide' };
      }
      hy = -4 * pulse;
      arm('near', -20 * pulse, -36 * pulse);
      break;
    case 'nod':
      hy = 3 * wave;
      break;
    case 'shake':
      hx = 4 * wave;
      break;
    case 'magic':
      face = 'curious';
      arm('near', 34 * pulse, -92 * pulse, 'open');
      tail = 14 * pulse;
      pose.beard = { a: Math.round(6 * wave) };
      break;
  }
  if (egg) {
    hy += bend * 0.5;
    bend = 0;
  }
  if (rig.stage === 'baby') bend *= 0.5;
  if (!egg && bend > 0) {
    rise = px(bend * 0.65);
    leg('near', px(bend * 0.55), 0);
    leg('back', px(bend * 0.55), 0);
    bend -= bend * 0.65;
  }
  pose.pelvis = { y: rise };
  pose.body = { y: px(bend + breath) };
  pose.head = { x: px(hx), y: px(hy) };
  pose.tail = { a: Math.round(tail), y: -Math.max(0, rise) };
  pose.paddle = { a: Math.round(-tail * 0.26) };
  pose.pack = { y: gait ? px(wave) : 0 };
  pose.bedroll = { a: gait ? Math.round(fast * 4) : 0 };
  if (elder && !gait) {
    pose.robe = { y: -Math.max(0, rise + px(bend + breath)) };
    arm('back', 0, 0, 'grip');
    pose.backArm.y = -px(bend + breath) - rise;
    pose.staff = { y: -rise };
  }
  return { face, pose };
}

export function motionForAct(act: string, talking: boolean, asleep: boolean): Motion {
  if (asleep) return 'sleep';
  if (talking) return 'talk';
  if (act === 'celebrate' || act === 'hop') return 'cheer';
  if (act === 'beg') return 'wave';
  return Object.hasOwnProperty.call(clips, act) ? (act as Motion) : 'idle';
}
