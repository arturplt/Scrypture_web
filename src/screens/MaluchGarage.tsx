import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { MALUCH_PRICES, MALUCH_WHEELS, maluchCoins, type MaluchPart } from '../domain';
import { PARTS } from '../maluch/spec';
import { CARS, carPicture } from '../maluch/cars';

const PART_KEYS = {
  engine: ['mlEngine', 'mlEngineHint'], tyres: ['mlTyres', 'mlTyresHint'], suspension: ['mlSuspension', 'mlSuspensionHint'],
  tank: ['mlTank', 'mlTankHint'], boost: ['mlBoost', 'mlBoostHint'], cage: ['mlCage', 'mlCageHint'],
} as const satisfies Record<MaluchPart, readonly string[]>;
const WHEEL_KEYS = { silver_steel: 'mlWheelSteel', silver_multispoke: 'mlWheelMulti', silver_three_spoke: 'mlWheelThree', gold_multispoke: 'mlWheelGold' } as const;

/** A car from the side, on the wheels it drives with. */
function CarPic({ id, wheel }: { id: string; wheel: string }) {
  const p = carPicture(id, wheel), src = (name: string) => `${import.meta.env.BASE_URL}assets/maluch/${name}.png`;
  const wheels = p.wheels.map(([x, y]) => <image key={x} href={src(p.wheel)} x={x} y={y} width={p.wheelSize} height={p.wheelSize} />);
  return (
    <svg className="ml-car-pic" viewBox={`0 0 ${p.width} ${p.height}`} aria-hidden="true">
      {p.wheelsBehind && wheels}
      <image href={src(p.body)} width={p.size[0]} height={p.size[1]} />
      {!p.wheelsBehind && wheels}
    </svg>
  );
}

/** Spend the coins: better parts, other wheels. */
export function MaluchGarage({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const save = useAppState(s => s.maluch);
  const coins = maluchCoins(save);
  return (
    <div className="screen">
      <div className="row between"><PixelButton scale={1} variant="red" onClick={onBack}>{t('back')}</PixelButton></div>
      <h1 className="title">{t('mlGarage')}</h1>
      <p className="ml-coins" role="status">{coins} {t('mlCoins')}</p>
      <p className="muted small ml-about">{t('mlEarn')}</p>
      <h2 className="subtitle">{t('mlCars')}</h2>
      <p className="muted small">{t('mlCampaignCar')}</p>
      <div className="ml-cars">
        {CARS.map(c => {
          const own = save.cars.includes(c.id), on = save.car === c.id;
          return (
            <div key={c.id} className="ml-car">
              <CarPic id={c.id} wheel={save.wheel} />
              <div>
                <div>{c.name}</div>
                <div className="muted small">{t(`mlCar_${c.id}` as 'mlCar_maluch')}</div>
              </div>
              <PixelButton scale={1} size="compact" aria-pressed={on} disabled={!own && coins < c.price} onClick={() => actions.maluchCar(c.id)}>{on ? t('mlDriving') : own ? t('mlDrive') : c.price}</PixelButton>
            </div>
          );
        })}
      </div>
      {PARTS.map(part => {
        const level = save.build[part], price = MALUCH_PRICES[part][level], [name, hint] = PART_KEYS[part], top = MALUCH_PRICES[part].length;
        return (
          <div key={part} className="ml-part">
            <div>
              <div>{t(name)} <span className="ml-pips" aria-label={`${level}/${top}`}>{'■'.repeat(level)}{'□'.repeat(top - level)}</span></div>
              <div className="muted small">{t(hint)}</div>
            </div>
            <PixelButton scale={1} size="compact" disabled={price === undefined || coins < price} onClick={() => actions.maluchBuy(part)}>{price ?? t('mlMax')}</PixelButton>
          </div>
        );
      })}
      {save.car === 'maluch' && <h2 className="subtitle">{t('mlWheels')}</h2>}
      {save.car === 'maluch' && <div className="ml-wheels">
        {MALUCH_WHEELS.map(w => {
          const own = save.wheels.includes(w.id), on = save.wheel === w.id;
          return (
            <PixelButton key={w.id} scale={1} aria-pressed={on} aria-label={t(WHEEL_KEYS[w.id])} disabled={!own && coins < w.price} onClick={() => actions.maluchWheel(w.id)}>
              <span className="ml-wheel">
                <img src={`${import.meta.env.BASE_URL}assets/maluch/wheel_${w.id}.png`} alt="" width={48} height={48} />
                <span className="small">{on ? t('mlFitted') : own ? t('mlFit') : w.price}</span>
              </span>
            </PixelButton>
          );
        })}
      </div>}
    </div>
  );
}
