import { rainAt, showersOn, snowingNow } from './penWeather';
import type { Species } from './penWorld';

// The year and the weather as the Pen's wildlife meet them. All pure: the same date and place always give the same answer.
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export const seasonOf = (month: number): SeasonId => month >= 2 && month <= 4 ? 'spring' : month >= 5 && month <= 7 ? 'summer' : month >= 8 && month <= 10 ? 'autumn' : 'winter';

// By month, January first: how fast plants regrow, and how willing animals are to breed.
const FOOD = [.2, .25, .55, .9, 1.1, 1.2, 1.2, 1.1, 1.3, 1, .5, .25];
const BREED = [0, .1, .5, 1, 1.2, 1.2, 1, .6, .3, .1, 0, 0];
/** warmth 0 (frozen) .. 1 (high summer) */
export const warmthOf = (month: number) => Math.round((.5 - .5 * Math.cos((month - 0.5) / 12 * Math.PI * 2)) * 100) / 100;

const hash = (n: number, salt: number) => { let x = Math.imul(n ^ (salt * 0x9e3779b9), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const weekOf = (t: number) => Math.floor(t / (7 * 86400000));

export interface Env {
  month: number;
  season: SeasonId;
  warmth: number;
  /** 0..1 of rain or snow in the air right now */
  precip: number;
  snowing: boolean;
  /** a dry spell: plants stop growing and everyone is thirstier */
  drought: boolean;
  /** a very wet day: puddles everywhere, nobody is short of water */
  flood: boolean;
  /** multiplier on how fast food patches regrow */
  foodRate: number;
  thirstRate: number;
  /** multiplier on how readily young are raised */
  breeding: number;
}

/** `cold`: the region is a frozen one (snow all winter, and the year's cold months arrive early and stay late). */
export function envAt(t: number, month: number, cold = false): Env {
  const warmth = Math.max(0, warmthOf(month) - (cold ? .25 : 0)), season = seasonOf(month);
  const rain = rainAt(t);
  const snowing = rain > 0 && (snowingNow() ?? warmth < .22);
  const drought = (season === 'summer' || month === 8) && hash(weekOf(t), 3) < .22;
  const flood = showersOn(t).length >= 2 && rain > 0 && !snowing;
  const wet = rain > 0 ? 1.25 : 1;
  const foodRate = FOOD[month] * (drought ? .35 : wet) * (warmth < .22 ? .6 : 1);
  return {
    month, season, warmth,
    precip: rain, snowing, drought, flood,
    foodRate: Math.round(foodRate * 1000) / 1000,
    thirstRate: drought ? 1.7 : flood ? .3 : 1,
    breeding: BREED[month] * (drought ? .5 : 1),
  };
}

export type Status = 'active' | 'torpid' | 'away';
// Who is gone, asleep or about, by month. Names, because the roster is names.
const SUMMER_VISITORS = /swallow|martin|swift|cuckoo|warbler|blackcap|whitethroat|wheatear|yellow wagtail|sandpiper|osprey|tern\b/i;
const WINTER_VISITORS = /redwing|fieldfare|whooper|goldeneye|wigeon|goosander|ring ouzel|short-eared|snipe|woodcock/i;
const DEEP_SLEEPERS = /hedgehog|dormouse|bat\b|frog|toad|newt|snake|adder|lizard|slow worm/i;
const INSECTS = /butterfl|moth\b|moth$|bee\b|bumblebee|wasp|hornet|ladybird|dragonfly|darter|hawker|demoiselle|damselfly|hoverfly|mayfly|mosquito|crane fly|beetle|chafer|ant\b|grasshopper|cricket|spider|snail|slug|worm$/i;
const inMonths = (m: number, from: number, to: number) => from <= to ? m >= from && m <= to : m >= from || m <= to;

/** worked out once a species and month: the pen asks for every animal in every frame, and reading the names is slow */
const statuses = new Map<string, Status[]>();
export function statusOf(s: Pick<Species, 'name' | 'zone'>, month: number): Status {
  const key = s.zone + s.name;
  let known = statuses.get(key);
  if (!known) statuses.set(key, known = []);
  return known[month] ??= statusIn(s, month);
}
function statusIn(s: Pick<Species, 'name' | 'zone'>, month: number): Status {
  const n = s.name;
  if (s.zone === 'bird') {
    if (SUMMER_VISITORS.test(n) && inMonths(month, 9, 2)) return 'away';
    if (WINTER_VISITORS.test(n) && inMonths(month, 4, 8)) return 'away';
    return 'active';
  }
  if (/hedgehog|dormouse/i.test(n)) return inMonths(month, 10, 2) ? 'torpid' : 'active';
  if (/bat\b/i.test(n)) return inMonths(month, 11, 2) ? 'torpid' : 'active';
  if (/badger/i.test(n)) return inMonths(month, 11, 1) ? 'torpid' : 'active';
  if (DEEP_SLEEPERS.test(n)) return inMonths(month, 10, 2) ? 'torpid' : 'active';
  if (s.zone !== 'water' && INSECTS.test(n)) return inMonths(month, 11, 1) ? 'torpid' : 'active';
  return 'active';
}
