import { clamp, mix, radians, smooth, type Cue, type Vector } from './score';
import { cross, offset, sub, unit, type Basis } from './space';

type Context = CanvasRenderingContext2D;
type Face = { points: Vector[]; depth: number; color: number };
type Projection = (p: Vector) => Vector;

export function camera(cue: Cue, origin: Vector, width: number, height: number) {
  const [azimuth, elevation, distance] = cue.camera;
  const a = azimuth * radians, e = elevation * radians;
  const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
  const duet = mix(Number(cue.previous.cast === 'duet'), Number(cue.figure.cast === 'duet'), smooth(clamp(cue.u * 2)));
  // Allow room for extended arms even in tall Watch layouts.
  const focal = Math.min(1.64 * height, (2.02 - .72 * duet) * width);
  const follow = width < height ? .94 : .62;
  const project: Projection = ([x, y, z]) => {
    x -= origin[0] * follow; y -= 1.97; z -= origin[2] * follow;
    const forward = sa * x + ca * z;
    const depth = distance - ce * forward - se * y;
    const scale = focal / Math.max(.5, depth);
    return [width * .5 + scale * (ca * x - sa * z + 1.51 * duet), height * .495 - scale * (ce * y - se * forward), depth];
  };
  return { project, focal };
}

// One shared depth buffer for all the bodies in a shot. The surrounding
// artwork stays on the existing mixer canvas, including in Watch mode.
function surface() {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true });
  if (!gl) return;
  const program = gl.createProgram()!;
  function shader(type: number, source: string) {
    const shader = gl!.createShader(type)!;
    gl!.shaderSource(shader, source);
    gl!.compileShader(shader);
    gl!.attachShader(program, shader);
    gl!.deleteShader(shader);
  }
  shader(gl.VERTEX_SHADER, `#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 pigment;
    uniform vec2 size;
    out vec3 rgb;
    void main() {
      vec2 pos = (point.xy / size * 2.0 - 1.0) * vec2(1.0, -1.0);
      gl_Position = vec4(pos * point.z, point.z - 1.0, point.z);
      rgb = pigment;
    }`);
  shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision mediump float;
    in vec3 rgb;
    out vec4 color;
    void main() { color = vec4(rgb, 1.0); }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const size = gl.getUniformLocation(program, 'size');
  let data = new Float32Array(65536);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', () => { gpu = undefined; });
  return (ctx: Context, faces: Face[], w: number, h: number) => {
    if (gl.isContextLost()) return false;
    if (canvas.width !== ctx.canvas.width) canvas.width = ctx.canvas.width;
    if (canvas.height !== ctx.canvas.height) canvas.height = ctx.canvas.height;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(size, w, h);
    let n = 0;
    for (const { points, color } of faces) {
      if (data.length < n + 36) {
        const larger = new Float32Array(data.length * 2);
        larger.set(data); data = larger;
      }
      for (let i = 1; i < points.length - 1; i++) {
        for (const p of [points[0], points[i], points[i + 1]]) {
          data[n++] = p[0]; data[n++] = p[1]; data[n++] = p[2];
          data[n++] = (color >> 16) / 255; data[n++] = ((color >> 8) & 255) / 255; data[n++] = (color & 255) / 255;
        }
      }
    }
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, n / 6);
    ctx.drawImage(canvas, 0, 0, w, h);
    return true;
  };
}
let gpu: ReturnType<typeof surface> | null;

function tint(color: number, amount: number, rim: number) {
  const c = (shift: number) => Math.min(255, Math.round(((color >> shift) & 255) * amount + rim));
  return c(16) << 16 | c(8) << 8 | c(0);
}

// A ring specifies height, half-width, half-depth and the color of the
// panel below it. All costume parts use the same local coordinates.
export type Ring = [number, number, number, number];

const profiles = new Map<number, [number, number][]>();
function profile(segments: number) {
  let points = profiles.get(segments);
  if (!points) {
    points = Array.from({ length: segments }, (_, i) => {
      const angle = (i - .5) * Math.PI * 2 / segments;
      return [Math.sin(angle), Math.cos(angle)];
    });
    profiles.set(segments, points);
  }
  return points;
}

export function mesh(project: Projection, width: number, height: number) {
  const faces: Face[] = [];
  let intensity = 1;
  function face(points: Vector[], color: number, normal: Vector) {
    const [a, b, c] = points;
    if ((b[0] - a[0]) * (c[1] - a[1]) >= (c[0] - a[0]) * (b[1] - a[1])) return;
    if (points.some(p => p[2] < .51) || points.every(p => p[0] < 0) || points.every(p => p[0] > width)) return;
    const direct = -.55 * normal[0] + .72 * normal[1] + .43 * normal[2];
    const light = (.66 + .52 * Math.max(0, direct)) * intensity;
    const rim = Math.max(0, normal[0] * .88 + normal[1] * .35 - normal[2] * .34 - .42) * 87;
    const depth = points.reduce((sum, p) => sum + p[2], 0) / points.length;
    faces.push({ points, depth, color: tint(color, light, rim * intensity) });
  }

  function shell(center: Vector, axes: Basis, rings: Ring[], segments = 8) {
    const outline = profile(segments);
    const ring = ([y, x, z]: Ring) => outline.map(([s, c]) => offset(center, axes, x * s, y, z * c));
    let lower = ring(rings[0]), base = lower.map(project);
    for (let row = 1; row < rings.length; row++) {
      const upper = ring(rings[row]), top = upper.map(project);
      for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments;
        const normal = unit(cross(sub(lower[j], lower[i]), sub(upper[i], lower[i])));
        face([base[i], base[j], top[j], top[i]], rings[row][3], normal);
      }
      if (row === 1 || row === rings.length - 1) {
        for (let i = 1; i < segments - 1; i++) {
          if (row === 1) face([base[0], base[i + 1], base[i]], rings[0][3], sub([0, 0, 0], axes.y));
          if (row === rings.length - 1) face([top[0], top[i], top[i + 1]], rings[row][3], axes.y);
        }
      }
      lower = upper; base = top;
    }
  }

  function box(center: Vector, axes: Basis, x: number, y: number, z: number, color: number) {
    shell(center, axes, [[-y, x * Math.SQRT2, z * Math.SQRT2, color], [y, x * Math.SQRT2, z * Math.SQRT2, color]], 4);
  }

  function segment(start: Vector, end: Vector, profile: [number, number, number][], segments = 7) {
    const y = unit(sub(end, start));
    const x = unit(cross(y, Math.abs(y[2]) > .95 ? [0, 1, 0] : [0, 0, 1]));
    const axes = { x, y, z: cross(x, y) };
    const length = Math.hypot(...sub(end, start));
    shell(start, axes, profile.map(([t, r, color]) => [t * length, r, r, color]), segments);
  }

  function band(a: Vector, b: Vector, radius: number, color: number) {
    segment(a, b, [[0, radius, color], [1, radius, color]], 6);
  }

  function draw(ctx: Context) {
    if (gpu === undefined) gpu = surface() ?? null;
    if (gpu?.(ctx, faces, width, height)) return;
    // Canvas-only browsers use the same geometry, ordered back to front.
    faces.sort((a, b) => b.depth - a.depth);
    for (const { points, color } of faces) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
      ctx.fill();
    }
  }
  return { shell, box, segment, band, draw, dim(value: number) { intensity = value; } };
}
export type Mesh = ReturnType<typeof mesh>;
