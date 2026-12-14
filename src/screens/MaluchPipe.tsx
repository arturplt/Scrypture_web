import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { uiPlay } from '../audio/uiSound';
import { buzz } from '../audio/haptics';
import { newPipe, tickPipe, type Pipe } from '../maluch/pipe';
import { specOf } from '../maluch/spec';
import { DriveScreen, useDrive, useTrickNotice, type Drive } from './MaluchDrive';

interface Hud { status: Pipe['status']; height: string; top: string }
const readHud = (g: Pipe): Hud => ({ status: g.status, height: g.height.toFixed(1), top: g.top.toFixed(1) });

export function MaluchPipe({ onMenu }: { onMenu: () => void }) {
  const { t } = useI18n();
  const record = useAppState(s => s.maluch.pipe);
  const build = useAppState(s => s.maluch.build), car = useAppState(s => s.maluch.car);
  const game = useRef<Pipe>(null as unknown as Pipe);
  const tricks = useTrickNotice();
  /** whether this try has already beaten the record (for one fanfare) */
  const beaten = useRef(false);
  const begin = () => { game.current = newPipe(specOf(build, car), record); beaten.current = false; };
  if (!game.current) begin();
  const [hud, setHud] = useState(() => readHud(game.current));
  const sync = () => { const h = readHud(game.current); setHud(p => (p.status === h.status && p.height === h.height && p.top === h.top ? p : h)); };
  const keep = () => actions.maluchPipe(game.current.top);
  useEffect(() => () => { keep(); }, []);   // also when the browser's back button leaves

  const drive: Drive = {
    scene: () => game.current,
    step: c => tickPipe(game.current, c),
    frame: () => {
      const g = game.current, done = g.tricks.splice(0);
      tricks.show(done);
      actions.maluchEarn(done.reduce((n, k) => n + k.coins, 0));
      // kept on the way down, so the number does not tick through the sync on the way up
      if (g.top > 0 && g.height < g.top - 0.3) {
        if (!beaten.current && g.top > g.ruler) { beaten.current = true; uiPlay('hoop', 1); buzz('level'); }
        keep();
      }
      sync();
    },
    restart: () => { keep(); begin(); tricks.clear(); sync(); },
    enter: () => controls.restart(),
    onMenu,
    over: false,
  };
  const controls = useDrive(drive);

  return (
    <DriveScreen drive={{ ...drive, ...controls }} notice={tricks.notice} message={hud.status === 'crashed' ? t('mlCrashed') : undefined}
      hud={<>
        <span>{t('mlHeight')} {hud.height} m</span>
        <span>{t('mlTop')} {hud.top} m</span>
        <span>{t('mlBest', { t: `${record.toFixed(1)} m` })}</span>
      </>} />
  );
}
