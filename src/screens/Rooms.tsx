import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { createValleyPainter, type ValleyPainter } from '../ui/penValley';
import { createRoomLight } from '../ui/penLamps';
import { roomKinds, room, roomScene } from '../ui/penRooms';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import './valley.css';

const W = 300, H = 300;
const NAME: Record<string, string> = {
  cottage: 'Cottage', lodge: 'Beaver lodge', oak: 'Hollow oak', moss: 'Moss hall', sandstone: 'Sandstone study', mine: 'Mine forge',
  sun: 'Sun shrine', roots: 'Root workshop', grotto: 'Crystal grotto', keep: 'Keep hall', basalt: 'Basalt kitchen', glacier: 'Glacier lodge',
  barn: 'Barn', shed: 'Shed',
};

function RoomView({ kind, painter, ready, night, big, level }: { kind: string; painter: ValleyPainter | null; ready: number; night: boolean; big: boolean; level: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = cv.current?.getContext('2d');
    if (!g || !painter) return;
    g.imageSmoothingEnabled = false;
    room(g, W, H, (id, x, y, corner) => {
    const e = painter.catalog?.byId.get(id), page = e && painter.page(e);
    if (!e || !page) return;
    const [u, v, w, h] = e.rect;
    g.drawImage(page, u, v, w, h, corner ? x : x - e.pivot[0], corner ? y : y - e.pivot[1], w, h);
    return { w, h, px: e.pivot[0], py: e.pivot[1] };
  }, kind, night ? 1 : 0, { chunk: kind.length * 7, level });
    const sprite = (id: string, normal: boolean) => {
      const e = painter.catalog?.byId.get(id), img = e && (normal ? painter.normalPage(e) : painter.page(e));
      return e && img ? { img, rect: e.rect, pivot: e.pivot } : null;
    };
    const light = createRoomLight({ albedo: (id) => sprite(id, false), normal: (id) => sprite(id, true), name: (id) => painter.catalog?.byId.get(id)?.name ?? '' });
    light.finish(g, roomScene(kind, { chunk: kind.length * 7, level }, W, H, night ? 1 : 0, [], ''));
  }, [kind, painter, ready, night, level]);
  return <canvas ref={cv} width={W} height={H} className="pixel" style={{ width: '100%', maxWidth: big ? 600 : 300, imageRendering: 'pixelated' }} />;
}

/** /apps/rooms: every entrance's room, by day and by night. */
export function Rooms() {
  const { t } = useI18n();
  const [painter, setPainter] = useState<ValleyPainter | null>(null), [ready, setReady] = useState(0);
  const [night, setNight] = useState(false), [level, setLevel] = useState(0), [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const p = createValleyPainter(() => setReady((n) => n + 1));
    setPainter(p);
    return () => p.destroy();
  }, []);
  return (
    <div className="screen bd">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
        <h1 className="title">{t('rooms')}</h1>
      </div>
      <PixelFrame theme="gold_thick" scale={1} className="card bd-panel">
        <div className="row wrap fn-buttons">
          <PixelButton scale={1} size="compact" className={!night ? 'fn-on' : ''} aria-pressed={!night} onClick={() => setNight(false)}>{t('ctNoon')}</PixelButton>
          <PixelButton scale={1} size="compact" className={night ? 'fn-on' : ''} aria-pressed={night} onClick={() => setNight(true)}>{t('ctMoon')}</PixelButton>
          {[['⌂', 0, 'Main room'], ['▲', 1, 'Attic'], ['▼', 2, 'Cellar']].map(([label, n, name]) => (
            <PixelButton key={n as number} scale={1} size="compact" className={level === n ? 'fn-on' : ''} aria-pressed={level === n} aria-label={name as string} onClick={() => setLevel(n as number)}>{label}</PixelButton>
          ))}
        </div>
        {open && (
          <div>
            <div className="small">{NAME[open] ?? open}</div>
            <RoomView kind={open} painter={painter} ready={ready} night={night} big level={level} />
          </div>
        )}
        <div className="bd-list" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
          {roomKinds.map((k) => (
            <button key={k} type="button" className={'bd-entry' + (open === k ? ' fn-on' : '')} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }} aria-pressed={open === k} onClick={() => setOpen(open === k ? null : k)}>
              <RoomView kind={k} painter={painter} ready={ready} night={night} big={false} level={level} />
              <span className="small">{NAME[k] ?? k}</span>
            </button>
          ))}
        </div>
      </PixelFrame>
    </div>
  );
}
