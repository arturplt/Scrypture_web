import {unlockMixer,whiteNoise} from '../audio/mixer'
import {chime,frequency} from './music'
import {burst,defaults,lengths} from './particles'
export const shapes = ['Willow','Chrysanthemum','Palm','Peony','Ring','Crossette','Heart','Spiral','Star','Circle','Triangle','Square','Diamond','Hexagon','Cross']
export const colours = ['Gold','Coral','Rose','Violet','Ice','Mint','Lime','Pearl']
export const hex = ['#ffbc46','#ff7143','#ff4283','#bd79ff','#55baff','#44f4d4','#bdef62','#fff2d8']
export type Mix = typeof defaults & { a:number; b:number; c:number; d:number; delay:number; synth:number; pitch:number; echo:number; x:number; origin?:number; note?:number }
type Slot = {offsetMs:number; durationMs:number}
const asset = (path:string) => (window as Window & {fireworkFiles?:Record<string,string>}).fireworkFiles?.[path] ?? '/assets/Fireworks/'+path
async function picture(path:string) {
  const im = new Image()
  im.src = asset(path)
  await im.decode()
  return im
}
async function file(path:string) {
  const r = await fetch(asset(path))
  if (!r.ok) throw Error(path)
  return r
}
export async function loadArt() {
  const lake=await picture('lake.png')
  const peak=[1.23,.73,.91,.62,.79,1.06,.76,.86,.77,.8,.8,.8,.8,.8,.8]
  function paint(g:CanvasRenderingContext2D,m:Mix,t:number,still=false){
    const x=Math.round(m.x*384),y=m.altitude
    if(!still&&t<800){
      g.fillStyle='#ffc268'
      for(let j=0;j<28;j++){
        const u=t/800-j*.01
        if(u<0)break
        g.globalAlpha=(1-j/28)**2
        g.fillRect(Math.round(x+((m.origin??x)-x)*(1-u)),Math.round(y+(182-y)*(1-u)**1.55),j?1:2,2)
      }
      g.globalAlpha=1
      return
    }
    function layer(k:number,c:number,time:number,size:number){
      if(time<0||time>=lengths[k])return
      burst(g,m,k,time,x,y,size,hex[c])
      g.fillStyle=hex[c]
      for(let j=0;j<22;j++){
        g.globalAlpha=.49*(1-time/lengths[k])*(1-j/27)
        g.fillRect(x+Math.round(14*Math.sin(j*9+Math.floor(time*10)))-7,186+j,16-j%11,1)
      }
      g.globalAlpha=1
    }
    layer(m.a,m.c,still?peak[m.a]:(t-800)/1000,m.radius)
    if(m.b>=0)layer(m.b,m.d,still?peak[m.b]:(t-800-m.delay)/1000,m.radius*.62)
  }
  const icons=shapes.map((_,k)=>{
    const icon=document.createElement('canvas')
    icon.width=icon.height=48
    const sample:Mix={...defaults,a:k,b:-1,c:0,d:1,delay:0,synth:0,pitch:0,echo:0,x:.5,count:64,gravity:16}
    burst(icon.getContext('2d')!,sample,k,peak[k],24,22,22,hex[[0,1,7,2,5,3,2,4,0,5,1,4,3,6,7][k]])
    return icon.toDataURL()
  })
  return {lake,icons,paint,duration:(m:Mix)=>800+Math.max(lengths[m.a]*1000,m.b<0?0:m.delay+lengths[m.b]*1000)}
}

