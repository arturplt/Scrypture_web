import { useEffect, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { Modal } from '../ui/misc';
import { uiPlay } from '../audio/uiSound';
import { buzz } from '../audio/haptics';
import { METRES_PER_COIN } from '../domain';
import { specOf } from '../maluch/spec';
import { newHill, tickHill, type Hill } from '../maluch/hill';
import { DriveScreen, useDrive, useTrickNotice, type Drive } from './MaluchDrive';

interface Hud { status: Hill['status']; far: number; fuel: number; gap: number; cones: number }
const readHud = (g: Hill): Hud => ({ status: g.status, far: Math.floor(g.far), fuel: Math.ceil(g.fuel * 20) * 5, gap: Math.max(0, Math.floor(g.car.chassis.x - 1 - g.slide)), cones: g.cones });

export function MaluchHill({ onMenu, pen }: { onMenu: () => void; /** played in Bóbr's pen */ pen?: { hold: boolean } }) {
  const { t } = useI18n();
  const best = useAppState(s => s.maluch.far);
  const game = useRef<Hill>(null as unknown as Hill);
  const build = useAppState(s => s.maluch.build), car = useAppState(s => s.maluch.car);
  const paid = useRef(false);
  const begin = () => { game.current = newHill(Date.now().toString(36), specOf(build, car)); paid.current = false; };
  if (!game.current) begin();
  const [hud, setHud] = useState(() => readHud(game.current));
  const [record, setRecord] = useState(false);
  const tricks = useTrickNotice();
  const sync = () => { const h = readHud(game.current); setHud(p => (p.status === h.status && p.far === h.far && p.fuel === h.fuel && p.gap === h.gap && p.cones === h.cones ? p : h)); };
  /** Keep the distance: when the run ends, and when it is left or restarted half way. */
  const keep = () => {
    actions.maluchFar(Math.floor(game.current.far));
    if (!paid.current) actions.maluchEarn(Math.floor(game.current.far / METRES_PER_COIN) + game.current.bonus);   // once a run
    paid.current = true;
  };
  useEffect(() => () => { keep(); }, []);   // also when the browser's back button leaves

  const drive: Drive = {
    scene: () => game.current,
    step: c => tickHill(game.current, c),
    frame: () => {
      const g = game.current;
      tricks.show(g.tricks.splice(0));
      for (const e of g.events.splice(0)) {
        if (e === 'can' || e === 'cone') { uiPlay('ready'); buzz('hit'); }
        else { uiPlay(e === 'crash' ? 'wreck' : 'drop'); buzz('fail'); setRecord(Math.floor(g.far) > best); keep(); }
      }
      sync();
    },
    restart: () => { keep(); begin(); tricks.clear(); setRecord(false); sync(); },
    enter: () => controls.restart(),
    onMenu,
    pen,
    over: hud.status !== 'riding',
  };
  const controls = useDrive(drive);

  return (
    <DriveScreen drive={{ ...drive, ...controls }} notice={tricks.notice}
      hud={<>
        <span>{hud.far} m</span>
        <span className={hud.fuel <= 25 ? 'ml-low' : undefined}>{t('mlFuel')} <span className="ml-tank" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.fuel} aria-label={t('mlFuel')}><i style={{ width: `${hud.fuel}%` }} /></span></span>
        <span className={hud.gap <= 10 ? 'ml-low' : undefined}>{t('mlSlide', { n: hud.gap })}</span>
        <span>{t('mlApples')} {hud.cones}</span>
        <span>{t('mlBest', { t: `${best} m` })}</span>
      </>}>
      <Modal open={hud.status !== 'riding'} onClose={() => {}} title={t(hud.status === 'empty' ? 'mlEmpty' : hud.status === 'caught' ? 'mlCaught' : 'gameOver')}>
        <div className="rock-over">
          {record && <p className="rock-new-high" role="status">{t('mlNewFar')}</p>}
          <div className="rock-score">{hud.far} m</div>
          <p>+{Math.floor(hud.far / METRES_PER_COIN)} {t('mlCoins')}</p>
          {game.current.bonus > 0 && <p>{t('mlTricks')} + {t('mlApples')} +{game.current.bonus} {t('mlCoins')}</p>}
          <div className="col-actions">
            <PixelButton scale={1} onClick={controls.restart}>{t('playAgain')}</PixelButton>
            <PixelButton scale={1} variant="red" onClick={onMenu}>{t('back')}</PixelButton>
          </div>
        </div>
      </Modal>
    </DriveScreen>
  );
}
