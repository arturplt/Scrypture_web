// Repack the authored sprites and their matching normals at the LOD they
// actually occupy. No resampling, no runtime dependency on the source pages.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const root = 'public/assets/';
const read = file => JSON.parse(readFileSync(root + file + '.json', 'utf8'));
const world = read('catalog/world'), vale = read('catalog/vale');
const regions = read('vale/vale').regions;
const dir = root + 'biomes/';
mkdirSync(dir, { recursive: true });

// Ranges, far bank, meadow/sea floor, roots and deposits. World codes are
// planning IDs. Lowercase names refer to the original Vale collection.
// @0 / @1 / @2 pin a specific published level of detail.
const kits = [
  // West Ocean
  ['LND087 LND088 LND107', 'skerry breaker MAR009 MAR040', 'MAR021 MAR022 ripple swell MAR018 buoy MAR025', 'MAR048 MAR052 MAR067 MAR090 GEO087 GEO089 GEO091 GEO068'],
  // Palm Beach
  ['LND095 LND096 LND108', 'palm MAR080@1 MAR015 skerry', 'MAR127 MAR129 MAR130 MAR136 MAR137 MAR123 GCV020 MAR078 shell', 'MAR081 MAR083 MAR089 MAR103 GEO090 GEO091 GEO082 GEO021'],
  // Desert
  ['LND089 LND090 LND093', 'cactus yucca@1 agaveLow@1 sandrock', 'GEO017 GEO111 GEO018 agaveLow drygrass stubble agaveBlue GCV114 SHR131', 'ROT058 ROT065 ROT079 GEO021 GEO081 GEO082 GEO066 GEO097'],
  // Red Canyon
  ['LND091 LND092 LND085 LND093', 'needle sentinel cactus sandrock', 'GEO018 GEO021 GEO029 GEO108 stubble agaveBloom GCV115 yucca', 'ROT007 ROT041 ROT042 GEO057 GEO070 GEO073 GEO075 GEO093'],
  // Savanna
  ['LND040 LND045 LND108', 'acacia TRC057@1 TRC055@1 SHR055@1', 'GCV114 GCV111 GCV016 GCV009 SHR127 drygrass foxtail GEO021 DWD023', 'ROT054 ROT055 ROT066 GEO058 GEO068 GEO096 GEO098 GEO069'],
  // Meadow
  ['LND037 LND043 LND106', 'TRC001@1 TRC124@1 oakYoung-0 TRC008@1', 'FLW001 FLW002 FLW004 FLW010 FLW011 GCV041 GCV042 GCV107 GCV111 FUN028 GCV016', 'ROT054 ROT056 ROT057 ROT066 ROT074 GEO028 GEO061 GEO093 GEO098'],
  // Forest
  ['LND103 LND043 LND045', 'TRC129@1 TRC125@1 TRC121@1 birchYoung-0', 'GCV062 GCV063 GCV052 GCV078 GCV122 FUN001 FUN008 FUN016 DWD019 DWD034', 'ROT002 ROT013 ROT015 ROT050 ROT083 ROT084 GEO093 GEO094 GEO065'],
  // Lakes
  ['LND017 LND019 LND036', 'TRC039@1 willow-0 TRC042 TRC040', 'AQU009 AQU014 GCV025 GCV032 GCV037 FLW004 GEO019 DWD015 GCV024', 'AQU035 AQU037 AQU042 AQU046 GEO019 GEO095 GEO058 GEO062'],
  // Wetlands
  ['LND105 LND037 LND040', 'TRC044 TRC039 SHR051 willow-5', 'AQU006 AQU011 AQU015 GCV038 GCV073 GCV088 GCV039 SHR046 DWD024', 'AQU036 AQU039 AQU040 AQU047 GEO095 GEO090 GEO094 GEO019'],
  // Autumn Woods
  ['LND103 LND043 LND033', 'oakYoung-1 birchCrown-2 oakLean-2 TRC124@1', 'GCV061 GCV115 GCV081 FUN013 FUN018 FUN034 DWD014 DWD025 SHR034 GCV095', 'ROT017 ROT053 ROT086 ROT090 GEO093 GEO094 GEO098 GEO078'],
  // Taiga
  ['LND010 LND005 LND098', 'TRC127@1 TRC128@1 firLean-3 firFrost', 'GCV081 GCV098 GCV116 GCV117 SHR033 SHR028 FUN019 DWD022 GEO103', 'ROT003 ROT010 ROT043 ROT085 GEO057 GEO068 GEO077 GEO086'],
  // Highlands
  ['LND023 LND024 LND026 LND031', 'TRC055 SHR041 SHR042 GEO025', 'GCV012 GCV013 GCV037 GCV075 GCV087 SHR041 SHR042 SHR033 GEO029 GEO104', 'ROT055 ROT059 ROT062 ROT013 GEO058 GEO061 GEO064 GEO071'],
  // Tundra
  ['LND102 LND098 LND011', 'SHR047 SHR048 GEO024 firSnag', 'GCV116 GCV098 GCV126 GCV038 SHR037 SHR038 SHR053 GEO103 GEO104', 'ROT059 ROT060 ROT080 GEO024 GEO068 GEO097 GEO063 GEO062'],
  // Ice Fields
  ['LND011 LND007 LND010', 'ice cornice firWinter snowrock@1', 'GEO104 GEO061 GEO046 GCV117 spindrift snowrock taildrift', 'GEO046 GEO064 GEO112 GEO061 GEO062 GEO063 GEO058 GEO095'],
  // Fjords
  ['LND101 LND047 LND011', 'firGale firFrost GEO041@1 skerry', 'GCV117 MAR041 MAR042 MAR137 GEO046 GEO104 GEO103 SHR048 snowrock', 'MAR047 MAR050 MAR058 MAR092 GEO067 GEO024 GEO041 GEO089'],
  // East Ocean
  ['LND088 LND087 LND094', 'MAR009 skerry MAR041 MAR027', 'MAR019 MAR021 MAR023 ripple breaker MAR022 buoy', 'MAR049 MAR059 MAR082 MAR100 GEO088 GEO090 GEO091 GEO074'],
];
const cache = new Map();
async function pixels(path) {
  let page = cache.get(path);
  if (!page) {
    page = await sharp(root + path + '.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    cache.set(path, page);
    if (cache.size > 10) cache.delete(cache.keys().next().value);
  }
  return page;
}
function source(code, fallback) {
  const [name, tier] = code.split('@'), lod = Number(tier ?? fallback);
  if (/^[A-Z]{3}\d{3}$/.test(name)) {
    const id = 'w-' + name.slice(0,3) + '-' + name.slice(3);
    const r = world.entries.find(row => row[0] === id);
    if (!r) throw Error(id);
    const pack = 'terrain/' + world.packs[r[4]] + '/';
    const rect = lod ? r.slice(8 + 4 * lod, 12 + 4 * lod) : r.slice(5,9);
    return { id, lod, rect, colour: pack + 'albedo-' + lod, normal: pack + 'normal-' + lod, pivot: [r[9], r[10]].map(n => Math.round(n / 2 ** lod)) };
  }
  const id = 'v-' + name, r = vale.entries.find(e => e.id === id);
  if (!r) throw Error(id);
  const [page, ...rect] = r['lod' + lod];
  return { id, lod, rect, colour: 'catalog/vale-lod' + lod + '-' + page, pivot: r.pivot.map(n => Math.round(n / 2 ** lod)) };
}
function pack(frames) {
  const width = 256;
  let x = 1, y = 1, line = 0;
  for (const f of [...frames].sort((a,b) => b.rect[3] - a.rect[3])) {
    const [, , w, h] = f.rect;
    if (x + w + 1 > width) { x = 1; y += line + 2; line = 0; }
    f.dst = [x, y, w, h];
    x += w + 2;
    line = Math.max(line, h);
  }
  return { width, height: y + line + 1, channels: 4 };
}
async function sheet(file, frames, size, channel) {
  const out = Buffer.alloc(size.width * size.height * 4);
  for (const f of frames) {
    if (!f[channel]) continue;
    const {data, info} = await pixels(f[channel]);
    const [x,y,w,h] = f.rect, [dx,dy] = f.dst;
    if (x + w > info.width || y + h > info.height || info.channels !== 4) throw Error(f.id + ' ' + channel);
    for (let j=0; j<h; j++) {
      const start = ((y+j)*info.width+x)*4;
      data.copy(out, ((dy+j)*size.width+dx)*4, start, start+w*4);
      // These mountains were authored as adjacent tiles. For isolated peaks,
      // taper both ends into the skyline on the same pixel grid on both maps.
      if (f.ridge) {
        const run = Math.ceil(Math.min(w * .32, h * .62) * ((h-j) / h) ** 1.6);
        const offset = ((dy+j)*size.width+dx)*4;
        out.fill(0, offset, offset + run*4);
        out.fill(0, offset + (w-run)*4, offset + w*4);
      }
    }
  }
  await sharp(out,{raw:size}).png({compressionLevel:9}).toFile(dir + file + '.png');
}
const pages = [];
for (const [i, {id, name, ground}] of regions.entries()) {
  const layers = {}, frames = [];
  for (const [k, key] of ['distant','far','floor','underground'].entries()) {
    layers[key] = kits[i][k].split(' ').map(code => {
      const f = source(code, [0,2,2,1][k]);
      f.ridge = key === 'distant';
      frames.push(f);
      return f;
    });
  }
  const size = pack(frames);
  await sheet(id, frames, size, 'colour');
  await sheet(id + '-n', frames, size, 'normal');
  const ranges = await pixels('vale/' + id + '_ranges');
  const skyline = [];
  // Anchor each outcrop to the existing ridge, or sea level on open water.
  for (let col=0; col<512; col+=4) {
    let y=0;
    while (y<122 && !ranges.data[(y*512+col)*4+3]) y++;
    skyline.push(Math.min(ground, y));
  }
  for (const key in layers) layers[key] = layers[key].map(f => ({
    id: f.id, lod: f.lod, rect: f.dst, pivot: f.pivot, normal: !!f.normal,
  }));
  pages.push({id, name, width:size.width, height:size.height, ground, skyline, ...layers});
}
writeFileSync(dir+'manifest.json', JSON.stringify({version:1, pages})+'\n');
console.log(pages.length, 'biome atlases');
