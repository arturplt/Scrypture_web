import { useState } from 'react';
import { achievementProgress, type Achievement, type AchievementCategory } from '../domain';
import { useAppState } from '../data/hooks';
import { back } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { PixelProgressBar } from '../ui/PixelProgressBar';
import { Chip, Icon } from '../ui/misc';
import { RARITY_COLORS } from '../ui/colors';
import { useI18n } from '../i18n/useT';
import { RARITY_KEY, achievementText, type Key } from '../i18n';

/** The frame an unlocked achievement wears by its rarity (a locked one stays stone): plain bronze up to ornate gold; the epic and legendary ones are animated (world.css .ach[data-rarity]). */
const RARITY_FRAME: Record<Achievement['rarity'], string> = { COMMON: 'bronze', UNCOMMON: 'green_ornate', RARE: 'blue_ornate', EPIC: 'blue_purple', LEGENDARY: 'gold_thick' };
const FOLD_KEY = 'scrypture:achOpen';   // which categories are opened (all start folded away)
const loadFolds = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') as Record<string, boolean>; } catch { return {}; } };

const GROUPS: [AchievementCategory, Key][] = [['TASK', 'chatTasks'], ['STREAK', 'groupStreaks'], ['STAT', 'groupGrowth'], ['PAPERPLANE', 'world'], ['MIND', 'quiz'], ['RHYTHM', 'rhythm'], ['BREAKRITE', 'breakrite'], ['MALUCH', 'maluchrite'], ['SPECIAL', 'groupRock'], ['EXERCISE', 'exercise'], ['NOTES', 'notes'], ['MINDMAP', 'mindMap'], ['SANCTUARY', 'sanctuary'], ['PIXELITE', 'pixelite'], ['BOBR', 'groupBobr'], ['PLANNER', 'planner'], ['BIRDS', 'faunarite']];

function Medal({ a }: { a: Achievement }) {
  const { t } = useI18n();
  if (!a.unlocked) return <Icon name="lock" size={32} alt={t('chatLocked')} />;
  const medal = a.rarity === 'LEGENDARY' || a.rarity === 'EPIC' ? 'gold' : a.rarity === 'RARE' ? 'silver' : 'bronze';
  return <Icon name={`achievement_${medal}`} size={32} alt={t('unlocked')} />;
}

function Card({ a, progress }: { a: Achievement; progress: { current: number; target: number } | null }) {
  const { t, locale } = useI18n();
  const x = achievementText(t, a);
  return (
    <PixelFrame theme={a.unlocked ? RARITY_FRAME[a.rarity] : 'grey_stone_chiseld'} scale={1} className={`ach ${a.unlocked ? '' : 'locked'}`} data-rarity={a.unlocked ? a.rarity : undefined}>
      <div className="ach-head">
        <Medal a={a} />
        <div className="ach-text">
          <div>{x.title}</div>
          <div className="muted small">{x.description}</div>
        </div>
      </div>
      <div className="row wrap chips">
        <Chip color="var(--bg-3)" border={RARITY_COLORS[a.rarity]}>{t(RARITY_KEY[a.rarity]).toUpperCase()}</Chip>
        {a.unlocked && a.unlockedAt && <span className="muted small">{new Date(a.unlockedAt).toLocaleDateString(locale)}</span>}
      </div>
      {!a.unlocked && progress && (
        <div className="meter"><span>{progress.current}/{progress.target}</span><PixelProgressBar value={progress.current} max={progress.target} scale={1} label={x.title} /></div>
      )}
    </PixelFrame>
  );
}

export function Achievements() {
  const { t } = useI18n();
  const achievements = useAppState(s => s.achievements);
  const rock = useAppState(s => s.rockGame.stats);
  const stats = useAppState(s => s.stats);
  const lakes = useAppState(s => s.lakesFlown);
  const habits = useAppState(s => s.habits);
  const orbits = useAppState(s => s.orbitsReached);
  const quiz = useAppState(s => s.quiz);
  const rhythm = useAppState(s => s.rhythm);
  const breakrite = useAppState(s => s.breakrite);
  const maluch = useAppState(s => s.maluch);
  const counts = useAppState(s => s.counts), bobr = useAppState(s => s.bobr), worlds = useAppState(s => s.worlds.list), events = useAppState(s => s.planner.events);
  const ctx = { counts, bobr, worlds, plannerDone: events.filter(e => e.done).length, stats, maxHabitStreak: habits.reduce((m, h) => Math.max(m, h.streak, h.bestStreak), 0), rock, lakes, orbits, quiz, rhythm, breakrite, maluch };
  const unlocked = achievements.filter(a => a.unlocked).length;
  const [folds, setFolds] = useState(loadFolds);   // which categories are folded away (kept on this device)
  const toggle = (cat: string) => setFolds(f => { const n = { ...f, [cat]: !f[cat] }; try { localStorage.setItem(FOLD_KEY, JSON.stringify(n)); } catch { /* no storage */ } return n; });

  return (
    <div className="screen">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => back('/')}>{t('back')}</PixelButton>
      </div>
      <h1 className="title">{t('achievements')}</h1>
      <div className="muted small">{t('unlockedCount', { done: unlocked, total: achievements.length })}</div>
      <PixelProgressBar value={unlocked} max={achievements.length} look="gold" scale={1} label={t('achievementsUnlockedAria')} />

      {GROUPS.map(([cat, label]) => {
        const items = achievements.filter(a => a.category === cat);
        if (!items.length) return null;
        const shut = !folds[cat], done = items.filter(a => a.unlocked).length;
        return (
          <section key={cat} className="list cards">
            <h2 className="subtitle"><button type="button" className="ach-fold" aria-expanded={!shut} onClick={() => toggle(cat)}><span aria-hidden>{shut ? '▸' : '▾'}</span> {t(label)} <small>{done}/{items.length}</small></button></h2>
            {!shut && items.map(a => <Card key={a.id} a={a} progress={achievementProgress(a.condition, ctx)} />)}
          </section>
        );
      })}
    </div>
  );
}
