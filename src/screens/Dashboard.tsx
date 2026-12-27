import { playEffect } from '../audio/effects';
import { bobrNudge, todaySummary, nextSteps, fmtClock, minutesOfDay, bobrStage, completedToday, emotionNow, happinessNow, hungerAt, progressToNextLevel, xpForNextLevel, calculateLevel, startOfDay, bobrSays, saysSlot, PLAY_COST_STONE, MAX_LEVEL } from '../domain';
import { BobrBubble, XpStars, useXpRush, type SayKind } from '../ui/HomeFx';
import { PenGame, type PenPlay } from '../ui/PenGame';
import type { PlayMode } from './useRhythmPlay';
import type { PenChoice } from '../ui/PenDisc';
import { setScope } from '../ui/PenScope';
import { playWorldOut } from '../ui/worldIntro';
import { stageStart, stageGo, useStage } from '../ui/worldStage';
import { enterWorldFromHome, takeBackFromWorld } from './worldEntry';
import { useAppState, useEvents, useReaction, actions, store } from '../data/hooks';
import { useNow } from '../hooks';
import { explainXp } from '../data/xpWhy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_PEN, penSkyTime, tradeFor, willTrade, hatched, sceneDue, cueLine, type GameMode, type Cue } from '../domain';
import { eclipseCover, moonBody, sunAt } from '../domain/skybodies';
import { EggPen } from '../ui/Egg';
import { PenPond, pondView } from '../ui/PenPond';
import { StoryScene, storyParams } from '../ui/StoryScene';
import { useNavBadges } from '../ui/navBadges';
import { NAV_DEFS } from '../ui/navItems';
import { useT } from '../i18n/useT';
import { wisdomAt } from '../data/wisdom';
import { navigate } from '../router';
import { FrameDensity, PixelFrame } from '../ui/PixelFrame';
import { PixelProgressBar } from '../ui/PixelProgressBar';
import { Chip, Icon, StatBox } from '../ui/misc';
import { BobrPen } from '../ui/BobrPen';
import { PenScene } from '../ui/PenScene';
import { NativePen } from '../ui/NativePen';
import { CatalogTools, PenBuilder } from '../ui/PenBuilder';
import { penFlags } from '../ui/penPerf';
import { PenFull } from '../ui/PenFull';
import { clearBuild, peekBuild, clearPenRequest, peekPenRequest } from '../ui/penRequest';
import { Inventory, TradeBar, TradeSlot } from '../ui/Inventory';
import { frameOr } from '../ui/themes';

type Ring = 'main' | 'mode' | 'rock' | 'mind' | 'rhythm';

/** The knocks already told on Home (the Starwatcher says each new one once, when Home next shows: they are usually made on the task list). */
let knocksTold = store.getState().story.knocks;
/** What Bóbr says when a game in the pen is over. */
const GAME_CUE: Partial<Record<PenPlay['kind'], Cue>> = { rock: 'rock', rhythm: 'rhythm', quiz: 'mindArcade', wn: 'mindArcade', pushups: 'pushups', breakrite: 'breakrite', maluch: 'maluchrite' };
/** How long a knock or a reaction stays up. */
const REACT_MS = 7000;

/** Home as a game menu: every piece of information and every destination sits in its own frame. */
/** Menu sprites shown big and frameless on Home (their height in interface units, 1x), by sprite name. */
const BIG_ICON: Record<string, number> = { apps: 156 };

