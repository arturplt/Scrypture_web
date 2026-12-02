/**
 * The Rhythm course: 12 units, one idea each. A unit has an intro, cards (read in lessons of 3-4), and a Check: a short graded drill of hand-written bars.
 * Bars use the notation of bars.ts: x a note starts, - the note goes on, . silence. Every bar is checked by course.test.ts (right length for its groove, and
 * a scripted player scores 100 % on it). Text is plain English (the pixel font), like the Math course.
 */
export interface Drill { bars: string[]; listen: boolean; ghost?: string | string[]; backing?: boolean; parts?: ('kick' | 'snare' | 'hat')[]; silentFrom?: number; ramp?: [number, number]; lane2?: string[] }
export interface RCard {
  name: string; def: string; ex?: string; tip?: string;
  /** a bar to show (dots and written notation) with a play button */
  hear?: string;
  /** an ungraded drill to try right here */
  try?: Drill;
  /** use this groove for `hear` and `try` instead of the unit's */
  groove?: string;
}
export interface RUnit { id: string; title: string; intro: string; groove: string; bpm: number; cards: RCard[]; lessons: RCard[][]; check: Drill }

export const PASS_PCT = 70;
export const RHYTHM_UNITS = 12;
const Q4 = 'x---x---x---x---';

interface Raw { id: string; title: string; intro: string; groove: string; bpm: number; cards: RCard[]; check: Drill }
/** Cards into lessons of at most four, evenly. */
function lessonsOf(cards: RCard[]): RCard[][] {
  const k = Math.ceil(cards.length / 4), size = Math.ceil(cards.length / k), out: RCard[][] = [];
  for (let i = 0; i < cards.length; i += size) out.push(cards.slice(i, i + size));
  return out;
}

