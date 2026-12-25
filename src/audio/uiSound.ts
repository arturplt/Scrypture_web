import { store } from '../data/hooks';
import { buzz } from './haptics';
import { playEffect, stopEffects, type SoundEvent } from './effects';
import { closeMixer, hideMixer, setMix, unlockMixer } from './mixer';
import type { Channel } from './levels';

const inWorld = () => location.hash.startsWith('#/games/paperplane/play/');

/** Existing arcade and character actions use the game channel. */
export function uiPlay(ev: SoundEvent, n?: number) {
  if (!inWorld()) playEffect(ev, n);
}

const previews: Record<Channel, SoundEvent> = { ui: 'tap', games: 'brick', rewards: 'complete', rhythm: 'beat', pen: 'bird' };
export function previewSound(channel: Channel) {
  unlockMixer();
  playEffect(previews[channel], .5, channel);
}

export function startUiSound(): () => void {
  let seen = store.getEvents().length;
  let reaction = store.getReaction();
  let settings = store.getState().settings;
  setMix(settings.volume, settings.soundMix);
  const down = () => { unlockMixer(); };
  const click = (e: Event) => {
    if (inWorld() || !(e.target instanceof Element) || e.target.closest('[data-no-click]')) return;
    if (e.target.closest('button, [role="button"], [role="checkbox"]')) {
      down();
      playEffect('tap', .5, 'ui');
    }
  };
  const visibility = () => {
    if (document.hidden) stopEffects();
    hideMixer(document.hidden);
  };
  const unsub = store.subscribe(() => {
    const next = store.getState().settings;
    if (settings !== next) {
      settings = next;
      setMix(next.volume, next.soundMix);
      if (!next.volume) stopEffects();
    }
    const evs = store.getEvents();
    if (evs.length < seen) seen = evs.length;
    // A single action may complete a task, level up and unlock several trophies.
    let reward: SoundEvent | undefined;
    for (let i = seen; i < evs.length; i++) {
      const e = evs[i];
      if (e.type === 'levelUp') reward = 'level';
      else if (e.type === 'achievement' && reward !== 'level') reward = 'trophy';
      else reward ??= 'complete';
    }
    if (reward) buzz(reward === 'complete' ? 'tap' : 'level');
    const nextReaction = store.getReaction();
    if (reaction !== nextReaction) {
      reaction = nextReaction;
      if (reaction?.cue === 'hay' || reaction?.cue === 'berry') reward ??= 'crunch';
      if (reaction?.cue === 'bird') reward ??= 'collect';
    }
    if (reward && !inWorld()) playEffect(reward, .5, 'rewards');
    seen = evs.length;
  });
  visibility();
  addEventListener('pointerdown', down, true);
  addEventListener('pointerup', down, true);   // touchscreens can withhold activation until release
  addEventListener('keydown', down, true);
  addEventListener('click', click);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    unsub();
    removeEventListener('pointerdown', down, true);
    removeEventListener('pointerup', down, true);
    removeEventListener('keydown', down, true);
    removeEventListener('click', click);
    document.removeEventListener('visibilitychange', visibility);
    stopEffects();
    closeMixer();
  };
}
