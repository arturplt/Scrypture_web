import fs from 'node:fs'
const names=JSON.parse(fs.readFileSync('art/fishing/plan.json')).gear[0]
const schemes=[['573226','bb7834','ffc46b'],['58352b','b95538','efba79'],['172234','3b5562','96bdd1'],['663b20','d89031','ffe989'],['153144','23787c','abeaca'],['392037','995066','f59684']]
const rods=schemes.map(([dark,mid,light],j)=>{
 const rig={id:'ROD-0'+(j+1),name:names[j].replace(/^./,c=>c.toUpperCase()),pivot:[56,122],tips:[],poses:[],pixels:[]}
 const length=[108,102,105,96,109,87][j]
 for(let f=0;f<20;f++){
  const buf=Buffer.alloc(192*160*4)
  const pixel=(x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x<0||x>=192||y<0||y>=160)throw Error([x,y]);buf.writeUInt32BE(parseInt(c+'ff',16),4*(y*192+x))}
  function disk(x,y,r,c){for(let i=-r;i<=r;i++)for(let k=-r;k<=r;k++)if(i*i+k*k<=r*r)pixel(x+i,y+k,c)}
  const t=f*Math.PI/4
  const angle=([30,48,72,98,106,94,68,42,22,12,21,30][f]??(38+8*Math.sin(t)))*Math.PI/180
  const bend=([.03,.18,.32,.4,.16,-.2,-.46,-.48,-.24,.06,.18,.03][f]??(.95+.22*Math.sin(t)))
  const x=56,y=122
  const pos=(s,n=0)=>[x+s*Math.cos(angle)+n*Math.sin(angle),y-s*Math.sin(angle)+n*Math.cos(angle)]
  for(let s=-21;s<=11;s++){
   const col=s%7===0?'855134':s< -17||s>8?mid:'c08247'
   for(let n=-3;n<=3;n++)pixel(...pos(s,n),n===-2?'ffe49b':Math.abs(n)===3?'462936':col)
  }
  if(j){
   const [rx,ry]=pos(-5,10)
   disk(rx,ry,8,'242432');disk(rx,ry,7,light);disk(rx,ry,6,mid);disk(rx,ry,5,dark);disk(rx,ry,3,'c8975b');disk(rx-1,ry-1,1,'fff0ae')
   for(let s=0;s<10;s++)pixel(rx+s*Math.cos(t),ry+s*Math.sin(t),'efc982')
   disk(rx+9*Math.cos(t),ry+9*Math.sin(t),2,'593634')
  }
  let [a,b]=pos(10)
  for(let i=0;i<length;i++){
   let theta=angle-bend*(i/length)**1.5
   a+=Math.cos(theta);b-=Math.sin(theta)
   disk(a,b,i<length*.36?2:1,dark)
   const band=(i%19)<3
   disk(a,b,i<length*.36?1:0,band?'efb34e':mid)
   pixel(a-.6*Math.sin(theta),b-.6*Math.cos(theta),band?'ffe590':light)
   if(j&&i%19===1){disk(a+2*Math.sin(theta),b+2*Math.cos(theta),1,'bac5bc')}
  }
  disk(a,b,1,'ffdf91')
  rig.tips.push([Math.round(a),Math.round(b)])
  rig.poses.push(f<12?'Cast '+(f+1):'Reel '+(f-11))
  rig.pixels.push(buf.toString('hex'))
 }
 return rig
})
fs.writeFileSync('art/fishing/rods.json',JSON.stringify(rods))
