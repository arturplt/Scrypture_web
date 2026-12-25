import {createPortal} from 'react-dom'
import {present} from './theatre'
import {notes,major} from './music'
import {defaults} from './particles'
import {useEffect,useRef,useState} from 'react'
import {colours,hex,loadArt,shapes,Sound,type Mix} from './engine'
import './studio.css'

import {timeline,initial,restored,showKey,shuffle,randomShow,reorder,move,scaleShow,type Stage} from './show'

export function Studio({volume=0.7,exit}:{volume?:number;exit?:()=>void}){
  const [panel,choose]=useState(0)
  const [art,setArt]=useState<Awaited<ReturnType<typeof loadArt>>>()
  const [draft,edit]=useState<Stage>([initial])
  const [selected,select]=useState(0),[slot,focus]=useState(-1),[group,link]=useState(false)
  const [backup,remember]=useState<Stage[]|null>(()=>{
    try{return localStorage.getItem(showKey+'.previous')?restored(showKey+'.previous'):null}catch{return null}
  })
  const mix=draft[selected]
  const set=(m:Mix)=>edit(draft.map((old,i)=>i===selected?m:old))
  function load(stage:Stage,index:number){
    edit(stage);select(0);focus(index);tab(false);link(false)
  }
  function aim(x:number,y:number){edit(move(draft,selected,x,y,group))}
  const [second,tab]=useState(false),[show,save]=useState(restored)
  const [muted,mute]=useState(false),[playing,run]=useState(false),[gap,tempo]=useState(1000)
  const [notice,report]=useState(''),[active,highlight]=useState(-1)
  const canvas=useRef<HTMLCanvasElement>(null),sound=useRef(new Sound()),token=useRef(0),raf=useRef(0)
  const theatre=useRef<HTMLDivElement>(null),big=useRef<HTMLCanvasElement>(null)
  const leave=useRef<(()=>void)|null>(null)
  const [music,toggleMusic]=useState(()=>{
    try{return localStorage.getItem(showKey+'.music')!=='off'}catch{return true}
  })
  function changeMusic(){
    toggleMusic(!music)
    try{localStorage.setItem(showKey+'.music',music?'off':'on')}catch{ /* session only */ }
  }
  function finishView(){leave.current?.();leave.current=null}
  const [ringing,light]=useState<number[]>([])
  const level=muted?0:volume
  useEffect(()=>{sound.current.volume(level)},[level])
  useEffect(()=>{
    let alive=true
    loadArt().then(a=>{if(alive)setArt(a)}).catch(()=>{if(alive)report('Artwork unavailable. Reload to retry.')})
    function hide(){if(document.hidden)stop()}
    document.addEventListener('visibilitychange',hide)
    return ()=>{alive=false;document.removeEventListener('visibilitychange',hide);cancelAnimationFrame(raf.current);token.current++;finishView();sound.current.close()}
  },[])
  function store(items:Stage[]){
    save(items)
    try{localStorage.setItem(showKey,JSON.stringify(items))}catch{report('Storage blocked. Show kept for this session.')}
  }
  function stop(){
    finishView();token.current++;cancelAnimationFrame(raf.current);sound.current.close();highlight(-1);light([]);run(false)
  }
  function background(){
    const g=(leave.current?big:canvas).current!.getContext('2d')!
    g.globalCompositeOperation='source-over'
    g.drawImage(art!.lake,0,0)
    g.globalCompositeOperation='lighter'
    return g
  }
  useEffect(()=>{
    if(!art||playing)return
    const g=background()
    for(const m of draft)art.paint(g,m,0,true)
  },[draft,selected,art,playing])
  async function launch(list:Stage[],sequence=false,interval=gap){
    if(!art||playing)return
    if(sequence){
      leave.current=present(theatre.current!,stop)
      background()
    }else if(canvas.current!.getBoundingClientRect().top<0) canvas.current!.scrollIntoView({block:"start"})
    const id=++token.current
    run(true);report('')
    let audio=level>0
    if(audio)try{await sound.current.unlock(level)}catch{
      if(token.current!==id)return
      audio=false;report('Audio unavailable. Playing silently.')
    }
    if(token.current!==id)return
    const start=performance.now()+100,baseTime=sound.current.now+.1
    const shots=timeline(list,interval).map(({m,at,voices})=>{
      if(audio)sound.current.play(m,at/1000,baseTime,voices,music)
      return {m,at,length:art.duration(m)}
    })
    const end=Math.max(...shots.map(s=>s.at+s.length))+300
    let last=-1,lastBeat=-1
    function draw(){
      const elapsed=performance.now()-start
      if(elapsed>=end){finishView();highlight(-1);light([]);run(false);return}
      const frame=Math.floor(elapsed/(1000/60))
      if(frame!==last&&frame>=0){
        last=frame
        const g=background()
        for(const s of shots)if(elapsed>=s.at&&elapsed<s.at+s.length)art!.paint(g,s.m,elapsed-s.at)
        const beat=Math.floor((elapsed-800)/interval)
        if(beat!==lastBeat){
          lastBeat=beat
          light((list[beat]??[]).map(m=>m.note??0))
          if(sequence)highlight(beat)
        }
      }
      raf.current=requestAnimationFrame(draw)
    }
    draw()
  }
  const shape=second?mix.b:mix.a,colour=second?mix.d:mix.c
  function slider(label:string,value:number,min:number,max:number,step:number,display:string,change:(v:number)=>void){
    return <label className="fw-range">{label}<input disabled={playing} type="range" min={min} max={max} step={step} value={value} onChange={e=>change(+e.target.value)}/><output>{display}</output></label>
  }
  function key(note:number){
    if(playing)return
    set({...mix,note})
    if(level)void sound.current.audition(note,level).catch(()=>report('Audio unavailable.'))
  }
  function pointer(e:React.PointerEvent<HTMLCanvasElement>){
    const r=e.currentTarget.getBoundingClientRect()
    if(!playing)aim((e.clientX-r.left)*384/r.width,(e.clientY-r.top)*216/r.height)
  }
  function generate(){
    const next=randomShow()
    if(!backup){
      remember(show)
      try{localStorage.setItem(showKey+'.previous',JSON.stringify(show))}catch{report('Backup limited to this session.')}
    }
    store(next);load(next[0],0);void launch(next,true)
  }
  function addMember(){
    const n=draft.length+1
    const root=draft[0].note??0
    const interval=[0,4,7,12][n-1]
    const chordNote=root+interval
    const members=[...draft,{...mix,note:chordNote>12?chordNote-12:chordNote,c:(mix.c+2)%8}]
    edit(members.map((m,i)=>({...m,x:(i+1)/(n+1),origin:undefined})))
    select(n-1);tab(false);link(false)
  }
  const dirty=slot>=0&&draft!==show[slot]
  function saveStage(){
    if(dirty)store(show.map((s,i)=>i===slot?draft:s))
    else {focus(show.length);store([...show,draft])}
  }
  const sounding=(n:number)=>playing?ringing.includes(n):mix.note===n
  return <div className="fw"><div className="fw-wrap">
    <header>{exit&&<button className="red" onClick={exit}>← Apps</button>}<h1>Pyro<span>rite</span></h1>
      <button disabled={playing} aria-pressed={music} onClick={changeMusic}>♪ Notes {music?'on':'off'}</button>
      <button disabled={!volume} onClick={()=>mute(!muted)}>{!volume?'Muted':muted?'Sound off':'Sound on'}</button>
    </header>
    <div className="fw-grid">
      <section className="fw-sky">
        <canvas ref={canvas} width={384} height={216} aria-label="Tap the sky to move your firework"
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pointer(e)}}
          onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))pointer(e)}}/>
      </section>
      <div className="fw-play">
        <div className="fw-row">
          <button disabled={playing} onClick={()=>set(shuffle())}>Shuffle</button>
          <button className={playing?'red':'green'} disabled={!art} onClick={()=>playing?stop():void launch([draft])}>{playing?'■ Stop':art?'▲ Launch':'Loading'}</button>
          <button disabled={playing||(!dirty&&show.length>=8)} onClick={saveStage}>{dirty?'Update':'+ Save'}</button>
        </div>
        {music&&<><div data-no-click className="fw-piano" aria-label="Play and assign a note">
          {major.map(n=><button key={n} disabled={playing} aria-pressed={sounding(n)} onClick={()=>key(n)}>{notes[n]}</button>)}
          {[1,3,6,8,10].map(n=><button key={n} className="sharp" disabled={playing} style={{left:major.indexOf(n-1)*12.5+12.5+'%'}}
            aria-pressed={sounding(n)} aria-label={notes[n]} title={notes[n]} onClick={()=>key(n)}>♯</button>)}
        </div>
        <div className="fw-line"><small>{playing?ringing.map(n=>notes[n]).join(' + ')||'…':'Tap sky to move · Keys play notes'}</small>
          <button disabled={!art||playing} onClick={()=>void launch(scaleShow(mix),false,540)}>♪ Play scale</button></div></>}
        {notice&&<p role="status">{notice}</p>}
      </div>
      <section className="fw-controls">
        <div className="fw-row">{['Design','Tune'].map((s,i)=><button key={s} aria-pressed={panel===i} onClick={()=>choose(i)}>{s}</button>)}</div>
        {panel===0?<div className="fw-design">
          <div className="fw-line"><h2>{shape===-1?'Choose a shape':shapes[shape]}</h2>
            <select aria-label="Burst layer" value={second?1:0} onChange={e=>tab(e.target.value==='1')}>
              <option value="0">First burst</option><option value="1">Second burst</option>
            </select></div>
          <div className="fw-shapes">{shapes.map((s,i)=><button disabled={playing} key={s} title={s} aria-label={s} aria-pressed={shape===i} onClick={()=>set({...mix,[second?'b':'a']:i})}><img alt="" src={art?.icons[i]}/></button>)}</div>
          <div className="fw-colours">{hex.map((h,i)=><button key={h} disabled={playing} title={colours[i]} aria-label={colours[i]} aria-pressed={colour===i} onClick={()=>set({...mix,[second?'d':'c']:i})} style={{background:h}}>{colour===i?'✓':''}</button>)}</div>
          <label><input type="checkbox" disabled={playing} checked={mix.b>=0} onChange={e=>{tab(e.target.checked);set({...mix,b:e.target.checked?(mix.a+1)%shapes.length:-1})}}/> Second burst {mix.b>=0?'· '+shapes[mix.b]:''}</label>
          {second&&mix.b>=0&&slider('Delay',mix.delay,0,1000,50,mix.delay+' ms',delay=>set({...mix,delay}))}
        </div>:<>
          <h2>Motion</h2>
          {slider('Stars',mix.count,24,192,8,String(mix.count),count=>set({...mix,count}))}
          {slider('Radius',mix.radius,20,85,1,mix.radius+' px',radius=>set({...mix,radius}))}
          {slider('Trails',mix.trail,0,100,1,mix.trail+'%',trail=>set({...mix,trail}))}
          {slider('Wind',mix.wind,-30,30,1,mix.wind+' px/s',wind=>set({...mix,wind}))}
          {slider('Gravity',mix.gravity,0,65,1,mix.gravity+' px/s²',gravity=>set({...mix,gravity}))}
          <h2>Sound effects</h2>
          {slider('Synth',mix.synth,0,1,.01,Math.round(mix.synth*100)+'%',synth=>set({...mix,synth}))}
          {slider('Pitch',mix.pitch,-12,12,1,mix.pitch+' st',pitch=>set({...mix,pitch}))}
          {slider('Echo',mix.echo,0,1,.01,Math.round(mix.echo*100)+'%',echo=>set({...mix,echo}))}
          <button disabled={playing} onClick={()=>set({...mix,...defaults,altitude:mix.altitude,pitch:0,synth:.38,echo:.35})}>Reset tuning</button>
        </>}
        {slot>=0&&<div className="fw-line"><h2>Stage {slot+1}</h2><button disabled={playing} onClick={()=>load([initial],-1)}>New</button></div>}
        <div className="fw-row fw-members">{draft.map((m,i)=><button key={i} disabled={playing} aria-label={'Firework '+(i+1)+(music?' '+notes[m.note??0]:'')} aria-pressed={selected===i} onClick={()=>{select(i);tab(false)}}><span style={{color:hex[m.c]}}>◆</span> {music?notes[m.note??0]:i+1}</button>)}
          {draft.length<4&&<button disabled={playing} onClick={addMember}>{draft.length===1?'+ Group':'+'}</button>}
          {draft.length>1&&<button className="red" disabled={playing} aria-label="Remove firework" onClick={()=>{edit(draft.filter((_,i)=>i!==selected));select(0);link(false)}}>−</button>}
        </div>
        {draft.length>1?<label><input type="checkbox" checked={group} onChange={e=>link(e.target.checked)}/> Move together</label>:null}
      </section>
      <section className="fw-show">
        <div className="fw-line"><h2>Show {show.length}/8</h2>
          <button disabled={!art||playing} onClick={generate}>Random show</button>
          <button className="green" disabled={!art||!show.length||playing} onClick={()=>void launch(show,true)}>▶ Play</button>
        </div>
        <div className="fw-slots">{Array.from({length:8},(_,i)=>{
          const stage=show[i]
          return <button key={i} disabled={playing||!stage} className={active===i?'lit':''} aria-pressed={slot===i}
            aria-label={'Stage '+(i+1)} onClick={()=>{load(stage,i);canvas.current?.scrollIntoView({block:'nearest'})}}>
            {stage?<>{music?notes[stage[0].note??0]:i+1}<span>{stage.map((m,j)=><i key={j} style={{background:hex[m.c]}}/>)}</span></>:i+1}
          </button>
        })}</div>
        {show.length>0&&<details><summary>Arrange &amp; tempo</summary>
          {slot>=0&&<div className="fw-line">
            <label>Move to <select disabled={playing} value={slot} onChange={e=>{const to=+e.target.value;store(reorder(show,slot,to));focus(to)}}>
              {show.map((_,i)=><option value={i} key={i}>{i+1}</option>)}</select></label>
            <button className="red" disabled={playing} onClick={()=>{store(show.filter((_,i)=>i!==slot));focus(-1)}}>Remove stage</button>
          </div>}
          {slider('Interval',gap,500,3000,100,(gap/1000).toFixed(1)+' s',tempo)}
        </details>}
        {backup&&<button disabled={playing} onClick={()=>{store(backup);load(backup[0]??[initial],backup.length?0:-1);remember(null);try{localStorage.removeItem(showKey+'.previous')}catch{}}}>Undo random show</button>}
      </section>
    </div>
    {createPortal(<div className="fw-theatre" ref={theatre} hidden role="dialog" aria-modal="true" aria-label="Firework show">
      <div className="fw-landscape">
        <canvas ref={big} width={384} height={216} aria-label="Fireworks over Coniston Water"/>
        <button onClick={stop} aria-label="Stop show">×</button>
      </div>
    </div>,document.body)}
  </div></div>
}
