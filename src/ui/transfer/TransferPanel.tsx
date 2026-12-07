/** Moving a save between devices: a file to send, a file to receive, or a direct link. Receiving always combines, after a preview. */
import { lazy, Suspense, useRef, useState } from 'react';
import { store } from '../../data/hooks';
import { BadTransfer, packText, thisDevice, unpackText, type Received } from '../../data/transfer';
import { useT } from '../../i18n/useT';
import { PixelButton } from '../PixelButton';
import { MergePreview } from './MergePreview';

const ConnectPanel = lazy(() => import('./ConnectPanel').then(m => ({ default: m.ConnectPanel })));

export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const errorKey = (e: unknown) => ({ bad: 'xferErrBad', corrupt: 'xferErrCorrupt', big: 'xferErrBig', newer: 'xferErrNewer', unsupported: 'xferErrUnsupported' } as const)[e instanceof BadTransfer ? e.why : 'bad'];

export function TransferPanel() {
  const t = useT();
  const [mode, setMode] = useState<'send' | 'connect' | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [incoming, setIncoming] = useState<Received | null>(null);
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const close = () => { setMode(null); setFile(null); setIncoming(null); setNote(''); };
  const canShare = (f: File) => !!navigator.canShare?.({ files: [f] });

  // prepared first and shared with a second tap: compressing a large save can outlast the tap that sharing needs
  async function prepare() {
    try {
      store.actions.sealWorlds();
      const text = await packText(store.getState(), thisDevice());
      setFile(new File([text], `scrypture-save-${new Date().toISOString().slice(0, 10)}.txt`, { type: 'text/plain' }));
      setNote('');
    } catch (e) { setNote(t(errorKey(e))); }
  }
  async function share(f: File) {
    try { await navigator.share({ files: [f] }); }
    catch (e) { if ((e as Error).name !== 'AbortError') { download(f.name, await f.text(), 'text/plain'); setNote(t('xferAttach')); } }   // closing the share sheet is no error
  }
  async function pick(f?: File) {
    if (input.current) input.current.value = '';
    if (!f) return;
    close();
    try {
      if (f.size > 20 * 1024 * 1024) throw new BadTransfer('big');
      const text = await f.text();
      setIncoming(await unpackText(text.startsWith('﻿') ? text.slice(1) : text));
    } catch (e) { setNote(t(errorKey(e))); }
  }

  return (
    <>
      <h3 className="small">{t('xferDevices')}</h3>
      <div className="row">
        <PixelButton scale={1} onClick={() => { close(); setMode('send'); }}>{t('xferSend')}</PixelButton>
        <PixelButton scale={1} onClick={() => input.current?.click()}>{t('xferReceive')}</PixelButton>
        <PixelButton scale={1} onClick={() => { close(); setMode('connect'); }}>{t('xferConnect')}</PixelButton>
        <input ref={input} type="file" hidden accept=".txt,.json,text/plain,application/json" data-testid="xfer-file" onChange={e => void pick(e.target.files?.[0])} />
      </div>
      {mode === 'send' && (
        <>
          <p className="small">{t('xferSendNote')}</p>
          {!file ? <div className="row"><PixelButton scale={1} onClick={() => void prepare()}>{t('xferPrepare')}</PixelButton></div> : (
            <>
              <p className="small" role="status">{t('xferReady', { size: Math.ceil(file.size / 1024) })}</p>
              <div className="row">
                {canShare(file) && <PixelButton scale={1} onClick={() => void share(file)}>{t('xferShare')}</PixelButton>}
                <PixelButton scale={1} onClick={() => { void file.text().then(x => download(file.name, x, 'text/plain')); setNote(t('xferAttach')); }}>{t('xferDownload')}</PixelButton>
              </div>
            </>
          )}
        </>
      )}
      {mode === 'connect' && <Suspense fallback={null}><ConnectPanel onClose={close} /></Suspense>}
      {incoming && <MergePreview incoming={incoming} onDone={ok => { setIncoming(null); setNote(ok ? t('xferDone') : ''); }} />}
      {note && <p className="small" role="status">{note}</p>}
    </>
  );
}
