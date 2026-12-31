// Pack just the flight and locomotion clips. Offsets preserve the original rigs' anchors.
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const dir = 'public/assets/wildlife/' + read('public/assets/wildlife/current.json').dir;
const wildlife = read(dir + '/manifest.json');
const birds = read('src/domain/fieldBirds.json');
const cuts = [], clips = {};
const species = { swallow:53, raven:31, goose:71, gull:101, buzzard:80, kestrel:83, owl:88 };
for (const [name, id] of Object.entries(species)) {
  clips[name] = [];
  for (const [tier, level] of birds.levels.entries()) {
    const frames = [], [w,h] = level.body;
    const src = sharp('public/assets/birds/l' + tier + '/b' + id + '-albedo.png');
    for (const pose of [2,3,4]) {
      const raw = await src.clone().extract({left:pose*w, top:0, width:w, height:h}).ensureAlpha().raw().toBuffer();
      let x0=w, y0=h, x1=-1, y1=-1;
      for (let y=0; y<h; y++) for (let x=0; x<w; x++) if (raw[(y*w+x)*4+3]) {
        x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
      }
      const width=x1-x0+1, height=y1-y0+1;
      const input = await src.clone().extract({left:pose*w+x0,top:y0,width,height}).png().toBuffer();
      const rect = [0,0,width,height,w/2-x0,h/2-y0];
      cuts.push({input,rect});
      frames.push(rect);
    }
    clips[name].push(frames);
  }
}
for (const [name,id] of Object.entries({fox:'ACT-M02-04',hare:'ACT-M03-10',frog:'ACT-A01-01'})) {
  const clip = wildlife.art[id].walk;
  if (clip.facing !== 'right') throw Error(name);
  clips[name] = [];
  for (const {frames,pivot} of clip.levels) {
    const poses = [];
    for (const f of frames) {
      const input = await sharp(dir + '/' + wildlife.pages[f.page].file)
        .extract({left:f.x,top:f.y,width:f.w,height:f.h}).png().toBuffer();
      const rect = [0,0,f.w,f.h,pivot[0]-f.ox,pivot[1]-f.oy];
      cuts.push({input,rect});
      poses.push(rect);
    }
    clips[name].push(poses);
  }
}
const width=192, rows=[], layers=[];
let height=0;
for (const {input,rect} of cuts.sort((a,b)=>b.rect[3]-a.rect[3])) {
  const [,,w,h]=rect;
  let row=rows.find(r=>r.x+w<=width);
  if (!row) {
    row={x:0,y:height};
    rows.push(row);
    height+=h+1;
  }
  rect[0]=row.x; rect[1]=row.y;
  layers.push({input,left:row.x,top:row.y});
  row.x+=w+1;
}
await sharp({create:{width,height,channels:4,background:'#0000'}}).composite(layers).png().toFile('src/assets/flight-wildlife.png');
writeFileSync('src/assets/flight-wildlife.json', JSON.stringify({width,height,clips})+'\n');
console.log(width,height,cuts.length);
