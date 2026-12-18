import { useAppState } from '../data/hooks';
import { FIELD_ACTS } from '../domain/fieldNotes';
import { roster } from '../domain/penWorld';
import { useI18n } from '../i18n/useT';
import { PixelFrame } from '../ui/PixelFrame';

const ACT_ICON: Record<string, string> = { feeding: '🍃', drinking: '💧', sleeping: '💤', grooming: '✨', stretching: '↔', stalking: '👁', chasing: '💨', fleeing: '‼', alert: '❗', digging: '⛏', roaming: '👣', resting: '·', perching: '🌿', flying: '〰', tracks: '🐾', burrow: '🕳', young: '🥚', larder: '🌰' };

/** Faunarite's field notes: every animal the player has watched in the Pen, how often, and what it was seen doing. */
export function FaunariteNotes() {
  const { t } = useI18n();
  const field = useAppState((s) => s.valley.field) ?? {};
  const rows = Object.entries(field)
    .map(([id, n]) => ({ id, n, name: roster.find((s) => s.id === id)?.name ?? id }))
    .sort((a, b) => b.n.seen - a.n.seen || a.name.localeCompare(b.name));
  return (
    <PixelFrame theme="gold_thick" scale={1} className="card fn-panel">
      {!rows.length && <p className="small">{t('fnNotesEmpty')}</p>}
      {rows.map(({ id, n, name }) => (
        <div key={id} className="row between" style={{ gap: 8, padding: '4px 0' }}>
          <div>
            <b>{name}{n.rare ? ' ★' : ''}</b>
            <div className="small">{FIELD_ACTS.filter((a) => n.acts.includes(a)).map((a) => `${ACT_ICON[a]} ${a}`).join('  ')}</div>
          </div>
          <span className="small">{n.seen}× {t('fnNotesSeen')}</span>
        </div>
      ))}
    </PixelFrame>
  );
}
