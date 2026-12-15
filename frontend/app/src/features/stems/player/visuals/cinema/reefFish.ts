import { seed } from '../artSceneState';
import { illuminate, oval, shade, type Brush } from './oceanBrush';

export type DiveLight = { bass: number; voice: number; beat: number; glint: number };

function eye(c: Brush, x: number, y: number, r: number, rim = '#ffe289') {
  oval(c, x, y, r, r, rim);
  oval(c, x, y, 0.76 * r, 0.76 * r, '#061429');
  oval(c, x + 0.24 * r, y - 0.32 * r, 0.22 * r, 0.22 * r, '#e5ffff');
}

// All fish face +x in local space. The caudal fan foreshortens on
// the cross stroke while the paired fins scull independently.
function tail(c: Brush, stroke: number, base: number, reach: number, depth: number, fork: number, tint: string) {
  const x = base - reach * (1 - 0.24 * Math.sin(stroke) ** 2);
  c.beginPath();
  c.moveTo(base + 0.05, -0.031);
  c.quadraticCurveTo(base - 0.04, -0.04, x, -depth);
  c.quadraticCurveTo(x + fork, 0, x, depth);
  c.quadraticCurveTo(base - 0.04, 0.04, base + 0.05, 0.031);
  c.fillStyle = shade(c, -depth, depth, tint, '#427c98c0', tint);
  c.fill();
  c.strokeStyle = tint;
  c.lineWidth = 0.009;
  c.stroke();
}
// A broad moving glint follows the curve of the back. The lower edge picks
// up reflected sand light. Called inside the existing body clip.
function reflectedLight(c: Brush, phase: number, light: number) {
  const x = 0.21 * Math.sin(phase * 0.43);
  const sheen = c.createRadialGradient(x, -0.22, 0, x, -0.22, 0.4);
  sheen.addColorStop(0, `rgba(206,255,242,${0.26 + 0.31 * light})`);
  sheen.addColorStop(0.54, '#77e6e91a');
  sheen.addColorStop(1, '#46dbe700');
  c.fillStyle = sheen;
  c.fillRect(-0.5, -0.36, 1, 0.72);
  c.fillStyle = shade(c, 0.01, 0.28, '#05203400', '#05203957', '#d9dd9e55');
  c.fillRect(-0.5, 0, 1, 0.33);
}

function fin(c: Brush, phase: number, tint: string) {
  c.save();
  c.rotate(-0.23 + 0.32 * Math.sin(phase));
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(-0.082, -0.037, -0.186, -0.026);
  c.bezierCurveTo(-0.173, 0.068, -0.13, 0.084, 0, 0.016);
  c.fillStyle = shade(c, -0.04, 0.07, tint, '#5a9fbd70', '#d2effb44');
  c.fill();
  c.strokeStyle = tint;
  c.lineWidth = 0.004;
  c.stroke();
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    c.moveTo(-0.009, 0.005);
    c.quadraticCurveTo(-0.083, i * 0.008 - 0.009, -0.174 + 0.009 * i, -0.017 + 0.017 * i);
  }
  c.strokeStyle = '#d9fbf64f';
  c.lineWidth = 0.0025;
  c.stroke();
  c.restore();
}

