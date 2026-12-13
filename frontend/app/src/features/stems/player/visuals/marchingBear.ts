import { bearPrint } from './sceneImage';

// Slow down at each extended kick, then swing smoothly through the step.
// The body travels at constant speed regardless of the pose.
export function bearStep(time: number, index: number) {
  const phase = time * ((2 * Math.PI) / 1.65) + index * 2.61;
  const angle = phase - 0.22 * Math.sin(2 * phase);
  const stride = Math.cos(angle),
    lift = Math.sin(angle);
  return { stride, lift, tilt: 0.07 * stride - 0.036 * lift, floor: 459 - 6 * stride + 8 * lift * lift };
}

// Clip the supplied print at the shoulders and hips.
const outlines = {
  head: 'M156 51 Q187 41 216 68 Q259 46 303 67 Q339 41 361 49 L350 54 Q360 56 378 80 L366 78 L364 103 L359 96 L347 123 L343 115 L334 120 Q332 142 305 160 L322 180 L306 183 L314 207 L290 205 L298 236 L278 223 L276 265 L253 237 L248 265 L230 237 L219 254 L213 224 L206 234 L197 186 L180 190 L186 167 L168 160 L182 140 L180 118 L170 114 L161 120 L161 97 L149 108 L157 79 L142 81 L167 56 Z',
  body: 'M192 171 L289 177 Q330 220 320 287 Q315 350 251 365 Q189 366 176 324 L163 333 L166 302 L157 308 L169 269 L156 275 L189 239 Z',
  nearFoot:
    'M192 279 L185 332 L156 364 L137 376 L151 374 L127 400 L139 397 Q119 454 153 452 Q185 456 219 447 Q240 421 198 420 Q176 415 200 402 L224 389 L219 406 L232 385 Q260 360 258 306 Z',
  farFoot:
    'M301 296 Q386 349 424 330 Q471 308 474 349 Q473 357 408 388 Q395 395 385 389 L335 361 L339 376 L303 345 L307 361 L278 337 Z',
  nearArm:
    'M186 144 L143 138 L117 128 L123 141 L100 146 L105 153 L89 174 L102 169 L90 207 Q32 229 46 257 Q51 275 97 258 Q128 246 150 206 L195 207 Z',
  farArm: 'M304 174 Q395 98 412 152 Q412 188 322 218 L292 197 Z',
};
let cuts: Record<keyof typeof outlines, Path2D> | undefined;
export function marchingBear(c: CanvasRenderingContext2D, time: number, index: number) {
  const bear = bearPrint.read();
  if (!bear || typeof Path2D === 'undefined') return;
  cuts ??= Object.fromEntries(Object.entries(outlines).map(([name, path]) => [name, new Path2D(path)])) as Record<
    keyof typeof outlines,
    Path2D
  >;
  const { stride, lift, tilt, floor } = bearStep(time, index);
  const pose = (part: keyof typeof outlines, x: number, y: number, angle: number, rise = 0, legScale = 1) => {
    c.save();
    c.translate(x, y - rise);
    c.scale(1, legScale);
    c.rotate(angle);
    c.translate(-x, -y);
    c.clip(cuts![part]);
    c.drawImage(bear, 0, 0, 500, 500);
    c.restore();
  };
  c.save();
  c.scale(1 / 422, 1 / 422);
  // Keep the planted foot on the same floor as the legs cross.
  const rearTurn = 1.05 * (1 - stride),
    frontTurn = -0.69 * (1 - stride);
  const rearLift = Math.max(0, lift) * 23,
    frontLift = Math.max(0, -lift) * 32;
  const rearSole = 319 + 145 * Math.sin(rearTurn) + 22 * Math.cos(rearTurn) + 33 - rearLift;
  const frontSole = 314 - 57 * Math.sin(frontTurn) + 106 * Math.cos(frontTurn) + 33 - frontLift;
  // Flex the legs to meet the floor. Switching the weight-bearing foot
  // shouldn't jerk the head and shoulders up and down.
  const sole = (frontSole + rearSole + Math.hypot(frontSole - rearSole, 9)) / 2;
  const legScale = (floor - 317) / (sole - 317);
  c.translate(-246, -floor);
  pose('farArm', 301, 187, 1.04 * (1 + stride));
  pose('farFoot', 295, 319, rearTurn, rearLift, legScale);
  pose('body', 241, 304, -stride * 0.049);
  pose('nearFoot', 217, 314, frontTurn, frontLift, legScale);
  pose('nearArm', 181, 175, -0.82 * (1 + stride));
  pose('head', 247, 173, tilt, lift * lift * 4);
  c.restore();
}
