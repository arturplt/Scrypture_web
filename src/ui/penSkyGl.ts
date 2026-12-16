/**
 * The onboarding's sky, drawn by Paperplane's skybox shader (screens/worldgl.ts SKY_FS): the air scattering the sun's light, the stars and
 * the Milky Way. Only the sky: the clouds, mountains and tree line are the pen's own layers over it, and the sun and moon are its own bodies
 * (the shader's sun glow lies where the sun is, its disc is switched off). The Milky Way turns slowly; nothing else moves.
 */
export interface SkyState { /** the sun's place: 0 left .. 1 right, and how high (0 on the horizon .. 1 overhead, negative below) */ x: number; up: number; /** 0 day .. 1 night */ night: number }

const HORIZON = 0.84;   // (the horizon is this far down the picture's middle line: the sun's 8 % from the bottom, as the pen places it)
const TAN_Y = 1.03;
/** how many steps of each colour the sky has (`?dither=8` for another number, `?dither=0` for the smooth sky) */
const DITHER = (() => { const v = new URLSearchParams(location.search).get('dither'); return v === null ? 12 : Number(v) || 0; })();

/** Starts the sky on `canvas`; returns what stops it. A no-op (and `failed`) when WebGL 2 is not there. */
export function startSkybox(canvas: HTMLCanvasElement, starsUrl: string, state: () => SkyState, failed: () => void, ready?: () => void): () => void {
  let stopped = false, raf = 0, cleanup = () => {};
  void import('../screens/worldgl').then(({ SKY_VS, SKY_FS }) => {
    if (stopped) return;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) { failed(); return; }
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    let prog: WebGLProgram;
    try {
      prog = gl.createProgram()!;
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, SKY_VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, SKY_FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    } catch { failed(); return; }
    const loc = new Map<string, WebGLUniformLocation | null>();
    const U = (n: string) => { if (!loc.has(n)) loc.set(n, gl.getUniformLocation(prog, n)); return loc.get(n)!; };
    let tex: WebGLTexture | null = null, step = 0.0064;
    const img = new Image();
    img.onload = () => {
      if (stopped) return;
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);   // (no blending between its pixels)
      step = 2 / img.naturalWidth;   // (the picture's rim moves one of its pixels at a time)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    img.src = starsUrl;
    const t0 = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 100) return;   // (10 frames a second is plenty for a sky that hardly moves)
      last = now;
      const cw = Math.max(1, canvas.clientWidth), ch = Math.max(1, canvas.clientHeight), k = 1 / Math.ceil(1 / Math.min(1, 700 / Math.min(cw, ch), 1100 / Math.max(cw, ch)));   // (one canvas pixel to one screen pixel, or to 2, 3 ... whole ones when the pen is bigger than about 700 x 1100: the cost stays bounded on a big screen, and the dither's cells stay square)
      const w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const st = state(), tanX = TAN_Y * (w / h), p = Math.atan(HORIZON * TAN_Y);
      const F = [Math.cos(p), 0, -Math.sin(p)], Rr = [0, 1, 0], Uu = [-Math.sin(p), 0, -Math.cos(p)];
      const vx = st.x * 2 - 1, vy = 1 - 2 * (1 - (0.08 + Math.max(-0.4, st.up) * 0.72));   // (where the sun is on the picture, as the shader's screen coordinates)
      const sd = [0, 1, 2].map(i => F[i] + Rr[i] * vx * tanX + Uu[i] * vy * TAN_Y), sl = Math.hypot(sd[0], sd[1], sd[2]);
      const sun = sd.map(v => v / sl), e = -sun[2];   // (z is down)
      const day = Math.max(0, Math.min(1, (e + 0.1) / 0.2)), t = Math.max(0, Math.min(1, (e - 0.15) / 0.45));
      gl.viewport(0, 0, w, h); gl.useProgram(prog); gl.disable(gl.DEPTH_TEST);
      gl.uniform3f(U('uF'), F[0], F[1], F[2]); gl.uniform3f(U('uR'), Rr[0], Rr[1], Rr[2]); gl.uniform3f(U('uU'), Uu[0], Uu[1], Uu[2]); gl.uniform2f(U('uTan'), tanX, TAN_Y);
      gl.uniform3f(U('uSun'), sun[0], sun[1], sun[2]); gl.uniform3f(U('uHor'), 0.62, 0.78, 0.9); gl.uniform3f(U('uZen'), 0.3, 0.52, 0.85);
      gl.uniform3f(U('uMoonD'), 0, 0, 1); gl.uniform3f(U('uMoonR'), 0, 1, 0); gl.uniform3f(U('uMoonU'), 1, 0, 0); gl.uniform1f(U('uMoonK'), -1); gl.uniform1f(U('uMoonDist'), 60); gl.uniform1f(U('uMoonRad'), 0.27);
      gl.uniform4f(U('uNight'), 0.02, 0.03, 0.09, st.night); gl.uniform1f(U('uDay'), day * (1 - st.night)); gl.uniform1f(U('uNoon'), t * t * (3 - 2 * t));
      gl.uniform1f(U('uTime'), (now - t0) / 1000); gl.uniform1f(U('uSpin'), Math.floor((now - t0) / 1000 * 0.03 / step) * step);   // (the Milky Way turns round the sky's top, once in about three and a half minutes, a whole pixel of its rim at a time)
      gl.uniform1f(U('uFx'), 1); gl.uniform1f(U('uHasStars'), tex ? 1 : 0); gl.uniform1f(U('uNoSun'), 1); gl.uniform1f(U('uExpo'), 0.9); gl.uniform1f(U('uDither'), DITHER);
      if (tex) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U('uStars'), 2); gl.activeTexture(gl.TEXTURE0); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (tex && ready) { ready(); ready = undefined; }   // (the first picture with its stars in)
    };
    let last = -1e9;
    raf = requestAnimationFrame(draw);
    cleanup = () => { cancelAnimationFrame(raf); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  }).catch(failed);
  return () => { stopped = true; cleanup(); };
}
