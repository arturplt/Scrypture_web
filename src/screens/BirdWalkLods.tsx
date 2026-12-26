import { useEffect, useRef } from 'react';
import { birdArt, drawBirdRig } from '../ui/birdLods';
import rigs from '../domain/birdLods.json';

const levels = [0, 1, 2] as const;

/** A single clock keeps the L2 pairs aligned with both eight-key gaits. */
export function BirdWalkLods({ id, name, still }: { id: string; name: string; still: boolean }) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    const views = levels.map(level => ({
      g: refs.current[level]?.getContext('2d'),
      rig: rigs[level],
      art: birdArt(id, level),
    }));
    let i = 0;
    const draw = () => {
      for (const { g, rig, art } of views) {
        if (!g) continue;
        g.clearRect(0, 0, rig.body[0], rig.body[1]);
        if (!art?.albedo.naturalWidth) continue;
        g.save();
        g.translate(rig.pivot[0], rig.pivot[1]);
        drawBirdRig(g, art, 0, still ? rig.rest : rig.walk[i], 0, i * rig.walkFrameMs);
        g.restore();
      }
    };
    const images = views.flatMap(({ art }) => [art?.albedo, art?.shadow, art?.smoke]);
    images.forEach(img => img?.addEventListener('load', draw));
    draw();
    const timer = still ? undefined : window.setInterval(() => {
      i = (i + 1) % rigs[0].walk.length;
      draw();
    }, rigs[0].walkFrameMs);
    return () => {
      window.clearInterval(timer);
      images.forEach(img => img?.removeEventListener('load', draw));
    };
  }, [id, still]);
  return <>{levels.map(level => {
    const [w, h] = rigs[level].body;
    return <canvas key={level} ref={el => { refs.current[level] = el; }} width={w} height={h}
      className="pixel" role="img" aria-label={name + ' ' + w + 'px'} />;
  })}</>;
}
