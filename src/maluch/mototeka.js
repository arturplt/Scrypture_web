/* Mototeka — original, real-time vehicle sound synthesis. No sample files required.
   Load as a plain script or require this file. All timing is in audio samples.
   The tunings are artistic settings for a game, not manufacturer limits. */
const MototekaAudio = (() => {
function makeDSP() {
  "use strict"
  const {min,max,abs,round,exp,sin,cos,PI,sqrt}=Math, tau=PI*2
  const clip=(x,lo=0,hi=1)=>max(lo,min(hi,x))
  const sat=x=>x/(1+abs(x)*.48)
  const profiles=[
  // modes = exhaust cavity, primary pipe, collector, induction, metal rattle (Hz)
  {id:'fiat_126p',name:'Polski Fiat 126p',label:'650 · Parallel twin',cyl:2,strokes:4,idle:896,limit:5700,start:.65,gears:[3.25,2.07,1.30,.87],
   rise:.43,fall:.50,rough:.090,events:[1.12,.86],modes:[99,182,421,760,2390],pipe:3.65,rasp:.85,metal:1.25,body:.86,fan:1.05,air:.88,pop:.60,back:true,trim:1.05},
  {id:'tarpan_233',name:'Tarpan 233',label:'S21 · Inline four',cyl:4,strokes:4,idle:706,limit:4350,start:.83,gears:[3.7,1.88,1],
   rise:.76,fall:.65,rough:.069,events:[1.13,.91,.98,.82],modes:[68,119,234,411,1385],pipe:6.72,rasp:.56,metal:.84,body:1.31,fan:.41,air:.89,pop:.28,back:false,trim:1.01},
  {id:'syrena_105',name:'Syrena 105',label:'S31 · Two-stroke triple',cyl:3,strokes:2,idle:912,limit:5000,start:.66,gears:[3.91,2.15,1.40,.96],
   rise:.53,fall:.43,rough:.095,events:[1.15,.83,1.01],modes:[109,238,487,1025,3070],pipe:3.02,rasp:1.34,metal:.67,body:.54,fan:.14,air:1.32,pop:.15,back:false,trim:1.028},
  {id:'zuk_a06b',name:'FSC Żuk A06B',label:'S21 · Inline four',cyl:4,strokes:4,idle:674,limit:4170,start:.94,gears:[3.85,2.05,1],
   rise:.83,fall:.72,rough:.087,events:[1.2,.94,.8,1.04],modes:[77,148,282,574,1810],pipe:7.90,rasp:.73,metal:1.25,body:1.07,fan:.64,air:.69,pop:.23,back:false,trim:.98},
  {id:'warszawa_m20',name:'Warszawa M20',label:'M20 · Side-valve four',cyl:4,strokes:4,idle:587,limit:3890,start:.96,gears:[3.85,2.02,1],
   rise:.89,fall:.77,rough:.052,events:[1,.93,1.05,.97],modes:[61,97,191,313,1110],pipe:7.23,rasp:.32,metal:.47,body:1.47,fan:.23,air:.55,pop:.12,back:false,trim:1.04},
  {id:'hussarya_gt',name:'Arrinera Hussarya GT',label:'LS7 · Cross-plane V8',cyl:8,strokes:4,idle:1140,limit:7200,start:.39,gears:[2.85,2.08,1.61,1.33,1.13,.96],
   rise:.31,fall:.34,rough:.088,events:[1.18,.83,1.08,.93,1.14,.95,.85,1.05],modes:[71,139,307,605,2220],pipe:4.16,rasp:1.18,metal:.64,body:1.44,fan:0,air:1.41,pop:1,back:true,trim:.92},
  {id:'syrena_sport',name:'Syrena Sport',label:'S16 · Flat twin',cyl:2,strokes:4,idle:934,limit:5540,start:.55,gears:[3.85,2.1,1.38,.96],
   rise:.46,fall:.47,rough:.047,events:[1.04,.96],modes:[92,146,326,621,1690],pipe:5.14,rasp:.64,metal:.73,body:1.08,fan:.52,air:1.22,pop:.47,back:false,trim:1.025},
  {id:'polonez_1500',name:'Polonez 1500',label:'1.5 OHV · Inline four',cyl:4,strokes:4,idle:848,limit:5920,start:.58,gears:[3.75,2.30,1.49,1],
   rise:.48,fall:.54,rough:.045,events:[1,.95,1.04,.98],modes:[89,162,344,885,1980],pipe:5.91,rasp:.70,metal:.77,body:.95,fan:.22,air:1.07,pop:.43,back:false,trim:.895}
  ]
  class Band {
    constructor(rate,hz,q){
      const phi=tau*hz/rate,a=sin(phi)/(2*q)
      this.k=a/(1+a);this.c=2*cos(phi)/(1+a);this.d=(a-1)/(a+1)
      this.u=0;this.v=0;this.y=0;this.z=0
    }
    next(x){
      const a=this.k*(x-this.v)+this.c*this.y+this.d*this.z
      this.v=this.u;this.u=x;this.z=this.y;this.y=a
      return a
    }
  }
  class Tube {
    constructor(rate,ms,damping,feedback){
      this.b=new Float32Array(max(2,round(rate*ms*.001)))
      this.i=0;this.loss=damping;this.reflect=feedback;this.last=0
    }
    next(v){
      const i=this.i,u=this.b[i]
      this.last+=this.loss*(u-this.last)
      this.b[i]=v+this.reflect*this.last
      this.i=(i+1===this.b.length)?0:i+1
      return this.last
    }
  }
  class Engine {
    constructor(index=0,rate=48000,seed=0){
      const p=profiles[index];if(!p)throw Error('Vehicle index must be 0–7')
      this.p=p;this.index=index;this.rate=rate;this.dt=1/rate
      const decay=ms=>exp(-1000/(ms*rate))
      const mode=p.modes
      this.bass=new Band(rate,mode[0],1.34);this.pot=new Band(rate,mode[1],1.81)
      this.throat=new Band(rate,mode[2],p.strokes===2?3:1.53)
      this.mouth=new Band(rate,mode[3],1.89);this.top=new Band(rate,mode[4],2.55)
      this.block=new Band(rate,mode[2]*1.63,3.35)
      this.starter=new Band(rate,1790,2.6);this.knock=new Band(rate,159,2.87)
      this.tail=new Tube(rate,p.pipe,.31,.43)
      this.branch=new Tube(rate,p.pipe*(p.cyl===2?.57:.72),.55,.32)
      this.intake=new Tube(rate,p.pipe*.37,.49,-.31)
      this.mainD=decay(1.48/(.61+p.rasp*.52));this.attD=decay(.122)
      this.hissD=decay(3.6);this.mechD=decay(.88);this.clackD=decay(11)
      this.puffD=decay(12);this.jitter=decay(22);
      this.hp=1-exp(-tau*34/rate);this.lp=1-exp(-tau*(1580+p.rasp*1960)/rate)
      this.crank=0;this.phase=.96;this.surge=0;this.count=0
      this.next=1;this.step=p.cyl*2/p.strokes;this.time=0;this.stopped=100;this.burn=0
      this.rpm=0;this.drift=0;this.grain=0;this.shake=0;this.load=0;this.command=0;this.direct=null
      this.gear=0;this.drop=0;this.cut=0;this.shiftTimer=0;this.hit=0;this.puff=0;this.popTimer=0
      this.main=0;this.attack=0;this.valve=0;this.tick=0;this.jet=0;this.lump=0
      this.a=0;this.b=0;this.ex=0;this.me=0;this.density=0;this.avg=1-exp(-1/(.082*rate));this.roll=1-exp(-tau*5100/rate)
      this.grind=0;this.seq=0;this.rr=0
      this.seed=(seed||((index+7)*983415))|0
      this.stage='off';this.left=0;this.right=0;this.pan=0;this.rear=0;this.targetPan=0;this.targetRear=0
      this.alt=0;this.altTarget=0;this.demo=-1;this.demoStep=0;this.limiting=false;
      this.fireGain=1
    }
    noise(){
      let j=this.seed;j^=j<<13;j^=j>>>17;j^=j<<5
      this.seed=j;return j/2147483648
    }
    start(warm=false){
      if(this.stage==='running'||this.stage==='starting')return
      this.time=warm?this.p.start+2:0;this.stage=warm?'running':'starting'
      this.rpm=warm?this.p.idle:min(330,this.rpm)
      this.burn=warm?1:0;this.stopped=0;this.surge=0;this.limiting=false;this.cut=0
      this.hit=warm?0:.54;this.gear=0;this.command=0;this.direct=null;this.shiftTimer=0
    }
    stop(){
      if(this.stage==='off'||this.stage==='stopping')return
      this.stage='stopping';this.stopped=0;this.command=0;this.gear=0;this.hit=.33
      this.demo=-1;this.direct=null;this.cut=0;this.shiftTimer=0;this.limiting=false
    }
    aim(frame){
      const yaw=(frame%8)*PI/4,level=frame>=24?0:frame>=8&&frame<=15?1:.69
      this.targetPan=sin(yaw)*level;this.targetRear=-cos(yaw)*level
    }
    throttle(v){this.demo=-1;this.direct=null;this.command=clip(v)}
    setRPM(rpm,load=.4){this.demo=-1;this.direct=clip(rpm,this.p.idle,this.p.limit);this.command=clip(load)}
    shift(to){
      const g=clip(round(to),0,this.p.gears.length)
      if(g===this.gear||this.stage==='off'||this.stage==='stopping')return
      const old=this.gear,delay=this.p.cyl===8?.11:.245
      this.gear=g;this.hit=.65;this.shiftTimer=delay
      this.drop=g&&old?clip(this.rpm*this.p.gears[g-1]/this.p.gears[old-1],this.p.idle,this.p.limit*.96):max(this.p.idle,this.rpm*(g?.73:.87))
      if(this.rpm>this.p.limit*.5&&g>old)this.puff=.8*this.p.pop
    }
    runDemo(){
      if(this.stage==='off'||this.stage==='stopping')this.start()
      this.direct=null;this.demo=0;this.demoStep=0;this.gear=0;this.command=0
    }
    move(dt){
      const p=this.p
      this.time+=dt
      if(this.demo>=0){
        if(this.stage==='running'){
          this.demo+=dt
          const t=this.demo
          if(t<.54)this.command=0
          else if(t<1.06)this.command=.79
          else if(t<1.86)this.command=0
          else if(t<3.55){if(!this.demoStep){this.shift(1);this.demoStep=1}this.command=.95}
          else if(t<5.35){if(this.demoStep===1){this.shift(2);this.demoStep=2}this.command=.92}
          else if(t<6.95){if(this.demoStep===2){this.shift(3);this.demoStep=3}this.command=.77}
          else if(t<8.55)this.command=0
          else {this.shift(0);this.command=0;this.demo=-1}
        }
      }
      let target=0
      if(this.stage==='starting'){
        if(this.time>=p.start){
          this.stage='running';this.surge=p.idle*.79;this.hit=.31;this.phase=.94
        }else{
          const spin=clip((this.time-.05)/.127)
          target=spin*(204+32*sin(this.crank*3.5)+20*sin(this.crank*1.4))
          this.rpm+=(target-this.rpm)*(1-exp(-dt*30))
          this.burn=0
        }
      }
      if(this.stage==='running'){
        const u=clip((this.rpm-p.idle)/(p.limit-p.idle))
        const jitter=p.rough*(1-.8*u)
        let force=this.command
        if(this.shiftTimer>0){force=0;this.shiftTimer=max(0,this.shiftTimer-dt)}
        const off=this.command<.13&&this.load>.31
        if(off&&this.rpm>p.limit*.54&&this.popTimer<=0){
          this.puff=max(this.puff,p.pop*(.87+.25*this.noise()));this.popTimer=.57
        }
        this.popTimer-=dt
        this.load+=(force-this.load)*(1-exp(-dt*(force>this.load?17:10)))
        if(this.cut>0)this.cut=max(0,this.cut-dt)
        if(this.rpm>p.limit*.995&&!this.cut&&force>.95&&this.direct===null)this.cut=.066
        this.limiting=this.cut>0
        this.surge*=exp(-dt*3.88)
        target=this.direct??(p.idle+(p.limit*1.08-p.idle)*this.load+this.surge)
        if(this.shiftTimer>0)target=this.drop
        if(this.cut>0)target=p.limit*.68
        const inertia=this.gear?1.33+.54*this.gear:1
        let tau0=this.direct!==null?.031:this.shiftTimer>0?.049:this.cut>0?.22:target>this.rpm?p.rise*inertia:p.fall*sqrt(inertia)
        if(this.time-p.start<.11)tau0=.038
        this.rpm=clip(this.rpm+(target-this.rpm)*(1-exp(-dt/tau0)),0,p.limit*1.007)
        this.burn+=((this.cut>0?.085:this.shiftTimer>0?.43:1)-this.burn)*(1-exp(-dt*84))
        this.grain=jitter
      }else if(this.stage==='stopping'){
        this.stopped+=dt;this.burn*=exp(-dt*13);this.load*=exp(-dt*9)
        this.rpm*=exp(-dt*5.2)
        if(this.stopped>.76){this.stage='off';this.rpm=0;this.burn=0;this.load=0}
      }
      let factor=1-exp(-dt*13)
      this.pan+=(this.targetPan-this.pan)*factor;this.rear+=(this.targetRear-this.rear)*factor
      this.alt+=(this.altTarget-this.alt)*factor
    }
    sample(){
      const p=this.p,dt=this.dt
      if(this.stage==='off'){this.left=0;this.right=0;return}
      if((this.seq++&31)===0)this.move(32*dt)
      const noise=this.noise(),second=this.noise()
      let start=this.stage==='starting'
      const airSpeed=clip(this.rpm/p.limit),load=this.load
      this.drift+=.003*(noise-this.drift)
      this.shake+=.017*(second-this.shake)
      const variation=1+this.grain*(this.rr*.37+this.drift*5+sin(this.time*12.41)*.14)
      const delta=(this.rpm/60)*dt*variation
      this.crank+=tau*delta
      if(this.crank>tau*2)this.crank-=tau*2
      this.phase+=delta*this.step
      if(this.phase>=this.next){
        this.phase-=this.next
        const n=this.count++%p.cyl
        this.rr=this.noise()
        this.next=1+this.grain*.19*noise
        let fire=p.events[n]*(1+this.rr*(.23-.11*airSpeed))
        if(p.strokes===2&&airSpeed<.31&&noise<-.70)fire*=.27
        const split=p.cyl===8?((0b01011010>>n)&1):(n&1)
        this.fireGain=.76+fire*.28
        const amp=fire*sqrt(48/(26+this.rpm*this.step/60))*(.75+load*.87+airSpeed*.38)*this.burn
        const bias=p.cyl===8?.68:p.cyl===2?.24:.10
        this.main+=amp*(split?1-bias:1+bias)
        this.attack+=amp*(split?1-bias:1+bias)
        this.lump+=amp*(split?1+bias:1-bias)
        this.valve+=(start?.27:.65+.32*load)*fire
        this.jet=amp
        if(start)this.hit=max(this.hit,.21)
      }
      if(this.phase>.56&&this.tick===0){
        this.valve+=this.burn*.4;this.tick=1
      }
      if(this.phase<.4)this.tick=0
      const raw=this.main-this.attack
      this.main*=this.mainD;this.attack*=this.attD;this.lump*=this.mainD;this.valve*=this.mechD;this.jet*=this.hissD
      const alt=this.alt
      const crack=second*this.puff
      this.puff*=this.puffD
      const impulse=raw+.5*this.branch.next(this.lump)+.48*crack
      const pressure=impulse+this.tail.next(impulse)*.73
      const grit=p.rasp*(.36+load*.59+.14*airSpeed)
      const blast=(this.jet*.61+.45*abs(impulse))*noise*grit
      const boom=this.bass.next(pressure+.35*blast)
      const pulse=this.pot.next(pressure+.58*blast)
      const neck=this.throat.next(impulse+.74*blast)
      const breath=second*(.075+.26*load+.23*airSpeed)*this.burn
      const intake=this.mouth.next(this.intake.next(impulse)+blast*.71+breath)
      const chatter=this.top.next(this.valve*second+.12*breath+crack*.7)
      const steel=this.block.next((this.valve*noise+impulse*.33+breath)*p.metal)
      const turn=this.crank
      const drone=sin(turn*this.step+.41)*.09+(p.cyl===8?.117:.033)*sin(turn*2)+.022*sin(turn)
      let out=boom*p.body*1.24+pulse*.84+neck*(.48+grit*.61)+.11*blast+impulse*.098
      out+=drone*this.burn*(.37+load*.64)*this.fireGain
      out*=p.trim*.76
      if(this.index===0||this.index===5)out*=1-.15*alt
      out=sat(out*(1.08+.64*load))
      this.ex+=this.lp*(out-this.ex)
      this.a+=this.hp*(this.ex-this.a)
      const exhaust=this.ex-this.a
      const fan=sin(turn*6+this.drift*4)*(.026+.014*load)+sin(turn*12)*.011
      const mechanism=chatter*p.metal*.58+steel*.39+intake*p.air*(.43+.46*load)
       +this.burn*(p.fan*fan*(.52+airSpeed)+this.shake*(.084+.11*load))+.042*breath
      this.b+=this.hp*(mechanism-this.b)
      this.me+=this.roll*(mechanism-this.b-this.me)
      const motor=this.me
      // Starter pinion, relay, transmission engagement and coast-down.
      this.hit*=this.clackD
      let solenoid=this.knock.next(this.hit*second+crack)*3.3+.20*this.hit*noise
      if(start){
        const whirr=clip(this.rpm/145)*clip((p.start-this.time)/.033)
        this.grind+=tau*(255+this.rpm*1.19+this.drift*137)*dt
        solenoid+=whirr*(.034*sin(this.grind)+.017*sin(2*this.grind)+.043*sin(this.crank*16)+this.starter.next(noise)*.30)*(.79+.23*cos(this.crank*this.step))
      }
      const tailWeight=.95+this.rear*.23
      const headWeight=1-this.rear*(p.back?-.09:.20)
      const spread=this.pan*.17,front=p.back?-1:1
      const core=exhaust*tailWeight,cam=(motor+solenoid)*headWeight
      this.density+=(core*core+cam*cam-this.density)*this.avg
      const gain=1.095*p.trim/sqrt(1+max(0,this.density-.033)*3.95)*(this.stage==='stopping'?clip(1-this.stopped/.65)**1.4:1)
      this.left=gain*(core*(1-spread)+cam*(1+front*spread))
      this.right=gain*(core*(1+spread)+cam*(1-front*spread))
    }
  }
  class Rig {
    constructor(rate=48000,index=0){
      this.rate=rate;this.motor=new Engine(index,rate);this.old=null;this.fader=0
      this.level=.55;this.volume=.55;this.room=.43;this.verb=.43;this.smooth=1-exp(-1/(.014*rate))
      this.taps=[new Tube(rate,19.1,.38,.29),new Tube(rate,26.2,.32,.31),new Tube(rate,43.7,.26,.42),new Tube(rate,53.3,.23,.38)]
      this.dcL=0;this.dcR=0;this.reject=1-exp(-tau*13/rate)
      this.tail=0;this.view=8;this.intent=false
    }
    send(c){
      if(c.vehicle!==undefined&&c.vehicle!==this.motor.index&&profiles[c.vehicle]){
        this.old=this.motor;this.fader=1
        this.motor=new Engine(c.vehicle,this.rate)
        this.motor.aim(this.view)
        if(this.intent)this.motor.start()
      }
      const m=this.motor
      if(c.trim!==undefined)m.altTarget=c.trim?1:0
      if(c.view!==undefined){this.view=c.view;m.aim(this.view)}
      if(c.volume!==undefined)this.volume=clip(c.volume)
      if(c.room!==undefined)this.room=clip(c.room)
      if(c.ignition===false){this.intent=false;m.stop()}
      if(c.ignition===true){this.intent=true;m.start(!!c.warm)}
      if(c.demo===true){this.intent=true;m.runDemo()}
      if(c.demo===false){m.throttle(0);m.shift(0)}
      if(c.gear!==undefined){m.demo=-1;m.shift(c.gear)}
      if(c.rpm!==undefined)m.setRPM(c.rpm,c.load)
      else if(c.throttle!==undefined)m.throttle(c.throttle)
    }
    state(){
      const m=this.motor
      return {vehicle:m.index,stage:m.stage,rpm:round(m.rpm),load:m.load,gear:m.gear,limiter:m.limiting,demo:m.demo>=0}
    }
    render(L,R){
      const m=this.motor,t=this.taps
      if(m.stage==='off'&&!this.old&&this.tail<=0){L.fill(0);R.fill(0);return}
      for(let i=0;i<L.length;i++){
        m.sample()
        let l=m.left,r=m.right
        if(this.old){
          this.old.sample();l=l*(1-this.fader)+this.old.left*this.fader;r=r*(1-this.fader)+this.old.right*this.fader
          this.fader-=1/(.052*this.rate);if(this.fader<=0)this.old=null
        }
        if(m.stage!=='off'||this.old)this.tail=this.rate*.78
        else if(this.tail>0)this.tail--
        this.level+=this.smooth*(this.volume-this.level)
        this.verb+=this.smooth*(this.room-this.verb)
        const e1=t[0].next(l),e2=t[1].next(r),e3=t[2].next(l*.56+e2*.62),e4=t[3].next(r*.6+e1*.58)
        const a=l+this.verb*(.43*e1+.37*e3+.19*e4)
        const b=r+this.verb*(.41*e2+.34*e4+.19*e3)
        // Keep gain changes smooth and leave peak headroom even on hot shifts.
        const A=Math.tanh(a*1.26),B=Math.tanh(b*1.26)
        this.dcL+=(A-this.dcL)*this.reject;this.dcR+=(B-this.dcR)*this.reject
        L[i]=this.level*clip(.893*(A-this.dcL),-.97,.97)
        R[i]=this.level*clip(.893*(B-this.dcR),-.97,.97)
      }
    }
  }
  return {Rig,Engine,profiles}
}
const core=makeDSP()
function processorSource(){
  return 'const API=('+makeDSP.toString()+')();\n'+`
  class MototekaProcessor extends AudioWorkletProcessor {
    constructor(opts){
      super()
      this.rig=new API.Rig(sampleRate,opts.processorOptions.vehicle)
      this.counter=0
      this.port.onmessage=e=>{if(e.data===null)this.done=true;else this.rig.send(e.data)}
    }
    process(inputs,outputs){
      if(this.done)return false
      const ch=outputs[0]
      if(ch.length<2)return true
      this.rig.render(ch[0],ch[1])
      if((this.counter-=ch[0].length)<=0){
        this.port.postMessage(this.rig.state());this.counter=sampleRate/30
      }
      return true
    }
  }
  registerProcessor('mototeka-sound-v1',MototekaProcessor)
  `
}
// Each shared context can register the processor name only once, even across runs.
const modules = new WeakMap()
async function register(ctx){
  const url=URL.createObjectURL(new Blob([processorSource()],{type:'text/javascript'}))
  try { await ctx.audioWorklet.addModule(url) }
  finally { URL.revokeObjectURL(url) }
}
// The browser bridge also works from a single local HTML file. Call from a user gesture.
async function connect({context=null,destination=null,vehicle=0,onState=()=>{}}={}){
  const Ctx=globalThis.AudioContext||globalThis.webkitAudioContext
  const ctx=context||new Ctx({latencyHint:'interactive'})
  let node,send,kind='worklet',disposed=false
  try{
    if(!context&&ctx.state!=='running')await ctx.resume()
    if(ctx.audioWorklet&&globalThis.AudioWorkletNode){
      try{
        if(!modules.has(ctx))modules.set(ctx,register(ctx))
        await modules.get(ctx)
        node=new AudioWorkletNode(ctx,'mototeka-sound-v1',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{vehicle}})
        node.port.onmessage=e=>{if(!disposed)onState(e.data)}
        send=c=>node.port.postMessage(c)
      }catch(error){
        if(!ctx.createScriptProcessor)throw error
      }
    }
    if(!node){
      kind='buffer'
      const rig=new core.Rig(ctx.sampleRate,vehicle)
      node=ctx.createScriptProcessor(2048,0,2)
      node.onaudioprocess=ev=>{
        if(disposed)return
        rig.render(ev.outputBuffer.getChannelData(0),ev.outputBuffer.getChannelData(1));onState(rig.state())
      }
      send=c=>rig.send(c)
    }
    node.connect(destination||ctx.destination)
    return {context:ctx,kind,send(c){if(!disposed)send(c)},async dispose(){
      if(disposed)return
      disposed=true;node.disconnect()
      if(node.port){node.port.postMessage(null);node.port.close()}
      else node.onaudioprocess=null
      if(!context&&ctx.state!=='closed')await ctx.close()
    }}
  }catch(err){if(!context&&ctx.state!=='closed')await ctx.close().catch(()=>{});throw err}
}
return {...core,connect,processorSource}
})()
export default MototekaAudio
