import { useState } from 'react';
import { LIFE_STAGES, STAGE_KINDS, stageUrl, type LifeStage, type StageKind } from '../domain/lifeStages';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';

/** Faunarite's Life stages: the pack's state sequences (domain/lifeStages.ts, generated), browse-only. Each is a strip of steps (egg, tadpole, froglet ...), shown in order with its labels. */
type Kind = StageKind | 'all';
const KIND_LABEL = { all: 'fnGAll', 'Pond life cycles': 'fnSPond', 'Insect development': 'fnSInsect', 'Nests and young': 'fnSNests', 'Changing habitats': 'fnSHabitats', 'Growth stages': 'fnSGrowth' } as const;

function Strip({ s, level }: { s: LifeStage; level: 0 | 1 }) {
  return <div className="wb-sprite wb-still ls-strip" role="img" aria-label={s.name} style={{ aspectRatio: `${s.cell[level] * s.steps.length} / ${s.h[level]}`, backgroundImage: `url(${stageUrl(s.id, level)})` }} />;
}

export function FaunariteStages() {
  const { t } = useI18n();
  const [kind, setKind] = useState<Kind>('Pond life cycles'), [pick, setPick] = useState('POND-001');
  const list = LIFE_STAGES.filter(s => kind === 'all' || s.kind === kind);
  const s = LIFE_STAGES.find(x => x.id === pick) ?? LIFE_STAGES[0];
  const count = (k: Kind) => (k === 'all' ? LIFE_STAGES.length : LIFE_STAGES.filter(x => x.kind === k).length);
  return (
    <>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row between"><b>{s.name}</b><span className="small">{s.kind}</span></div>
        <div className="ls-steps">
          {s.steps.map((label, i) => (
            <div key={i} className="ls-step">
              <div className="wb-close ls-pic" style={{ width: s.cell[0] * 2, height: s.h[0] * 2 }}>
                <div className="wb-sprite wb-still" style={{ width: s.cell[0] * 2, height: s.h[0] * 2, backgroundImage: `url(${stageUrl(s.id, 0)})`, backgroundSize: `${s.cell[0] * 2 * s.steps.length}px ${s.h[0] * 2}px`, backgroundPositionX: -i * s.cell[0] * 2 }} />
              </div>
              <span className="wb-name">{i + 1}. {label}</span>
            </div>
          ))}
        </div>
      </PixelFrame>
      <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
        <div className="row fn-buttons">
          {(['all', ...STAGE_KINDS] as const).map(k => <PixelButton key={k} scale={1} size="compact" className={k === kind ? 'fn-on' : ''} aria-pressed={k === kind} onClick={() => setKind(k)}>{t(KIND_LABEL[k])} {count(k)}</PixelButton>)}
        </div>
        <div className="wb-grid">
          {list.map(x => (
            <button key={x.id} type="button" className={`wb-tile${x.id === pick ? ' wb-on' : ''}`} aria-pressed={x.id === pick} onClick={() => setPick(x.id)}>
              <Strip s={x} level={1} />
              <span className="wb-name">{x.name}</span>
            </button>
          ))}
        </div>
      </PixelFrame>
    </>
  );
}
