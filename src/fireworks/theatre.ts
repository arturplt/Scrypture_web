// The app may already own document fullscreen. Only unwind our own layer.
type Display = HTMLElement & {webkitRequestFullscreen?:()=>Promise<void>|void}
type WebKitDoc = Document & {webkitFullscreenElement?:Element;webkitExitFullscreen?:()=>void}
type Rotation = ScreenOrientation & {lock?:(orientation:'landscape')=>Promise<void>}

export function present(view:Display, stop:()=>void){
  const doc=document as WebKitDoc
  const current=()=>doc.fullscreenElement??doc.webkitFullscreenElement
  const previous=current()
  const rotation=screen.orientation as Rotation|undefined
  const focus=document.activeElement as HTMLElement|null
  let live=true,locked=false,entered=!!previous
  const wasHidden=document.body.style.overflow
  document.body.style.overflow='hidden'
  view.hidden=false
  view.querySelector('button')?.focus({preventScroll:true})
  function change(){
    if(current()===view)entered=true
    if(live&&entered&&!current())stop()
  }
  function escape(e:KeyboardEvent){
    if(e.key==='Escape'){e.preventDefault();stop()}
    if(e.key==='Tab'){e.preventDefault();view.querySelector('button')?.focus()}
  }
  function exit(){
    if(current()!==view)return
    if(doc.exitFullscreen)void doc.exitFullscreen().catch(()=>{})
    else doc.webkitExitFullscreen?.()
  }
  doc.addEventListener('fullscreenchange',change)
  doc.addEventListener('webkitfullscreenchange',change)
  doc.addEventListener('keydown',escape,true)
  async function enter(){
    try{
      if(!previous){
        if(view.requestFullscreen)await view.requestFullscreen({navigationUI:'hide'})
        else await view.webkitRequestFullscreen?.()
      }
      if(!live){exit();return}
      if(rotation?.lock){
        await rotation.lock('landscape')
        if(!live)rotation.unlock()
        else locked=true
      }
    }catch{ /* A fixed view with CSS rotation also works inside constrained previews. */ }
  }
  void enter()
  return ()=>{
    live=false
    doc.removeEventListener('fullscreenchange',change)
    doc.removeEventListener('webkitfullscreenchange',change)
    doc.removeEventListener('keydown',escape,true)
    if(locked)rotation?.unlock()
    exit()
    view.hidden=true
    document.body.style.overflow=wasHidden
    focus?.focus({preventScroll:true})
  }
}
