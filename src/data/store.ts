import type { Draft } from '../maluch/editor';
import {
  addXP, cleanCount, initialStats, emotionNow, BERRY_TREAT_MS, happinessNow, hungerAt, tradeFor, willTrade, type ItemId, canRefund, revokeTaskCompletion, UNDO_WINDOW_MS, applyTaskCompletion, calculateXP, checkAchievements, isConditionMet, bumpCount, completeHabit as completeHabitRule, cleanTarget, effectiveStreak,
  MAX_CATEGORIES, setSlotTime, placeInList, withoutGroup, categoryNameFree, cleanCategoryName, isCategoryFrame, DEFAULT_CATEGORY_FRAME, completedToday, moveInList, TASK_CHEER_MS, COLLECT_CHEER_MS, GAME_CHEER_MS, MISCHIEF_MS, cleanTag, retag, habitReward, QUICK_START_MS, applyReward, applyRound, setWnLevel as setWnLevelSave, applyRhythm, applyBreakrite, applyMaluch, applyMaluchCustom, saveMaluchCustom, deleteMaluchCustom, applyMaluchFar, applyMaluchPipe, earnMaluch, buyMaluchPart, pickMaluchWheel, pickMaluchCar, COINS_FIRST, COINS_FASTER, type MaluchPart, cleanSensitivity, cleanGameSpeed, cleanCustom, MAX_CUSTOM, BREAKRITE_PADDLES, BREAKRITE_BALLS, type BreakriteCustom, type BreakriteReport, type BreakriteRun, COURSE_PASS_PCT, nextRhythmLevel, type RhythmResult, type RhythmCue, readLesson as readLessonSave, unitResult, finishMind, addChallenge, setChallenge, clearChecked, setFix, type Challenge, revokeReward, type RoundResult, eventReward, cleanEvent, MAX_WORKOUTS, MAX_EXERCISES, PUSHUPS, repBonusPoints, elapsedMs, newExercise, cleanWorkoutName, workoutBodyPoints, REST_CHOICES, type WeightUnit, type PlannedExercise, type Workout, placeEvent, resizeEvent, repeatEvents, seriesFrom, addDays, dayDiff, moveHabit, type HabitPlan, type Span, type RemindLead, MAX_EVENTS, pruneShortlist, shortlistWith, type NewEvent, cleanMapName, MAX_MIND_MAPS, MAX_NOTES, newNote, cleanNoteTitle, cleanNoteBody, type Note, clampNoteSize, isHexColor, normalizeRuns, runsText, type Run, type NoteAlign, cleanAligns, newMindMap, duplicateMap, type MindMap, MAX_LEVELS, MAX_WORLDS, newSavedWorld, newMoonWorld, type SavedWorld, type Block, statRewards, calculateRewards, recordGame, type RockResult, type Rewards, type Category, type Frequency, type Habit, type Priority, type Task,
} from '../domain';
import type { LakeMapId } from '../domain';
import { knock, markSeen, dayStart, returnCue, type SceneId } from '../domain/story';
import type { Cue } from '../domain/bobrLines';
import { MOON_N } from '../domain/cube';
import type { GenParams } from '../domain/genparams';
import { catchBird } from '../domain/birdCollection';
import { landFish } from '../domain/fishing';
import { sanitizePen } from '../domain/penSettings';
import { calendarDay, growSpec, harvest as harvestPlant, plant as plantGrow, settleGrowth } from '../domain/flora/growth';
import { addNote, type FieldAct } from '../domain/fieldNotes';
import { MAX_DIG_EDITS, VALLEY_PW, validDig, type DigEdit, MAX_FURNISHINGS, MAX_PLACED, type Colonies, type Furnishing, sanitizePaid, shortOf, wrapValley, TOMBSTONE_KIND as VALLEY_TOMB, type Built } from '../domain/valley';
import type { Cost } from '../domain/catalog';
import { noteXp } from './xpWhy';
import { defaultState, MAX_TOMBSTONES, type AppEvent, type AppState, type ChatMessage } from './state';
import { newId } from './id';
import { sealed, tracked } from './track';
import { STORAGE_KEY, browserKV, exportJSON, importJSON, readSaved, sanitizeChat, saveState, type KV } from './storage';

export interface NewTask {
  title: string; category: Category; priority: Priority; difficulty: number;
  description?: string; dueDate?: number; tags?: string[]; estimatedDuration?: number;
  /** extra core attributes the task trains (each +1 stat), besides its category */
  coreAttributes?: Category[];
  /** ids of its custom categories */
  groups?: string[];
  /** time of day on its due date (minutes after midnight) */
  scheduledTime?: number;
  /** id of the Start Here suggestion it came from */
  origin?: string;
}
export interface NewHabit { title: string; category: Category; frequency: Frequency; description?: string; origin?: string; /** ids of its custom categories */ groups?: string[]; /** weekly or monthly: on how many days of the period (unset = 1) */ target?: number }

