// The lakes' and seas' beds and banks: copies the atlases the pen uses and works out where everything is on them.
//   node scripts/build-lakebanks.mjs "<Lakebanks path>" "<first Lakebank path>"
// The first pack (art for Lakes alone) and the second (a set for every region of the valley) have the same pieces under other names.
import { mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [many, first] = process.argv.slice(2);
if (!many || !first) throw new Error('Give both packs\' paths');
/** the regions with water below the ground, and the pack each is drawn from (Lakes keeps the art it had first) */
const FROM = { 0: join(many, 'r00'), 1: join(many, 'r01'), 7: first, 8: join(many, 'r08'), 14: join(many, 'r14'), 15: join(many, 'r15') };
const NAMES = {
  moss_boulders: 'moss_rocks', shale_stack: 'shale', stone_arch: 'arch', cobbles: 'gravel', forked_log: 'fork', hollow_log: 'log', ribbon_grass: 'ribbon',
  hornwort: 'fronds', red_pondweed: 'broadleaf', roots_large: 'roots_thick', roots_split: 'roots_fork', roots_dense: 'roots_long',
};
mkdirSync('public/assets/lakebank', { recursive: true });
const out = {};
for (const [region, dir] of Object.entries(FROM)) {
  const { sprites } = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')), file = join(dir, 'atlas.png');
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rects = Object.fromEntries(Object.entries(sprites).map(([k, s]) => [NAMES[k] ?? k, [...s.rect, ...s.pivot]]));
  // the bed's top row in every column of its six tiles, one base-36 digit each
  const beds = Array.from({ length: 6 }, (_, a) => {
    const [x, y, w, h] = rects['bed_' + a];
    return Array.from({ length: w }, (_, i) => { let j = 0; while (j < h && !data[((y + j) * info.width + x + i) * 4 + 3]) j++; return j.toString(36); }).join('');
  });
  copyFileSync(file, `public/assets/lakebank/r${region.padStart(2, '0')}.png`);
  out[region] = { rects, beds };
}
writeFileSync('src/domain/lakebanks.json', '{\n' + Object.entries(out).map(([r, v]) => `"${r}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
