import { useState } from 'react';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { Icon } from '../ui/misc';
import type { Key } from '../i18n';

type App = { path?: string; href?: string; icon: string; size?: number; name: Key; hint: Key };
/** Every app, grouped. `path` is a screen of this app; `href` an outside site, opened in a new tab. */
const GROUPS: { title: Key; apps: App[] }[] = [
  { title: 'appsGroupMind', apps: [
    { path: '/apps/mindmap', icon: 'mind_active', name: 'mindMap', hint: 'mindMapHint' },
    { path: '/apps/quiz', icon: 'mind_active', name: 'quiz', hint: 'quizHint' },
    { path: '/apps/notes', icon: 'soul_active', name: 'notes', hint: 'notesHint' },
  ] },
  { title: 'appsGroupBody', apps: [
    { path: '/apps/exercise', icon: 'body_active', name: 'exercise', hint: 'exerciseHint' },
    { path: '/apps/rhythm', icon: 'soul_active', name: 'rhythm', hint: 'rhythmHint' },
  ] },
  { title: 'appsGroupCreate', apps: [
    { path: '/apps/fireworks', icon: 'soul_active', name: 'fireworks', hint: 'fireworksHint' },
    { path: '/apps/pixelite', icon: 'pencil_yellow', name: 'pixelite', hint: 'pixeliteHint' },
    { path: '/apps/floralite', icon: 'berry', name: 'floralite', hint: 'floraliteHint' },
    { path: '/apps/faunarite', icon: 'berry', name: 'faunarite', hint: 'faunariteHint' },
    { path: '/apps/rigrite', icon: 'body_active', name: 'rigrite', hint: 'rigriteHint' },
    { path: '/apps/emoticons', icon: 'chat_bubble_blue', name: 'emoticons', hint: 'emoticonsHint' },
    { href: '/Ground_06.html', icon: 'stone', name: 'ground06', hint: 'ground06Hint' },
    { href: '/Burrows_07.html', icon: 'stick', name: 'burrows07', hint: 'burrows07Hint' },
    { href: 'https://tunerite.scrypture.app', icon: 'tunerite', size: 32, name: 'tunerite', hint: 'tuneriteHint' },
  ] },
  { title: 'appsGroupPlay', apps: [
    { path: '/build', icon: 'stick', name: 'build', hint: 'buildHint' },
    { path: '/apps/valley', icon: 'binoculars', name: 'valleyMap', hint: 'valleyMapHint' },
    { path: '/apps/catalog', icon: 'book', name: 'catalog', hint: 'catalogHint' },
    { path: '/apps/rooms', icon: 'home', name: 'rooms', hint: 'roomsHint' },
    { path: '/games', icon: 'joystick', name: 'games', hint: 'gamesHint' },
    { path: '/apps/breakrite', icon: 'arcade', name: 'breakrite', hint: 'breakriteHint' },
    { path: '/apps/maluchrite', icon: 'joystick', name: 'maluchrite', hint: 'maluchriteHint' },
    { path: '/apps/sanctuary', icon: 'home', name: 'sanctuary', hint: 'sanctuaryHint' },
    { href: 'https://steam.scrypture.app', icon: 'berry', name: 'steam', hint: 'steamHint' },
  ] },
  { title: 'appsGroupApp', apps: [
    { path: '/settings', icon: 'rearrange', name: 'settings', hint: 'settingsHint' },
  ] },
];

const open = (a: App) => (a.path ? navigate(a.path) : window.open(a.href, '_blank', 'noopener,noreferrer'));

export function Apps() {
  const { t } = useI18n();
  const [info, setInfo] = useState(false);
  return (
    <div className="screen">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/')}>{t('back')}</PixelButton>
        <PixelButton scale={1} onClick={() => setInfo(v => !v)} aria-label={t('appsInfo')} aria-pressed={info}>i</PixelButton>
      </div>
      <h1 className="title">{t('apps')}</h1>
      {GROUPS.map(g => (
        <section key={g.title} className="apps-group">
          <h2 className="subtitle">{t(g.title)}</h2>
          {g.apps.map(a => (
            <PixelFrame key={a.path ?? a.href} as="button" theme="gold_thick" scale={1} className="card apps-row" onClick={() => open(a)} aria-label={t(a.name)}>
              <span className="row"><Icon name={a.icon} size={a.size ?? 32} alt="" /><span>{t(a.name)}</span></span>
              {info && <span className="muted small apps-hint">{t(a.hint)}</span>}
            </PixelFrame>
          ))}
        </section>
      ))}
    </div>
  );
}
