/** The pen scenery's shaders (see penGl.ts for how they are used), shared by the page's own drawing and the worker's. */

export const VERT = `attribute vec2 p; uniform vec2 uView; uniform vec4 uRect; varying vec2 vLocal;
void main() {
  vLocal = p * uRect.zw;
  vec2 px = uRect.xy + vLocal;
  gl_Position = vec4(px.x / uView.x * 2. - 1., 1. - px.y / uView.y * 2., 0., 1.);
}`;

/**
 * The picture is sampled in whole source pixels: the column and row are fixed first (`px`, `py`), then moved by a whole number of source pixels. The
 * move is an inverse lookup (we say where to take the colour from), so a positive wind takes it from the left and the picture moves right.
 */
export const FRAG = `precision highp float;
varying vec2 vLocal;
uniform sampler2D uTex;
uniform vec2 uPic;
uniform vec2 uTile2; // the neighbouring biome's tile row and the share of it dithered in
uniform vec4 uTile; // native origin and inverse atlas size, zero for ordinary textures
uniform vec4 uLight; // direction and warmth
uniform vec4 uTint; // the valley's ground: its brightness coloured towards rgb, by a (0: as it is)
uniform float uScale, uScroll, uMirror, uFlip, uOpacity, uNight;
uniform float uKind, uAmp, uPush, uTurb, uWave, uWave2, uPhase, uCycles;
const float TAU = 6.2831853;
// the colour (premultiplied) of the source pixel at column px, row py, after the wind has moved it
vec4 pick(float px, float py) {
  float sx = px, sy = py;
  if (uKind > 0.5 && uKind < 1.5) {
    float tip = 1.0 - clamp(py / max(uPic.y - 1.0, 1.0), 0.0, 1.0);   // the tip of a blade moves most; the bottom row not at all
    float sway = sin(uWave + TAU * uCycles * px / uPic.x + uPhase);
    float bend = uAmp * tip * tip * (uPush * 0.6 + uTurb * 0.4 * sway);
    sx = px - floor(bend + 0.5);
  } else if (uKind > 1.5) {
    // a cloud is not pushed along as a whole (that would make the layer hop): it is warped by a smooth field of slow diagonal waves, so the rounded
    // moves form soft, cloud-shaped patches (not rows and columns). Whole waves per picture, so it repeats with it; the two phases are bounded angles
    // from the caller, each used as it is: scaling an angle that wraps would jump.
    float amp = uAmp * (0.4 + 0.6 * abs(uPush));
    float k = TAU * uCycles / (uPic.x * 2.0);
    float dx = amp * (0.65 * sin(k * px + 0.034 * py + uWave + uPhase) + 0.35 * sin(2.0 * k * px - 0.052 * py - uWave2 + uPhase * 1.7));
    float dy = amp * 0.5 * sin(k * px + 0.047 * py + uWave2 + uPhase * 0.6);
    sx = px - floor(dx * (0.5 + 0.5 * uTurb) + 0.5);
    sy = py - floor(dy * (0.5 + 0.5 * uTurb) + 0.5);
    if (sy < 0.0 || sy >= uPic.y) return vec4(0.0);   // nothing is stretched in from the edge
  }
  float period = uMirror > 0.5 ? uPic.x * 2.0 : uPic.x;
  float u = mod(sx, period);
  if (uMirror > 0.5 && u >= uPic.x) u = period - 1.0 - u;
  if (uFlip > 0.5) u = uPic.x - 1.0 - u;
  float v = clamp(sy, 0.0, uPic.y - 1.0);
  vec2 texel = vec2(u, v) + 0.5;
  if (uTile.z == 0.0) return texture2D(uTex, texel / uPic);
  // The same wind-displaced texel indexes colour and relief. The mirrored strips
  // still catch the sun on the same side as their neighbours.
  vec2 org = uTile.xy;
  if (uTile2.y > 0.0 && fract(sin(dot(floor(texel), vec2(12.9898, 78.233))) * 43758.5453) < uTile2.y) org.y = uTile2.x;   // (a pixel of the strip's own picture is the neighbour's or not, the same every frame)
  vec2 uv = (org + texel) * uTile.zw;
  vec4 colour = texture2D(uTex, uv);
  vec3 map = texture2D(uTex, uv + vec2(0.5, 0.0)).rgb;
  vec2 n = (map.rg * 255.0 - 128.0) / 127.0;
  n.x *= 1.0 - 2.0 * uFlip;
  float nz = sqrt(max(0.0, 1.0 - dot(n, n)));
  float sun = max(0.0, dot(vec3(n, nz), uLight.xyz));
  // Low leaves receive less sky light than exposed flower heads.
  float gain = floor(16.0 * (0.70 + 0.36 * sun + 0.19 * map.b) + 0.5) / 16.0;
  colour.rgb *= gain + vec3(0.13, 0.0, -0.16) * uLight.w;
  return colour;
}
void main() {
  float py = floor(vLocal.y / uScale);
  vec4 c = pick(floor((vLocal.x + uScroll) / uScale), py) * uOpacity;
  if (uTint.a > 0.0) c.rgb = mix(c.rgb, min(vec3(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))) * uTint.rgb, vec3(c.a)), uTint.a);   // (premultiplied: kept within its alpha)
  if (uNight > 0.0) {   // night: as the page's filter did (brightness, then saturation), here so the browser has no filter pass over the canvas
    c.rgb *= 1.0 - 0.5 * uNight;
    c.rgb = mix(vec3(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))), c.rgb, 1.0 - 0.25 * uNight);
  }
  gl_FragColor = c;
}`;
