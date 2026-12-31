import { describe, it, expect } from 'vitest';
import { summarizeFrames, reportText, type FlightFrame, type FlightReport } from './flightTest';

const f = (over: Partial<FlightFrame>): FlightFrame => ({ t: 0, gap: 16, work: 4, upMs: 0, upKB: 0, near: 1, rings: 0, tris: 100, gpuMs: null, tex: 1, chunks: 1, heapMB: 1, ...over });

describe('the flight test summary', () => {
  it('counts coarse ground by the time it was on the screen, not by frames', () => {
    const r = summarizeFrames([f({ gap: 10 }), f({ gap: 10 }), f({ gap: 60, near: 0.2 }), f({ gap: 20, rings: 1 })]);
    expect(r.coarsePct).toBeCloseTo(80);
    expect(r.slow).toBe(1);
  });
  it('does not call the ground coarse where no close ground is wanted', () => {
    expect(summarizeFrames([f({ near: null })]).coarsePct).toBe(0);
  });
  it('keeps the worst upload and leaves the GPU time out when there is none', () => {
    const r = summarizeFrames([f({ upMs: 3, upKB: 900 }), f({ upMs: 7, upKB: 20 })]);
    expect([r.uploadMaxMs, r.uploadMaxKB, r.gpuMs]).toEqual([7, 900, null]);
    expect(summarizeFrames([f({ gpuMs: 4 }), f({}), f({ gpuMs: 8 })]).gpuMs).toBe(6);
  });
  it('says when a run is not to be compared', () => {
    const all = summarizeFrames([f({})]), r: FlightReport = { readyMs: 2500, pageReadyMs: 3000, all, phases: { ridge: all }, peak: { tex: 1, chunks: 1, heapMB: 1 }, spoiled: 'stepped', size: '10x10', ua: '', renderer: '' };
    expect(reportText(r)).toContain('not comparable: stepped'); expect(reportText(r)).toContain('ridge');
  });
  it('survives a phase with no frames', () => { expect(summarizeFrames([]).frame.p95).toBe(0); });
});
