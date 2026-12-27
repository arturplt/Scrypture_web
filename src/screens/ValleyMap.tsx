import { useEffect, useMemo, useRef, useState } from 'react';
import { actions, useAppState } from '../data/hooks';
import { valeNameKey, VALE_REGION_COUNT, VALE_ROWS } from '../domain/vale';
import { regionAt, regionMiddle, REGION_PW, LAND_TILE, RANGES_TILE, valleyDelta, type ValleyStop } from '../domain/valley';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { bobrUrl } from '../ui/bobrModel';
import { createValleyPainter, type ValleyPainter } from '../ui/penValley';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import './valley.css';

/** a region's sky on the map: the Vale's day sky */
const SKY = ['#3b95ca', '#75c4df', '#d1f2eb'];

/** One region on the map: its far ranges and its landscape, as they stand behind the pen in the middle of it, with its stops and Bóbr. */
function RegionPanel({ r, painter, ready, stops, here, built, selected, onPick }: { r: number; painter: ValleyPainter | null; ready: number; stops: ValleyStop[]; here: number | null; built: number; selected: number | null; onPick: (x: number) => void }) {
  const { t } = useI18n();
  const cv = useRef<HTMLCanvasElement>(null);
  const buildings = useAppState(s => s.settings.pen?.valeBuildings ?? true);
  useEffect(() => {
    const c = cv.current, g = c?.getContext('2d');
    if (!c || !g || !painter) return;
    const off = document.createElement('canvas'); off.width = LAND_TILE; off.height = VALE_ROWS;
    const og = off.getContext('2d'); if (!og) return;
    const sky = g.createLinearGradient(0, 0, 0, VALE_ROWS);
    SKY.forEach((s, k) => sky.addColorStop(k / (SKY.length - 1), s));
    g.fillStyle = sky; g.fillRect(0, 0, LAND_TILE, VALE_ROWS);
    // the ranges as they slide behind the middle of the region (half as fast as the landscape: the region's own tile, and halves of its neighbours)
    painter.backdrop(og, 'ranges', r * RANGES_TILE - RANGES_TILE / 2, LAND_TILE, buildings); g.drawImage(off, 0, 0);
    painter.backdrop(og, 'land', r * LAND_TILE, LAND_TILE, buildings); g.drawImage(off, 0, 0);
  }, [painter, ready, r, buildings]);
  const left = (x: number) => `${((x - r * REGION_PW) / REGION_PW) * 100}%`;
  return (
    <div className={`vm-region${selected !== null && regionAt(selected).region === r ? ' vm-on' : ''}`}>
      <div className="vm-pic">
        <button type="button" className="vm-area" aria-label={t(valeNameKey(r))} onClick={() => onPick(regionMiddle(r))}>
          <canvas ref={cv} className="pixel" width={LAND_TILE} height={VALE_ROWS} />
        </button>
        {stops.map(s => <button key={s.x} type="button" className={`vm-stop${selected === s.x ? ' vm-on' : ''}`} style={{ left: left(s.x) }} aria-label={s.name} title={s.name} onClick={() => onPick(s.x)} />)}
        {here !== null && <img className="vm-bobr pixel" src={bobrUrl('young')} alt={t('vmBobr')} style={{ left: left(here) }} />}
      </div>
      <div className="row between small"><b>{t(valeNameKey(r))}</b>{built > 0 && <span>{t('vmBuilt', { n: built })}</span>}</div>
    </div>
  );
}

/** The valley map: all 16 regions of Bóbr's valley in order, round the loop, with the Vale's named stops; a tap picks a place, and he can be sent there. */
export function ValleyMap() {
  const { t } = useI18n();
  const pos = useAppState(s => s.valley.pos), placed = useAppState(s => s.valley.placed);
  const [ready, setReady] = useState(0);
  const [painter, setPainter] = useState<ValleyPainter | null>(null);
  useEffect(() => { const p = createValleyPainter(() => setReady(n => n + 1)); setPainter(p); return () => p.destroy(); }, []);
  const stops = painter?.layout?.stops ?? [];
  const [pick, setPick] = useState<number | null>(null);
  const here = regionAt(pos);
  const near = (x: number) => stops.reduce<ValleyStop | null>((b, s) => (!b || Math.abs(valleyDelta(s.x, x)) < Math.abs(valleyDelta(b.x, x)) ? s : b), null);
  const nearHere = near(pos), picked = pick === null ? null : stops.find(s => s.x === pick) ?? null;
  const builtIn = useMemo(() => { const n = new Array(VALE_REGION_COUNT).fill(0); for (const p of placed) n[regionAt(p.x).region]++; return n; }, [placed]);
  const go = () => { if (pick === null) return; actions.travel(pick); navigate('/'); };
  void ready;
  return (
    <div className="screen vm">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/')}>{t('back')}</PixelButton>
        <h1 className="title">{t('valleyMap')}</h1>
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card vm-panel">
        <div>{t('vmHere', { region: t(valeNameKey(here.region)) })}{nearHere && <span className="small"> · {t('vmNear', { stop: nearHere.name })}</span>}</div>
        {pick !== null && (
          <div className="row between vm-go">
            <span>{picked ? <><b>{picked.name}</b> · {t(valeNameKey(picked.region))}</> : <b>{t(valeNameKey(regionAt(pick).region))}</b>}</span>
            <PixelButton scale={1} size="compact" onClick={go}>{t('vmTravel')}</PixelButton>
          </div>
        )}
        <PixelButton scale={1} size="compact" onClick={() => navigate('/build')}>{t('build')}</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => navigate(`/apps/valley/views/${regionAt(pick ?? pos).region}`)}>{t('fvOpen')}</PixelButton>
      </PixelFrame>
      <div className="vm-grid">
        {Array.from({ length: VALE_REGION_COUNT }, (_, r) => (
          <RegionPanel key={r} r={r} painter={painter} ready={ready} stops={stops.filter(s => s.region === r)} here={here.region === r ? pos : null} built={builtIn[r]} selected={pick}
            onPick={setPick} />
        ))}
      </div>
      {stops.length > 0 && (
        <PixelFrame theme="gold_thick" scale={1} className="card vm-panel">
          <div className="small">{t('vmStops')}</div>
          <div className="row wrap vm-stops">
            {stops.map(s => <PixelButton key={s.x} scale={1} size="compact" className={pick === s.x ? 'fn-on' : ''} aria-pressed={pick === s.x} onClick={() => setPick(s.x)}>{s.name}</PixelButton>)}
          </div>
        </PixelFrame>
      )}
    </div>
  );
}