export function frenchAngel(c: Brush, phase: number, { voice, glint, beat }: DiveLight) {
  const wave = Math.sin(phase);
  tail(c, phase, -0.3, 0.2, 0.12, -0.11, '#152c45');
  // Long streamers, metallic charcoal scales rimmed with gold, no juvenile bars.
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    c.beginPath();
    c.moveTo(0.24, -0.18);
    c.bezierCurveTo(0.011, -0.405, -0.23, -0.31, -0.596, -0.28 + 0.039 * wave);
    c.quadraticCurveTo(-0.336, -0.238, -0.322, -0.012);
    c.fillStyle = shade(c, -0.323, -0.08, '#538d9a', '#071e37', '#152539');
    c.fill();
    c.lineWidth = 0.006;
    c.strokeStyle = '#8cbfc998';
    c.stroke();
    c.clip();
    c.beginPath();
    for (let i = 0; i < 17; i++) {
      const u = i / 16;
      c.moveTo(-0.08 - 0.23 * u, -0.11);
      c.quadraticCurveTo(-0.1 - 0.24 * u, -0.22, -0.11 - 0.45 * u, -0.326 + 0.041 * u * wave);
    }
    c.strokeStyle = '#94dce254';
    c.lineWidth = 0.003;
    c.stroke();
    c.restore();
  }
  c.beginPath();
  c.moveTo(0.475, 0.02);
  c.bezierCurveTo(0.355, -0.017, 0.392, -0.29, 0.03, -0.293);
  c.quadraticCurveTo(-0.258, -0.294, -0.343, -0.046);
  c.lineTo(-0.34, 0.047);
  c.bezierCurveTo(-0.181, 0.335, 0.168, 0.413, 0.475, 0.02);
  c.fillStyle = shade(c, -0.3, 0.29, '#527895', '#192c43', '#0e2238', '#23364c', '#091c2e');
  c.fill();
  illuminate(c, -0.29, 0.21, voice * 0.72);
  c.save();
  c.clip();
  for (let j = 0; j < 15; j++) {
    const row = -0.27 + j * 0.037;
    c.beginPath();
    for (let i = 0; i < 13; i++) {
      const x = -0.348 + i * 0.039 + (j % 2) * 0.019 - 0.57 * row * row;
      const y = row * (1 - 2.5 * x * x) + 0.006 * Math.sin(i * 0.59 + j * 0.23);
      c.moveTo(x, y);
      c.quadraticCurveTo(x - 0.026, y + 0.013, x - 0.003, y + 0.027 - 0.04 * x * x);
    }
    c.strokeStyle = `hsla(43,90%,${47 + 22 * glint + 12 * beat + 9 * Math.sin(j * 0.64 + phase * 0.62)}%,${0.58 + 0.4 * glint})`;
    c.lineWidth = 0.004 + 0.003 * Math.cos(row * 6);
    c.stroke();
  }
  const cheek = c.createRadialGradient(0.34, 0.074, 0.005, 0.34, 0.074, 0.31);
  cheek.addColorStop(0, '#829ba5');
  cheek.addColorStop(0.58, '#425a70');
  cheek.addColorStop(1, '#20334600');
  oval(c, 0.359, 0.05, 0.206, 0.334, cheek, -0.23);
  c.beginPath();
  c.moveTo(0.151, -0.185);
  c.quadraticCurveTo(0.244, 0.012, 0.122, 0.159);
  c.lineWidth = 0.012;
  c.strokeStyle = '#0c2136';
  c.stroke();
  c.lineWidth = 0.004;
  c.strokeStyle = '#a5cede';
  c.stroke();
  reflectedLight(c, phase, voice);
  c.restore();
  oval(c, 0.46, 0.023, 0.029, 0.017, '#a3adb5', -0.13);
  oval(c, 0.472, 0.023, 0.017, 0.004, '#263949', -0.1);
  eye(c, 0.302, -0.067, 0.035);
  oval(c, 0.302, -0.115, 0.039, 0.005, '#94dffe', 0.02);
  c.translate(0.139, 0.024);
  oval(c, -0.019, 0.003, 0.036, 0.045, '#fac632', 0.64);
  fin(c, phase * 1.44, '#f3be3aab');
}

export function trunkfish(c: Brush, phase: number, { glint, voice }: DiveLight) {
  tail(c, phase, -0.313, 0.21, 0.123, -0.049, '#347282');
  for (const side of [1, -1]) {
    c.save();
    c.scale(1, side);
    oval(c, -0.224, -0.119, 0.06, 0.101, '#7ec2b8b0', -0.53 + 0.2 * Math.sin(phase));
    c.restore();
  }
  c.beginPath();
  c.moveTo(0.485, 0.114);
  c.bezierCurveTo(0.29, 0.053, 0.37, -0.26, 0.13, -0.221);
  c.bezierCurveTo(-0.13, -0.2, -0.162, -0.069, -0.376, -0.035);
  c.lineTo(-0.373, 0.036);
  c.bezierCurveTo(-0.149, 0.062, -0.148, 0.279, 0.333, 0.178);
  c.quadraticCurveTo(0.421, 0.157, 0.485, 0.114);
  c.fillStyle = shade(c, -0.225, 0.21, '#477a78', '#102330', '#10222e', '#142331', '#ead791', '#fff5ca');
  c.fill();
  illuminate(c, -0.23, 0.14, 0.77 * glint);
  c.save();
  c.clip();
  // The pale honeycomb patch on the flank distinguishes the smooth trunkfish.
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 7; j++) {
      const x = -0.287 + i * 0.049 + 0.016 * seed(i * 7 + j),
        y = -0.21 + j * 0.054 + (i % 2) * 0.026;
      const patch = ((x - 0.019) / 0.16) ** 2 + (y / 0.091) ** 2 < 1;
      const r = patch ? 0.022 : 0.006 + seed(i + j * 37) * 0.007;
      oval(c, x, y, r, r, patch ? '#e4c47c' : `hsl(50,77%,${80 + 17 * voice}%)`);
      if (patch) oval(c, x, y, r * 0.72, r * 0.72, '#3a403c');
    }
  reflectedLight(c, phase, glint);
  c.restore();
  eye(c, 0.248, -0.123, 0.049, '#d5bc69');
  oval(c, 0.46, 0.113, 0.04, 0.023, '#ebd6a6');
  oval(c, 0.488, 0.11, 0.012, 0.015, '#233842');
  c.translate(0.205, 0.015);
  fin(c, phase * 2.3, '#edca616e');
}