export class Sound {
  private ctx?:AudioContext
  private bus?:GainNode
  private bank?:AudioBuffer
  private slots?:Record<string,Slot[]>
  private ready?:Promise<void>
  private noise?:AudioBuffer
  private sources=new Set<AudioScheduledSourceNode>()
  private track=(node:AudioScheduledSourceNode)=>{
    this.sources.add(node)
    node.onended=()=>{this.sources.delete(node);node.disconnect()}
  }
  private async start(volume:number){
    const mix=unlockMixer()
    if(!mix)throw Error('Audio unavailable')
    if(!this.ctx){
      const c=this.ctx=mix.ctx
      this.bus=c.createGain()
      this.bus.connect(mix.buses.games)
      this.noise=whiteNoise(c)
    }
    const ctx=this.ctx
    this.volume(volume)
    if(ctx.state!=='running')await ctx.resume()
    return ctx
  }
  async audition(note:number,volume:number){
    const starting=this.start(volume),bus=this.bus
    const ctx=await starting
    if(bus&&bus===this.bus)chime(ctx,bus,note,ctx.currentTime,1,this.track)
  }
  async unlock(volume:number){
    const starting=this.start(volume),bus=this.bus
    const ctx=await starting
    if(bus!==this.bus)return
    this.ready??=Promise.all([file('audio/manifest.json').then(r=>r.json()),file('audio/fireworks.wav').then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b))])
      .then(([index,bank])=>{this.slots=index.clips;this.bank=bank})
      .catch(e=>{this.ready=undefined;throw e})
    await this.ready
  }
  volume(v:number){if(this.bus)this.bus.gain.value=v}
  close(){
    for(const source of this.sources){source.stop();source.disconnect()}
    this.sources.clear()
    this.bus?.disconnect()
    this.ctx=undefined;this.bus=undefined
  }
  get now(){return this.ctx?.currentTime??0}
  play(m:Mix,offset:number,baseTime=this.now,voices=1,music=true){
    const c=this.ctx
    if(!c||!this.bus||!this.bank||!this.slots)return
    const start=baseTime+offset
    const pan=c.createStereoPanner()
    pan.pan.value=(m.x-.5)*1.7
    const trim=c.createGain();trim.gain.value=1/Math.sqrt(voices);trim.connect(this.bus)
    pan.connect(trim)
    const delay=c.createDelay(),wet=c.createGain()
    delay.delayTime.value=.18+Math.random()*.09
    wet.gain.value=m.echo*.55
    pan.connect(delay).connect(wet).connect(trim)
    const note=m.note??0
    if(music)chime(c,pan,note,start+.8,1,this.track)
    const pitch=2**(m.pitch/12)*Math.sqrt(55/(m.radius||55))
    const tone=(time:number,from:number,to:number,len:number,level:number)=>{
      const oscillator=c!.createOscillator(),env=c!.createGain()
      oscillator.frequency.setValueAtTime(from*pitch,time).exponentialRampToValueAtTime(to*pitch,time+len)
      env.gain.setValueAtTime(0,time).linearRampToValueAtTime(level,time+Math.min(.01,len*.2)).exponentialRampToValueAtTime(.0001,time+len)
      oscillator.connect(env).connect(pan)
      oscillator.start(time);oscillator.stop(time+len);this.track(oscillator)
    }
    const cue=(kind:number,time:number,level:number)=>{
      const k=kind<0?6:kind<6?kind:[3,4,1,4,1,3,4,1,2][kind-6]
      const slots=this.slots![k===6?'lift':shapes[k].toLowerCase()]
      const s=slots[Math.floor(Math.random()*slots.length)]
      const src=c.createBufferSource(),gain=c.createGain()
      src.buffer=this.bank!
      gain.gain.value=level*.64*(1-m.synth)
      src.connect(gain).connect(pan)
      src.start(time,s.offsetMs/1000,s.durationMs/1000);this.track(src)
      const amp=level*.68*m.synth
      if(!amp)return
      if(k===6){tone(time,190,57,.18,amp*.65);tone(time+.08,430,1460,.71,amp*.18);return}
      const base=[80,115,99,136,165,121][k]*(.95+Math.random()*.1)
      tone(time,base*2,base*.42,.55,amp*.78)
      if(music&&k===4)tone(time,frequency(note)*2/pitch,frequency(note)*2/pitch,1.1,amp*.14)
      if(k===5)tone(time+.65,260,74,.27,amp*.65)
      const count=Math.round([30,23,9,3,8,18][k]*Math.sqrt((m.count||96)/96)/Math.sqrt(voices))
      for(let i=0;i<count;i++){
        const t=i===0?time:time+(k===5?.65:0)+Math.random()*(s.durationMs/1000-(k===5?.8:.16))
        const noise=c.createBufferSource(),filter=c.createBiquadFilter(),env=c.createGain()
        noise.buffer=this.noise!
        filter.type='bandpass';filter.frequency.value=(i?900+Math.random()*4600:540)*pitch
        env.gain.setValueAtTime(amp*(i?.28:1.4),t).exponentialRampToValueAtTime(.0001,t+(i?.07:.22))
        noise.connect(filter).connect(env).connect(pan)
        noise.start(t,Math.random()*.6,.23);this.track(noise)
      }
    }
    cue(-1,start,.74);cue(m.a,start+.8,.92)
    if(m.b>=0)cue(m.b,start+.8+m.delay/1000,.67)
  }
}
