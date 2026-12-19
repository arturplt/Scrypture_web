import {major} from './music'
import {shapes,hex,type Mix} from './engine'
import {defaults} from './particles'

export type Stage=Mix[]
export const initial:Mix={...defaults,note:0,a:1,b:4,c:0,d:5,delay:250,synth:.38,pitch:0,echo:.35,x:.5}
export const showKey='scrypture.fireworks.v2'
export const rand=(n:number)=>Math.floor(Math.random()*n)
export const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(v)))
export const target=(m:Mix)=>Math.round(m.x*384)

export function restored(key=showKey):Stage[]{
  try{
    const data=JSON.parse(localStorage.getItem(key)??(key===showKey?localStorage.getItem('scrypture.fireworks.v1'):null)??'[]')
    return data.slice(0,8).map((item:Stage|Mix)=>(Array.isArray(item)?item:[item]).slice(0,4)
      .map(m=>({...defaults,note:0,...m})).filter(m=>shapes[m.a]&&(m.b===-1||shapes[m.b])&&hex[m.c]&&hex[m.d]&&
        Object.keys(initial).every(k=>Number.isFinite(m[k as keyof Mix]))&&Number.isInteger(m.note)&&m.note!>=0&&m.note!<=12&&Number.isInteger(m.count)&&m.count>=24&&m.count<=192&&m.trail>=0&&m.trail<=100&&m.gravity>=0&&m.gravity<=65&&Math.abs(m.wind)<=30&&m.radius>=20&&m.radius<=85&&m.altitude>=10&&m.altitude<=160&&m.x>=10/384&&m.x<=374/384&&m.delay>=0&&m.delay<=1000&&Math.abs(m.pitch)<=12&&m.echo>=0&&m.echo<=1&&m.synth>=0&&m.synth<=1&&(m.origin===undefined||(m.origin>=0&&m.origin<=383))))
      .filter((s:Stage)=>s.length)
  }catch{return []}
}
export function shuffle():Mix{
  const a=rand(shapes.length),c=rand(8)
  return {...initial,note:major[rand(8)],a,b:(a+1+rand(shapes.length-1))%shapes.length,c,d:(c+1+rand(7))%8,
    seed:rand(100000),delay:rand(17)*50,pitch:rand(13)-6,synth:.2+rand(6)*.1,echo:rand(8)*.1,
    count:48+8*rand(12),wind:rand(31)-15,gravity:12+rand(43),trail:12+rand(80),
    radius:30+rand(35),altitude:62+rand(45),x:(70+rand(245))/384}
}
export function randomShow():Stage[]{
  return Array.from({length:8},(_,i)=>{
    const n=i===7?4:i===0?1:1+rand(3)
    const wind=rand(25)-12,root=i===7?0:rand(7)
    return Array.from({length:n},(_,j)=>{
      const m=shuffle()
      return {...m,note:major[i===7&&j===3?7:(root+2*j)%7],x:Math.round(192+(j-(n-1)/2)*(n===4?88:110)+rand(17)-8)/384,
        origin:192+(j-(n-1)/2)*32,wind,radius:Math.min(m.radius,n===4?42:60),
        b:i!==7&&rand(3)===0?-1:m.b}
    })
  })
}
// Move all burst points by one delta, preserving the formation at the boundaries.
export function move(stage:Stage,index:number,x:number,y:number,group:boolean){
  const subset=group?stage:[stage[index]]
  const xs=subset.map(target),ys=subset.map(m=>m.altitude)
  const dx=clamp(x-target(stage[index]),10-Math.min(...xs),374-Math.max(...xs))
  const dy=clamp(y-stage[index].altitude,10-Math.min(...ys),160-Math.max(...ys))
  return stage.map((m,i)=>group||i===index?{...m,x:(target(m)+dx)/384,altitude:m.altitude+dy}:m)
}
export function reorder(show:Stage[],from:number,to:number){
  const next=show.slice()
  next.splice(to,0,...next.splice(from,1))
  return next
}

export function timeline(stages:Stage[],gap:number){
  return stages.flatMap((stage,i)=>stage.map(m=>({m,at:i*gap,voices:stage.length})))
}

export function scaleShow(m:Mix):Stage[]{
  return major.map((note,i)=>[{...m,note,x:(56+i*38)/384,altitude:110-i*8,
    origin:undefined,c:i,d:(i+3)%8,radius:Math.min(43,m.radius)}])
}
