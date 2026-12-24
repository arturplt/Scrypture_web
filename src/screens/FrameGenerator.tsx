import { useState } from 'react';
import { useT } from '../i18n/useT';
import type { Key } from '../i18n';
import { designs, generatedUrl, readRecipe, recipeName } from '../ui/frameGenerator';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { buildFrame, splitFrame } from '../ui/themes';
import './frameGenerator.css';

type Props = { value: string; edges: string; center: string; apply: (id: string) => void };
const colors = ['rail', 'trim', 'jewel'] as const;
const labels = ['fgRail', 'fgTrim', 'fgJewel'] as const;

export function FrameGenerator({ value, edges, center, apply }: Props) {
  const t = useT();
  const current = splitFrame(value);
  const active = readRecipe(current.name);
  const [draft, setDraft] = useState(() => active ?? designs[0]);
  const [open, setOpen] = useState(!!active);
  const name = recipeName(draft);
  const choice = (field: 'cut' | 'accent' | 'ornament', title: Key, options: Key[]) => (
    <label>{t(title)}
      <select value={draft[field]} onChange={e => setDraft({ ...draft, [field]: Number(e.target.value) })}>
        {options.map((key, i) => <option value={i} key={key}>{t(key)}</option>)}
      </select>
    </label>
  );
  return <details className="frame-generator" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t('fgGenerator')}</summary>
    {open && <>
      <div className="fg-preview">
        <PixelFrame theme={name} scale={1}>{t('frame')}</PixelFrame>
        <img width="48" height="48" alt={t('fgNormals')} title={t('fgNormals')} src={generatedUrl(name, edges, center, true)} />
        <PixelButton scale={1} onClick={() => apply(buildFrame({ name, hue: 0, scale: current.scale }))} disabled={current.name === name && !current.hue}>{t('fgApply')}</PixelButton>
      </div>
      <div className="fg-grid">
        {designs.map((d, i) => <button type="button" key={i} onClick={() => setDraft(d)} aria-label={t('presets') + ' ' + (i+1)}>
          <PixelFrame as="span" theme={recipeName(d)} scale={1} />
        </button>)}
        {colors.map((field, i) => <label key={field}>{t(labels[i])}
          <input type="color" value={draft[field]} onChange={e => setDraft({ ...draft, [field]: e.target.value })} />
        </label>)}
        {choice('cut', 'fgCut', ['fgSquare', 'fgBevel', 'fgOctagon'])}
        {choice('accent', 'fgAccent', ['fgPlain', 'fgBands', 'fgStuds'])}
        {choice('ornament', 'fgOrnament', ['fgPlain', 'fgGem', 'fgVine', 'fgPlate'])}
        <label>{t('fgLight')}
          <select value={draft.light} onChange={e => setDraft({ ...draft, light: Number(e.target.value) })}>
            {Array.from('↑↗→↘↓↙←↖').map((arrow, i) => <option value={i} key={i}>{arrow}</option>)}
          </select>
        </label>
        <label className="fg-relief">{t('fgRelief')} · {draft.relief}
          <input type="range" min="0" max="5" value={draft.relief} onChange={e => setDraft({ ...draft, relief: Number(e.target.value) })} />
        </label>
      </div>
    </>}
  </details>;
}
