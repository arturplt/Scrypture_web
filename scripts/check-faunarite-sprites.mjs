import sharp from 'sharp';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

let frames=0, strips=0;
for(const book of ['wildlife','fishing']){
  const dir='public/assets/'+book+'-book/';
  for(const name of readdirSync(dir).filter(s=>/^(ACT-|FISH-).*L0\.png$/.test(s))){
    const count=name.includes('-walk-')?8:name.includes('-run-')?10:4;
    const master=await sharp(dir+name).metadata();
    for(const level of [0,1,2]){
      const file=name.replace('L0.png','L'+level+'.png');
      const {data,info:{width:w,height:h}}=await sharp(dir+file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      assert.equal(w,master.width>>level,file);
      assert.equal(h,master.height>>level,file);
      strips++;
      const cell=w/count;
      for(let f=0;f<count;f++){
        const opaque=new Set();
        for(let y=0;y<h;y++) for(let x=0;x<cell;x++){
          const i=4*(w*y+f*cell+x);
          if(!data[i+3]) continue;
          assert.equal(data[i+3],255,file);
          opaque.add(y*256+x);
        }
        assert(opaque.size,file);
        for(const p of opaque){
          if([1,-1,256,-256].every(d=>opaque.has(p+d))) continue;
          const i=4*((p>>8)*w+f*cell+p%256);
          assert(data[i]+2*data[i+1]+data[i+2]>=212,file+' dark rim');
        }
        const stack=[opaque.values().next().value];
        opaque.delete(stack[0]);
        while(stack.length){
          const p=stack.pop();
          for(const d of [-257,-256,-255,-1,1,255,256,257]) if(opaque.delete(p+d)) stack.push(p+d);
        }
        assert.equal(opaque.size,0,file+' detached pixels in frame '+f);
        frames++;
      }
    }
  }
}
console.log({strips,frames});

// Track a planted toe through the middle of stance. The right-facing master
// must move it left relative to the body, even when the Pen mirrors the clip.
for(const [id,secondHalf] of [['A01-04',false],['I04-06',true],['N01-02',true]]){
  for(const mode of ['walk','run']){
    const file='public/assets/wildlife-book/ACT-'+id+'-'+mode+'-L0.png';
    const {data,info:{width:w}}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const first=secondHalf?w/192:0;
    const toe=f=>{
      for(let x=0;x<96;x++) if(data[4*(84*w+96*f+x)+3]) return x;
      assert.fail(file+' missing ground contact');
    };
    assert(toe(first+3)<toe(first+1),file+' reversed stance');
  }
}
