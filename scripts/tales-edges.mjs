import sharp from 'sharp';

// The Eight Tales pack uses several near-black inks. Extend the nearest
// material colour through the ink, keeping thin stems and the normal-map mask.
export async function cleanTalesEdges(source, destination) {
  const { data, info: { width, height } } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const stride = width * 4;
  const neighbours = [-stride, stride, -4, 4, -stride-4, -stride+4, stride-4, stride+4];
  const light = i => (data[i] + 2 * data[i+1] + data[i+2]) / 4;
  const ink = new Set();
  // The atlas has transparent padding around every sprite.
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i+3] || light(i) > 65) continue;
    if (neighbours.some(d => !data[i+d+3])) ink.add(i);
  }
  // Only follow thick ink a short way inward to retain eyes and interior shadows.
  let rim = [...ink];
  for (const threshold of [43, 30]) {
    const next = [];
    for (const i of rim) for (const d of neighbours) {
      const j = i + d;
      if (data[j+3] && !ink.has(j) && light(j) <= threshold) {
        ink.add(j);
        next.push(j);
      }
    }
    rim = next;
  }
  // Fill in simultaneous passes so traversal order cannot smear colours.
  while (ink.size) {
    const pass = [];
    for (const i of ink) {
      const donor = neighbours.map(d => i+d).find(j => data[j+3] && !ink.has(j) && light(j) >= 55);
      if (donor !== undefined) pass.push([i, donor]);
    }
    if (!pass.length) break;
    for (const [i, donor] of pass) {
      data.copy(data, i, donor, donor+3);
      ink.delete(i);
    }
  }
  await sharp(data, { raw: { width, height, channels: 4 } }).png().toFile(destination);
}
