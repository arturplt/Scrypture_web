import { CHANNELS, DEFAULT_MIX } from '../audio/levels';
import { previewSound } from '../audio/uiSound';
import { PixelSlider } from '../ui/PixelSlider';
import { useRef, useState } from 'react';
import { BUZZ, canVibrate } from '../audio/haptics';
import { actions, useAppState } from '../data/hooks';
import { back, navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { CRT_LEVELS, DEFAULT_APPEARANCE, DEFAULT_PEN, PEN_CLOCKS, PEN_TIME_PRESETS, TEXT_SCALES, UI_SCALES, penClockText, type PenSettings } from '../domain';
import { useUi } from '../ui/useUi';
import { enterFullscreen, exitFullscreen, useFullscreen } from '../ui/fullscreen';
import { useT } from '../i18n/useT';
import { LANGS, LANG_NAMES, LATIN_UNLOCK_TASKS, isLatinUnlocked } from '../i18n';
import { TransferPanel, download } from '../ui/transfer/TransferPanel';
import { importJSON } from '../data/storage';
import { signIn, signOut, signUp, syncNow, useCloud } from '../data/cloud';

/** A settings group behind a header button; opening one closes the others (see `open` in Settings). */
function Fold({ id, title, open, onToggle, theme = 'app', children }: { id: string; title: string; open: boolean; onToggle: () => void; theme?: string; children: React.ReactNode }) {
  return (
    <section className="fold">
      <PixelFrame as="button" theme={theme} scale={1} className={`fold-head ${open ? 'on' : ''}`} aria-expanded={open} aria-controls={`fold-${id}`} onClick={onToggle}>
        <span>{title}</span><span aria-hidden="true">{open ? '-' : '+'}</span>
      </PixelFrame>
      {open && <div id={`fold-${id}`} className="list fold-body">{children}</div>}
    </section>
  );
}

/** Optional account: one save on every device. */
function CloudSection() {
  const t = useT();
  const c = useCloud();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function go(create: boolean) {
    setBusy(true); setMsg(null);
    if (create) { const r = await signUp(email, password); setMsg(r.error ? { ok: false, text: r.error } : r.confirm ? { ok: true, text: t('syncCheckMail') } : null); }
    else { const e = await signIn(email, password); if (e) setMsg({ ok: false, text: e }); }
    setBusy(false);
  }
  return (
    <div className="list">
      {c.email ? (
        <>
          <div className="small" style={{ lineHeight: 1.6 }}>{t('syncSignedIn', { email: c.email })}</div>
          <div className="small" role="status" style={{ lineHeight: 1.6, color: c.phase === 'error' ? 'var(--body)' : undefined }}>
              {c.phase === 'syncing' ? t('syncBusy') : c.phase === 'error' ? t('syncFailed', { reason: c.error ?? '' }) : c.lastSyncedAt ? t('syncDone', { time: new Date(c.lastSyncedAt).toLocaleTimeString() }) : ''}
            </div>
          <div className="row wrap">
            <PixelButton scale={1} onClick={() => void syncNow()}>{t('syncNow')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={() => void signOut()}>{t('syncSignOut')}</PixelButton>
          </div>
        </>
      ) : (
        <>
          <p className="muted small" style={{ lineHeight: 1.6 }}>{t('syncNote')}</p>
          <label className="field">{t('syncEmail')}
            <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} aria-label={t('syncEmail')} />
          </label>
          <label className="field">{t('syncPassword')}
            <input type="password" autoComplete="current-password" minLength={6} value={password} onChange={e => setPassword(e.target.value)} aria-label={t('syncPassword')} />
          </label>
          <div className="row wrap">
            <PixelButton scale={1} onClick={() => void go(false)} disabled={busy || !email || password.length < 6}>{t('syncSignIn')}</PixelButton>
            <PixelButton scale={1} onClick={() => void go(true)} disabled={busy || !email || password.length < 6}>{t('syncSignUp')}</PixelButton>
          </div>
          {msg && <div className="small" role="status" style={{ color: msg.ok ? 'var(--soul)' : 'var(--body)', lineHeight: 1.6 }}>{msg.text}</div>}
        </>
      )}
    </div>
  );
}

export function Settings({ openFold }: { /** the group that starts unfolded (for a link straight to it, e.g. /settings/pen) */ openFold?: string } = {}) {
  const t = useT();
  const language = useAppState(s => s.settings.language);
  const tasksDone = useAppState(s => s.stats.totalTasksCompleted);
  const latinOpen = isLatinUnlocked(tasksDone);
  const device = useAppState(s => s.settings.device);
  const crt = useAppState(s => s.settings.crt);
  const volume = useAppState(s => s.settings.volume);
  const mix = useAppState(s => s.settings.soundMix);
  const reduceMotion = useAppState(s => !!s.settings.reduceMotion);
  const highContrast = useAppState(s => !!s.settings.highContrast);
  const haptics = useAppState(s => s.settings.haptics !== false);
  const pen = useAppState(s => s.settings.pen) ?? DEFAULT_PEN;
  const setPen = (patch: Partial<PenSettings>) => actions.setSettings({ pen: { ...pen, ...patch } });
  const wantFullscreen = useAppState(s => s.settings.fullscreen);
  const fs = useFullscreen();
  // enterFullscreen() must start inside the tap, so it is called before anything async
  const toggleFullscreen = () => {
    if (fs.active) { void exitFullscreen(); actions.setSettings({ fullscreen: false }); }
    else { void enterFullscreen(); actions.setSettings({ fullscreen: true }); }
  };
  const textScale = useAppState(s => s.settings.textScale);
  const uiScale = useAppState(s => s.settings.uiScale);
  const { ui: activeUi, maxUi } = useUi();
  const name = useAppState(s => s.user.name);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmStats, setConfirmStats] = useState(false);
  const [open, setOpen] = useState<string | null>(openFold ?? null);   // the group that is unfolded (one at a time)
  const fold = (id: string, title: string, children: React.ReactNode, theme?: string) => <Fold id={id} title={title} open={open === id} onToggle={() => setOpen(o => (o === id ? null : id))} theme={theme}>{children}</Fold>;
  const file = useRef<HTMLInputElement>(null);

  const say = (ok: boolean, text: string) => setStatus({ ok, text });

  function doExport() {
    download(`scrypture-${new Date().toISOString().slice(0, 10)}.json`, actions.exportData());
    say(true, t('exported'));
  }
  async function pick(f?: File) {
    if (!f) return;
    try { const text = await f.text(); JSON.parse(text); setPendingImport(text); setStatus(null); }
    catch { say(false, t('badJson')); }
    if (file.current) file.current.value = '';
  }
  function doImport() {
    try { if (actions.replaceData(importJSON(pendingImport!))) say(true, t('imported')); else say(false, t('xferNoRoom')); }
    catch (e) { say(false, t('importFailed', { reason: (e as Error).message })); }
    setPendingImport(null);
  }


  return (
    <div className="screen">
      <div className="row between"><PixelButton scale={1} variant="red" onClick={() => back('/')}>{t('back')}</PixelButton></div>
      <h1 className="title">{t('settings')}</h1>
      {name && <div className="muted small">{t('builder', { name })}</div>}
      <label className="field">{t('yourNameLabel')}
        <input defaultValue={name ?? ""} maxLength={20} aria-label={t('yourNameLabel')} placeholder={t('enterYourName')}
          onBlur={e => { const v = e.target.value.trim(); if (v && v !== name) actions.setUser({ name: v }); else e.target.value = name ?? ""; }}
          onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>

      {fold('language', t('language'), <>
        <div className="langs" role="group" aria-label={t('language')}>
          {LANGS.map(l => {
            const locked = l === 'LA' && !latinOpen;
            return (
              <button key={l} className={`seg ${language === l ? 'on' : ''}`} aria-pressed={language === l} disabled={locked} onClick={() => actions.setSettings({ language: l })}>
                {LANG_NAMES[l]}
              </button>
            );
          })}
        </div>
        {!latinOpen && <div className="muted small" style={{ lineHeight: 1.6 }}>{t('latinLocked', { n: Math.min(tasksDone, LATIN_UNLOCK_TASKS) })}</div>}
      </>)}

      {fold('display', t('display'), <>
        {fs.supported ? (
          <>
            <div className="row"><PixelButton scale={1} variant={fs.active ? 'red' : 'green'} onClick={toggleFullscreen}>{fs.active ? t('fullscreenExit') : t('fullscreenEnter')}</PixelButton></div>
            <p className="muted small" style={{ lineHeight: 1.7 }} role="status">{wantFullscreen ? t('fullscreenOnHint') : t('fullscreenOffHint')}</p>
          </>
        ) : <p className="muted small" style={{ lineHeight: 1.7 }}>{t('fullscreenUnsupported')}</p>}
        <div className="field">{t('deviceCase')}
          <div className="row wrap" role="group" aria-label={t('deviceCase')}>
            {([true, false] as const).map(v => <button key={String(v)} className={`seg ${device === v ? 'on' : ''}`} aria-pressed={device === v} onClick={() => actions.setSettings({ device: v })}>{v ? t('deviceOn') : t('crtOff')}</button>)}
          </div>
        </div>
        <div className="field">{t('crtEffect')}
          <div className="row wrap" role="group" aria-label={t('crtEffect')}>
            {CRT_LEVELS.map(v => <button key={v} className={`seg ${crt === v ? 'on' : ''}`} aria-pressed={crt === v} onClick={() => actions.setSettings({ crt: v })}>{t(v === 'off' ? 'crtOff' : v === 'low' ? 'crtLow' : 'crtHigh')}</button>)}
          </div>
        </div>
        {canVibrate() && <div className="field">{t('haptics')}
          <div className="row wrap" role="group" aria-label={t('haptics')}>
            {[true, false].map(v => <button key={String(v)} className={`seg ${haptics === v ? 'on' : ''}`} aria-pressed={haptics === v} onClick={() => { actions.setSettings({ haptics: v }); if (v) navigator.vibrate?.(BUZZ.hit); }}>{v ? t('hapticsOn') : t('crtOff')}</button>)}
          </div>
        </div>}
      </>)}

      {fold('sound', t('soundVolume'), <>
        <div className="field">{t('soundMaster')}
          <div className="row wrap" role="group" aria-label={t('soundMaster')}>
            {[0, 0.3, 0.7, 1].map(v => <button key={v} className={`seg ${volume === v ? 'on' : ''}`} aria-pressed={volume === v} onClick={() => actions.setSettings({ volume: v })}>{v === 0 ? t('soundVolumeOff') : `${Math.round(v * 100)}%`}</button>)}
          </div>
        </div>
        {CHANNELS.map(key => {
          const label = t(`sound_${key}`), value = mix[key], pct = `${Math.round(value * 100)}%`;
          return <div key={key} className="field" data-no-click>
            <div className="row between"><span>{label}</span><span>{pct}</span></div>
            <div className="sound-control">
              <PixelSlider value={value} step={0.1} label={label} valueText={pct} color={value ? 'green' : 'red'}
                onChange={v => actions.setSettings({ soundMix: { ...mix, [key]: v } })} />
              <PixelButton scale={1} size="compact" disabled={!volume || !value} aria-label={t('soundPreviewLabel', { name: label })} onClick={() => previewSound(key)}>{t('soundPreview')}</PixelButton>
            </div>
          </div>;
        })}
        <div className="row"><PixelButton scale={1} size="compact" onClick={() => actions.setSettings({ soundMix: { ...DEFAULT_MIX } })}>{t('soundReset')}</PixelButton></div>
      </>)}

      {fold('pen', t('penSettings'), <>
        <div className="field">{t('penValeBuildings')}   {/* (the villages, towers and boats in the valley's landscape) */}
          <div className="row wrap" role="group" aria-label={t('penValeBuildings')}>
            {[true, false].map(v => <button key={String(v)} className={`seg ${(pen.valeBuildings ?? true) === v ? 'on' : ''}`} aria-pressed={(pen.valeBuildings ?? true) === v} onClick={() => setPen({ valeBuildings: v })}>{v ? t('penOn') : t('crtOff')}</button>)}
          </div>
        </div>
        {([['milkyway', 'penMilkyway'], ['sign', 'penSign'], ['wind', 'penWind'], ['particles', 'penParticles'], ['fireflies', 'penFireflies'], ['birds', 'penBirds']] as const).map(([key, label]) => (
          <div className="field" key={key}>{t(label)}
            <div className="row wrap" role="group" aria-label={t(label)}>
              {[true, false].map(v => <button key={String(v)} className={`seg ${pen[key] === v ? 'on' : ''}`} aria-pressed={pen[key] === v} onClick={() => setPen({ [key]: v })}>{v ? t('penOn') : t('crtOff')}</button>)}
            </div>
          </div>
        ))}
        <div className="field">{t('penClock')}
          <div className="row wrap" role="group" aria-label={t('penClock')}>
            {PEN_CLOCKS.map(v => <button key={v} className={`seg ${pen.clock === v ? 'on' : ''}`} aria-pressed={pen.clock === v} onClick={() => setPen({ clock: v })}>{t(v === 'real' ? 'penClockReal' : v === 'fixed' ? 'penClockFixed' : 'penClockFast')}</button>)}
          </div>
        </div>
        {pen.clock === 'fixed' && <div className="field">{t('penTime')}: {penClockText(pen.minutes)}
          <input type="range" min={0} max={1435} step={5} value={pen.minutes} aria-label={t('penTime')} aria-valuetext={penClockText(pen.minutes)} onChange={e => setPen({ minutes: Number(e.target.value) })} />
          <div className="row wrap" role="group" aria-label={t('penTime')}>
            {PEN_TIME_PRESETS.map(([key, m]) => <button key={key} className={`seg ${pen.minutes === m ? 'on' : ''}`} aria-pressed={pen.minutes === m} onClick={() => setPen({ minutes: m })}>{t(key)}</button>)}
          </div>
        </div>}
        <p className="muted small" style={{ lineHeight: 1.6 }}>{t('penClockNote')}</p>
        <div className="row wrap"><PixelButton scale={1} variant="red" onClick={() => actions.setSettings({ pen: DEFAULT_PEN })}>{t('penReset')}</PixelButton></div>
      </>)}

      {fold('access', t('accessibility'), <>
        <div className="field">{t('highContrast')}
          <div className="row wrap" role="group" aria-label={t('highContrast')}>
            {[false, true].map(v => <button key={String(v)} className={`seg ${highContrast === v ? 'on' : ''}`} aria-pressed={highContrast === v} onClick={() => actions.setSettings({ highContrast: v })}>{v ? t('motionOn') : t('crtOff')}</button>)}
          </div>
        </div>
        <div className="field">{t('reduceMotion')}
          <div className="row wrap" role="group" aria-label={t('reduceMotion')}>
            {[false, true].map(v => <button key={String(v)} className={`seg ${reduceMotion === v ? 'on' : ''}`} aria-pressed={reduceMotion === v} onClick={() => actions.setSettings({ reduceMotion: v })}>{v ? t('motionOn') : t('crtOff')}</button>)}
          </div>
        </div>
        <div className="field">{t('textSize')}
          <div className="row wrap" role="group" aria-label={t('textSize')}>
            {TEXT_SCALES.map(v => (
              <button key={v} className={`seg ${textScale === v ? 'on' : ''}`} aria-pressed={textScale === v} onClick={() => actions.setSettings({ textScale: v })}>{Math.round(v * 100)}%</button>
            ))}
          </div>
        </div>
        <p className="sample">{t('textSample')}</p>
        <div className="field">{t('interfaceSize')}
          <div className="row wrap" role="group" aria-label={t('interfaceSize')}>
            {UI_SCALES.map(v => (
              <button key={v} className={`seg ${uiScale === v ? 'on' : ''}`} aria-pressed={uiScale === v} disabled={v > maxUi} onClick={() => actions.setSettings({ uiScale: v })}>{v === 0 ? `${t('auto')} (${activeUi}x)` : `${v}x`}</button>
            ))}
          </div>
        </div>
      </>)}

      {fold('appearance', t('appearance'), <>
        <p className="muted small" style={{ lineHeight: 1.7 }}>{t('appearanceNote')}</p>
        <div className="row wrap">
          <PixelButton scale={1} onClick={() => navigate('/theme')}>{t('themeManager')}</PixelButton>
          <PixelButton scale={1} variant="red" onClick={() => actions.setSettings(DEFAULT_APPEARANCE)}>{t('resetAppearance')}</PixelButton>
        </div>
      </>)}

      {fold('sync', t('syncTitle'), <CloudSection />)}

      {fold('data', t('yourData'), <>
        <p className="muted small" style={{ lineHeight: 1.6 }}>{t('dataNote')}</p>
        <TransferPanel />
        <h3 className="small">{t('xferBackup')}</h3>
        <div className="row wrap">
          <PixelButton scale={1} onClick={doExport}>{t('export')}</PixelButton>
          <PixelButton scale={1} onClick={() => file.current?.click()}>{t('import')}</PixelButton>
          <input ref={file} data-testid="restore-file" type="file" accept="application/json,.json" hidden onChange={e => pick(e.target.files?.[0])} />
        </div>
        {pendingImport && (
          <PixelFrame theme="red_thick" scale={1} className="card">
            <div className="small" style={{ lineHeight: 1.6 }}>{t('importWarn')}</div>
            <div className="row"><PixelButton scale={1} variant="red" onClick={doImport}>{t('replace')}</PixelButton><PixelButton scale={1} onClick={() => setPendingImport(null)}>{t('cancel')}</PixelButton></div>
          </PixelFrame>
        )}
        {status && <div className="small" role="status" style={{ color: status.ok ? 'var(--soul)' : 'var(--body)', lineHeight: 1.6 }}>{status.text}</div>}
      </>)}

      {fold('danger', t('dangerZone'), <>
        {confirmReset ? (
          <PixelFrame theme="red_thick" scale={1} className="card">
            <div className="small" style={{ lineHeight: 1.6 }}>{t('resetWarn')}</div>
            <div className="row">
              <PixelButton scale={1} variant="red" onClick={() => { actions.resetAll(); setConfirmReset(false); location.hash = '/'; }}>{t('deleteAll')}</PixelButton>
              <PixelButton scale={1} onClick={() => setConfirmReset(false)}>{t('cancel')}</PixelButton>
            </div>
          </PixelFrame>
        ) : <div className="row"><PixelButton scale={1} variant="red" onClick={() => setConfirmReset(true)}>{t('removeAllData')}</PixelButton></div>}
        {confirmStats ? (
          <PixelFrame theme="red_thick" scale={1} className="card">
            <div className="small" style={{ lineHeight: 1.6 }}>{t('resetStatsWarn')}</div>
            <div className="row">
              <PixelButton scale={1} variant="red" onClick={() => { actions.resetStats(); setConfirmStats(false); }}>{t('resetStats')}</PixelButton>
              <PixelButton scale={1} onClick={() => setConfirmStats(false)}>{t('cancel')}</PixelButton>
            </div>
          </PixelFrame>
        ) : <div className="row"><PixelButton scale={1} variant="red" onClick={() => setConfirmStats(true)}>{t('resetStats')}</PixelButton></div>}
      </>, 'red_thick')}
    </div>
  );
}
