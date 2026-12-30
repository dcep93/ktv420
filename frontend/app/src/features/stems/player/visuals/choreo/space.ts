import { mix, type Vector } from './score';

export function add(a: Vector, b: Vector): Vector {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function sub(a: Vector, b: Vector): Vector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function times(a: Vector, k: number): Vector {
  return [a[0] * k, a[1] * k, a[2] * k];
}
export function lerp(a: Vector, b: Vector, t: number): Vector {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
export function cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function unit(a: Vector): Vector {
  const length = Math.hypot(...a);
  return length < .00001 ? [1, 0, 0] : times(a, 1 / length);
}

export type Basis = { x: Vector; y: Vector; z: Vector };
export function basis(yaw: number, lean = 0, tilt = 0): Basis {
  const right: Vector = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const forward: Vector = [Math.sin(yaw), 0, Math.cos(yaw)];
  const z = times(forward, Math.cos(lean));
  z[1] = -Math.sin(lean);
  const up = cross(z, right);
  const x = add(times(right, Math.cos(tilt)), times(up, Math.sin(tilt)));
  return { x, y: cross(z, x), z };
}

export function offset(p: Vector, b: Basis, x: number, y: number, z: number): Vector {
  return [
    p[0] + x * b.x[0] + y * b.y[0] + z * b.z[0],
    p[1] + x * b.x[1] + y * b.y[1] + z * b.z[1],
    p[2] + x * b.x[2] + y * b.y[2] + z * b.z[2],
  ];
}
