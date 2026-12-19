type Foot = 'standard' | 'webbed' | 'wading' | 'talon';
type Colour = 'slate' | 'rose' | 'amber' | 'red' | 'gold';

// Native idle coordinates. The hip is the first row replaced by the gait.
// Some tails extend below it, to the left of tailEnd (exclusive).
type Mount = [id: number, x: number, length: number, tailEnd?: number, colour?: Colour];
export interface BirdGait {
  x: number;
  length: number;
  tailEnd: number;
  groundOffset: number;
  stride: number;
  row: number;
}
export const birdGaits = new Map<string, BirdGait>();
export const legRows: { foot: Foot; size: number; colour: Colour; stride: number }[] = [];

// The original strips have either four or five transparent rows under the feet.
const fiveRows = new Set([13, 32, 79, 82, 87, 88, 89, 91, 120]);
function mount(foot: Foot, mounts: Mount[]) {
  for (const [id, x, length, tailEnd = 0, colour = foot === 'talon' ? 'gold' : 'slate'] of mounts) {
    const sizes = foot === 'wading' ? [9, 12, 14] : foot === 'talon' ? [4, 5, 6] : [6, 8, 10];
    const size = sizes.find(s => s >= length)!;
    const stride = foot === 'wading' && length > 6 ? 16 : 12;
    let row = legRows.findIndex(r => r.foot === foot && r.size === size && r.colour === colour && r.stride === stride);
    if (row < 0) row = legRows.push({ foot, size, colour, stride }) - 1;
    birdGaits.set('b' + id, { x, length, tailEnd, groundOffset: fiveRows.has(id) ? 0 : 1, stride, row });
  }
}

mount('standard', [
  [13,24,4,19,'amber'], [29,33,7,27], [30,31,6,24], [31,40,7,34], [32,39,8,34],
  [33,39,7,33], [34,46,8,36], [35,41,8,35], [36,42,5,34,'rose'], [37,41,5,35,'rose'],
  [38,41,5,34,'rose'], [39,43,5,36,'rose'], [40,46,8], [41,38,8,0,'red'], [42,38,7],
  [73,36,10], [74,38,10], [93,39,7], [94,39,7], [98,25,4], [99,40,7],
]);
mount('webbed', [
  [63,39,6,0,'amber'], [64,38,7], [65,42,6,0,'amber'], [66,41,7,0,'amber'], [67,39,7],
  [68,39,6,0,'red'], [69,47,8], [70,45,9], [71,46,9], [72,46,9,0,'amber'], [75,33,8],
  [76,34,8], [77,46,7,39], [101,42,8,33,'rose'], [102,41,8,0,'red'], [103,41,8,0,'amber'],
  [104,41,7,0,'amber'], [105,42,8,0,'rose'], [106,40,7], [107,40,6,0,'red'], [108,37,5,31],
  [109,38,5], [110,48,8,38], [111,41,7], [112,40,5,34], [116,37,8,0,'amber'],
  [117,39,7,0,'rose'], [118,43,5,30,'red'], [119,42,5,32,'red'],
]);
mount('wading', [
  [61,43,12,38], [62,44,11], [78,38,12], [79,36,9], [95,36,13,29], [96,40,11],
  [97,41,10], [100,35,8], [113,38,10,0,'rose'], [114,38,14,0,'red'], [115,39,8,0,'red'], [120,22,6],
]);
mount('talon', [
  [80,51,6,42], [81,52,6,44], [82,42,5,36], [83,44,5,37], [84,42,4,35],
  [85,42,5,36], [86,41,5,35], [87,50,4,41], [88,40,5,35], [89,40,4,35],
  [90,39,6,33], [91,41,4,35], [92,41,4,36],
]);
