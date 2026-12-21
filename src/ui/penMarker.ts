/** The bobbing triangle over something that can be picked: the crate, a door, a ladder. `y` is where it starts, in native pixels. */
export function pickMark(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const top = y + Math.round(2 * Math.sin(time * 4));
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#66352d'; g.fillRect(x - 4 + i, top + i, 9 - i * 2, 3);
    g.fillStyle = '#fff4a2'; g.fillRect(x - 4 + i, top + i, 9 - i * 2, 1);
  }
}