export function blueTang(c: Brush, phase: number, { bass, beat }: DiveLight) {
  const rim = `hsla(186,84%,${48 + 32 * bass}%,.64)`;
  tail(c, phase, -0.298, 0.182, 0.155, 0.119, '#1763d4');
  c.beginPath();
  c.moveTo(0.471, 0.047);
  c.bezierCurveTo(0.364, -0.072, 0.369, -0.29, 0.005, -0.298);
  c.bezierCurveTo(-0.363, -0.315, -0.246, -0.092, -0.36, -0.051);
  c.lineTo(-0.36, 0.052);
  c.bezierCurveTo(-0.215, 0.126, -0.299, 0.302, 0.039, 0.266);
  c.quadraticCurveTo(0.27, 0.246, 0.471, 0.047);
  c.fillStyle = shade(c, -0.29, 0.29, '#2495ed', '#172fa4', '#204fc2', '#142996', '#0da2d6');
  c.fill();
  c.strokeStyle = rim;
  c.lineWidth = 0.01;
  c.stroke();
  illuminate(c, -0.26, 0.26, 0.78 * bass);
  c.save();
  c.clip();
  c.beginPath();
  for (let j = -7; j <= 7; j++) {
    c.moveTo(-0.334, j * 0.014);
    c.quadraticCurveTo(-0.073, j * 0.047, 0.201 - 0.0015 * j * j, j * 0.022);
  }
  c.lineWidth = 0.005;
  c.strokeStyle = '#68c2f048';
  c.stroke();
  c.beginPath();
  c.moveTo(0.217, -0.174);
  c.quadraticCurveTo(0.106, -0.04, 0.182, 0.127);
  c.lineWidth = 0.012;
  c.strokeStyle = '#09145890';
  c.stroke();
  reflectedLight(c, phase, bass);
  c.restore();
  oval(c, -0.308, 0, 0.038, 0.014, `hsl(51,100%,${61 + 37 * beat}%)`);
  eye(c, 0.295, -0.092, 0.033, '#61b5ec');
  oval(c, 0.448, 0.049, 0.025, 0.009, '#152754', -0.12);
  c.translate(0.164, 0.011);
  fin(c, phase * 1.38, '#3935c2');
}

export function sergeant(c: Brush, phase: number, { beat, voice }: DiveLight) {
  tail(c, phase, -0.295, 0.19, 0.157, 0.175, '#9bc7c5');
  oval(c, 0.053, 0, 0.418, 0.272, shade(c, -0.27, 0.27, '#fff379', '#ffc42e', '#cee3d7', '#7ca6af', '#2e5468'));
  illuminate(c, -0.26, 0.26, 0.38 * voice + 0.65 * beat);
  c.save();
  c.clip();
  c.beginPath();
  for (let j = 0; j < 5; j++) {
    const x = -0.32 + 0.151 * j;
    c.moveTo(x, -0.293);
    c.quadraticCurveTo(x - 0.063, -0.099, x + 0.028, 0.29);
    c.lineTo(x + 0.079, 0.29);
    c.quadraticCurveTo(x + 0.02, -0.036, x + 0.09, -0.293);
  }
  c.fillStyle = '#102b42';
  c.fill();
  c.restore();
  eye(c, 0.344, -0.054, 0.044);
}

export function goatfish(c: Brush, phase: number, { glint, beat }: DiveLight) {
  tail(c, phase, -0.29, 0.206, 0.147, 0.258, '#ffcb29');
  c.beginPath();
  c.moveTo(-0.336, 0);
  c.bezierCurveTo(-0.01, -0.127, 0.256, -0.266, 0.52, 0.044);
  c.quadraticCurveTo(0.3, 0.217, -0.336, 0);
  c.fillStyle = shade(c, -0.135, 0.109, '#d7c081', '#86a9b5', '#fbefd1', '#8baec1');
  c.fill();
  illuminate(c, -0.15, 0.117, 0.74 * glint + 0.26 * beat);
  c.beginPath();
  c.moveTo(-0.322, 0);
  c.quadraticCurveTo(0.024, -0.051, 0.34, -0.029);
  c.strokeStyle = '#ffcf29';
  c.lineWidth = 0.043;
  c.stroke();
  eye(c, 0.327, -0.034, 0.032);
  c.beginPath();
  for (const x of [0.421, 0.475]) {
    c.moveTo(x, 0.069);
    c.lineTo(x - 0.049, 0.145);
  }
  c.strokeStyle = '#f7edc7';
  c.lineWidth = 0.012;
  c.stroke();
}
