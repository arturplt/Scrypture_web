import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../data/hooks';
import { FRAMES, MOTIONS, motionFrame, SECONDS, type Motion } from '../domain/rig/motions';
import { padOf, raster, type Pixels } from '../domain/rig/raster';
import { nudged, RIG_STAGES, RIGS, solve, type Nudges, type Rig, type RigStage } from '../domain/rig/rig';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelSlider } from '../ui/PixelSlider';
import { prefersReducedMotion } from '../ui/reducedMotion';
import { loadParts } from '../ui/rigSprites';
import './rigrite.css';

const KEY = 'rigrite.pivots.v3';
const SPEEDS = [0.25, 0.5, 1, 2];
const STAGE_NAMES = { hatchling: 'rrHatchling', baby: 'rrBaby', young: 'rrYoung', adult: 'rrAdult', ancient: 'rrAncient' } as const;
const MOTION_NAMES = {
  rest: 'rrRest',
  idle: 'rrIdle',
  walk: 'rrWalk',
  talk: 'rrTalk',
  wave: 'rrWave',
  cheer: 'rrCheer',
  ponder: 'rrPonder',
  startle: 'rrStartle',
  sulk: 'rrSulk',
  sleep: 'rrSleep',
} as const;

type Saved = Partial<Record<RigStage, Nudges>>;
function load(): Saved {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Saved) : {};
  } catch {
    return {};
  }
}

