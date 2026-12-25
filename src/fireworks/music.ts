export const notes=['C4','C♯4','D4','D♯4','E4','F4','F♯4','G4','G♯4','A4','A♯4','B4','C5']
export const major=[0,2,4,5,7,9,11,12]
export const frequency=(note:number)=>440*2**((note-9)/12)

// A short mallet strike with a warm fundamental and two quieter overtones.
export function chime(c:AudioContext,out:AudioNode,note:number,at:number,level:number,track:(node:AudioScheduledSourceNode)=>void){
  for(const [ratio,strength,decay] of [[1,.28,1.35],[2,.105,.7],[3,.042,.32]]){
    const tone=c.createOscillator(),env=c.createGain()
    tone.frequency.value=frequency(note)*ratio
    env.gain.setValueAtTime(0,at).linearRampToValueAtTime(level*strength,at+.008)
      .exponentialRampToValueAtTime(.0001,at+decay)
    tone.connect(env).connect(out)
    tone.start(at);tone.stop(at+decay);track(tone)
  }
}
