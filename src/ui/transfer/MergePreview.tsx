/** What a received save would change. Nothing is written before Combine. */
import { useState } from 'react';
import { MAX_WORLDS } from '../../domain';
import { store, useAppState } from '../../data/hooks';
import { exportJSON } from '../../data/storage';
import type { Received } from '../../data/transfer';
import { planMerge } from '../../data/transferMerge';
import { useI18n } from '../../i18n/useT';
import { PixelButton } from '../PixelButton';
import { PixelFrame } from '../PixelFrame';
import { download } from './TransferPanel';

const NAMES = { tasks: 'xferTasks', habits: 'xferHabits', categories: 'xferCategories', notes: 'xferNotes', mindMaps: 'xferMindMaps', workouts: 'xferWorkouts', events: 'xferEvents', worlds: 'xferWorlds', levels: 'xferLevels' } as const;
const KINDS = { added: 'xferAdded', updated: 'xferUpdated', removed: 'xferRemoved', conflicts: 'xferConflicts', leftOut: 'xferLeftOut' } as const;

export function MergePreview({ incoming, onDone }: { incoming: Received; onDone(committed: boolean): void }) {
  const { t, locale } = useI18n();
  const mine = useAppState(s => s);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [noRoom, setNoRoom] = useState(false);
  const [stale, setStale] = useState(false);
  const plan = planMerge(mine, incoming.state, picked ?? undefined);
  const chosen = picked ?? plan.worlds.slice(0, MAX_WORLDS).map(w => w.id);
  const choose = plan.worlds.length > MAX_WORLDS || (noRoom && plan.worlds.length > 0);
  const shown = JSON.stringify(plan.tally);

  function apply() {
    // planned again from what is there at this instant (a sync may have landed since the list was drawn)
    const now = planMerge(store.getState(), incoming.state, picked ?? undefined);
    if (JSON.stringify(now.tally) !== shown) { setStale(true); return; }
    if (!store.actions.replaceData(now.state)) { setNoRoom(true); return; }
    store.actions.sealWorlds();
    onDone(true);
  }

  return (
    <PixelFrame theme="app" scale={1} className="card">
      <div className="small">{t('xferPreview', { from: incoming.from ?? t('xferFile'), when: incoming.at ? new Date(incoming.at).toLocaleString(locale) : '?' })}</div>
      {Object.entries(plan.tally).map(([k, v]) => (
        <div className="small" key={k}>{t(NAMES[k as keyof typeof NAMES])}: {(Object.keys(KINDS) as (keyof typeof KINDS)[]).filter(x => v[x]).map(x => t(KINDS[x], { n: v[x] })).join(', ')}</div>
      ))}
      {!Object.keys(plan.tally).length && <div className="small">{t('xferNothing')}</div>}
      {!plan.fresh && <p className="small">{t('xferKept')}</p>}
      <p className="small">{t('xferLimit')}</p>
      {choose && (
        <>
          <p className="small">{t('xferPick', { max: MAX_WORLDS, n: chosen.length })}</p>
          {plan.worlds.map(w => (
            <label className="small" key={w.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" style={{ width: 18, height: 18, flex: 'none', margin: 0 }} checked={chosen.includes(w.id)} disabled={!chosen.includes(w.id) && chosen.length >= MAX_WORLDS}
                onChange={e => { setNoRoom(false); setPicked(e.target.checked ? [...chosen, w.id] : chosen.filter(x => x !== w.id)); }} />
              {w.name} ({Math.ceil(JSON.stringify(w).length / 1024)} KB)
            </label>
          ))}
          {chosen.length < plan.worlds.length && <div className="row"><PixelButton scale={1} onClick={() => download('scrypture-other-worlds.json', exportJSON({ ...plan.state, worlds: { list: plan.worlds.filter(w => !chosen.includes(w.id)) } }))}>{t('xferExportRest')}</PixelButton></div>}
        </>
      )}
      {stale && <p className="small" role="alert">{t('xferChanged')}</p>}
      {noRoom && <p className="small" role="alert">{t('xferNoRoom')}</p>}
      <div className="row">
        <PixelButton scale={1} onClick={apply}>{t('xferApply')}</PixelButton>
        <PixelButton scale={1} onClick={() => onDone(false)}>{t('cancel')}</PixelButton>
      </div>
    </PixelFrame>
  );
}
