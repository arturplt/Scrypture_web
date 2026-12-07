/** The transfer format: a checked, compressed envelope around a save. Not encrypted. */
import { newId } from './id';
import { CURRENT_VERSION, type AppState } from './state';
import { importJSON, normalize } from './storage';

export const PREFIX = 'SCRY1:';
export const MAX_PACKED = 12 * 1024 * 1024, MAX_UNPACKED = 48 * 1024 * 1024;
export type TransferError = 'bad' | 'corrupt' | 'big' | 'newer' | 'unsupported';
export class BadTransfer extends Error { constructor(public why: TransferError) { super(why); } }

export interface Device { id: string; name: string }
export interface Received { state: AppState; from: string | null; at: number | null }

/** This device's own id, kept outside the save so that no received save can overwrite it. */
export function thisDevice(): Device {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const name = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Device';
  let id = '';
  try { id = localStorage.getItem('scrypture:device') ?? ''; if (!id) localStorage.setItem('scrypture:device', (id = newId())); } catch { id = newId(); }
  return { id, name };
}

async function sha256(text: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';   // only in secure contexts; gzip still carries its own check
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}

async function pipe(bytes: Uint8Array, through: CompressionStream | DecompressionStream, max: number): Promise<Uint8Array> {
  const source = new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } });
  const reader = (source.pipeThrough(through as unknown as TransformStream<Uint8Array, Uint8Array>)).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { void reader.cancel(); throw new BadTransfer('big'); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  parts.reduce((at, p) => { out.set(p, at); return at + p.length; }, 0);
  return out;
}

const supported = () => { if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') throw new BadTransfer('unsupported'); };
export async function gzip(text: string): Promise<Uint8Array> { supported(); return pipe(new TextEncoder().encode(text), new CompressionStream('gzip'), MAX_UNPACKED); }
export async function gunzip(bytes: Uint8Array, max = MAX_UNPACKED): Promise<string> {
  supported();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(await pipe(bytes, new DecompressionStream('gzip'), max)); }
  catch (e) { throw e instanceof BadTransfer ? e : new BadTransfer('corrupt'); }
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(text: string): Uint8Array {
  try { return Uint8Array.from(atob(text.replace(/\s+/g, '')), c => c.charCodeAt(0)); } catch { throw new BadTransfer('corrupt'); }
}

export async function packBytes(state: AppState, device: Device, now = Date.now()): Promise<Uint8Array> {
  const payload = JSON.stringify(state);
  return gzip(JSON.stringify({ format: 1, schema: CURRENT_VERSION, transferId: newId(), device, exportedAt: now, checksum: await sha256(payload), payload }));
}
export const packText = async (state: AppState, device: Device, now?: number) => PREFIX + toBase64(await packBytes(state, device, now));

export async function unpackBytes(bytes: Uint8Array): Promise<Received> {
  if (bytes.length > MAX_PACKED) throw new BadTransfer('big');
  const text = await gunzip(bytes);
  let env: any;
  try { env = JSON.parse(text); } catch { throw new BadTransfer('corrupt'); }
  if (!env || typeof env.payload !== 'string') throw new BadTransfer('bad');
  if (env.format > 1 || env.schema > CURRENT_VERSION) throw new BadTransfer('newer');
  if (env.checksum && globalThis.crypto?.subtle && env.checksum !== await sha256(env.payload)) throw new BadTransfer('corrupt');
  let state: AppState;
  try { state = normalize(JSON.parse(env.payload)); } catch { throw new BadTransfer('bad'); }
  return { state, from: typeof env.device?.name === 'string' ? env.device.name.slice(0, 20) : null, at: Number.isFinite(env.exportedAt) ? env.exportedAt : null };
}

/** A transfer file, or a plain JSON export. */
export async function unpackText(text: string): Promise<Received> {
  const t = text.trim();
  if (t.length > MAX_UNPACKED) throw new BadTransfer('big');
  if (t.startsWith(PREFIX)) return unpackBytes(fromBase64(t.slice(PREFIX.length)));
  try {
    const raw = JSON.parse(t);
    if (!raw || typeof raw !== 'object' || !('tasks' in raw)) throw new Error('not a save');
    const at = Date.parse(raw.exportedAt);
    return { state: importJSON(t), from: null, at: Number.isFinite(at) ? at : null };
  } catch (e) { throw new BadTransfer(/newer app version/.test((e as Error).message) ? 'newer' : 'bad'); }
}
