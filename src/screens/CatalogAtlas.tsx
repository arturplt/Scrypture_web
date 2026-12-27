import { useEffect, useRef, useState, type ReactNode } from 'react';
import { atlasZip, buildAtlas, type BuiltAtlas } from '../domain/catalogAtlas';
import type { Catalog, CatalogEntry } from '../domain/catalog';
import { useT } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { entryName, Thumb } from './Build';

export function CatalogDialog({ children, label, close }: { children: ReactNode; label: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={ref} className="ct-dialog" aria-label={label} onCancel={close}
    onClick={ev => { if (ev.target === ev.currentTarget) close(); }}>
    {children}
  </dialog>;
}

function Preview({ image, name }: { image: Blob; name: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(image);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [image]);
  return url ? <img src={url} alt={name} className="pixel ct-sheet" /> : null;
}

export function CatalogAtlas({ catalog, entries, remove, clear, close }: {
  catalog: Catalog; entries: CatalogEntry[]; remove: (id: string) => void; clear: () => void; close: () => void;
}) {
  const t = useT();
  const [result, setResult] = useState<BuiltAtlas | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const build = async () => {
    setBusy(true);
    setError(false);
    try {
      const atlas = await buildAtlas(catalog, entries);
      setResult(atlas);
      setName(atlas.manifest.pages[0].color);
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!result) return;
    setBusy(true);
    setError(false);
    try {
      const url = URL.createObjectURL(await atlasZip(result));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Scrypture-Atlas.zip';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  return <CatalogDialog label={t('ctAtlas')} close={close}>
    <section className="ct-maker">
      <div className="row between">
        <b>{t('ctAtlas')} · {entries.length}</b>
        <PixelButton scale={1} size="compact" variant="red" onClick={close}>{t('close')}</PixelButton>
      </div>
      <div className="small">{t('ctAtlasHint')}</div>
      <div className="row wrap bd-tools">
        <PixelButton scale={1} size="compact" disabled={!entries.length || busy || !!result} onClick={build}>{t('ctPack')}</PixelButton>
        <PixelButton scale={1} size="compact" disabled={!result || busy} onClick={save}>{t('ctZip')}</PixelButton>
        <PixelButton scale={1} size="compact" disabled={busy || !entries.length} variant="red" onClick={() => { clear(); close(); }}>{t('ctClearAtlas')}</PixelButton>
      </div>
      {busy && <div role="status">…</div>}
      {error && <div role="alert" className="bd-note">{t('ctAtlasError')}</div>}
      {result && <>
        <select className="input" value={name} onChange={e => setName(e.target.value)} aria-label={t('ctAtlas')}>
          {result.manifest.pages.flatMap(p => [p.color, p.normal].map(n => n && <option key={n} value={n}>{n} · {p.width} × {p.height}</option>))}
        </select>
        <Preview name={name} image={result.images.get(name)!} />
      </>}
      <div className="ct-tray">
        {entries.map(e => <button key={e.id} type="button" className="bd-entry" disabled={busy}
          aria-label={t('ctDrop') + ' ' + entryName(e, t)} title={entryName(e, t)}
          onClick={() => { setResult(null); setError(false); remove(e.id); }}>
          <Thumb limit={40} e={e} url={catalog.pages[e.shelf][e.page]} />
          <span>{entryName(e, t)}</span> ×
        </button>)}
      </div>
    </section>
  </CatalogDialog>;
}
