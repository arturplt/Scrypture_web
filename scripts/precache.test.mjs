import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isPrecached, precacheOf, serviceWorker } from './precache.mjs';

let dir;
const put = (path, text = 'x') => { const f = join(dir, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'precache-')); put('index.html', '<html>'); put('assets/index-abc.js'); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the offline download', () => {
  it('takes the app and the pen, and leaves the games, books and shelves for when they are opened', () => {
    for (const u of ['/assets/index-abc.js', '/assets/raw/box.png', '/assets/catalog/world.json', '/assets/catalog/vale-lod1-0.png', '/assets/terrain/living06/lod1-albedo.png', '/icons/icon-512.png']) expect(isPrecached(u), u).toBe(true);
    for (const u of ['/assets/maluch/rally/atlas_albedo.png', '/assets/catalog/studio-00.png', '/assets/terrain/living14/preview.png', '/assets/terrain/fauna-review/x.png', '/assets/wildlife-book/a.png', '/quiz/words/words.txt', '/assets/raw/wood.9.png', '/Ground_06.html', '/sw.js', '/CNAME']) expect(isPrecached(u), u).toBe(false);
  });
  it('lists only files that are in the build', () => {
    put('sw.js'); put('assets/maluch/car.png');
    expect(precacheOf(dir).urls).toEqual(['/', '/assets/index-abc.js']);
  });
  it('is a new version when a picture is redrawn under the same name', () => {
    put('assets/raw/box.png', 'old'); const a = precacheOf(dir).version;
    expect(precacheOf(dir).version).toBe(a);
    put('assets/raw/box.png', 'new'); expect(precacheOf(dir).version).not.toBe(a);
  });
  it('stops the build when it grows past the limit', () => {
    put('assets/raw/big.png', 'x'.repeat(500));
    expect(() => serviceWorker(dir, 400)).toThrow(/limit/);
    expect(serviceWorker(dir, 4000).src).toContain('"/assets/raw/big.png"');
  });
});
