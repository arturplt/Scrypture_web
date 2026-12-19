"""Offline mono synth. Run with Python 3 and NumPy from any directory."""
import json, wave
from pathlib import Path
import numpy as np

here = Path(__file__).resolve().parent
assets = here.parents[2] / 'public/assets/Fireworks'
out = assets / 'audio'
out.mkdir(exist_ok=True)
clips = json.loads((assets/'atlas/manifest.json').read_text())['animations']
rate = 32000
tau = 2*np.pi

def write(path, samples):
    with wave.open(str(path),'wb') as w:
        w.setparams((1,2,rate,0,'NONE','PCM'))
        w.writeframes(samples.astype('<i2').tobytes())

def synth(name, ms, seed):
    rng = np.random.default_rng(seed)
    n = ms*rate//1000
    t = np.arange(n)/rate
    mix = np.zeros(n)
    def noise(length, low, high):
        freq = np.fft.rfftfreq(length,1/rate)
        shape = 1/np.sqrt((1+(low/np.maximum(freq,1))**6)*(1+(freq/high)**6))
        a = np.fft.irfft(np.fft.rfft(rng.normal(size=length))*shape,n=length)
        return a/a.std()
    def hit(at, amp, decay, pitch):
        start = round(at*rate)
        length = min(n-start,round(6*decay*rate))
        u = t[:length]
        env = np.exp(-u/decay)*np.minimum(1,u/(decay*.02))
        phase = tau*pitch*(u+.015*(1-np.exp(-u/.009)))
        body = .48*np.sin(phase)+.58*noise(length,pitch*.6,pitch*3)
        snap = noise(length,350,4700)*np.exp(-u/(decay*.18))
        mix[start:start+length] += amp*env*(body+.65*snap)
    def sparks(count, start, stop, strength):
        for at in rng.uniform(start,stop,count):
            hit(at,strength*rng.uniform(.18,1),rng.uniform(.002,.013),rng.uniform(470,1700))
    def whistle(start, duration, f1, f2, gain):
        u = np.clip((t-start)/duration,0,1)
        freq = f1+(f2-f1)*u+17*np.sin(tau*11*t)+9*noise(n,6,40)
        phase = tau*np.cumsum(freq)/rate
        mix[:] += gain*np.sin(np.pi*u)**.75*(np.sin(phase)+.13*np.sin(2*phase))
    detune = rng.uniform(.92,1.08)
    if name=='lift':
        hit(0,.54,.059,112*detune)
        mix += .075*noise(n,550,4500)*np.sin(np.pi*t/.8)**.65
        whistle(.04,.75,485*detune,1380*detune,.095)
        sparks(22,.03,.65,.085)
    else:
        pitch, decay = dict(willow=(68,.19),chrysanthemum=(95,.116),palm=(78,.145),
                            peony=(118,.099),ring=(137,.085),crossette=(101,.096))[name]
        hit(0,1,decay,pitch*detune)
        if name=='willow':
            mix += .09*noise(n,700,3600)*np.sin(np.pi*t/2.2)**.8
            sparks(330,.18,2.1,.22)
        if name=='chrysanthemum':
            sparks(190,.055,1.17,.36)
            for at in [.061,.097,.14]:
                hit(at,.37,.038,180*detune)
        if name=='palm':
            for j in range(7):
                hit(.072+j*.066,.31,.04,rng.uniform(115,210))
                whistle(.085+j*.065,.72,990-j*62,335-j*22,.026)
            sparks(52,.32,1.54,.15)
        if name=='peony':
            hit(.027,.46,.065,84*detune)
        if name=='ring':
            for mult in [1,1.5,2.01]:
                mix += .052*np.sin(tau*746*detune*mult*t)*np.exp(-3.7*t)*np.minimum(1,t/.062)
            sparks(35,.12,1.14,.12)
        if name=='crossette':
            for j in range(9):
                hit(.65+j*.023,.63,.035,rng.uniform(148,310))
            sparks(90,.65,1.38,.28)
    # Short, progressively darker reflections from the opposite shore.
    dry = mix.copy()
    for delay, gain, width in [(.119,.17,6),(.208,.106,11),(.342,.075,18),(.493,.041,25)]:
        d = round((delay+rng.uniform(-.007,.007))*rate)
        mix[d:] += gain*np.convolve(dry[:-d],np.ones(width)/width,'same')
    mix -= mix.mean()
    mix *= np.minimum(1,t/.00065)*np.minimum(1,t[::-1]/.046)
    y = np.tanh(mix*1.12)
    return np.rint(y*(.47 if name=='lift' else .77)*32767/max(abs(y)))

bank = []
index = dict(file='fireworks.wav',sampleRate=rate,channels=1,clips={})
offset = 0
for i,clip in enumerate(clips):
    name,ms = clip['type'],clip['durationMs']
    index['clips'][name] = []
    for v in range(3):
        a = synth(name,ms,7584+i*3+v)
        write(here/f'{name}_{v+1}.wav',a)
        index['clips'][name].append(dict(offsetMs=offset,durationMs=ms))
        bank.extend([a,np.zeros(rate//50)])
        offset += ms+20
write(out/'fireworks.wav',np.concatenate(bank))
(out/'manifest.json').write_text(json.dumps(index,indent=2)+'\n')