export function createStore(kv: KV | null = browserKV(), clock: () => number = Date.now, genId: () => string = newId) {
  const first = readSaved(kv, clock());
  let state: AppState = first.state;
  /** The save on this device was written by a newer version of the app: keep working in memory, but never write over it (a reload brings the newer app). */
  let saveBlocked = first.problem === 'newer';
  const openedAt = clock();
  /** The quick start bonus is for the first habit ticked in a session. */
  let quickStartUsed = false;
  let events: AppEvent[] = [];
  /**
   * What Bóbr is reacting to right now (not saved): something just happened (a task, a level-up, a stick picked up, a game over) and
   * Home shows his line for it. When several happen at once the one that matters most stays (REACT_RANK).
   */
  let reaction: { cue: Cue; at: number; habit?: boolean } | null = null;
  const REACT_RANK: Partial<Record<Cue, number>> = { levelUp: 5, achievement: 4, brokenStreak: 3, restart: 3, moonrock: 3, bird: 2 };
  const react = (cue: Cue) => {
    const now = clock();
    if (reaction && now - reaction.at < 1000 && (REACT_RANK[reaction.cue] ?? 1) > (REACT_RANK[cue] ?? 1)) return;
    reaction = { cue, at: now };
  };
  /** Back after a gap (Home said so): the next thing finished is "the first completion back". */
  let cameBack = false;
  /**
   * Completions offered for undo (transient, not saved), oldest first; the bar offers the last one, until its `until`. Taking it back
   * offers the one before it if that one's 10 s are not over. A habit keeps how it was before, which is why only the last one can be undone.
   */
  type UndoEntry = { taskId: string; until: number } | { habitId: string; prev: Habit; prevStats: AppState['stats']; prevQuick: boolean; until: number };
  let undoStack: UndoEntry[] = [];
  const topUndo = (): UndoEntry | null => undoStack[undoStack.length - 1] ?? null;
  /** Drop the entries whose time is over and give the last one that is left. */
  const dropUndo = (match: (e: UndoEntry) => boolean) => { const now = clock(); undoStack = undoStack.filter(e => !match(e) && e.until >= now).slice(-5); };
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach(l => l());
  /** The last write did not fit (storage full or refused): what is on screen is not saved. */
  let saveFailed = false;
  const write = (s: AppState) => { const ok = saveState(kv, s); saveFailed = !!kv && !ok; return ok || !kv; };
  /** A change made here: it is stamped, and what it removed is remembered. */
  function set(next: AppState) { state = tracked(state, next, clock(), genId); if (!saveBlocked) write(state); emit(); }
  /** the pen settings as saved, completed with their defaults */
  const pen0 = () => sanitizePen(state.settings.pen);
  /** A whole save arriving from elsewhere, written first: when it cannot be stored nothing changes. */
  function commit(next: AppState): boolean {
    if (saveBlocked || !write(next)) { saveFailed = false; return false; }
    noteXp('sync', next.stats.totalExperiencePoints - state.stats.totalExperiencePoints);
    state = next; emit(); return true;
  }
  const pushEvents = (...e: AppEvent[]) => {
    events = [...events, ...e];
    for (const x of e) if (x.type === 'levelUp') react('levelUp'); else if (x.type === 'achievement') react('achievement');
    // Bóbr reacts: cheers at a finished task or habit, plays about at a level-up or an achievement (state is saved by the set() that follows)
    const now = clock(), b = state.bobr;
    const cheer = e.some(x => x.type === 'taskComplete'), play = e.some(x => x.type === 'levelUp' || x.type === 'achievement');
    if (cheer || play) state = { ...state, bobr: { ...b, ...(cheer ? { treatUntil: Math.max(b.treatUntil ?? 0, now + TASK_CHEER_MS), happiness: 1, happinessAt: now } : {}), ...(play ? { mischiefUntil: now + MISCHIEF_MS } : {}) } };
  };

  /** Bóbr is glad (excited for `ms`, and `joy` of happiness back at once, starting his happy time over). Changes `state.bobr` in place, like pushEvents does: the set() that follows saves it. */
  const cheerBobr = (ms: number, joy: number) => {
    const now = clock(), b = state.bobr;
    state = { ...state, bobr: { ...b, treatUntil: Math.max(b.treatUntil ?? 0, now + ms), happiness: Math.min(1, happinessNow(b, now) + joy), happinessAt: now } };
  };

  // Every trophy this device has ever unlocked (id -> time), kept in a key of its own. Whatever replaces the save (another tab, a cloud copy written by a device that had not seen the
  // unlock) cannot make a trophy unlock, and pop up, a second time: the ledger puts it back first.
  const LEDGER_KEY = `${STORAGE_KEY}:unlocked`;
  const ledger: Record<string, number> = (() => { try { const v = JSON.parse(kv?.getItem(LEDGER_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } })();
  const remember = (list: { id: string; unlocked: boolean; unlockedAt: number | null }[]) => {
    let dirty = false;
    for (const a of list) if (a.unlocked && !(a.id in ledger)) { ledger[a.id] = a.unlockedAt ?? 0; dirty = true; }
    if (dirty && !saveBlocked) try { kv?.setItem(LEDGER_KEY, JSON.stringify(ledger)); } catch { /* no room: the save itself still has them */ }
  };
  remember(state.achievements);

  const achCtx = (s: AppState) => ({ stats: s.stats, maxHabitStreak: s.habits.reduce((m, h) => Math.max(m, h.streak, h.bestStreak), 0), rock: s.rockGame.stats, lakes: s.lakesFlown, orbits: s.orbitsReached, quiz: s.quiz, rhythm: s.rhythm, breakrite: s.breakrite, maluch: s.maluch, counts: s.counts, bobr: s.bobr, plannerDone: s.planner.events.filter(e => e.done).length, worlds: s.worlds.list, birds: s.birds, fish: s.fish, field: s.valley.field });
  /** A save as it is opened: every trophy it already qualifies for (or this device has unlocked before) is simply unlocked, without a pop-up. A pop-up is for the moment something becomes true. */
  const settled = (s: AppState): AppState => {
    const ctx = achCtx(s), now = clock();
    let any = false;
    const achievements = s.achievements.map(a => { if (a.unlocked) return a; if (a.id in ledger) { any = true; return { ...a, unlocked: true, unlockedAt: ledger[a.id] || now }; } if (isConditionMet(a.condition, ctx)) { any = true; return { ...a, unlocked: true, unlockedAt: now }; } return a; });
    return any ? { ...s, achievements } : s;
  };
  state = settled(state);
  remember(state.achievements);

  /** Re-evaluate achievements against the given state, record unlock events (only for what was not already true before this change: what a save lost and gets back unlocks quietly). */
  function withAchievements(s: AppState): AppState {
    const before = achCtx(state);
    const known = s.achievements.map(a => (!a.unlocked && a.id in ledger ? { ...a, unlocked: true, unlockedAt: ledger[a.id] || null } : a));
    s = { ...s, achievements: known };
    const r = checkAchievements(s.achievements, achCtx(s), clock());
    const loud = r.newlyUnlocked.filter(a => !isConditionMet(a.condition, before));
    loud.forEach(a => pushEvents({ type: 'achievement', achievement: a }));
    remember(r.achievements);
    return { ...s, achievements: r.achievements, ...(loud.length ? { bobr: { ...s.bobr, mischiefUntil: state.bobr.mischiefUntil } } : {}) };   // pushEvents above made him playful (only that is taken over: the action may have changed the rest of him)
  }

  function editWorkout(id: string, f: (w: Workout) => Workout) {
    set({ ...state, exercise: { ...state.exercise, workouts: state.exercise.workouts.map(w => (w.id === id ? f(w) : w)) } });
  }

  const actions = {
    // ---- tasks
    addTask(input: NewTask): Task {
      const now = clock();
      const task: Task = {
        id: genId(), title: input.title.trim(), category: input.category, description: input.description,
        priority: input.priority, difficulty: input.difficulty, completed: false,
        experienceReward: calculateXP(input.priority, input.difficulty),
        statRewards: statRewards(input.coreAttributes ?? [], input.category),
        dueDate: input.dueDate, tags: input.tags ?? [], groups: input.groups?.length ? input.groups : undefined, scheduledTime: input.scheduledTime, estimatedDuration: input.estimatedDuration, completionCount: 0, origin: input.origin, createdAt: now, updatedAt: now,
      };
      set({ ...state, tasks: [task, ...state.tasks] });
      return task;
    },
    updateTask(id: string, patch: Partial<NewTask>) {
      set({
        ...state,
        tasks: state.tasks.map(t => {
          if (t.id !== id || t.completed) return t; // completed tasks are frozen (rewards already paid)
          const { coreAttributes, ...fields } = patch;
          const m: Task = { ...t, ...fields };
          m.experienceReward = calculateXP(m.priority, m.difficulty);
          if (fields.category || coreAttributes) m.statRewards = statRewards(coreAttributes ?? [], m.category);
          return { ...m, updatedAt: clock() };
        }),
      });
    },
    /** Rename a tag on every task (an existing name merges); an empty new name removes the tag. */
    renameTag(from: string, to: string) {
      const clean = cleanTag(to);
      set({ ...state, tasks: state.tasks.map(t => (t.tags.includes(from) ? { ...t, tags: retag(t.tags, from, clean), updatedAt: clock() } : t)) });
    },
    deleteTag(tag: string) { actions.renameTag(tag, ''); },
    /** Custom task categories: a name and a frame. Returns the new id, or null when the name is empty, taken or the list is full. */
    addCategory(name: string, frame: string): string | null {
      const list = state.categories;
      if (list.length >= MAX_CATEGORIES || !categoryNameFree(list, name)) return null;
      const id = genId();
      set({ ...state, categories: [...list, { id, name: cleanCategoryName(name), frame: isCategoryFrame(frame) ? frame : DEFAULT_CATEGORY_FRAME }] });
      return id;
    },
    /** Rename a category and/or change its frame; false when the name is empty or already taken. */
    updateCategory(id: string, patch: { name?: string; frame?: string }): boolean {
      const cur = state.categories.find(c => c.id === id);
      if (!cur) return false;
      if (patch.name !== undefined && !categoryNameFree(state.categories, patch.name, id)) return false;
      const next = { ...cur, ...(patch.name !== undefined ? { name: cleanCategoryName(patch.name) } : {}), ...(patch.frame !== undefined && isCategoryFrame(patch.frame) ? { frame: patch.frame } : {}) };
      set({ ...state, categories: state.categories.map(c => (c.id === id ? next : c)) });
      return true;
    },
    /** Delete a category; its tasks and habits stay, just without one. */
    deleteCategory(id: string) {
      const now = clock();
      set({ ...state, categories: state.categories.filter(c => c.id !== id), tasks: state.tasks.map(t => (t.groups?.includes(id) ? { ...t, groups: withoutGroup(t.groups, id), updatedAt: now } : t)),
        habits: state.habits.map(h => (h.groups?.includes(id) ? { ...h, groups: withoutGroup(h.groups, id), updatedAt: now } : h)) });
    },
    deleteTask(id: string) { set({ ...state, tasks: state.tasks.filter(t => t.id !== id) }); },
    /** Complete a task: pays XP + stats, bumps counters, checks achievements, offers undo. No-op if it is already done. */
    completeTask(id: string) {
      const task = state.tasks.find(t => t.id === id);
      if (!task || task.completed) return;
      const now = clock();
      const done: Task = { ...task, completed: true, completionCount: (task.completionCount ?? 0) + 1, lastCompletedAt: now, lastReward: { xp: task.experienceReward, statRewards: task.statRewards }, updatedAt: now };
      const r = applyTaskCompletion(state.stats, task);
      noteXp('task', r.stats.totalExperiencePoints - state.stats.totalExperiencePoints, task.title);
      react(cameBack ? 'restart' : 'task'); cameBack = false;
      pushEvents({ type: 'taskComplete', taskId: id, xp: task.experienceReward });
      if (r.leveledUp) pushEvents({ type: 'levelUp', level: r.leveledUp });
      undoStack = [...undoStack, { taskId: id, until: now + UNDO_WINDOW_MS }].slice(-5);
      set(withAchievements({ ...state, stats: r.stats, story: knock(state.story), tasks: state.tasks.map(t => (t.id === id ? done : t)) }));
    },
    /**
     * Untick a completed task so it can be completed again. Within the undo window (10 s) it was a mistake, so the rewards
     * are taken back; later it simply resets and keeps what it paid. Unlocked achievements are never taken away.
     * Returns whether rewards were refunded.
     */
    uncompleteTask(id: string): boolean {
      const task = state.tasks.find(t => t.id === id);
      if (!task || !task.completed) return false;
      const now = clock();
      const refund = canRefund(task, now);
      const reset: Task = { ...task, completed: false, lastReward: undefined, updatedAt: now,
        ...(refund ? { completionCount: Math.max(0, (task.completionCount ?? 1) - 1), lastCompletedAt: undefined } : {}) };
      dropUndo(e => 'taskId' in e && e.taskId === id);
      set({ ...state, stats: refund ? revokeTaskCompletion(state.stats, task.lastReward!) : state.stats, tasks: state.tasks.map(t => (t.id === id ? reset : t)) });
      return refund;
    },
    /** Hide the undo offer without undoing. */
    dismissUndo() { undoStack = []; emit(); },

    // ---- habits
    addHabit(input: NewHabit): Habit {
      const now = clock();
      const habit: Habit = { id: genId(), title: input.title.trim(), category: input.category, frequency: input.frequency, description: input.description?.trim() || undefined, streak: 0, bestStreak: 0, lastCompleted: null, origin: input.origin, groups: input.groups?.length ? input.groups : undefined, ...(cleanTarget(input.frequency, input.target) ? { target: cleanTarget(input.frequency, input.target) } : {}), createdAt: now, updatedAt: now };
      set({ ...state, habits: [habit, ...state.habits] });
      return habit;
    },
    updateHabit(id: string, patch: Partial<NewHabit>) {
      set({ ...state, habits: state.habits.map(h => {
        if (h.id !== id) return h;
        const { target: _t, ...next } = { ...h, ...patch, updatedAt: clock() }, target = cleanTarget(next.frequency, 'target' in patch ? patch.target : h.target);
        const out: Habit = target ? { ...next, target } : next;
        // a new target (or period) changes what the streak counts: work it out again from the days done
        return target !== h.target || next.frequency !== h.frequency ? { ...out, streak: effectiveStreak(out, clock()) } : out;
      }) });
    },
    deleteHabit(id: string) { set({ ...state, habits: state.habits.filter(h => h.id !== id) }); },
    completeHabit(id: string) {
      const h = state.habits.find(x => x.id === id);
      if (!h || completedToday(h, clock())) return; // once per day
      const now = clock(), next = completeHabitRule(h, now);
      const quick = !quickStartUsed && now - openedAt <= QUICK_START_MS;
      const reward = habitReward(h, next.streak, quick);
      const r = applyReward(state.stats, reward.xp, reward.statRewards);
      noteXp('habit', r.stats.totalExperiencePoints - state.stats.totalExperiencePoints, h.title);
      // a streak that lapsed starts again at 1: he notices the gap; a long-kept one is "our usual"
      react(h.streak > 1 && next.streak === 1 ? 'brokenStreak' : cameBack ? 'restart' : next.streak >= 3 ? 'habit2' as Cue : 'habit'); cameBack = false;
      if (reaction) reaction.habit = true;
      undoStack = [...undoStack, { habitId: id, prev: h, prevStats: state.stats, prevQuick: quickStartUsed, until: now + UNDO_WINDOW_MS }].slice(-5);
      quickStartUsed = true;
      pushEvents({ type: 'taskComplete', taskId: id, xp: reward.xp });
      if (r.leveledUp) pushEvents({ type: 'levelUp', level: r.leveledUp });
      set(withAchievements({ ...state, stats: r.stats, story: knock(state.story), habits: state.habits.map(x => (x.id === id ? next : x)) }));
    },
    /** Take back today's completion of a habit within the undo window (10 s): streak, best streak and last-done date go back. Unlocked achievements stay. */
    undoHabit(id: string): boolean {
      const top = topUndo();
      if (!top || !('habitId' in top) || top.habitId !== id || clock() > top.until) return false;
      const { prev, prevStats, prevQuick } = top;
      dropUndo(e => e === top);
      quickStartUsed = prevQuick;
      set({ ...state, stats: prevStats, habits: state.habits.map(x => (x.id === id ? { ...prev, updatedAt: clock() } : x)) });
      return true;
    },

    // ---- stats / inventory / chat / user
    /** Keep the conversation with Bóbr for the next visit (the newest CHAT_KEEP messages). */
    setChat(messages: ChatMessage[]) { set({ ...state, chat: sanitizeChat(messages) }); },
    /** Bóbr leaves a line in the conversation (for what happened elsewhere, like a pushup session): it is there the next time the chat opens. */
    bobrSays(text: string) { set({ ...state, chat: sanitizeChat([...state.chat, { id: `${clock().toString(36)}-${genId()}`, type: 'NORMAL', fromBobr: true, text, at: clock() }]) }); },
    addXP(xp: number) {
      const r = addXP(state.stats, xp);
      if (r.leveledUp) pushEvents({ type: 'levelUp', level: r.leveledUp });
      set(withAchievements({ ...state, stats: r.stats }));
    },
    addItem(itemId: string, amount = 1) {
      if (amount > 0) cheerBobr(COLLECT_CHEER_MS, 0.25);   // (picking something up, in the pen or in the world, makes him glad)
      if (amount > 0 && (itemId === 'stick' || itemId === 'stone')) react(itemId);
      if (amount > 0 && itemId === 'moonrock' && !(state.inventory.moonrock ?? 0)) react('moonrock');   // (the first one: none in the bag yet)
      set({ ...state, inventory: { ...state.inventory, [itemId]: cleanCount((state.inventory[itemId] ?? 0) + amount) } });
    },
    /** Bóbr reacts to something that happened on a screen (a game over, a flight, an eclipse): Home shows his line for it. */
    react(cue: Cue) { react(cue); emit(); },
    /** A story scene was played to the end. */
    seeScene(id: SceneId) { set({ ...state, story: markSeen(state.story, id) }); },
    /** The app was opened today: after a gap he says so, and the next thing finished is the first one back. Once per day. */
    visit() {
      const now = clock(), today = dayStart(now);
      if (state.story.lastSeenDay === today) return;
      const cue = returnCue(state.story.lastSeenDay, now);
      if (cue) { react(cue); cameBack = true; }
      set({ ...state, story: { ...state.story, lastSeenDay: today } });
    },
    /** Tapping a spawned item. */
    collectItem(itemId: ItemId) { actions.addItem(itemId, 1); },
    /** Feed one hay to a hungry Bóbr: hunger timer resets, happiness refills. */
    feedBobr(): boolean {
      const now = clock(), b = state.bobr;
      if (hungerAt(b.lastInteraction, now) < 0.8 || (state.inventory.hay ?? 0) < 1) return false;
      react('hay');
      set(withAchievements({ ...state, inventory: { ...state.inventory, hay: state.inventory.hay - 1 },
        bobr: { ...b, lastInteraction: now, happiness: 1, happinessAt: now, feedings: b.feedings + 1 } }));
      return true;
    },
    /** Give Bóbr a berry (picked in the world). A treat, so he takes one any time: hunger resets, happiness refills and he is excited for a while. */
    feedBerry(): boolean {
      const now = clock(), b = state.bobr;
      if ((state.inventory.berry ?? 0) < 1) return false;
      react('berry');
      set(withAchievements({ ...state, inventory: { ...state.inventory, berry: state.inventory.berry - 1 },
        bobr: { ...b, lastInteraction: now, happiness: 1, happinessAt: now, feedings: b.feedings + 1, treatUntil: now + BERRY_TREAT_MS } }));
      return true;
    },
    /** Accept Bóbr's current offer (give `request`, get `offer`). Happiness +20%. */
    trade(): boolean {
      const now = clock(), b = state.bobr, t = tradeFor(now);
      const happiness = happinessNow(b, now);
      if (!willTrade(emotionNow(b, now))) return false;
      if ((state.inventory[t.request] ?? 0) < 1) return false;
      set(withAchievements({ ...state,
        inventory: { ...state.inventory, [t.request]: state.inventory[t.request] - 1, [t.offer]: cleanCount((state.inventory[t.offer] ?? 0) + 1) },
        bobr: { ...b, happiness: Math.min(1, happiness + 0.2), happinessAt: now, trades: (b.trades ?? 0) + 1 } }));
      return true;
    },
    /** Pay the stone it costs to play again. Returns false (and takes nothing) when there is not enough. */
    spendStone(n: number): boolean {
      if ((state.inventory.stone ?? 0) < n) return false;
      set({ ...state, inventory: { ...state.inventory, stone: state.inventory.stone - n } });
      return true;
    },
    // ---- Bóbr's valley (domain/valley.ts)
    /** Furnish an entrance's room (free); returns the new id. */
    roomPlace(room: number, entry: string, x: number, y: number, flip = false): string | null {
      const list = state.valley.rooms?.[room] ?? [];
      if (!Number.isFinite(x) || !Number.isFinite(y) || list.length >= MAX_FURNISHINGS) return null;
      const id = genId(), f: Furnishing = { id, entry, x: Math.max(-400, Math.min(400, x)), y: Math.max(-240, Math.min(160, y)), ...(flip ? { flip: true as const } : {}), at: clock() };
      set({ ...state, valley: { ...state.valley, rooms: { ...state.valley.rooms, [room]: [...list, f] } } });
      return id;
    },
    /** Put back something taken away (undo): same id, and its tombstone is forgotten. */
    buildRestore(b: Built): boolean {
      if (state.valley.placed.some(p => p.id === b.id) || state.valley.placed.length >= MAX_PLACED) return false;
      set({ ...state, deleted: state.deleted.filter(d => !(d.kind === VALLEY_TOMB && d.id === b.id)), valley: { ...state.valley, placed: [...state.valley.placed, { ...b, at: clock() }] } });
      return true;
    },
    roomRestore(room: number, f: Furnishing): boolean {
      const list = state.valley.rooms?.[room] ?? [];
      if (list.some(g => g.id === f.id) || list.length >= MAX_FURNISHINGS) return false;
      set({ ...state, valley: { ...state.valley, rooms: { ...state.valley.rooms, [room]: [...list, { ...f, at: clock() }] } } });
      return true;
    },
    /** Move something in a room. */
    roomMove(room: number, id: string, x: number, y: number) {
      const list = state.valley.rooms?.[room];
      if (!list?.some(f => f.id === id) || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const next = list.map((f): Furnishing => f.id === id ? { ...f, x: Math.max(-400, Math.min(400, x)), y: Math.max(-240, Math.min(160, y)), at: clock() } : f);
      set({ ...state, valley: { ...state.valley, rooms: { ...state.valley.rooms, [room]: next } } });
    },
    roomRemove(room: number, id: string): boolean {
      const list = state.valley.rooms?.[room];
      if (!list?.some(f => f.id === id)) return false;
      set({ ...state, valley: { ...state.valley, rooms: { ...state.valley.rooms, [room]: list.filter(f => f.id !== id) } } });
      return true;
    },
    /** Something the player watched an animal do, or evidence they found of it (domain/fieldNotes.ts): the notebook grows, and the wildlife trophies are checked. */
    fieldNote(species: string, act: FieldAct | null, rare = false) {
      const field = addNote(state.valley.field, species, act, clock(), rare);
      set(withAchievements({ ...state, valley: { ...state.valley, field } }));
    },
    editSoil(id: number, edits: DigEdit[]) {
      if (!Number.isInteger(id) || id < 0 || id >= VALLEY_PW || edits.length > MAX_DIG_EDITS || !edits.every(validDig)) return false;
      const excavations = { ...state.valley.excavations, [id]: { at: clock(), edits } };
      set({ ...state, valley: { ...state.valley, excavations } });
      return true;
    },
    savePenColonies(changes:Colonies) {
      const colonies={...state.valley.colonies};
      let changed=false;
      for(const [id,c] of Object.entries(changes)){
        if(!colonies[+id]||colonies[+id].at<=c.at){colonies[+id]=c;changed=true;}
      }
      if(changed)set({...state,valley:{...state.valley,colonies}});
    },
    /** Where Bóbr is along the valley, kept as he walks (an open pen saves it now and then). */
    setValleyPos(x: number) {
      if (!Number.isFinite(x)) return;
      const pos = wrapValley(x);
      if (Math.abs(pos - state.valley.pos) < 0.01) return;
      set({ ...state, valley: { ...state.valley, pos } });
    },
    /** Send Bóbr somewhere along the valley (the map): an open pen moves him there. */
    travel(x: number) {
      if (!Number.isFinite(x)) return;
      set({ ...state, valley: { ...state.valley, pos: wrapValley(x), trip: state.valley.trip + 1 } });
    },
    /** Build something: pay `cost` from the bag and stand it at `x`, `depth`. Returns its id, or null (and takes nothing) when the bag is short or the valley is full. */
    buildPlace(entry: string, cost: Cost, x: number, depth: number, flip = false): string | null {
      if (!Number.isFinite(x) || !Number.isFinite(depth) || state.valley.placed.length >= MAX_PLACED) return null;
      if (Object.keys(shortOf(cost, state.inventory)).length) return null;
      const inventory = { ...state.inventory };
      const paid = sanitizePaid(cost);
      for (const [id, n] of Object.entries(paid)) inventory[id] = cleanCount((inventory[id] ?? 0) - (n ?? 0));
      const id = genId();
      const built: Built = { id, entry, x: wrapValley(x), depth: Math.min(1, Math.max(0, depth)), ...(flip ? { flip: true } : {}), paid, at: clock() };
      set({ ...state, inventory, valley: { ...state.valley, placed: [...state.valley.placed, built] } });
      return id;
    },
    /** Move something built (or turn it round). */
    buildMove(id: string, x: number, depth: number, flip?: boolean) {
      if (!Number.isFinite(x) || !Number.isFinite(depth) || !state.valley.placed.some(p => p.id === id)) return;
      const placed = state.valley.placed.map((p): Built => {
        if (p.id !== id) return p;
        const { flip: was, ...rest } = p, turned = flip ?? !!was;
        return { ...rest, x: wrapValley(x), depth: Math.min(1, Math.max(0, depth)), ...(turned ? { flip: true } : {}), at: clock() };
      });
      set({ ...state, valley: { ...state.valley, placed } });
    },
    /** Take something built away: all it cost goes back in the bag. */
    buildRemove(id: string): boolean {
      const p = state.valley.placed.find(q => q.id === id);
      if (!p) return false;
      const inventory = { ...state.inventory };
      for (const [k, n] of Object.entries(p.paid)) inventory[k] = cleanCount((inventory[k] ?? 0) + (n ?? 0));
      const deleted = [...state.deleted, { kind: VALLEY_TOMB, id, at: clock() }].slice(-MAX_TOMBSTONES);
      set({ ...state, inventory, deleted, valley: { ...state.valley, placed: state.valley.placed.filter(q => q.id !== id) } });
      return true;
    },
    /** Pay BCOINs (Faunarite's "show all"). Returns false (and takes nothing) when there are not enough. */
    spendCoin(n: number): boolean {
      if ((state.inventory.bcoin ?? 0) < n) return false;
      set({ ...state, inventory: { ...state.inventory, bcoin: state.inventory.bcoin - n } });
      return true;
    },
    /** A rock-throwing game ended: save it, pay the item drops (no XP, no stat points), check achievements. */
    finishRockGame(result: RockResult): { rewards: Rewards; newHighScore: boolean } {
      cheerBobr(GAME_CHEER_MS, 1);
      const now = clock();
      const rewards = calculateRewards(result.score, result.level, result.targetsHit, result.mode);
      const newHighScore = result.score > 0 && result.score > state.rockGame.stats.highScore;
      const inventory = { ...state.inventory };
      for (const id of rewards.items) inventory[id] = (inventory[id] ?? 0) + 1;
      set(withAchievements({
        ...state,
        inventory, rockGame: recordGame(state.rockGame, result, genId(), now),
      }));
      return { rewards, newHighScore };
    },
    addChat(msg: Omit<ChatMessage, 'id' | 'at'>) {
      set({ ...state, chat: [...state.chat, { ...msg, id: genId(), at: clock() }].slice(-200) });
    },
    /** Sanctuary: keep the unsaved work so leaving the screen never loses it. */
    setSanctuaryDraft(draft: Block[]) { set({ ...state, sanctuary: { ...state.sanctuary, draft } }); },
    /** Save the blocks as a named level (same name = overwrite). Returns the level id, or null when the list is full. */
    saveSanctuaryLevel(name: string, blocks: Block[]): string | null {
      const clean = name.trim().slice(0, 40) || 'Level';
      const levels = state.sanctuary.levels, same = levels.find(l => l.name.toLowerCase() === clean.toLowerCase());
      if (!same && levels.length >= MAX_LEVELS) return null;
      const lvl = { id: same?.id ?? genId(), name: clean, blocks, updatedAt: clock() };
      set(withAchievements({ ...state, counts: same ? state.counts : bumpCount(state.counts, 'levels'), sanctuary: { ...state.sanctuary, levels: same ? levels.map(l => (l.id === same.id ? lvl : l)) : [...levels, lvl] } }));
      return lvl.id;
    },
    deleteSanctuaryLevel(id: string) { set({ ...state, sanctuary: { ...state.sanctuary, levels: state.sanctuary.levels.filter(l => l.id !== id) } }); },
    /** Mind maps: make an empty one. Returns its id, or null when the list is full. */
    createMindMap(name: string): string | null {
      if (state.mindMaps.list.length >= MAX_MIND_MAPS) return null;
      const m = newMindMap(genId(), name, clock());
      set(withAchievements({ ...state, counts: bumpCount(state.counts, 'maps'), mindMaps: { list: [...state.mindMaps.list, m] } }));
      return m.id;
    },
    /** Save an edit of a mind map (its boxes and links, or a new name). */
    updateMindMap(id: string, patch: Partial<Pick<MindMap, 'name' | 'nodes' | 'links'>>) {
      const { name, ...rest } = patch;
      const clean = name === undefined ? {} : { name: cleanMapName(name) || 'Mind map' };
      set(withAchievements({ ...state, counts: rest.nodes ? bumpCount(state.counts, 'map_nodes', rest.nodes.length) : state.counts, mindMaps: { list: state.mindMaps.list.map(m => (m.id === id ? { ...m, ...rest, ...clean, updatedAt: clock() } : m)) } }));
    },
    /** Copy a mind map (boxes, links and all) under a new name. Returns the copy's id, or null when the list is full or the map is gone. */
    duplicateMindMap(id: string, name: string): string | null {
      const m = state.mindMaps.list.find(x => x.id === id);
      if (!m || state.mindMaps.list.length >= MAX_MIND_MAPS) return null;
      const copy = duplicateMap(m, genId(), name, clock());
      set(withAchievements({ ...state, counts: bumpCount(state.counts, 'maps'), mindMaps: { list: [...state.mindMaps.list, copy] } }));
      return copy.id;
    },
    deleteMindMap(id: string) { set({ ...state, mindMaps: { list: state.mindMaps.list.filter(m => m.id !== id) } }); },
    /** Notes: make an empty one. Returns its id, or null when the list is full. */
    createNote(title: string): string | null {
      if (state.notes.list.length >= MAX_NOTES) return null;
      const n = newNote(genId(), title, clock());
      set(withAchievements({ ...state, counts: bumpCount(state.counts, 'notes'), notes: { list: [...state.notes.list, n] } }));
      return n.id;
    },
    /** Save an edit of a note (its title or body). */
    updateNote(id: string, patch: Partial<Pick<Note, 'title' | 'body' | 'size'>> & { color?: string | null; aligns?: NoteAlign[]; runs?: Run[] }) {
      let runsPatch = {};
      if (patch.runs) {
        const runs = normalizeRuns(patch.runs);
        const formatted = runs.some(r => r.s !== undefined || r.c !== undefined);
        runsPatch = { body: runsText(runs), runs: formatted ? runs : undefined };
      }
      const clean = { ...(patch.title === undefined ? {} : { title: cleanNoteTitle(patch.title) }), ...(patch.body === undefined ? {} : { body: cleanNoteBody(patch.body), runs: undefined }), ...(patch.size === undefined ? {} : { size: clampNoteSize(patch.size) }), ...(patch.aligns === undefined ? {} : { aligns: cleanAligns(patch.aligns) }), ...(patch.color === undefined ? {} : { color: patch.color && isHexColor(patch.color) ? patch.color.toLowerCase() : undefined }), ...runsPatch };
      set({ ...state, notes: { list: state.notes.list.map(n => (n.id === id ? { ...n, ...clean, updatedAt: clock() } : n)) } });
    },
    deleteNote(id: string) { set({ ...state, notes: { list: state.notes.list.filter(n => n.id !== id) } }); },
    // ---- exercise tracker
    /** Begin a workout, optionally with its exercises planned (a preset). Returns the id; if one is already running that one is returned instead. Null when the history is full. */
    startWorkout(name?: string, planned: PlannedExercise[] = []): string | null {
      const open = state.exercise.workouts.find(w => !w.completed);
      if (open) return open.id;
      if (state.exercise.workouts.length >= MAX_WORKOUTS) return null;
      const w: Workout = { id: genId(), name: cleanWorkoutName(name), startTime: clock(), completed: false, pausedMs: 0, bodyPointsAwarded: 0, exercises: planned.slice(0, MAX_EXERCISES).map(p => newExercise(() => genId(), p)) };
      set({ ...state, exercise: { ...state.exercise, workouts: [w, ...state.exercise.workouts] } });
      return w.id;
    },
    /** Add an exercise (with its empty sets) to a workout that is still running. */
    addExercise(workoutId: string, planned: PlannedExercise) {
      editWorkout(workoutId, w => (w.completed || w.exercises.length >= MAX_EXERCISES ? w : { ...w, exercises: [...w.exercises, newExercise(() => genId(), planned)] }));
    },
    removeExercise(workoutId: string, exerciseId: string) {
      editWorkout(workoutId, w => (w.completed ? w : { ...w, exercises: w.exercises.filter(e => e.id !== exerciseId) }));
    },
    /** Mark a set done with what was actually lifted or run (reps / kg / ms; left out = keep what it had). */
    completeSet(workoutId: string, exerciseId: string, setId: string, done: { reps?: number; weight?: number; duration?: number } = {}) {
      const now = clock();
      editWorkout(workoutId, w => (w.completed ? w : { ...w, exercises: w.exercises.map(e => (e.id !== exerciseId ? e : { ...e, sets: e.sets.map(s => (s.id !== setId ? s : {
        ...s, ...(done.reps !== undefined ? { reps: done.reps } : {}), ...(done.weight !== undefined ? { weight: done.weight || undefined } : {}), ...(done.duration !== undefined ? { duration: done.duration || undefined } : {}),
        completed: true, completedAt: now })) })) }));
    },
    pauseWorkout(id: string) { const now = clock(); editWorkout(id, w => (w.completed || w.pausedAt !== undefined ? w : { ...w, pausedAt: now })); },
    resumeWorkout(id: string) {
      const now = clock();
      editWorkout(id, w => (w.completed || w.pausedAt === undefined ? w : { ...w, pausedMs: w.pausedMs + Math.max(0, now - w.pausedAt), pausedAt: undefined }));
    },
    /** End a workout: stop the clock, work out the Body points and pay them. Returns the points (0 when it was not running). */
    finishWorkout(id: string): number {
      const w = state.exercise.workouts.find(x => x.id === id);
      if (!w || w.completed) return 0;
      cheerBobr(GAME_CHEER_MS, 1);
      const now = clock(), duration = elapsedMs(w, now), points = workoutBodyPoints(w, duration);
      const done: Workout = { ...w, completed: true, endTime: now, duration, pausedAt: undefined, bodyPointsAwarded: points };
      set(withAchievements({ ...state, counts: bumpCount(state.counts, 'workouts'), stats: { ...state.stats, body: state.stats.body + points }, exercise: { ...state.exercise, workouts: state.exercise.workouts.map(x => (x.id === id ? done : x)) } }));
      return points;
    },
    /** One exercise logged after the fact: a finished workout of its own ("Quick Log"). `minutes` is the time it took (optional). Returns the Body points, or null when the history is full. */
    quickLog(input: { name: string; type: PlannedExercise['type']; minutes?: number; sets?: number; reps?: number; weight?: number }): number | null {
      if (state.exercise.workouts.length >= MAX_WORKOUTS) return null;
      const now = clock(), ms = input.minutes && input.minutes > 0 ? Math.min(input.minutes, 24 * 60) * 60_000 : 0;
      const ex = newExercise(() => genId(), { name: input.name, type: input.type, sets: input.sets ?? 1, reps: input.reps, weight: input.weight });
      ex.sets = ex.sets.map(s => ({ ...s, completed: true, completedAt: now, duration: input.type !== 'WEIGHT_TRAINING' && ms && ex.sets.length === 1 ? ms : undefined }));
      const w: Workout = { id: genId(), name: 'Quick Log', startTime: now - ms, endTime: now, duration: ms, completed: true, pausedMs: 0, bodyPointsAwarded: 0, exercises: [ex] };
      w.bodyPointsAwarded = workoutBodyPoints(w, ms);
      set(withAchievements({ ...state, counts: bumpCount(state.counts, 'workouts'), stats: { ...state.stats, body: state.stats.body + w.bodyPointsAwarded }, exercise: { ...state.exercise, workouts: [w, ...state.exercise.workouts] } }));
      return w.bodyPointsAwarded;
    },
    /** A Pushups session (reps counted by the camera and the nose button) saved as a finished workout of its own. Returns the Body points, or null when there were no reps or the history is full. */
    logPushups(input: { reps: number; deep: number; score: number; ms: number }): number | null {
      const reps = Math.trunc(input.reps);
      if (!(reps > 0) || state.exercise.workouts.length >= MAX_WORKOUTS) return null;
      cheerBobr(GAME_CHEER_MS, 1);
      const now = clock(), ms = Math.max(0, Math.min(Math.trunc(input.ms) || 0, 24 * 60 * 60_000));
      const ex = newExercise(() => genId(), { name: PUSHUPS, type: 'BODYWEIGHT', sets: 1, reps });
      ex.sets = ex.sets.map(x => ({ ...x, completed: true, completedAt: now, duration: ms || undefined }));
      const w: Workout = { id: genId(), name: PUSHUPS, startTime: now - ms, endTime: now, duration: ms, completed: true, pausedMs: 0, bodyPointsAwarded: 0, score: Math.max(0, Math.trunc(input.score) || 0), exercises: [ex] };
      w.bodyPointsAwarded = workoutBodyPoints(w, ms) + repBonusPoints(reps);
      set(withAchievements({ ...state, counts: bumpCount(bumpCount(bumpCount(state.counts, 'workouts'), 'pu_reps', reps), 'pu_best', reps), stats: { ...state.stats, body: state.stats.body + w.bodyPointsAwarded }, exercise: { ...state.exercise, workouts: [w, ...state.exercise.workouts] } }));
      return w.bodyPointsAwarded;
    },
    /** A Mind Arcade round is over: fold it into the save and pay the Mind XP (capped per day). Returns the XP paid. */
    /** Word & Number: a game reached a level (the highest one is kept as soon as it happens, not only when the game is left). */
    setWnLevel(game: string, level: number) {
      const q = setWnLevelSave(state.quiz, game, level);
      if (q !== state.quiz) set(withAchievements({ ...state, quiz: q }));
    },
    finishQuiz(r: RoundResult): number {
      cheerBobr(GAME_CHEER_MS, 1);
      const d = new Date(clock()), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const { save, xp } = applyRound(state.quiz, r, today, new Date(clock()).toISOString().slice(0, 10));
      let stats = state.stats;
      // 1 Mind point for a finished game (see finishMind), on top of what the XP earns, even when the daily XP is used up
      const mind = (xp > 0 ? Math.max(1, Math.ceil(xp / 3)) : 0) + finishMind(r);
      if (xp > 0) {
        const paid = applyReward(stats, xp, { body: 0, mind, soul: 0 });
        stats = paid.stats; noteXp('quiz', xp);
        if (paid.leveledUp) pushEvents({ type: 'levelUp', level: paid.leveledUp });
      } else if (mind > 0) stats = { ...stats, mind: cleanCount(stats.mind + mind) };
      set(withAchievements({ ...state, quiz: save, stats }));
      return xp;
    },
    /** Keep (or empty) Breakrite's interrupted game. */
    breakriteRun(run: BreakriteRun | null) {
      set({ ...state, breakrite: { ...state.breakrite, run, runAt: clock() } });
    },
    /** A Breakrite level was cleared, lost or left: bests, the next level and achievements. It pays no XP or items. */
    breakriteReport(r: BreakriteReport) {
      if (r.end === 'cleared') cheerBobr(GAME_CHEER_MS, 1);
      set(withAchievements({ ...state, breakrite: applyBreakrite(state.breakrite, r) }));
    },
    /** A Maluchrite level was finished in `ms`. It pays no XP or items. */
    maluchWin(level: number, ms: number, run?: string, build?: string) {
      const old = state.maluch.best[level];
      let maluch = applyMaluch(state.maluch, level, ms, run, build);
      const now = maluch.best[level];
      if (now !== undefined && (old === undefined || now < old)) maluch = earnMaluch(maluch, old === undefined ? COINS_FIRST : COINS_FASTER);
      if (maluch !== state.maluch) set(withAchievements({ ...state, maluch }));
    },
    /** Keep a drawn level. False when it was not taken (no name, or the list is full). */
    maluchSaveLevel(id: string, name: string, map: Draft): boolean {
      const maluch = saveMaluchCustom(state.maluch, id, name, map, clock());
      if (maluch === state.maluch) return false;
      set({ ...state, maluch });
      return true;
    },
    maluchDeleteLevel(id: string) {
      const maluch = deleteMaluchCustom(state.maluch, id);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    /** A drawn level was finished. It pays nothing. */
    maluchLevelWin(id: string, ms: number, run?: string, build?: string) {
      const maluch = applyMaluchCustom(state.maluch, id, ms, run, build);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    /** A Maluchrite hill run got this far. */
    maluchFar(metres: number) {
      const maluch = applyMaluchFar(state.maluch, metres);
      if (maluch !== state.maluch) set(withAchievements({ ...state, maluch }));
    },
    maluchPipe(metres: number) {
      const maluch = applyMaluchPipe(state.maluch, metres);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    maluchEarn(coins: number) {
      const maluch = earnMaluch(state.maluch, coins);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    maluchBuy(part: MaluchPart) {
      const maluch = buyMaluchPart(state.maluch, part);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    maluchWheel(id: string) {
      const maluch = pickMaluchWheel(state.maluch, id);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    maluchCar(id: string) {
      const maluch = pickMaluchCar(state.maluch, id);
      if (maluch !== state.maluch) set({ ...state, maluch });
    },
    breakriteBest(): number { return state.breakrite.highScore; },
    setBreakriteOptions(o: { sensitivity?: number; speed?: number; shake?: boolean; lessFx?: boolean }) {
      const b = state.breakrite;
      set({ ...state, breakrite: { ...b, sensitivity: cleanSensitivity(o.sensitivity ?? b.sensitivity), speed: cleanGameSpeed(o.speed ?? b.speed), shake: o.shake ?? b.shake, lessFx: o.lessFx ?? b.lessFx } });
    },
    /** Wear a paddle or ball skin that has been earned. */
    setBreakriteSkin(kind: 'paddle' | 'ball', id: string) {
      const b = state.breakrite, skin = (kind === 'paddle' ? BREAKRITE_PADDLES : BREAKRITE_BALLS).find(k => k.id === id);
      if (skin?.unlocked(b)) set({ ...state, breakrite: { ...b, [kind]: id } });
    },
    /** Save a drawn level (new or edited). False when the shelf is full. */
    saveBreakriteLevel(level: Omit<BreakriteCustom, 'at'>): boolean {
      const b = state.breakrite, clean = cleanCustom({ ...level, at: clock() }), others = b.custom.filter(c => c.id !== level.id);
      if (!clean || others.length >= MAX_CUSTOM) return false;
      set({ ...state, breakrite: { ...b, custom: [...others, clean] } });
      return true;
    },
    removeBreakriteLevel(id: string) {
      const b = state.breakrite;
      set({ ...state, breakrite: { ...b, custom: b.custom.filter(c => c.id !== id), removed: [...b.removed, id].slice(-100) } });
    },

    /** A Rhythm & Reflex game ended: fold it into the save, pay XP (capped per day) and Soul points. Returns the XP paid. */
    finishRhythm(r: RhythmResult): number {
      cheerBobr(GAME_CHEER_MS, 1);
      const d = new Date(clock()), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const { save, xp } = applyRhythm(state.rhythm, r, today, nextRhythmLevel(r));
      let stats = state.stats;
      if (xp > 0) {
        const paid = applyReward(stats, xp, { body: 0, mind: 0, soul: Math.max(1, Math.ceil(xp / 4)) });
        stats = paid.stats; noteXp('rhythm', xp);
        if (paid.leveledUp) pushEvents({ type: 'levelUp', level: paid.leveledUp });
      }
      set(withAchievements({ ...state, rhythm: save, stats }));
      return xp;
    },
    /** A Rhythm course Check ended: keep the best percent for the unit (lessons read are kept by readLesson). The first pass of a unit pays a small reward once. Returns the XP paid. */
    finishRhythmUnit(unit: string, pct: number): number {
      if (!unit.startsWith('rh-')) return 0;
      const prev = state.quiz.course[unit]?.[1] ?? 0, p = Math.max(0, Math.min(100, Math.round(pct)));
      const quiz = unitResult(state.quiz, unit, 100, p);
      let stats = state.stats, xp = 0;
      if (prev < COURSE_PASS_PCT && p >= COURSE_PASS_PCT) {
        xp = 10;
        const paid = applyReward(stats, xp, { body: 0, mind: 0, soul: 3 });
        stats = paid.stats; noteXp('rhythm', xp);
        if (paid.leveledUp) pushEvents({ type: 'levelUp', level: paid.leveledUp });
      }
      set(withAchievements({ ...state, quiz, stats }));
      return xp;
    },
    /** The latency offset (-200..200 ms) and the Reflex cue, kept in the save so they follow the player. */
    setRhythmPrefs(p: { offsetMs?: number; cue?: RhythmCue }) {
      const r = state.rhythm;
      set({ ...state, rhythm: { ...r, ...(p.offsetMs !== undefined && Number.isFinite(p.offsetMs) ? { offsetMs: Math.max(-200, Math.min(200, Math.round(p.offsetMs))) } : {}), ...(p.cue ? { cue: p.cue } : {}) } });
    },
    /** A course lesson was read (the unit's progress only moves forward). */
    readLesson(unit: string, index: number, total: number) { set(withAchievements({ ...state, quiz: readLessonSave(state.quiz, unit, index, total) })); },
    /** A unit quiz of the course ended: keeps the best result as a percentage. */
    finishUnit(unit: string, answered: number, correct: number) { cheerBobr(GAME_CHEER_MS, 1); set(withAchievements({ ...state, quiz: unitResult(state.quiz, unit, answered, correct) })); },
    /** Dispute a quiz question: kept in a short list to look up and check later; `accept` is an answer to count as right from now on. */
    challengeQuiz(c: Omit<Challenge, 'd' | 's'>, accept?: string) {
      const d = new Date(clock()), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      set({ ...state, quiz: addChallenge(state.quiz, c, today, accept) });
    },
    /** Correct a question's answer on this device (null takes the fix back). */
    fixQuiz(f: number, answer: string | null) { set({ ...state, quiz: setFix(state.quiz, f, answer) }); },
    /** Mark a challenge checked or open again, or delete it (null). */
    setQuizChallenge(k: number, v: Challenge['v'], to: 'checked' | 'open' | null) { set({ ...state, quiz: setChallenge(state.quiz, k, v, to) }); },
    clearCheckedChallenges() { set({ ...state, quiz: clearChecked(state.quiz) }); },
    /** Remove a workout from the history (or throw away the running one). Body points already paid stay. */
    /** Change a set that was already logged, also in a finished workout (a typo found later). Its Body points stay: they count sets, not their values. */
    editLoggedSet(workoutId: string, exerciseId: string, setId: string, values: { reps?: number; weight?: number; duration?: number }) {
      editWorkout(workoutId, w => ({ ...w, exercises: w.exercises.map(e => (e.id !== exerciseId ? e : { ...e, sets: e.sets.map(s => (s.id !== setId || !s.completed ? s : { ...s, ...values })) })) }));
    },
    renameWorkout(id: string, name: string) { editWorkout(id, w => ({ ...w, name: cleanWorkoutName(name) })); },
    /** The tracker's own settings: the weight unit and the rest timer's length. */
    setExerciseSettings(patch: { unit?: WeightUnit; restSeconds?: number }) {
      const next = { ...state.exercise };
      if (patch.unit) { if (patch.unit === 'lb') next.unit = 'lb'; else delete next.unit; }
      if (patch.restSeconds !== undefined && (REST_CHOICES as readonly number[]).includes(patch.restSeconds)) next.restSeconds = patch.restSeconds;
      set({ ...state, exercise: next });
    },
    deleteWorkout(id: string) { set({ ...state, exercise: { ...state.exercise, workouts: state.exercise.workouts.filter(w => w.id !== id) } }); },
    // ---- planner
    /** Put an activity on the calendar. Returns its id, or null when it has no title or the calendar is full. */
    addEvent(input: NewEvent, repeat?: Frequency): string | null {
      const { series: _s, repeat: _r, ...plain } = input;   // a new activity never joins an existing series
      const clean = cleanEvent(plain);
      if (!clean || state.planner.events.length >= MAX_EVENTS) return null;
      const id = genId();
      // repeated: one activity per day of the series (as many as fit), so each can be ticked, moved and changed on its own
      const all = repeat ? repeatEvents(clean, repeat, id).slice(0, MAX_EVENTS - state.planner.events.length) : [clean];
      set({ ...state, planner: { ...state.planner, events: [...state.planner.events, ...all.map((e, i) => ({ id: i ? genId() : id, ...e, done: false, createdAt: clock() }))] } });
      return id;
    },
    /** Replace an activity's fields (a field left out is cleared, e.g. no time = any time that day). */
    updateEvent(id: string, input: NewEvent) {
      const clean = cleanEvent(input);
      if (!clean) return;
      set({ ...state, planner: { ...state.planner, events: state.planner.events.map(e => (e.id === id ? { id, ...clean, done: e.done, ...(e.paid ? { paid: e.paid } : {}), createdAt: e.createdAt } : e)) } });
    },
    /** Edit a repeated activity: only this one, or this one and every later one of its series (a changed date shifts them all by as many days). */
    updateEventScope(id: string, input: NewEvent, scope: 'one' | 'all') {
      const e = state.planner.events.find(x => x.id === id);
      if (!e) return;
      if (scope === 'one' || !e.series) { actions.updateEvent(id, { ...input, series: e.series, repeat: e.repeat }); return; }
      const by = dayDiff(e.day, input.day);
      for (const x of seriesFrom(state.planner.events, e)) actions.updateEvent(x.id, { ...input, day: addDays(x.day, by), series: x.series, repeat: x.repeat });
    },
    /** The board: an activity dragged to another day or time (`time` undefined = no time), or stretched to a new length. */
    moveEvent(id: string, day: number, time: number | undefined, scope: 'one' | 'all' = 'one') {
      const e = state.planner.events.find(x => x.id === id);
      if (!e) return;
      if (scope === 'one') { actions.updateEvent(id, placeEvent(e, day, time)); return; }
      // all: every later activity of its series moves by as many days and takes the same time
      const by = dayDiff(e.day, day);
      for (const x of seriesFrom(state.planner.events, e)) actions.updateEvent(x.id, placeEvent(x, addDays(x.day, by), time));
    },
    resizeEvent(id: string, minutes: number) {
      const e = state.planner.events.find(x => x.id === id);
      if (e && e.time != null) actions.updateEvent(id, resizeEvent(e, minutes));
    },
    setPlannerSpan(span: Span) { set({ ...state, planner: { ...state.planner, span } }); },
    /** Reminders before timed activities: how many minutes ahead, or null for none. */
    setPlannerRemind(lead: RemindLead | null) {
      const { remind: _old, ...rest } = state.planner;
      set({ ...state, planner: lead === null ? rest : { ...rest, remind: lead } });
    },
    /** Tick or untick an activity: ticking pays XP (and a point in its category); unticking takes exactly that back. */
    setEventDone(id: string, done: boolean) {
      const e = state.planner.events.find(x => x.id === id);
      if (!e || e.done === done) return;
      let stats = state.stats;
      let paid = e.paid;
      if (done) {
        const rw = eventReward(e), sr = statRewards([], rw.category);
        const r = applyReward(stats, rw.xp, rw.category ? sr : { body: 0, mind: 0, soul: 0 });
        stats = r.stats; paid = rw;
        noteXp('event', r.stats.totalExperiencePoints - state.stats.totalExperiencePoints, e.title);
        pushEvents({ type: 'taskComplete', taskId: id, xp: rw.xp });
        if (r.leveledUp) pushEvents({ type: 'levelUp', level: r.leveledUp });
      } else if (paid) {
        stats = revokeReward(stats, paid.xp, statRewards([], paid.category));
        paid = undefined;
      }
      const upd = { ...e, done, paid }; if (!paid) delete upd.paid;
      set(withAchievements({ ...state, stats, planner: { ...state.planner, events: state.planner.events.map(x => (x.id === id ? upd : x)) } }));
    },
    /** Delete an activity, or (`all`) it and every later one of its series. */
    deleteEvent(id: string, scope: 'one' | 'all' = 'one') {
      const e = state.planner.events.find(x => x.id === id);
      const ids = new Set(e && scope === 'all' ? seriesFrom(state.planner.events, e).map(x => x.id) : [id]);
      set({ ...state, planner: { ...state.planner, events: state.planner.events.filter(x => !ids.has(x.id)) } });
    },
    // ---- habits on the planner
    /** Put a habit on the planner from `plan.start` on (it repeats as often as its frequency says), change its time, or take it off (no plan). */
    setHabitPlan(id: string, plan: HabitPlan | undefined) {
      set({ ...state, habits: state.habits.map(h => { if (h.id !== id) return h; const { plan: _old, ...rest } = h; return plan ? { ...rest, plan, updatedAt: clock() } : { ...rest, updatedAt: clock() }; }) });
    },
    /** Move one occurrence of a planned habit to another day: just that one, or it and all the future ones. */
    /** The time of day of a planned habit: for one occurrence only, or the whole series. */
    setHabitSlotTime(id: string, ruleDay: number, time: number | undefined, scope: 'one' | 'all') {
      const h = state.habits.find(x => x.id === id);
      if (h?.plan) actions.setHabitPlan(id, setSlotTime(h.plan, ruleDay, time, scope));
    },
    moveHabit(id: string, ruleDay: number, toDay: number, scope: 'one' | 'all') {
      const h = state.habits.find(x => x.id === id);
      if (h?.plan) actions.setHabitPlan(id, moveHabit(h.plan, ruleDay, toDay, scope));
    },
    /** Put an open task on the shortlist. False when it is full, already there or not an open task. */
    shortlistAdd(taskId: string): boolean {
      const next = shortlistWith(state.planner.shortlist, state.tasks, taskId, clock());
      if (!next) return false;
      set({ ...state, planner: { ...state.planner, shortlist: next } });
      return true;
    },
    /** Move a task one place up or down the shortlist. */
    shortlistMove(taskId: string, by: -1 | 1) {
      const list = pruneShortlist(state.planner.shortlist, state.tasks, clock());
      set({ ...state, planner: { ...state.planner, shortlist: moveInList(list, taskId, by) } });
    },
    /** Drag and drop: put a to-do at this place in the shortlist. */
    shortlistPlace(taskId: string, index: number) {
      const list = pruneShortlist(state.planner.shortlist, state.tasks, clock());
      set({ ...state, planner: { ...state.planner, shortlist: placeInList(list, taskId, index) } });
    },
    /** Drop a shortlist to-do on a day of the calendar: it gets that date and leaves the shortlist. */
    shortlistToDay(taskId: string, day: number, time?: number) {
      const now = clock();
      set({ ...state,
        tasks: state.tasks.map(t => (t.id === taskId && !t.completed ? { ...t, dueDate: day, scheduledTime: time, updatedAt: now } : t)),
        planner: { ...state.planner, shortlist: pruneShortlist(state.planner.shortlist, state.tasks, now).filter(x => x !== taskId) } });
    },
    shortlistRemove(taskId: string) {
      set({ ...state, planner: { ...state.planner, shortlist: pruneShortlist(state.planner.shortlist, state.tasks, clock()).filter(x => x !== taskId) } });
    },
    /** A quick to-do: an ordinary task (medium priority, easy, due today) that goes straight onto the shortlist when there is room. */
    addTodo(title: string, category: Category): { task: Task; listed: boolean } | null {
      if (!title.trim()) return null;
      const now = clock(), d = new Date(now);
      const task = actions.addTask({ title: title.trim().slice(0, 80), category, priority: 'MEDIUM', difficulty: 2, dueDate: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() });
      return { task, listed: actions.shortlistAdd(task.id) };
    },
    /** Bóbr world map: make a world (name + seed). Returns its id, or null when the list is full. */
    createWorld(name: string, seed: number, kind: 'procedural' | 'lakedistrict' | 'terraced' = 'procedural', map: LakeMapId = 'lakes', gen?: GenParams | null): string | null {
      if (state.worlds.list.filter(w => !w.moon).length >= MAX_WORLDS) return null;
      const w = newSavedWorld(genId(), name, seed, clock(), kind, map, gen);
      set(withAchievements({ ...state, worlds: { list: [...state.worlds.list, w] } }));
      return w.id;
    },
    /** The moon world linked to a planet world: the one made already, else a new one (it does not count against the limit of worlds, and the world lists leave it out). Null when the planet is gone. */
    moonOf(parentId: string): string | null {
      const have = state.worlds.list.find(w => w.moon?.parent === parentId && w.size === MOON_N);   // (a moon made before the small one, a planet's own size, is left behind: the real moon is a third of the planet)
      if (have) return have.id;
      const parent = state.worlds.list.find(w => w.id === parentId);
      if (!parent) return null;
      const m = newMoonWorld(genId(), parent, clock());
      set({ ...state, worlds: { list: [...state.worlds.list, m] } });
      return m.id;
    },
    /** Save the changes of an open world (called on exit and every few seconds). */
    /** The plane is over a named lake: remember it (once), and check the lake achievements. */
    flewOverLake(name: string) {
      if (state.lakesFlown.includes(name)) return;
      set(withAchievements({ ...state, lakesFlown: [...state.lakesFlown, name] }));
    },
    /** A bird was tapped and caught: count it (the book of birds, domain/birdCollection.ts) and check the bird achievements. */
    caughtBird(id: string) {
      const birds = catchBird(state.birds, id);
      if (birds === state.birds) return;
      if (!state.birds[id]) react('bird');   // a new kind for the book
      set(withAchievements({ ...state, birds }));
    },
    /** A fish was landed in the pen (domain/fishing.ts): into the book, and the fishing trophies are checked. */
    caughtFish(id: string, cm: number) {
      const fish = landFish(state.fish, id, cm);
      if (fish !== state.fish) set(withAchievements({ ...state, fish }));
    },
    /** A Paperplane flight reached orbit: count it, and check the orbit achievements. */
    reachedOrbit() {
      set(withAchievements({ ...state, orbitsReached: (state.orbitsReached ?? 0) + 1 }));
    },
    saveWorld(id: string, patch: Partial<Omit<SavedWorld, 'id'>>) {
      set(withAchievements({ ...state, worlds: { list: state.worlds.list.map(w => (w.id === id ? { ...w, ...patch, playedAt: clock() } : w)) } }));
    },
    deleteWorld(id: string) { set({ ...state, worlds: { list: state.worlds.list.filter(w => w.id !== id) } }); },
    /** Something an app did that a lifetime counter keeps (a Pixelite export, ...). */
    count(key: Parameters<typeof bumpCount>[1], n = 1) { set(withAchievements({ ...state, counts: bumpCount(state.counts, key, n) })); },
    setUser(patch: Partial<AppState['user']>) { set({ ...state, user: { ...state.user, ...patch } }); },
    setBobr(patch: Partial<AppState['bobr']>) { set({ ...state, bobr: { ...state.bobr, ...patch } }); },
    /** Plants one growth-stage species (domain/flora/growth.ts) today, if it is not planted yet. Returns whether it was. */
    plantGrowth(id: string, now = Date.now()): boolean {
      if (!growSpec(id) || pen0().growth?.[id]) return false;
      set({ ...state, settings: { ...state.settings, pen: { ...pen0(), growth: { ...pen0().growth, [id]: plantGrow(calendarDay(now)) } } } });
      return true;
    },
    /** Picks a plant's harvest once: true if something was picked (the caller gives the reward only then). Asking again, or after a reload, picks nothing. */
    pickGrowth(id: string, now = Date.now()): boolean {
      const spec = growSpec(id), cur = pen0().growth?.[id];
      if (!spec || !cur) return false;
      const r = harvestPlant(spec, settleGrowth({ [id]: cur }, calendarDay(now))[id], calendarDay(now));
      if (!r.got) return false;
      set({ ...state, settings: { ...state.settings, pen: { ...pen0(), growth: { ...pen0().growth, [id]: r.state } } } });
      return true;
    },
    /** On opening the app: the planted ones grow up to today (nothing changes, and nothing is saved, when none is planted or all are settled). */
    settleGarden(now = Date.now()) {
      const g = pen0().growth; if (!g) return;
      const s = settleGrowth(g, calendarDay(now)); if (s === g) return;
      set({ ...state, settings: { ...state.settings, pen: { ...pen0(), growth: s } } });
    },
    setSettings(patch: Partial<AppState['settings']>) { set({ ...state, settings: { ...state.settings, ...patch } }); },

    // ---- events
    dismissEvent() { events = events.slice(1); emit(); },

    // ---- data
    exportData: () => exportJSON(state),
    /** Take a save as it is (the cloud): shown even when it cannot be written. */
    importData(text: string) { const before = state.stats.totalExperiencePoints; state = settled(importJSON(text, clock())); if (!saveBlocked) write(state); remember(state.achievements); noteXp('sync', state.stats.totalExperiencePoints - before); emit(); },
    /** Restore a backup or apply a merged save: false (and nothing changes) when it cannot be stored. */
    replaceData(next: AppState): boolean { const ok = commit(settled(next)); if (ok) remember(state.achievements); return ok; },
    /** Give every world a version and mark it as sent, so a later change is told apart from this copy. */
    sealWorlds() { const list = state.worlds.list.map(w => sealed(w, genId)); if (list.some((w, i) => w !== state.worlds.list[i])) { state = { ...state, worlds: { list } }; if (!saveBlocked) write(state); emit(); } },
    resetAll() { events = []; for (const k of Object.keys(ledger)) delete ledger[k]; try { kv?.removeItem(LEDGER_KEY); } catch { /* nothing to clear */ } state = defaultState(clock()); if (!saveBlocked) write(state); emit(); },
    /** XP, level, stat points and the finished-tasks counter back to zero (a save whose numbers ran away); tasks, habits, items and trophies stay. */
    resetStats() { set({ ...state, stats: initialStats(), statsReset: (state.statsReset ?? 0) + 1 }); },
  };

  // another tab (or the installed app) saved: take its state, or this tab's older copy would overwrite its changes with its next save
  if (kv && typeof window !== 'undefined') window.addEventListener('storage', e => {
    if (e.storageArea !== localStorage || (e.key !== STORAGE_KEY && e.key !== null)) return;
    if (e.newValue == null) return;
    const read = readSaved(kv, clock());
    if (read.problem === 'newer') { if (!saveBlocked) { saveBlocked = true; emit(); } return; }   // a newer app saved: keep what is on screen, stop saving
    if (read.problem) return;
    if (JSON.stringify(read.state) !== JSON.stringify(state)) {
      // a trophy unlocked here stays unlocked: another tab with an older copy (it never saw the unlock) must not bring the same pop-up back
      const mine = new Map(state.achievements.filter(a => a.unlocked).map(a => [a.id, a]));
      let restored = false;
      const achievements = read.state.achievements.map(a => { const m = mine.get(a.id); if (m && !a.unlocked) { restored = true; return m; } return a; });
      noteXp('sync', read.state.stats.totalExperiencePoints - state.stats.totalExperiencePoints); state = settled(restored ? { ...read.state, achievements } : read.state); remember(state.achievements);
      if (restored && !saveBlocked) saveState(kv, state);   // (the other tab then sees them too)
      emit();
    }
  });

  return {
    getState: () => state,
    /** false when localStorage is blocked (private mode): nothing will be remembered. */
    persistent: kv !== null,
    /** True when saving stopped because the save belongs to a newer version of the app. */
    isSaveBlocked: () => saveBlocked,
    isSaveFailed: () => saveFailed,
    getEvents: () => events,
    getReaction: () => reaction,
    getUndo: () => topUndo(),
    subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); },
    actions,
  };
}

export type Store = ReturnType<typeof createStore>;
