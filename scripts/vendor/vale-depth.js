// The same authored reduced silhouettes are used by the offline viewer and
// the game's baked distance planes. The callbacks are in native world pixels.
(function(root){
'use strict';
const bank=root.ScryptureDepthSprites;
if(!bank)return;
const keys=Object.keys(bank).sort(), decode=new Map(), pools=new Map();
const profiles=[
 ['','skerry shell driftwood'], // West Ocean
 ['palm','marram shell sandrock driftwood agaveLow'],
 ['palm','pear barrel arm fork sentinel yucca sandrock agaveLow agaveBlue stubble'],
 ['','sandrock outcrop blade shelf twins cairn windgrass drygrass'],
 ['acacia','drygrass foxtail stubble tufted agaveLow rock shelf'],
 ['oakCrown oakYoung birchYoung apple','daisy buttercup clover poppy foxglove bluebell bramble grass rock fern'],
 ['oak birch fir willow','shield fiddle bracken mushrooms fern bramble stump trunk tangle rock'],
 ['willow birch oakYoung','reedlean reedburst irisbud iris softrush sedge reedhead rock bramble'],
 ['willow birchYoung','reeds reedlean reedbloom reedhead softrush sedge hummock cotton irisbud stump'],
 ['oak birch apple','mushrooms bramble trunk stump tangle fern rock heather'],
 ['fir','firSnag snowrock stump rock fiddle shield bracken'],
 ['firGale firLean birchLean','heather tufted windgrass oats rock cairn blade shelf'],
 ['firFrost firSnag','snowrock snowdrift cotton stubble windgrass antler'],
 ['','ice slab fissure needle snowdrift taildrift cornice snowrock'],
 ['snowfir firWinter firMantle firFrost','snowrock snowdrift skerry ice slab needle'],
 ['','skerry shell driftwood ice snowrock']
];
const foliage=[0,0,0,0,4,0,0,0,0,1,3,4,4,3,3,0];
const split=s=>s.split(' ').filter(Boolean);
function pool(zone,tree){
 const k=zone+':'+tree;
 if(!pools.has(k)){
  const names=split(profiles[zone][tree?0:1]), leaf=['summer','red','gold','evergreen','dry','spring'][foliage[zone]];
  pools.set(k, keys.filter(id=>{
   let e=bank[id],base=id.replace(/-\d+$/,'');
   if(tree && e.cat!=='trees')return false;
   if(!tree && e.cat==='trees')return names.some(n=>n===base);
   if(!names.some(n=>tree?base.startsWith(n):base===n))return false;
   return !e.leaf||e.leaf===leaf||e.leaf==='evergreen'&&zone===10;
  }));
 }
 return pools.get(k);
}
function frame(id,tier){
 const key=id+':'+tier;
 if(!decode.has(key)){
  let [w,h,src]=bank[id].frames[tier-1];
  let bytes=typeof atob==='function'?atob(src):Buffer.from(src,'base64').toString('latin1');
  let pix=new Uint32Array(w*h);
  for(let i=0;i<pix.length;i++)if(bytes.charCodeAt(i*4+3))pix[i]=Math.max(1,(bytes.charCodeAt(i*4)<<16)|(bytes.charCodeAt(i*4+1)<<8)|bytes.charCodeAt(i*4+2));
  // Trim transparent margins from the atlas frame. Foot stays on terrain.
  let x0=w,x1=0,y0=h,y1=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pix[x+y*w]){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  decode.set(key,{w,h,pix,x0,y0,sw:x1-x0+1,sh:y1-y0+1});
 }
 return decode.get(key);
}
function draw(p,id,tier,u,v,height,seed,grade,mix,fog,shade,amount){
 const f=frame(id,tier),h=Math.max(1,Math.min(height,f.sh)),w=Math.max(1,Math.round(f.sw*h/f.sh)),left=u-(w>>1);
 if(left>=p.w||left+w<=0)return false;
 const flip=seed%2===1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let sx=Math.floor((x+.5)*f.sw/w),sy=Math.floor((y+.5)*f.sh/h);
  let c=f.pix[f.x0+(flip?f.sw-1-sx:sx)+(f.y0+sy)*f.w];
  if(c)p.dot(left+x,v-h+1+y,mix(mix(grade(c),shade,.12),fog,amount));
 }
 return true
}
root.ScryptureDepth={pool,draw,profiles};
})(globalThis);
