/** Pairing two devices on one network by two codes, then swapping saves over the link. */
import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';
import { useEffect, useRef, useState } from 'react';
import { store } from '../../data/hooks';
import { joinLink, startLink, type Link } from '../../data/p2p';
import { MAX_PACKED, packBytes, thisDevice, unpackBytes, type Received } from '../../data/transfer';
import { exchange, type Channel, type PeerResult } from '../../data/transferProtocol';
import { useT } from '../../i18n/useT';
import { PixelButton } from '../PixelButton';
import { MergePreview } from './MergePreview';
import { errorKey } from './TransferPanel';

/** Plain black on white, whole pixels per module, four modules of quiet zone: made to be read, not to match the theme. */
function Code({ text }: { text: string }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  let qr: ReturnType<typeof qrcode> | null = null;
  try { qr = qrcode(0, 'L'); qr.addData(text); qr.make(); } catch { qr = null; }
  useEffect(() => {
    const c = canvas.current;
    if (!c || !qr) return;
    const n = qr.getModuleCount(), px = Math.max(2, Math.floor(360 / (n + 8)));
    c.width = c.height = (n + 8) * px;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * px, (y + 4) * px, px, px);
  }, [text]);
  return (
    <>
      {qr ? <canvas ref={canvas} style={{ maxWidth: '100%', imageRendering: 'pixelated', alignSelf: 'center' }} /> : <p className="small">{t('xferTooBig')}</p>}
      <textarea className="small" readOnly rows={2} value={text} data-testid="xfer-code" onFocus={e => e.target.select()} />
      <div className="row"><PixelButton scale={1} onClick={() => { void navigator.clipboard?.writeText(text).then(() => setCopied(true)); }}>{t('xferCopy')}</PixelButton>{copied && <span className="small">{t('xferCopied')}</span>}</div>
    </>
  );
}

/** Rear camera, a few reads a second; the camera is let go as soon as this is gone. */
function Scanner({ onCode, onFail }: { onCode(text: string): void; onFail(): void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | null = null, timer: ReturnType<typeof setInterval> | undefined, over = false;
    const canvas = document.createElement('canvas');
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
        if (over) { stream.getTracks().forEach(x => x.stop()); return; }
        const v = video.current!;
        v.srcObject = stream; await v.play();
        timer = setInterval(() => {
          if (!v.videoWidth) return;
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          const g = canvas.getContext('2d', { willReadFrequently: true })!;
          g.drawImage(v, 0, 0);
          const found = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (found?.data.startsWith('SCRY')) { clearInterval(timer); onCode(found.data); }
        }, 250);
      } catch { if (!over) onFail(); }
    })();
    return () => { over = true; clearInterval(timer); stream?.getTracks().forEach(x => x.stop()); };
  }, []);
  return <video ref={video} muted playsInline style={{ width: '100%', maxWidth: 360, alignSelf: 'center' }} />;
}