export function Dashboard() {
  const stats = useAppState(s => s.stats);
  const bobr = useAppState(s => s.bobr);
  const bars = useAppState(s => s.settings.bars);
  const el = useAppState(s => s.settings.elements);
  const fr = (id: string) => frameOr(id, 'app');
  const tasks = useAppState(s => s.tasks);
  const habits = useAppState(s => s.habits);
  const planner = useAppState(s => s.planner);
  const now = useNow(1000);
  const t = useT();

  const hunger = hungerAt(bobr.lastInteraction, now);
  const happiness = happinessNow(bobr, now);
  const emotion = emotionNow(bobr, now);
  const userName = useAppState(s => s.user.name);
  const penSet = useAppState(s => s.settings.pen) ?? DEFAULT_PEN;   // (Settings > Bóbr's pen)
  const story = useAppState(s => s.story);
  const names = storyParams(userName || t('saysFriend'));
  // Between the Knocks: before he hatches the Starwatcher stands in the pen with the egg, and says each new knock
  const [knock, setKnock] = useState<{ n: number; at: number } | null>(null);
  useEffect(() => {
    actions.visit();   // (coming back after a gap: he says so)
    if (takeBackFromWorld()) actions.react('paperplane');
  }, []);
  const dialogUp = useEvents().some(e => e.type !== 'taskComplete');   // (a level-up or trophy dialog first: the knock is told once it is closed)
  useEffect(() => {
    if (dialogUp) return;
    if (story.knocks > knocksTold) {
      playEffect('knock', .5, 'rewards');
      setKnock({ n: story.knocks, at: Date.now() });
    }
    knocksTold = story.knocks;
  }, [story.knocks, dialogUp]);
  const knockUp = !!knock && now - knock.at < REACT_MS;
  const due = sceneDue(story, stats.level);
  const egg = !hatched(story) || due === 'firstWords';   // (the hatching scene plays over the open shell)
  const reaction = useReaction();
  // an eclipse in the pen's sky: he says so, once for each
  const eclipsed = eclipseCover(sunAt(new Date(now)), moonBody(new Date(now))).cover > 0.02;
  useEffect(() => { if (eclipsed) actions.react('eclipse'); }, [eclipsed]);

  const [pop, setPop] = useState<{ text: string; at: number } | null>(null);   // a pop-up over the pen that fades on its own (he refuses to trade, not enough stone)
  useEffect(() => { if (!pop) return; const id = setTimeout(() => setPop(null), 1800); return () => clearTimeout(id); }, [pop]);
  const [trading, setTrading] = useState(false);   // tapping Bóbr opens / closes the trade (slots, arrow, button)
  const [step, setStep] = useState<null | Ring>(null);   // tapping Bóbr first offers trade or play, then (play) which game, then (the rock game) which mode
  const lastStep = useRef<Ring>('main');   // what the choices show while they fade out
  if (step) lastStep.current = step;
  const [game, setGame] = useState<PenPlay | null>(peekPenRequest);   // the game being played in the pen (it may have been asked for on another screen)
  const [build, setBuild] = useState(peekBuild);
  useEffect(clearBuild, []);
  useEffect(clearPenRequest, []);
  const [penCard, setPenCard] = useState<HTMLElement | null>(null);
  const penRowRef = useCallback((el: HTMLElement | null) => setPenCard(el ? el.closest<HTMLElement>('.pen-card') : null), []);
  const deal = tradeFor(now);
  /** The level card shows the XP the stars have brought so far (see useXpRush): it catches up when they land. */
  const dialog = useEvents().some(e => e.type !== 'taskComplete');   // (a level-up or achievement dialog: the stars wait until it is closed)
  const { shown: xpShown, rush } = useXpRush(stats.totalExperiencePoints, !!game || dialog);
  // while the stars fly, Bóbr says what the XP is for (and keeps saying it a few seconds, long enough to read)
  const [why, setWhy] = useState<{ text: string; key: number } | null>(null);
  useEffect(() => {
    if (!rush) return;
    const n = explainXp(rush.gain);
    const key = n.kind === 'task' ? 'xpWhyTask' : n.kind === 'habit' ? 'xpWhyHabit' : n.kind === 'event' ? 'xpWhyEvent' : n.kind === 'quiz' ? 'xpWhyQuiz' : n.kind === 'rhythm' ? 'xpWhyRhythm' : n.kind === 'sync' ? 'xpWhySync' : 'xpWhyOther';
    setWhy({ text: t(key, { xp: rush.gain, name: n.name ?? '' }), key: rush.key });
  }, [rush?.key]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!why) return; const id = setTimeout(() => setWhy(null), 7000); return () => clearTimeout(id); }, [why?.key]);   // eslint-disable-line react-hooks/exhaustive-deps
  const lvShown = Math.min(stats.level, calculateLevel(xpShown));
  const left = xpForNextLevel(lvShown, xpShown);
  const levelBar = useRef<HTMLDivElement>(null);
  /** Bóbr says something every half minute (not while the trade, his choices or a game are up). */
  const [homeSince] = useState(() => Date.now());
  const [hushed, setHushed] = useState(-2);   // (the speech slot Bóbr was swiped quiet in)
  const sayRaw = saysSlot(now, homeSince), say = { ...sayRaw, showing: sayRaw.showing && sayRaw.slot !== hushed };
  const dayStart = startOfDay(now);
  const doneToday = tasks.filter(x => (x.lastCompletedAt ?? 0) >= dayStart).length + habits.filter(h => completedToday(h, now)).length;
  const allDone = todaySummary({ ...planner, tasks, habits }, now).total === 0;
  const line = say.showing ? bobrSays({ stage: bobrStage(stats.level), emotion, hour: new Date(now).getHours(), doneToday, allDone, pond: pondView(penSkyTime(penSet, now, now)) }, say.slot) : null;
  /** Every rock game in the pen costs stone (the same as playing again), whether it is started from Bóbr's choices or by holding the stone. */
  const playGame = (mode: GameMode) => {
    if (game) return false;
    setStep(null);
    if (!actions.spendStone(PLAY_COST_STONE)) { setPop({ text: t('stoneNotEnough', { n: PLAY_COST_STONE }), at: Date.now() }); return false; }
    setTrading(false); setGame({ kind: 'rock', mode }); setPaidAt(Date.now());
    return true;
  };
  /** Rhythm and mind games in the pen are free. */
  const playFree = (p: PenPlay) => { setStep(null); setTrading(false); setGame(p); };
  const rhythmChoice = (mode: PlayMode, icon: string, label: string): PenChoice => ({ icon, label, onClick: () => playFree({ kind: 'rhythm', mode }) });
  const openChat = () => playFree({ kind: 'chat' });
  // Bóbr's disc: tapping him lays it under him, with the choices as icons round its rim; Games opens a second ring (the rock game's stone, the paper plane, and the way back); the stone opens a third (Arcade, Time Trial, back)
  const discItems: PenChoice[] = (step ?? lastStep.current) === 'main'
    ? [
      { icon: 'quiz', label: t('quiz'), onClick: () => setStep('mind'), onHold: () => { setStep(null); navigate('/apps/quiz'); } },
      { icon: 'rhythm', label: t('rhythm'), onClick: () => setStep('rhythm'), onHold: () => { setStep(null); navigate('/apps/rhythm'); } },
      { icon: 'joystick', label: t('games'), onClick: () => setStep('mode'), onHold: () => { setStep(null); navigate('/games'); } },
      { icon: 'trade', label: t('trade'), onClick: () => { setStep(null); if (willTrade(emotion)) setTrading(true); else setPop({ text: t('noTradeMoodPop'), at: Date.now() }); } },
      { icon: 'chat_bubble_blue', label: t('chatButton'), onClick: () => playFree({ kind: 'chat' }), onHold: () => { setStep(null); navigate('/chat'); } },
      { icon: 'calendar', label: t('planner'), onClick: () => { setStep(null); navigate('/plan'); } },
      { icon: 'binoculars', center: true, label: t('faunarite'), onClick: () => { setStep(null); setScope(true); }, onHold: () => { setStep(null); navigate('/apps/faunarite'); } },
    ]
    : (step ?? lastStep.current) === 'mind'
    ? [
      { icon: 'quiz', label: t('quiz'), onClick: () => playFree({ kind: 'quiz' }) },
      { icon: 'pencil_yellow', label: t('wnMenu'), onClick: () => playFree({ kind: 'wn' }) },
      { icon: 'arrow_stone_left', label: t('back'), onClick: () => setStep('main') },
    ]
    : (step ?? lastStep.current) === 'rhythm'
    ? [
      rhythmChoice('rounds', 'symbol_play', t('rhRounds')),
      rhythmChoice('survival', 'thropy', t('rhSurvival')),
      rhythmChoice('practice', 'symbol_reset', t('rhPractice')),
      rhythmChoice('memory', 'symbol_eye', t('rhOnce')),
      rhythmChoice('reflex', 'symbol_hand', t('rhReflex')),
      { icon: 'arrow_stone_left', label: t('back'), onClick: () => setStep('main') },
    ]
    : (step ?? lastStep.current) === 'mode'
    ? [
      { icon: 'stone', label: t('rockThrowing'), onClick: () => setStep('rock') },
      { icon: 'body_active', label: t('exPushups'), onClick: () => playFree({ kind: 'pushups' }) },
      { icon: 'arcade', label: 'Breakrite', onClick: () => playFree({ kind: 'breakrite' }), onHold: () => { setStep(null); navigate('/apps/breakrite'); } },
      { icon: 'maluch', label: 'Maluchrite', onClick: () => playFree({ kind: 'maluch' }), onHold: () => { setStep(null); navigate('/apps/maluchrite'); } },
      { icon: 'airplane', label: t('world'), onClick: from => { setStep(null); flyNow(from); }, onHold: () => { setStep(null); flyLake(); } },
      { icon: 'arrow_stone_left', label: t('back'), onClick: () => setStep('main') },
    ]
    : [
      { icon: 'arcade', label: t('arcadeMode'), onClick: () => { playGame('ARCADE'); } },
      { icon: 'timetrial', label: t('timeTrialMode'), onClick: () => { playGame('TIMETRIAL'); } },
      { icon: 'arrow_stone_left', label: t('back'), onClick: () => setStep('mode') },
    ];
  const [paidAt, setPaidAt] = useState(0);   // the stone slot shows "-5" when a game is paid for
  const playStone = () => { playGame('ARCADE'); };   // press and hold the stone: straight into Arcade
  const worlds = useAppState(s => s.worlds.list);
  const stg = useStage();
  const flyNow = (_btn?: HTMLElement) => {   // the world played last, else the list of worlds
    const last = worlds.reduce<(typeof worlds)[number] | null>((b, w) => (w.moon ? b : !b || w.playedAt > b.playedAt ? w : b), null);   // (a moon world is only ever reached from its planet)
    enterWorldFromHome(true);
    if (!last) { navigate('/games/paperplane'); return; }
    void import('./WorldMap').then(m => m.preloadWorld());
    stageStart(last.id);   // (the world is built hidden: Bobr says how far it is, a FLY! button shows when it is ready)
  };
  const flyGo = () => { const id = stg.id; if (!id) return; void playWorldOut().then(() => { stageGo(); navigate(`/games/paperplane/play/${id}`); }); };   // (the pixel transition covers the screen, then the world is shown under it)
  const flyLake = () => {   // press and hold on the plane: the Lake District (the one played last, else a new one)
    const lakes = worlds.filter(w => w.kind === 'lakedistrict');
    const last = lakes.reduce<(typeof lakes)[number] | null>((b, w) => (!b || w.playedAt > b.playedAt ? w : b), null);
    const id = last?.id ?? actions.createWorld(t('worldLake'), Math.floor(Math.random() * 2 ** 31), 'lakedistrict');
    if (!id) { navigate('/games/paperplane'); return; }   // (the list of worlds is full)
    enterWorldFromHome(true);
    navigate(`/games/paperplane/play/${id}`);
  };
  const badges = useNavBadges();
  const navItems = useAppState(s => s.settings.nav.items);
  const inNav = new Set(NAV_DEFS.filter(d => navItems.includes(d.id)).map(d => d.path));   // what the nav bar already shows is not repeated here
  const nudge = bobrNudge({ ...planner, tasks, habits }, now);
  const nudgeText = !nudge ? '' : nudge.kind === 'now' ? t('nudgeNow', { title: nudge.title }) : nudge.kind === 'soon' ? t('nudgeSoon', { title: nudge.title, n: nudge.minutes }) : t('nudgeLate', { n: nudge.n });
  /** The planner box: the nudge if any, else mostly what is coming up (rotating each minute), with an anecdote every fourth minute. */
  const upcoming: { text: string; kind: SayKind; to: string }[] = [];
  const nextEv = todaySummary({ ...planner, tasks, habits }, now).nextEvent;
  if (nextEv && nextEv.time != null && nextEv.time > minutesOfDay(now)) upcoming.push({ text: t('upNextEvent', { time: fmtClock(nextEv.time), title: nextEv.title }), kind: 'event', to: '/plan' });
  for (const st of nextSteps({ ...planner, tasks, habits }, now).slice(0, 4)) {
    if (st.kind === 'event') upcoming.push({ text: t('upNextTask', { title: st.event.title }), kind: 'event', to: '/plan' });
    else if (st.kind === 'task') upcoming.push({ text: t('upNextTask', { title: st.task.title }), kind: 'task', to: `/tasks/${st.task.id}` });
    else upcoming.push({ text: t('upNextHabit', { title: st.habit.title }), kind: 'habit', to: `/habits/${st.habit.id}` });
  }
  const minute = Math.floor(now / 60000);
  const box: { text: string; kind: SayKind; to: string } = nudgeText ? { text: nudgeText, kind: 'nudge', to: '/plan' } : upcoming.length && minute % 4 !== 3 ? upcoming[(minute - Math.floor((minute + 1) / 4)) % upcoming.length] : { text: wisdomAt(now).text, kind: wisdomAt(now).kind, to: '/chat' };
  const boxText = box.text;
  const planSlot = !!nudge || say.slot % 2 !== 0;
  // which bubble Bóbr's pen shows (at most one); while he talks he stands still, so the bubble over him never has to move
  const clear = !pop && !trading && !step && !game;
  const bubbleStage = !!stg.id && !stg.go && !game;
  // the Starwatcher counting a knock, or Bóbr reacting to what just happened, come before the XP and the planner
  const bubbleKnock = !bubbleStage && knockUp && clear;
  const reacting = !egg && !!reaction && now - reaction.at < REACT_MS;
  const bubbleReact = !bubbleStage && !bubbleKnock && reacting && clear;
  const bubbleXp = !bubbleStage && !bubbleKnock && !bubbleReact && !!why && clear, bubblePlan = !bubbleStage && !bubbleKnock && !bubbleReact && !bubbleXp && say.showing && clear && (planSlot || !line), bubbleLine = !bubbleStage && !bubbleKnock && !bubbleReact && !bubbleXp && !bubblePlan && !!line && clear;
  const talking = bubbleStage || bubbleKnock || bubbleReact || bubbleXp || bubblePlan || bubbleLine;
  /** What his line says (before he hatches, the Starwatcher waits with the egg and says how it goes). */
  const lineText = egg ? t('st.theHandover.4') : line ? t(line.key as Parameters<typeof t>[0], names) : '';   // (the bubble speaks the planner's line on every other turn, and every turn while something is due)
  /** The menu: destination, sprite, label and an optional counter badge. */
  const menu = [
    { path: '/tasks', icon: 'task', label: t('chatTasks'), badge: badges['/tasks'] ?? null },
    { path: '/habits', icon: 'habit', label: t('chatHabits'), badge: badges['/habits'] ?? null },
    { path: '/apps', icon: 'apps', label: t('apps'), badge: null },
  ].filter(m => !inNav.has(m.path));

  return (
    <FrameDensity.Provider value="slim">
    <div className="screen dash">
      <div className="col col-a">
        <PixelFrame theme={fr(el.dashLevel)} scale={1} className="card level-card">
          <div className="level-main">
            <button type="button" className="level-tap" aria-label={t('experiencePoints')} onClick={() => { setPop(null); setWhy({ text: lvShown >= MAX_LEVEL ? `${t('max')}\n${t('xpTotal', { n: xpShown })}` : `${t('xpToGo', { n: left })}\n${t('xpTotal', { n: xpShown })}`, key: Date.now() }); }}>
              <div className="row between"><span>{t('level').toUpperCase()} {lvShown}</span></div>
              <div ref={levelBar} className="level-bar">
                <PixelProgressBar value={progressToNextLevel(lvShown, xpShown)} max={1} look={bars.xp} label={t('experiencePoints')} />
                {rush && <b key={rush.key} className="xp-gain" aria-hidden>+{rush.gain} XP</b>}
              </div>
            </button>
          </div>
          <button type="button" className="cal-tile level-trophy" onClick={() => navigate('/achievements')} aria-label={t('trophies')}>
            <Icon name="thropy" size={48} />
            {badges['/achievements'] && <span className="menu-badge"><Chip color="#b6a432">{badges['/achievements']}</Chip></span>}
          </button>
        </PixelFrame>

        <div className="stats3">
          <StatBox stat="body" value={stats.body} frame={el.dashBody} onLongPress={() => navigate('/apps/exercise')} tip={t('holdBodyTip')} />
          <StatBox stat="mind" value={stats.mind} frame={el.dashMind} onLongPress={() => navigate('/apps/mindmap')} tip={t('holdMindTip')} />
          <StatBox stat="soul" value={stats.soul} frame={el.dashSoul} onLongPress={() => navigate('/apps/notes')} tip={t('holdSoulTip')} />
        </div>

        <PixelFrame theme={fr(el.dashPen)} scale={1} className="card pen-card">
          {(egg && !game) || penFlags.has("classic") ? <><PenScene /><PenPond /></> : <><NativePen />{game ? null : build ? <CatalogTools entry={build} close={() => setBuild(null)} /> : <PenBuilder />}</>}
          <PenFull playing={!!game} startFull={!!build} />
          <div className="pen-row" ref={penRowRef}>
            {trading ? <TradeSlot emotion={emotion} deal={deal} side="left" /> : <div className="pen-slots" />}
            {egg ? <EggPen knocks={story.knocks} knockKey={knock?.at ?? 0} talking={talking} /> : <BobrPen stage={bobrStage(stats.level)} emotion={emotion} onBobr={() => { if (trading) setTrading(false); else setStep(v => (v ? null : 'main')); }} bobrLabel={t('trade')} bobrOn={trading || !!step} talking={talking} choice={{ open: !!step && !trading && !game, items: discItems, onClose: () => setStep(null) }} onSign={penSet.sign ? () => navigate('/start') : undefined} signLabel={t('startHere')} />}
            {trading ? <TradeSlot emotion={emotion} deal={deal} side="right" /> : <div className="pen-slots" />}
          </div>
          <div className="pen-needs">
            <PixelFrame theme={fr(el.dashHunger)} scale={1} className="card"><div className="meter"><span>{t('hunger').toUpperCase()}</span><PixelProgressBar value={hunger} max={1} look={bars.hunger} scale={1} label={t('hunger')} /></div></PixelFrame>
            <PixelFrame theme={fr(el.dashHappiness)} scale={1} className="card"><div className="meter"><span>{t('happiness').toUpperCase()}</span><PixelProgressBar value={happiness} max={1} look={bars.happiness} scale={1} label={t('happiness')} /></div></PixelFrame>
          </div>
          <div className="pen-inv"><Inventory overlay emotion={emotion} frame={el.dashInventory} onStoneHold={playStone} stoneCost={PLAY_COST_STONE} paidAt={paidAt} /></div>
          {trading && willTrade(emotion) && <TradeBar deal={deal} />}
          {game && penCard && <PenGame card={penCard} play={game} onClose={() => { const cue = GAME_CUE[game.kind]; if (cue) actions.react(cue); setGame(null); }} />}
          {pop && <div key={pop.at} className="mood-pop" role="status">{pop.text}</div>}
          {bubbleStage ? <BobrBubble key="stage" kind="stage" live text={stg.ready ? t('penFly') : t('penLoading', { n: Math.round(stg.progress * 100) })} label={t('world')} onClick={() => { if (stg.ready) flyGo(); }} />
            : bubbleKnock ? <BobrBubble key={`knock${knock!.at}`} kind="stage" text={t(`st.fiveKnocks.${Math.min(4, knock!.n - 1)}` as Parameters<typeof t>[0], names)} label={t('storyStarwatcher')} onClick={() => setKnock(null)} onDismiss={() => setKnock(null)} />
            : bubbleReact ? <BobrBubble key={`react${reaction!.at}`} kind="event" text={t(cueLine(reaction!.cue, bobrStage(stats.level), reaction!.at).key as Parameters<typeof t>[0], names)} label={t('chatButton')} onClick={openChat} />
            : bubbleXp ? <BobrBubble key={`xp${why!.key}`} kind="xp" text={why!.text} label={t('chatButton')} onClick={openChat} onDismiss={() => setWhy(null)} /> : bubblePlan ? <BobrBubble key={`plan${say.slot}`} kind={box.kind} text={boxText} label={t('planner')} onClick={() => (box.to === '/chat' ? openChat() : navigate(box.to))} onDismiss={() => setHushed(say.slot)} /> : bubbleLine && line && <BobrBubble key={say.slot} text={lineText} label={egg ? t('storyStarwatcher') : t('chatButton')} onClick={openChat} onDismiss={() => setHushed(say.slot)} />}
          {stg.id && !stg.go && stg.ready && !game && <PixelFrame as="button" theme="green_ornate" scale={1} className="pen-fly" onClick={flyGo} aria-label={t('penFly')}>{t('penFly')}</PixelFrame>}
          {rush && <XpStars key={rush.key} gain={rush.gain} from={penCard} to={levelBar.current} />}
        </PixelFrame>
      </div>

      <div className="col col-b">
        <nav className="menu-grid" aria-label={t('mainNav')}>
          {menu.map(m => BIG_ICON[m.icon] ? (
            <button key={m.path} type="button" className="cal-tile" onClick={() => navigate(m.path)} aria-label={m.label}>
              <Icon name={m.icon} size={BIG_ICON[m.icon]} />
              {m.badge && <span className="menu-badge"><Chip color="#b6a432">{m.badge}</Chip></span>}
            </button>
          ) : (
            <PixelFrame key={m.path} as="button" theme={fr(el.dashMenu)} scale={1} className="menu-tile" onClick={() => navigate(m.path)}>
              <Icon name={m.icon} size={32} />
              <span>{m.label}</span>
              {m.badge && <span className="menu-badge"><Chip color="#b6a432">{m.badge}</Chip></span>}
            </PixelFrame>
          ))}
        </nav>
      </div>
    </div>
    {due && !game && !dialogUp && !(due === 'firstWords' && knockUp) && <StoryScene key={due} scene={due} name={userName || t('saysFriend')} onDone={() => actions.seeScene(due)} />}
    </FrameDensity.Provider>
  );
}
