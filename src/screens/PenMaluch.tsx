import { MaluchHill } from './MaluchHill';

/** The endless hills, in Bóbr's pen. The levels, garage and editor stay on Maluchrite's own page. */
export function PenMaluch({ hold, onExit }: { hold: boolean; onExit: () => void }) {
  return <MaluchHill pen={{ hold }} onMenu={onExit} />;
}
