import { useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { uiPlay } from '../audio/uiSound';
import { buzz } from '../audio/haptics';
import { applesLeft, millis, newGame, tick, type Game, type Status } from '../maluch/game';
import { LEVELS, type Level } from '../maluch/levels';
import { makeLevel } from '../maluch/editor';
import type { MaluchGhost } from '../domain';
import { buildCode, specOf } from '../maluch/spec';
import { newGhost, pack, tickGhost, type Ghost } from '../maluch/replay';
import { DriveScreen, useDrive, useTrickNotice, type Drive } from './MaluchDrive';

export const seconds = (ms: number) => (ms / 1000).toFixed(2);

interface Hud { status: Status; left: number; tenths: number }
const readHud = (g: Game): Hud => ({ status: g.status, left: applesLeft(g), tenths: Math.floor(millis(g) / 100) });

/** One of the numbered levels. */
export function MaluchPlay({ level, onLevel, onMenu }: { level: number; onLevel: (n: number) => void; onMenu: () => void }) {
  const best = useAppState(s => s.maluch.best[level]);
  const saved = useAppState(s => s.maluch.ghost[level]);
  return <Race track={LEVELS[level - 1]} title={`${level}. ${LEVELS[level - 1].name}`} best={best} saved={saved} paid
    onWin={(ms, run, build) => actions.maluchWin(level, ms, run, build)}
    next={level < LEVELS.length ? () => onLevel(level + 1) : null} onMenu={onMenu} />;
}

/** A level you drew: it keeps a time and a ghost but pays no coins. */
export function MaluchCustomPlay({ id, onMenu }: { id: string; onMenu: () => void }) {
  const level = useAppState(s => s.maluch.custom.find(c => c.id === id))!;
  const [track] = useState(() => makeLevel(level.map));
  const saved = level.ms !== undefined && level.run ? { ms: level.ms, run: level.run, build: level.build } : undefined;
  return <Race track={track} title={level.name} best={level.ms} saved={saved}
    onWin={(ms, run, build) => actions.maluchLevelWin(id, ms, run, build)} next={null} onMenu={onMenu} />;
}

interface RaceProps { track: Level; title: string; best: number | undefined; saved: MaluchGhost | undefined; /** tricks earn coins */ paid?: boolean;
  onWin: (ms: number, run: string, build: string) => void; next: (() => void) | null; onMenu: () => void }

function Race({ track, title, best, saved, paid, onWin, next, onMenu }: RaceProps) {
  const { t } = useI18n();
  const build = useAppState(s => s.maluch.build), chosen = useAppState(s => s.maluch.car), car = paid ? 'maluch' : chosen;   // the campaign's roads are drawn for the Maluch
  const game = useRef<Game>(null as unknown as Game);
  const ghost = useRef<Ghost | null>(null);
  const begin = () => { game.current = newGame(track, specOf(build, car)); ghost.current = newGhost(track, saved); };
  if (!game.current) begin();
  const [hud, setHud] = useState(() => readHud(game.current));
  const [record, setRecord] = useState(false);
  const tricks = useTrickNotice();
  const sync = () => { const h = readHud(game.current); setHud(p => (p.status === h.status && p.left === h.left && p.tenths === h.tenths ? p : h)); };

  const drive: Drive = {
    scene: () => game.current,
    car,
    ghost: () => ghost.current?.game,
    step: c => { tick(game.current, c); if (ghost.current) tickGhost(ghost.current); },
    frame: () => {
      const g = game.current;
      const done = g.tricks.splice(0);
      if (paid) tricks.show(done);
      for (const e of g.events.splice(0)) {
        if (e === 'apple') { uiPlay('ready'); buzz('hit'); }
        else if (e === 'crash') { uiPlay('land', 1); buzz('fail'); }
        else {
          uiPlay('hoop', 1); buzz('level');
          setRecord(millis(g) < (best ?? Infinity));
          onWin(millis(g), pack(g.log), buildCode(build, car));
          if (paid) actions.maluchEarn(g.bonus);   // tricks pay when the level is finished
        }
      }
      sync();
    },
    restart: () => { begin(); tricks.clear(); setRecord(false); sync(); },
    enter: () => { if (game.current.status === 'won' && next) next(); else controls.restart(); },
    onMenu,
    over: hud.status === 'won',
  };
  const controls = useDrive(drive);

  const total = track.apples.length;
  return (
    <DriveScreen drive={{ ...drive, ...controls }} notice={tricks.notice} message={hud.status === 'crashed' ? t('mlCrashed') : undefined}
      hud={<>
        <span>{title}</span>
        <span>{t('mlApples')} {total - hud.left}/{total}</span>
        <span>{t('mlTime')} {(hud.tenths / 10).toFixed(1)}</span>
      </>}>
      <Modal open={hud.status === 'won'} onClose={() => {}} title={t('mlDone')}>
        <div className="rock-over">
          {record && <p className="rock-new-high" role="status">{t('mlNewBest')}</p>}
          <div className="rock-score">{seconds(millis(game.current))}</div>
          {paid && game.current.bonus > 0 && <p>{t('mlTricks')} +{game.current.bonus} {t('mlCoins')}</p>}
          {best !== undefined && <p>{t('mlBest', { t: seconds(best) })}</p>}
          <div className="col-actions">
            {next && <PixelButton scale={1} onClick={next}>{t('mlNext')}</PixelButton>}
            <PixelButton scale={1} onClick={controls.restart}>{t('playAgain')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={onMenu}>{t('back')}</PixelButton>
          </div>
        </div>
      </Modal>
    </DriveScreen>
  );
}
