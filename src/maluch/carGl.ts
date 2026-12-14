import { lightingStats, type MaterialSheet, type Shade } from './lighting';

// Opt-in: shade up to two native-size sprites in one draw. Canvas 2D still
// handles placement, wheels, masks and UI. No GPU readback or full-screen GL.
const vertex = `#version 300 es
uniform vec4 data[12];
uniform vec2 size;
flat out int base;
out vec2 pixel;
void main() {
  base = gl_InstanceID * 6;
  pixel = vec2(gl_VertexID & 1, gl_VertexID >> 1) * data[base].zw;
  gl_Position = vec4(float(gl_InstanceID) - 1. + pixel.x * 2. / size.x,
                     1. - pixel.y * 2. / size.y, 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D sheet;
uniform vec4 data[12];
flat in int base;
in vec2 pixel;
out vec4 colour;
const vec3 warm = vec3(1., .79, .47);
const float spec = 135. / 255.;
float relief(vec3 m) {
  return m.g - 128. + (m.r - 128.) / 32.;
}
float heightAt(ivec2 p, ivec2 layer, ivec4 rect) {
  if (any(lessThan(p, rect.xy)) || any(greaterThanEqual(p, rect.xy + rect.zw))
      || texelFetch(sheet, p, 0).a == 0.) return -1000.;
  return relief(texelFetch(sheet, p + 2 * layer, 0).rgb * 255.);
}
float shine(vec3 n, vec3 l, float gloss) {
  float h = max(0., dot(n, normalize(l + vec3(0., 0., 1.))));
  float broad = pow(h, 8.);
  return mix(broad, pow(broad, 6.), gloss) * gloss * spec;
}
void main() {
  ivec4 rect = ivec4(data[base]);
  ivec2 p = rect.xy + ivec2(pixel), layer = ivec2(0, textureSize(sheet, 0).y / 3);
  vec4 albedo = texelFetch(sheet, p, 0);
  if (albedo.a == 0.) discard;
  vec3 n = normalize(texelFetch(sheet, p + layer, 0).rgb * 2. - 1.);
  vec3 material = texelFetch(sheet, p + 2 * layer, 0).rgb;
  float z = relief(material * 255.), gloss = 1. - material.b;
  vec3 light = data[base + 1].xyz, l = normalize(light);
  float r = max(.001, length(light.xy));
  ivec2 d = ivec2(round(light.xy * vec2(1., -1.) / r));
  float rise = light.z * length(vec2(d)) / r;
  float hit = max(heightAt(p + d, layer, rect) - rise, heightAt(p + 3*d, layer, rect) - 3.*rise);
  float vis = 1. - .68 * clamp((hit - z - .35) * .55, 0., 1.);
  vec3 rgb = albedo.rgb * data[base + 3].rgb + data[base + 2].rgb * vis *
    (albedo.rgb * max(0., dot(n, l)) + shine(n, l, gloss));
  vec3 lamp = data[base + 4].xyz, bulb = data[base + 5].xyz;
  if (lamp.z > 0.) {
    vec3 v = vec3((lamp.xy - floor(pixel)) * vec2(1., -1.), 12.);
    rgb += albedo.rgb * warm * lamp.z * max(0., dot(n, normalize(v))) * 1.4 / (1. + dot(v,v) / 180.);
  }
  if (bulb.z > 0.) {
    vec3 v = vec3((bulb.xy - floor(pixel)) * vec2(1., -1.), 80. - z);
    float power = bulb.z * 1.1 / (1. + dot(v,v) / 30000.);
    l = normalize(v);
    rgb += power * (albedo.rgb * warm * (.1 + max(0., dot(n,l))) +
                    vec3(1., .85, .58) * shine(n, l, gloss));
  }
  colour = vec4(min(rgb, vec3(1.)) * albedo.a, albedo.a);
}`;

export function createCarBatch(maps: MaterialSheet) {
  const { image, frames } = maps;
  const rects = Object.values(frames);
  if (!image.naturalWidth || image.naturalHeight % 3 || !rects.length ||
    rects.some(([x, y, w, h]) => x + w > image.naturalWidth || y + h > image.naturalHeight / 3)) return null;
  const canvas = document.createElement('canvas');
  const stride = Math.max(...rects.map(r => r[2]));
  canvas.width = stride * 2;
  canvas.height = Math.max(...rects.map(r => r[3]));
  let gl: WebGL2RenderingContext | null;
  try {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
  } catch { return null; }
  if (!gl) return null;
  const program = gl.createProgram(), texture = gl.createTexture();
  const dispose = () => {
    gl.deleteProgram(program); gl.deleteTexture(texture);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  if (!program || !texture) { dispose(); return null; }
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) { dispose(); return null; }
      gl.shaderSource(shader, source); gl.compileShader(shader);
      gl.attachShader(program, shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { dispose(); return null; }
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), canvas.width, canvas.height);
    const location = gl.getUniformLocation(program, 'data[0]');
    if (!location || gl.getError() !== gl.NO_ERROR) { dispose(); return null; }

    const values = new Float32Array(48);
    let count = 0;
    return {
      stride, dispose,
      queue(id: string, s: Shade) {
        if (!frames[id] || count >= 2 || gl.isContextLost()) return;
        const i = count * 24;
        values.set(frames[id], i);
        values.set(s.light, i + 4); values.set(s.key, i + 8); values.set(s.ambient, i + 12);
        for (let j = 0; j < 2; j++) {
          const source = j ? s.bulb : s.lamp, at = i + 16 + j * 4;
          values[at] = source?.x ?? 0; values[at + 1] = source?.y ?? 0; values[at + 2] = source?.k ?? 0;
        }
        return count++;
      },
      flush() {
        const n = count; count = 0;
        if (!n || gl.isContextLost()) return null;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform4fv(location, values);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
        lightingStats.gpu += n;
        return canvas;
      },
    };
  } catch {
    dispose();
    return null;
  }
}
