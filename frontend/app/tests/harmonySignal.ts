// Signalsmith can place a partial between Fourier bins. Measure its strongest
// component within 20 cents of the requested pitch, well clear of either
// neighboring semitone. A single 1-second bin can null a tone just 1 Hz away.
export function harmonyAmplitude(samples: Float32Array, hz: number, rate: number, start = rate) {
  const end = samples.length;
  const step = .04 * rate / (end - start);
  const range = Math.floor(hz * (2 ** (20 / 1200) - 1) / step);
  let peak = 0;
  for (let k = -range; k <= range; k++) {
    const omega = 2 * Math.PI * (hz + k * step) / rate;
    const c = Math.cos(omega), s = Math.sin(omega);
    let x = 1, y = 0, re = 0, im = 0;
    for (let i = start; i < end; i++) {
      re += x * samples[i];
      im += y * samples[i];
      const next = x * c - y * s;
      y = x * s + y * c;
      x = next;
    }
    peak = Math.max(peak, Math.hypot(re, im));
  }
  return 2 * peak / (end - start);
}
