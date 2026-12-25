/** A canvas to paint on that works in a worker as well as on the page (the pen's soil is painted in one: penSoil.worker.ts). */
export function anyCanvas(w: number, h: number): HTMLCanvasElement {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
/** a picture from the site, decoded (a worker has no `Image`) */
export async function anyPicture(url: string): Promise<{ picture: CanvasImageSource; w: number; h: number }> {
  if (typeof document === 'undefined') {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ': ' + r.status);
    const picture = await createImageBitmap(await r.blob());
    return { picture, w: picture.width, h: picture.height };
  }
  const img = new Image();
  img.src = url;
  await img.decode();
  return { picture: img, w: img.naturalWidth, h: img.naturalHeight };
}
/** Gives a canvas's memory back at once. A pen chunk's pictures are megabytes on the graphics card, and the browser would keep them until it happens to tidy up: after a long walk that slowed every drawing down. */
export const letGo = (c: HTMLCanvasElement | null | undefined) => { if (c) c.width = c.height = 0; };
