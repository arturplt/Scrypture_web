'use strict'
const $=id=>document.getElementById(id), states=['Unreviewed','Keep','Correct','Redo']
const storageKey='scrypture-art-desk-v1', byId=new Map(sprites.map(r=>[r.id,r]))
let marks=Object.create(null),page=0,current,level=0,pose=0,timer,results=[],persistent=true
const limit=60
function restore(input){
 const clean=Object.create(null)
 if(input?.version!==1||!input.reviews||typeof input.reviews!=='object')throw Error('Select an Art desk review JSON file.')
 for(const [key,m] of Object.entries(input.reviews)){
  if(!byId.has(key)||!states.includes(m?.state)||typeof m.note!=='string')throw Error('Unknown sprite or decision in file.')
  clean[key]={state:m.state,note:m.note,lod:Number(m.lod)||0,channel:String(m.channel||'albedo'),pose:String(m.pose||'Static')}
 }
 return clean
}
try{const raw=localStorage.getItem(storageKey);if(raw)marks=restore(JSON.parse(raw))}catch{persistent=false}
const verdict=r=>marks[r.id]?.state||states[0]
function options(el,pairs){el.replaceChildren(...pairs.map(([id,name])=>new Option(name,id)))}
function groups(el,items,field,label){
 const old=el.value,counts=new Map()
 for(const r of items)counts.set(r[field],(counts.get(r[field])||0)+1)
 options(el,[['',label],...[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([name,n])=>[name,name+' ('+n+')'])])
 el.value=counts.has(old)?old:''
}
groups($('pack'),sprites,'source','All sources')
function categories(){
 const pool=sprites.filter(r=>!$('pack').value||$('pack').value===r.source)
 groups($('section'),pool,'section','All subjects')
 groups($('subject'),pool.filter(r=>!$('section').value||r.section===$('section').value),'subject','All subcategories')
}
categories()
const cache=new Map()
function draw(canvas,r,l,channel='albedo',frame=0,zoom=0){
 const meta=r.levels[l], path=meta?.maps[channel], ticket=Symbol()
 canvas.ticket=ticket
 const W=canvas.width=canvas.clientWidth||120,H=canvas.height=canvas.clientHeight||W
 const ctx=canvas.getContext('2d')
 function missing(t){if(ticket===canvas.ticket){ctx.fillStyle='#e39b66';ctx.textAlign='center';ctx.fillText(t,W/2,H/2)}}
 if(!path)return missing('Unavailable')
 let im=cache.get(path)
 if(!im){im=new Image();im.src=path;cache.set(path,im);if(cache.size>150)cache.delete(cache.keys().next().value)}
 function paint(){
   if(canvas.ticket!==ticket)return
   if(!im.naturalWidth)return missing('File error')
   const {w,h}=meta,fit=Math.min((W-6)/w,(H-6)/h)
   const k=zoom|| (fit>=1?Math.floor(fit):Math.max(.001,fit))
   const width=Math.round(w*k),height=Math.round(h*k)
   ctx.imageSmoothingEnabled=false
   ctx.drawImage(im,frame*w,0,w,h,Math.floor((W-width)/2),Math.floor((H-height)/2),width,height)
 }
 if(im.complete)paint()
 else{im.onload=null;im.addEventListener('load',paint,{once:true});im.addEventListener('error',()=>missing('File error'),{once:true})}
}
function progress(){
 const n=Object.values(marks).filter(m=>m.state!==states[0]).length
 $('progress').textContent=n+' / '+sprites.length+' marked'
}
function persist(){
 try{localStorage.setItem(storageKey,JSON.stringify({version:1,reviews:marks}));persistent=true}catch{persistent=false}
 $('msg').textContent=persistent?'Saved on this browser.':'Storage unavailable. Export JSON before closing.'
 progress()
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='Play poses'}
function preview(){
 if(!current)return
 const r=current, l=r.levels[level],ch=$('channel').value
 draw($('hero'),r,level,ch,pose,[0,1,2,4,8][$('zoom').selectedIndex])
 $('single').hidden=r.pack!=='cycles'
 if(r.pack==='cycles')$('single').href='frames/'+r.id+'/L'+level+'/'+(pose+1)+'-'+ch+'.png'
 $('art').href=l.maps[ch];$('art').textContent=(l.maps[ch].endsWith('.svg')?'SVG':'PNG')+(r.poses.length>1?' strip':'')+' ↗'
 $('scope').textContent='LOD '+level+' · '+ch+' · '+r.poses[pose]+(l.pivot?' · pivot '+l.pivot.join(', '):'')
 for(const [i,b] of [...$('levels').children].entries()){
  b.classList.toggle('active',level===i)
  if(r.levels[i])draw(b.firstChild,r,i,ch,pose)
 }
}
function setLevel(i){
 level=i
 const old=$('channel').value, maps=current.levels[i].maps
 options($('channel'),Object.keys(maps).map(c=>[c,c==='albedo'?'Art':c]))
 $('channel').value=Object.hasOwn(maps,old)?old:'albedo'
 preview()
}
function select(r){
 stop();current=r;$('detail').hidden=!r
 if(!r)return
 pose=0
 $('title').textContent=r.name
 $('key').textContent=r.section+' / '+r.subject+' · '+r.id
 $('meta').textContent=[r.source,r.lodNote,r.group,r.tags,r.shared?'Shared source '+r.shared:''].filter(Boolean).join(' · ')
 $('hint').textContent=r.flag?'Check · '+r.flag:''
 $('note').value=marks[r.id]?.note||''
 $('motion').hidden=r.poses.length<2;$('motion').style.display=r.poses.length<2?'none':'flex'
 options($('pose'),r.poses.map((p,i)=>[i,p]))
 $('levels').replaceChildren()
 for(let i=0;i<3;i++){
  const b=document.createElement('button'),m=r.levels[i]
  if(m){b.append(document.createElement('canvas'),'LOD '+i+' · '+m.w+'×'+m.h);b.onclick=()=>setLevel(i)}
  else{b.disabled=true;b.textContent='LOD '+i+' unavailable'}
  $('levels').append(b)
 }
 for(const b of $('grid').children)b.classList.toggle('active',b.dataset.id===r.id)
 for(const b of $('marks').children)b.classList.toggle('active',b.textContent===verdict(r))
 setLevel(Math.min(level,r.levels.length-1))
}
function render(keep=true){
 const pack=$('pack').value,term=$('q').value.toLowerCase().trim(),filter=$('state').value
 results=sprites.filter(r=>{
  if(pack&&r.source!==pack)return false
  if($('section').value&&r.section!==$('section').value)return false
  if($('subject').value&&r.subject!==$('subject').value)return false
  if($('many').checked&&r.poses.length===1)return false
  if(filter==='QA flags'?!r.flag:filter==='Needs work'?!['Correct','Redo'].includes(verdict(r)):filter&&verdict(r)!==filter)return false
  return !term||[r.name,r.id,...r.poses,r.lodNote,r.pack,r.section,r.subject,r.source,r.tags,r.category,r.group,r.shared,marks[r.id]?.note].join(' ').toLowerCase().includes(term)
 })
 const pages=Math.max(1,Math.ceil(results.length/limit))
 page=Math.max(0,Math.min(page,pages-1))
 const visible=results.slice(page*limit,(page+1)*limit)
 $('back').disabled=!page;$('next').disabled=page===pages-1
 $('count').textContent=results.length+' entries'
 $('page').textContent=(page+1)+' / '+pages
 $('empty').hidden=!!results.length
 $('grid').replaceChildren()
 for(const r of visible){
  const b=document.createElement('button'),c=document.createElement('canvas'),title=document.createElement('span'),id=document.createElement('small')
  b.dataset.id=r.id;title.textContent=r.name;b.title=r.name+' · '+r.id
  id.textContent=(r.flag?'⚑ ':'')+(verdict(r)!==states[0]?verdict(r)+' · ':'')+r.id
  id.className=verdict(r);c.style.height='92px'
  b.append(c,title,id);b.onclick=()=>select(r);$('grid').append(b)
  draw(c,r,$('thumb').selectedIndex)
 }
 select(keep&&visible.includes(current)?current:visible[0])
}
function record(state){
 if(!current)return
 marks[current.id]={state,note:$('note').value,lod:level,channel:$('channel').value,pose:current.poses[pose]}
 persist()
}
for(const state of states){
 const b=document.createElement('button');b.textContent=b.className=state
 b.onclick=()=>{record(state);const f=pose;render();if(current&&f<current.poses.length){pose=f;$('pose').selectedIndex=f;preview()}}
 $('marks').append(b)
}
$('note').oninput=()=>record(verdict(current))
$('play').onclick=()=>{if(timer)return stop();$('play').textContent='Pause';timer=setInterval(()=>{pose=(pose+1)%current.poses.length;$('pose').selectedIndex=pose;preview()},current.source==='Movement sequences'?135:current.pack==='cycles'?850:225)}
$('pose').onchange=()=>{stop();pose=$('pose').selectedIndex;preview()}
$('bg').onchange=()=>document.body.style.setProperty('--board',['','#efe7d4','#080d10','#517446'][$('bg').selectedIndex])
for(const k of ['channel','zoom'])$(k).onchange=preview
for(const k of ['pack','section','subject','state','many','q'])$(k).oninput=()=>{
 if(k==='pack')$('section').value=''
 if(k==='section'||k==='pack'){$('subject').value='';categories()}
 page=0;render(false)
}
$('thumb').onchange=()=>{level=$('thumb').selectedIndex;render()}
function step(n){
 if(!current)return
 const i=(results.indexOf(current)+n+results.length)%results.length
 current=results[i]
 if(Math.floor(i/limit)!==page){page=Math.floor(i/limit);render()}else select(current)
 $('grid').querySelector('.active')?.scrollIntoView({block:'nearest'})
}
for(const [name,n] of [['prev',-1],['forward',1]])$(name).onclick=()=>step(n)
for(const [name,n] of [['back',-1],['next',1]])$(name).onclick=()=>{page+=n;render(false);$('grid').parentNode.scrollTop=0}
window.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return
 if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
 if(/^[0-3]$/.test(e.key)&&current)$('marks').children[+e.key].click()
}
function download(name,content,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('save').onclick=()=>download('Scrypture_Review.json',JSON.stringify({version:1,reviews:marks},null,2),'application/json')
$('csv').onclick=()=>{
 const rows=[['ID','Name','Decision','LOD','Channel','Pose','Notes','File']]
 for(const [id,m] of Object.entries(marks)){
  if(!['Correct','Redo'].includes(m.state))continue
  const r=byId.get(id)
  rows.push([id,r.name,m.state,m.lod,m.channel,m.pose,m.note,r.levels[m.lod]?.maps[m.channel]||''])
 }
 const quote=x=>'"'+String(x).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 download('Scrypture_Corrections.csv','\ufeff'+rows.map(a=>a.map(quote).join(',')).join('\r\n'),'text/csv')
}
$('load').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 try{
  const incoming=restore(JSON.parse(await $('file').files[0].text()))
  if(Object.keys(incoming).some(k=>marks[k])&&!confirm('Replace matching local reviews with the imported decisions?'))return
  Object.assign(marks,incoming);persist();render()
 }catch(e){alert(e.message)}finally{$('file').value=''}
}
window.onresize=preview
if(sprites.some(r=>r.pack==='cycles')){ $('pack').value='Wildlife actions';categories() }
progress();render()
if(!persistent)$('msg').textContent='Export JSON before closing.'