const RAW: Raw[] = [
  { id: 'rh-beat', title: 'The Beat', groove: 'rock', bpm: 70,
    intro: 'Before any rhythm comes the beat: the steady pulse you tap your foot to. In this unit you find it, count it and keep it. Tapping on the beat is the skill all the others are built on.',
    cards: [
      { name: 'Pulse', def: 'Music has a steady pulse, like a heartbeat or footsteps. You can tap along to it without thinking about it.', ex: 'Tap your foot to a favourite song: that tap is the pulse.', tip: 'The pulse never rushes and never waits. Each beat is the same size.', hear: Q4 },
      { name: 'Tempo and BPM', def: 'Tempo is how fast the pulse goes. It is counted in BPM, beats per minute. 60 BPM is one beat every second.', ex: 'A walk is about 100 BPM. A slow lullaby is about 60.', tip: 'Slow beats are harder to keep steady than they look.' },
      { name: 'Bars and counting', def: 'Beats are grouped into bars. A lot of music has four beats in a bar, counted 1 2 3 4, then 1 2 3 4 again.', ex: 'The dots below are one bar of four beats.', hear: Q4 },
      { name: 'Time signature', def: 'Two numbers at the start tell you the meter. The top number is how many beats are in a bar. The bottom says which note is one beat. 4/4 means four quarter-note beats.', tip: '4/4 is so common it is also called common time.' },
      { name: 'Strong and weak beats', def: 'Beat 1 feels the strongest. Beat 3 is a little strong and beats 2 and 4 are light. That gives music its shape.', ex: 'Say it: ONE two THREE four.', try: { bars: [Q4, Q4], listen: true } },
      { name: 'Your turn', def: 'Listen to the bar, then tap every beat in the next one. The Check below scores how close each of your taps is to the beat.', tip: 'Do not watch the screen too hard. Listen and tap.' },
    ],
    check: { bars: [Q4, Q4, Q4, Q4], listen: true } },
  { id: 'rh-values', title: 'Note Values', groove: 'rock', bpm: 70,
    intro: 'Notes come in different lengths. A note value says how many beats a note lasts. You learn the three long ones and how they add up to a bar.',
    cards: [
      { name: 'Quarter note', def: 'A quarter note lasts one beat. Four of them fill a bar of 4/4. It is drawn as a filled head with a stem.', hear: Q4 },
      { name: 'Half note', def: 'A half note lasts two beats, twice as long as a quarter. It is drawn with an open head and a stem.', ex: 'Tap on 1, let it ring through 2.', hear: 'x-------x-------' },
      { name: 'Whole note', def: 'A whole note lasts the whole bar: four beats. It is an open head with no stem. One tap, then wait.', hear: 'x---------------' },
      { name: 'Adding up', def: 'The notes in a 4/4 bar always add up to four beats. A half and two quarters are 2 + 1 + 1 = 4.', hear: 'x-------x---x---' },
      { name: 'Tap the start', def: 'You tap when a note begins, not for how long it lasts. A half note is one tap, then a beat of quiet while it rings.', tip: 'Count the beats of the long note in your head.', try: { bars: ['x---x-------x---', 'x-------x---x---'], listen: true } },
    ],
    check: { bars: ['x---x-------x---', 'x-------x---x---', 'x---x---x-------', 'x---------------'], listen: true } },
  { id: 'rh-rests', title: 'Rests', groove: 'rock', bpm: 70,
    intro: 'Silence is part of rhythm. A rest is a pause with a length, just like a note. Learn to count straight through the gaps.',
    cards: [
      { name: 'Silence counts', def: 'A rest is a silence that lasts as long as a note would. The beat goes on inside it, so you must keep counting through the gap.', hear: 'x---....x---x---' },
      { name: 'Quarter rest', def: 'A quarter rest is one beat of silence. On the page it is a squiggle.', hear: 'x---x---....x---' },
      { name: 'Half rest', def: 'A half rest is two beats of silence. It is a small block sitting on the line.', hear: 'x-------........' },
      { name: 'Rest on beat 1', def: 'A bar can start with a rest. Count 1 silently and come in on 2.', tip: 'Beginners often tap on beat 1 anyway. Count it out loud.', hear: '....x---x---x---' },
      { name: 'Hear the gap', def: 'Keep counting 1 2 3 4 in your head. A rest is not a stop. It is part of the rhythm.', try: { bars: ['x---....x---....', '....x---....x---'], listen: true } },
    ],
    check: { bars: ['x---x---....x---', '....x---x---x---', 'x---....x---....', 'x-------....x---'], listen: true } },
  { id: 'rh-eighths', title: 'Eighth Notes', groove: 'rock', bpm: 70,
    intro: 'Eighth notes are half a beat long, so two fit in every beat. They double the speed of your tapping without changing the beat.',
    cards: [
      { name: 'Eighth notes', def: 'An eighth note is half a beat. Two eighths fit in one beat, so a bar of 4/4 holds eight.', hear: 'x-x-x-x-x-x-x-x-' },
      { name: 'Counting eighths', def: 'Count eighths as 1 and 2 and 3 and 4 and. The numbers fall on the beat and the ands fall between them.', tip: 'Say the "and" out loud and keep it even.', hear: 'x-x-x-x-x-x-x-x-' },
      { name: 'Beams', def: 'Eighth notes are joined by a beam, a bar across their stems, so you can see which ones share a beat.', hear: 'x-x-x-x-x-x-x-x-' },
      { name: 'Mixing lengths', def: 'Quarters and eighths mix freely. One quarter takes the place of two eighths.', hear: 'x---x-x-x---x-x-' },
      { name: 'Try it', def: 'Tap the quarters and eighths exactly as you hear them. Keep your foot on the beat.', try: { bars: ['x-x-x-x-x-x-x-x-', 'x---x-x-x---x-x-'], listen: true } },
    ],
    check: { bars: ['x-x-x-x-x-x-x-x-', 'x---x-x-x---x-x-', 'x-x-x---x-x-x---', 'x---x---x-x-x-x-'], listen: true } },
  { id: 'rh-dots', title: 'Dots and Ties', groove: 'rock', bpm: 70,
    intro: 'Dots and ties make notes longer in between the standard lengths. They give rhythm its long-short swing and let notes run across the beat.',
    cards: [
      { name: 'The dot', def: 'A dot after a note adds half of its length. A dotted quarter lasts one and a half beats.', hear: 'x-----x-x-----x-' },
      { name: 'Dotted quarter and eighth', def: 'A dotted quarter followed by an eighth fills two beats. It has a long-short feel you hear in many tunes.', hear: 'x-----x-x-----x-' },
      { name: 'Dotted half', def: 'A dotted half note lasts three beats. In 4/4 that leaves one beat in the bar.', hear: 'x-----------x---' },
      { name: 'The tie', def: 'A tie is a curved line joining two notes into one longer sound. Tap the first note only. The second is not played again.', tip: 'A tie looks like a smile under two notes.', hear: 'x---x-x-----x---' },
      { name: 'Tied across the beat', def: 'A note that starts between beats and lasts past the next beat is written as two notes joined by a tie. You still tap once.', try: { bars: ['x-----x-x-----x-', 'x---x-x-----x---'], listen: true } },
    ],
    check: { bars: ['x-----x-x-----x-', 'x---x-x-----x---', 'x-----------x---', 'x-x-----x-x-----'], listen: true } },
  { id: 'rh-sixteenths', title: 'Sixteenth Notes', groove: 'rock', bpm: 60,
    intro: 'Sixteenth notes are a quarter of a beat long. They are fast, so keep the beat calm and let your fingers fit inside it.',
    cards: [
      { name: 'Sixteenth notes', def: 'A sixteenth note is a quarter of a beat. Four fit in one beat and sixteen in a bar of 4/4. They have two beams.', hear: 'xxxxxxxxxxxxxxxx' },
      { name: 'Counting sixteenths', def: 'Count sixteenths as 1 e and a 2 e and a. Each beat has four syllables, and the numbers still fall on the beat.', hear: 'xxxxxxxxxxxxxxxx' },
      { name: 'Groupings', def: 'One beat can be four sixteenths, two eighths, or an eighth and two sixteenths. The beat is the same, the feel is different.', hear: 'x-xxxxx-xxxxx---' },
      { name: 'Stay relaxed', def: 'Sixteenths go by fast. Slow the tempo down, keep your hand loose and make each tap the same size.', try: { bars: ['xxxxx---xxxxx---', 'x-xxxxx-x-xxxxx-'], listen: true } },
    ],
    check: { bars: ['xxxxx---xxxxx---', 'x-xxxxx-x-xxxxx-', 'xxx-x-xxxxx-x-xx', 'xxxxxxxxx---x---'], listen: true } },
  { id: 'rh-offbeats', title: 'Offbeats and Syncopation', groove: 'rock', bpm: 70,
    intro: 'So far the notes sat on the beat. Now they move between the beats. This is where music starts to groove.',
    cards: [
      { name: 'On and off the beat', def: 'Notes on the numbers are on the beat. Notes on the "and" between them are offbeats.', hear: 'x-x-x-x-x-x-x-x-' },
      { name: 'Offbeats alone', def: 'Try only the ands: rest on the beat, play on the and. It feels like a little push forward.', tip: 'Tap your foot on the beat and play between your foot taps.', hear: '..x-..x-..x-..x-' },
      { name: 'Syncopation', def: 'Syncopation puts notes between the beats so the accent lands where you do not expect it.', hear: 'x---..x-x---..x-' },
      { name: 'Why it grooves', def: 'Syncopation makes tension against the steady beat. Funk, reggae and jazz depend on it.', hear: '..x-..x-x-..x-..' },
      { name: 'Try it', def: 'Keep the beat in your foot and place each tap exactly between beats.', try: { bars: ['..x-..x-..x-..x-', 'x---..x-x---..x-'], listen: true } },
    ],
    check: { bars: ['..x-..x-..x-..x-', 'x---..x-x---..x-', '..x-..x-x-..x-..', 'x-..x-..x---..x-'], listen: true } },
  { id: 'rh-pickups', title: 'Pickups', groove: 'rock', bpm: 70,
    intro: 'Not every phrase starts on beat 1. A pickup is a note or two just before it, leaning into the next bar. You practise counting through the silence before you come in.',
    cards: [
      { name: 'Before beat 1', def: 'A pickup, or anacrusis, is a short note before the first full bar. The tune leans into the downbeat.', hear: '..........x-x-x-' },
      { name: 'Counting in', def: 'Count 1 2 3 silently and come in on the last beat. The silence before a pickup is a rest, so keep counting through it.', try: { bars: ['............x-x-', '..........x-x-x-'], listen: true } },
      { name: 'Late starts', def: 'A bar can begin on any beat. Always count from beat 1 in your head so you know where you are.', hear: '........x---x---' },
    ],
    check: { bars: ['............x-x-', '..........x-x-x-', '........x---x---', '......x-x-x-x-x-'], listen: true } },
  { id: 'rh-triplets', title: 'Triplets and Swing', groove: 'triplet', bpm: 70,
    intro: 'Triplets fit three notes into one beat instead of two or four. They give music a rolling, swinging feel, from jazz to blues. Here a beat has three steps.',
    cards: [
      { name: 'Three in a beat', def: 'A triplet squeezes three notes into the space of one beat. Count it 1 trip-let 2 trip-let, with the numbers on the beat.', hear: 'xxxxxxxxxxxx' },
      { name: 'The triplet grid', def: 'In triplet time a beat has three equal steps. A quarter note covers all three and taps land evenly.', hear: 'x--x--x--x--' },
      { name: 'Swing', def: 'Swung eighths play the first of two notes long and the second short: two thirds and one third of the beat. Jazz is written straight and played swung.', groove: 'swing8', hear: 'x-xx-xx-xx-x' },
      { name: 'Shuffle', def: 'A shuffle is a swing groove. Blues and rock and roll use it. Feel the long-short bounce.', groove: 'swing8', try: { bars: ['x-xx-xx-xx-x', 'x-xx-xx-xx-x'], listen: true } },
    ],
    check: { bars: ['xxxxxxxxxxxx', 'x--xxxx--xxx', 'x-xx-xx-xx-x', 'xxxx--xxxx--'], listen: true } },
  { id: 'rh-meters', title: '2/4 and 3/4', groove: 'waltz', bpm: 80,
    intro: 'The top number of a time signature can change. Two beats to a bar is a march. Three beats to a bar is a waltz. You keep the same steady beat and feel a different count.',
    cards: [
      { name: 'Two beats: a march', def: 'In 2/4 there are two beats in a bar. Count 1 2, 1 2 like marching feet.', groove: 'march', hear: 'x---x---' },
      { name: 'Three beats: a waltz', def: 'In 3/4 there are three beats in a bar. Count 1 2 3, 1 2 3 with a strong first beat.', hear: 'x---x---x---' },
      { name: 'Count and accent', def: 'Beat 1 is strong in every meter. Say ONE two, or ONE two three, to feel the bar.', tip: 'Waltz dancers step on 1 and glide through 2 and 3.', hear: 'x-------x---' },
      { name: 'Try it', def: 'Tap the waltz bars exactly as you hear them. Do not slip a fourth beat in.', try: { bars: ['x---x---x---', 'x-------x---'], listen: true } },
    ],
    check: { bars: ['x---x---x---', 'x-------x---', 'x---x-------', 'x-x-x-x-x-x-'], listen: true } },
  { id: 'rh-compound', title: '6/8 and 7/8', groove: 'jig', bpm: 110,
    intro: 'In compound meter each beat splits into three, not two. 6/8 feels like two big beats, each made of three eighths. Then odd meters such as 7/8 put the beats in groups of unequal size.',
    cards: [
      { name: 'Two big beats', def: 'A bar of 6/8 has six eighth notes, felt as two big beats of three. Count 1 2 3 4 5 6 with 1 and 4 strong.', hear: 'x-----x-----' },
      { name: 'The dotted quarter', def: 'The big beat is a dotted quarter note: three eighths. It is the unit of a jig.', hear: 'x-x-x-x-x-x-' },
      { name: 'Long and short', def: 'Mix long and short notes inside the two beats. Keep the big beat steady under them.', hear: 'x-----x-x-x-' },
      { name: 'Seven eighths', def: 'In 7/8 there are seven eighths, usually grouped 2 + 2 + 3. Count 1 2, 1 2, 1 2 3. The last group is longer, so the bar feels like it stumbles forward.', groove: 'balkan', hear: 'x---x---x-----' },
      { name: 'Try it', def: 'Tap the jig bars. Feel two big beats, not six small ones.', try: { bars: ['x-----x-----', 'x-----x-x-x-'], listen: true } },
    ],
    check: { bars: ['x-----x-----', 'x-x-x-x-x-x-', 'x-----x-x-x-', 'x-x-x-x-----'], listen: true } },
  { id: 'rh-polyrhythm', title: 'Clave and Polyrhythm', groove: 'poly32', bpm: 60,
    intro: 'Two rhythms at once. In a polyrhythm each part keeps its own pattern against the other. The clave is a five-note pattern that holds Latin music together. This is the hardest unit: hold your own part while another one plays.',
    cards: [
      { name: 'Two at once', def: 'A polyrhythm layers two different rhythms over the same stretch of time. Here three notes are played against two in one cycle.', hear: 'x...x...x...' },
      { name: 'Three against two', def: 'Tap the three while the two sounds. Count the cycle 1 2 3 for your part. The other part falls between your taps. Do not follow it.', try: { bars: ['x...x...x...', 'x.....x.....'], listen: true, ghost: ['x.....x.....', 'x...x...x...'], backing: false } },
      { name: 'The clave', def: 'The son clave is a five-note pattern at the heart of Latin music. In a 3-2 clave there are three notes in the first bar and two in the second.', groove: 'clave32', hear: 'x.....x.....x.......x...x.......' },
      { name: 'Four against three', def: 'Four notes against three in the same cycle. It is harder to feel. Keep one part solid in your head and let the other sit on top.', groove: 'poly43', hear: 'x..x..x..x..' },
    ],
    check: { bars: ['x...x...x...', 'x.....x.....', 'x...x...x...', 'x.....x.....'], listen: true, ghost: ['x.....x.....', 'x...x...x...', 'x.....x.....', 'x...x...x...'], backing: false } },
];

export const RHYTHM_COURSE: RUnit[] = RAW.map(u => ({ ...u, lessons: lessonsOf(u.cards) }));
export const rhythmUnitById = (id: string): RUnit | undefined => RHYTHM_COURSE.find(u => u.id === id);

// ---- progress rules, the same as Learn's: a lesson is read, the Check opens after the lessons, a unit is passed at PASS_PCT, and unit n opens when n-1 is passed
export type CourseSave = Record<string, [number, number]>;
export const lessonsRead = (c: CourseSave, u: RUnit) => Math.min(u.lessons.length, c[u.id]?.[0] ?? 0);
export const checkOpen = (c: CourseSave, u: RUnit) => lessonsRead(c, u) >= u.lessons.length;
export const unitPassed = (c: CourseSave, id: string) => (c[id]?.[1] ?? 0) >= PASS_PCT;
export const unitOpen = (c: CourseSave, i: number) => i === 0 || unitPassed(c, RHYTHM_COURSE[i - 1].id);
