import type { ReactNode } from 'react';
import { bobrStage } from '../domain';
import { useAppState } from '../data/hooks';
import { rawUrl } from './themes';
import { PixelFrame } from './PixelFrame';
import { rigStageOf, useRigSprite } from './rigSprites';

/** A mind game's scene in the pen: the question straight over the meadow, Bóbr in the corner under it. `ok`: how the last answer went (he hops and stones fly, or he droops). */
export function PenBoard({ hold, ok, low, backed, className, children }: { hold: boolean; ok: boolean | null; /** the content sits just over Bóbr, not at the top */ low?: boolean; /** a stone board behind it, so text reads over the clouds */ backed?: boolean; className?: string; children: ReactNode }) {
  const stage = useAppState(s => bobrStage(s.stats.level));
  const moving = useRigSprite(rigStageOf(stage, useAppState(s => s.stats.level)), ok === null ? 'idle' : ok ? 'cheer' : 'sulk');
  return (
    <div className={['pen-scene', low && 'low', className].filter(Boolean).join(' ')} style={{ opacity: hold ? 0 : 1, pointerEvents: hold ? 'none' : undefined }}>
      {backed
        ? <PixelFrame theme="grey_stone_chiseld" scale={1} className="pen-board backed"><div className="pen-board-body">{children}</div></PixelFrame>
        : <div className="pen-board"><div className="pen-board-body">{children}</div></div>}
      <div className="pen-board-floor" data-mood={ok === null ? undefined : ok ? 'happy' : 'sad'} aria-hidden="true">
        <img className={`pixel pen-board-bobr${moving ? ' rigged' : ''}`} src={moving ?? rawUrl(`bobr_${stage.toLowerCase()}`)} alt="" />
        {ok && Array.from({ length: 6 }, (_, i) => <img key={i} className="pixel pen-board-stone" src={rawUrl('stone')} alt="" style={{ ['--i' as string]: i }} />)}
      </div>
    </div>
  );
}