/** The parts of a stage as raw pixels; null until all have arrived. */
function useParts(stage: RigStage) {
  const [got, setGot] = useState<{ stage: RigStage; images: Record<string, Pixels> } | null>(null);
  useEffect(() => {
    let live = true;
    void loadParts(stage)
      .then((images) => {
        if (live) setGot({ stage, images });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [stage]);
  return got?.stage === stage ? got.images : null;
}

function download(rig: Rig) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(rig, null, 2)], { type: 'application/json' }));
  a.download = `rig-${rig.stage}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Rigrite: try Bóbr's cut-out rig in motion, turn single parts and move their pivots. */
export function Rigrite() {
  const { t } = useI18n();
  const reduce = useAppState((s) => !!s.settings.reduceMotion) || prefersReducedMotion();
  const [stage, setStage] = useState<RigStage>('adult');
  const [motion, setMotion] = useState<Motion>('idle');
  const [playing, setPlaying] = useState(!reduce);
  const [speed, setSpeed] = useState(2);
  const [frame, setFrame] = useState(0);
  const [flip, setFlip] = useState(false);
  const [viewMode, setViewMode] = useState('');
  const [expression, setExpression] = useState('');
  const [gear, setGear] = useState(true);
  const [solo, setSolo] = useState(false);
  const [explode, setExplode] = useState(false);
  const [bones, setBones] = useState(false);
  const [partId, setPartId] = useState('head');
  const [angle, setAngle] = useState(0);
  const [saved, setSaved] = useState<Saved>(load);
  const art = useRef<HTMLCanvasElement>(null),
    over = useRef<HTMLCanvasElement>(null),
    box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });

  const images = useParts(stage);
  const rig = useMemo(() => nudged(RIGS[stage], saved[stage] ?? {}), [stage, saved]);
  const width = rig.canvas[0] + padOf(rig) * 2,
    height = rig.canvas[1] + padOf(rig) * 2;
  const [zoom, setZoom] = useState(1);
  const maxZoom = Math.max(1, Math.floor(Math.min(room.w / width, room.h / height)));
  const scale = Math.min(zoom, maxZoom);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || motion === 'rest') return;
    const id = setInterval(() => setFrame((f) => (f + 1) % FRAMES[motion]), (SECONDS[motion] * 1000) / FRAMES[motion] / SPEEDS[speed]);
    return () => clearInterval(id);
  }, [playing, motion, speed]);

  useEffect(() => {
    const g = art.current?.getContext('2d'),
      o = over.current?.getContext('2d');
    if (!g || !o || !images) return;
    const { pose, face, view } = motionFrame(rig, motion, frame);
    pose[partId] = { ...pose[partId], a: (pose[partId]?.a ?? 0) + angle };
    if (solo) pose[partId].hidden = false;
    const placed = solve(
      rig,
      pose,
      stage === 'hatchling' || solo ? undefined : viewMode === 'front' ? undefined : viewMode || view,
    ).filter((p) => (solo ? p.part.id === partId : gear || !p.part.gear));
    if (explode)
      for (const p of placed) {
        p.x += Math.round((p.x - width / 3) * 0.55);
        p.y += Math.round((p.y - rig.canvas[1] / 2) * 0.5);
      }
    const px = raster(rig, placed, images, expression || face);
    const out = g.createImageData(px.width, px.height);
    out.data.set(px.data);
    g.putImageData(out, 0, 0);

    o.clearRect(0, 0, o.canvas.width, o.canvas.height);
    if (!bones) return;
    const at = new Map(placed.map((p) => [p.part.id, [(p.x + padOf(rig)) * scale, (p.y + padOf(rig)) * scale]]));
    o.lineWidth = 2;
    o.strokeStyle = '#fff';
    for (const p of placed) {
      const a = at.get(p.part.id)!,
        b = p.part.parent ? at.get(p.part.parent) : undefined;
      if (b) {
        o.beginPath();
        o.moveTo(a[0], a[1]);
        o.lineTo(b[0], b[1]);
        o.stroke();
      }
    }
    for (const [id, [x, y]] of at) {
      const r = id === partId ? 5 : 3;
      o.fillStyle = id === partId ? '#ff2bd6' : '#102040';
      o.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, [rig, images, motion, frame, partId, angle, bones, scale, gear, solo, explode, viewMode, expression, stage]);

  const keep = (nudges: Nudges) => {
    const next = { ...saved, [stage]: nudges };
    setSaved(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* no room: the tweaks last until the screen closes */
    }
  };
  const nudge = saved[stage]?.[partId] ?? [0, 0];
  const move = (dx: number, dy: number) => keep({ ...saved[stage], [partId]: [nudge[0] + dx, nudge[1] + dy] });
  const pick = (m: Motion) => {
    setMotion(m);
    setFrame(0);
  };
  const button = (key: string, on: boolean, label: string, onClick: () => void) => (
    <PixelButton key={key} scale={1} size="compact" className={on ? 'rr-on' : ''} aria-pressed={on} onClick={onClick}>
      {label}
    </PixelButton>
  );
  const size = { width: width * scale, height: height * scale };

  return (
    <div className="screen rr">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>
          {t('back')}
        </PixelButton>
        <h1 className="title">{t('rigrite')}</h1>
      </div>
      <div className="rr-view" ref={box}>
        <div className="rr-stack" style={{ ...size, transform: flip ? 'scaleX(-1)' : undefined }}>
          <canvas ref={art} className="pixel" width={width} height={height} style={size} role="img" aria-label={t('rrPreview')} />
          <canvas ref={over} width={size.width} height={size.height} style={size} aria-hidden />
        </div>
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card rr-panel">
        <div className="row rr-buttons">
          {RIG_STAGES.map((s) =>
            button(s, s === stage, t(STAGE_NAMES[s]), () => {
              setStage(s);
              setPartId('head');
              setAngle(0);
            }),
          )}
        </div>
        <div className="row rr-buttons">
          {stage !== 'hatchling' && (
            <label className="small">
              {t('rrView')}{' '}
              <select className="rr-part" value={viewMode} onChange={(e) => setViewMode(e.target.value)}>
                <option value="">{t('rrAuto')}</option>
                <option value="front">{t('rrFront')}</option>
                <option value="profile">{t('rrProfile')}</option>
                <option value="rear">{t('rrRear')}</option>
              </select>
            </label>
          )}
          <label className="small">
            {t('rrFace')}{' '}
            <select className="rr-part" value={expression} onChange={(e) => setExpression(e.target.value)}>
              <option value="">{t('rrAuto')}</option>
              {['neutral', ...rig.faces].map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row rr-buttons">
          {MOTIONS.map((m) =>
            button(
              m,
              m === motion,
              m in MOTION_NAMES
                ? t(MOTION_NAMES[m as keyof typeof MOTION_NAMES])
                : t(('rr' + m[0].toUpperCase() + m.slice(1)) as Parameters<typeof t>[0]),
              () => pick(m),
            ),
          )}
        </div>
        <div className="row rr-buttons">
          {Array.from({ length: Math.min(maxZoom, 8) }, (_, i) =>
            button('zoom' + i, scale === i + 1, (i + 1) + '×', () => setZoom(i + 1)),
          )}
          {button('gear', gear, t('rrGear'), () => setGear((v) => !v))}
          {button('solo', solo, t('rrSolo'), () => setSolo((v) => !v))}
          {button('explode', explode, t('rrExplode'), () => setExplode((v) => !v))}
          {button('play', playing, t(playing ? 'rrPause' : 'rrPlay'), () => setPlaying((p) => !p))}
          {button('flip', flip, t('rrFlip'), () => setFlip((f) => !f))}
          {button('bones', bones, t('rrBones'), () => setBones((b) => !b))}
        </div>
        <div className="small">
          {t('rrSpeed')} ×{SPEEDS[speed]}
        </div>
        <PixelSlider
          min={0}
          max={SPEEDS.length - 1}
          step={1}
          value={speed}
          onChange={setSpeed}
          label={t('rrSpeed')}
          valueText={`×${SPEEDS[speed]}`}
        />
        {motion !== 'rest' && (
          <>
            <div className="small">
              {t('rrFrame')} {frame + 1}/{FRAMES[motion]}
            </div>
            <PixelSlider
              min={0}
              max={FRAMES[motion] - 1}
              step={1}
              value={frame}
              onChange={(v) => {
                setPlaying(false);
                setFrame(v);
              }}
              label={t('rrFrame')}
              valueText={String(frame + 1)}
            />
          </>
        )}
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card rr-panel">
        <label className="row small">
          {t('rrPart')}
          <select
            className="rr-part"
            value={partId}
            onChange={(e) => {
              setPartId(e.target.value);
              setAngle(0);
            }}
          >
            {rig.parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>
        <div className="small">
          {t('rrAngle')} {angle}°
        </div>
        <PixelSlider min={-45} max={45} step={1} value={angle} onChange={setAngle} label={t('rrAngle')} valueText={`${angle}°`} />
        <div className="small">
          {t('rrPivot')} {nudge[0]}, {nudge[1]}
        </div>
        <div className="row rr-buttons">
          {(
            [
              ['←', -1, 0],
              ['→', 1, 0],
              ['↑', 0, -1],
              ['↓', 0, 1],
            ] as const
          ).map(([arrow, dx, dy]) => (
            <PixelButton
              key={arrow}
              scale={1}
              size="compact"
              aria-label={`${t('rrPivot')} ${arrow}`}
              onClick={() => {
                setBones(true);
                move(dx, dy);
              }}
            >
              {arrow}
            </PixelButton>
          ))}
        </div>
        <div className="row rr-buttons">
          <PixelButton
            scale={1}
            size="compact"
            variant="red"
            onClick={() => {
              keep({});
              setAngle(0);
            }}
          >
            {t('rrReset')}
          </PixelButton>
          <PixelButton scale={1} size="compact" onClick={() => download(rig)}>
            {t('rrExport')}
          </PixelButton>
        </div>
      </PixelFrame>
    </div>
  );
}