function Entry({ onCode }: { onCode(text: string): void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [camera, setCamera] = useState<'off' | 'on' | 'none'>('off');
  return (
    <>
      {camera === 'on' ? <Scanner onCode={c => { setCamera('off'); onCode(c); }} onFail={() => setCamera('none')} />
        : <div className="row"><PixelButton scale={1} onClick={() => setCamera('on')}>{t('xferScan')}</PixelButton></div>}
      {camera === 'none' && <p className="small">{t('xferNoCamera')}</p>}
      <label className="small">{t('xferPaste')}<textarea className="small" rows={2} value={text} data-testid="xfer-paste" onChange={e => setText(e.target.value)} style={{ width: '100%' }} /></label>
      <div className="row"><PixelButton scale={1} disabled={!text.trim()} onClick={() => onCode(text)}>{t('xferUse')}</PixelButton></div>
    </>
  );
}

type Step = 'choose' | 'offer' | 'read' | 'reply' | 'working' | 'swap' | 'failed';

export function ConnectPanel({ onClose }: { onClose(): void }) {
  const t = useT();
  const [step, setStep] = useState<Step>('choose');
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [progress, setProgress] = useState({ sent: 0, got: 0 });
  const [incoming, setIncoming] = useState<Received | null>(null);
  const [decided, setDecided] = useState(false);
  const [peer, setPeer] = useState<PeerResult | 'lost' | null>(null);
  const link = useRef<(Link & { accept?: (reply: string) => Promise<void> }) | null>(null);
  const swap = useRef<ReturnType<typeof exchange> | null>(null);
  const gone = useRef(false);
  const done = useRef({ got: false, peer: false });

  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; swap.current?.cancel(); link.current?.close(); };
  }, []);

  const failed = () => { if (!gone.current) { setStep('failed'); setNote(t('xferLinkFail')); } };

  /** The save is packed before connecting, so that this end listens the moment the link opens. */
  async function begin(make: () => Promise<Link & { accept?: (reply: string) => Promise<void> }>, then: Step) {
    setNote(''); setStep('working');
    try {
      store.actions.sealWorlds();
      const mine = await packBytes(store.getState(), thisDevice());
      const l = await make();
      if (gone.current) { l.close(); return; }
      link.current = l; setCode(l.code); setStep(then);
      l.open.then(ch => {
        if (gone.current) return;
        setStep('swap'); setNote('');
        swap.current = exchange(ch as unknown as Channel, mine, {
          progress: (sent, got) => setProgress({ sent, got }),
          received: bytes => { done.current.got = true; unpackBytes(bytes).then(setIncoming, e => { setNote(t(errorKey(e))); setDecided(true); swap.current?.answer('rejected'); }); },
          peer: r => { done.current.peer = true; setPeer(r); },
          // once their save is here it can still be kept, even if the link drops
          fail: () => { if (!done.current.got) failed(); else if (!done.current.peer) setPeer('lost'); },
        }, MAX_PACKED);
      }, failed);
    } catch (e) {
      if ((e as Error).message === 'wrong-code') { setNote(t('xferWrongCode')); setStep('read'); } else failed();
    }
  }
  const reply = (text: string) => link.current!.accept!(text).then(() => setNote(t('xferWorking')), () => setNote(t('xferWrongCode')));

  return (
    <>
      <p className="small">{t('xferLanNote')}</p>
      {step === 'choose' && (
        <div className="row">
          <PixelButton scale={1} onClick={() => void begin(startLink, 'offer')}>{t('xferStart')}</PixelButton>
          <PixelButton scale={1} onClick={() => setStep('read')}>{t('xferJoin')}</PixelButton>
        </div>
      )}
      {step === 'offer' && <><p className="small">{t('xferShowOffer')}</p><Code text={code} /><Entry onCode={c => void reply(c)} /></>}
      {step === 'read' && <Entry onCode={c => void begin(() => joinLink(c), 'reply')} />}
      {step === 'reply' && <><p className="small">{t('xferShowReply')}</p><Code text={code} /></>}
      {step === 'working' && <p className="small" role="status">{t('xferWorking')}</p>}
      {step === 'swap' && (
        <>
          {!incoming && !decided && <p className="small" role="status">{t('xferProgress', { sent: Math.round(progress.sent * 100), got: Math.round(progress.got * 100) })}</p>}
          {incoming && !decided && <MergePreview incoming={incoming} onDone={ok => { setDecided(true); setNote(ok ? t('xferDone') : ''); swap.current?.answer(ok ? 'committed' : 'rejected'); }} />}
          {(incoming || decided) && <p className="small" role="status">{t(peer === 'committed' ? 'xferPeerSaved' : peer === 'rejected' ? 'xferPeerNot' : peer === 'lost' ? 'xferPeerLost' : 'xferPeerWait')}</p>}
        </>
      )}
      {note && <p className="small" role="status">{note}</p>}
      <div className="row"><PixelButton scale={1} onClick={onClose}>{t('cancel')}</PixelButton></div>
    </>
  );
}
