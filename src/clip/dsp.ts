/** In-place radix-2 FFT — all the spectrum a pitch tracker needs. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const vr = re[b] * cr - im[b] * ci;
        const vi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - vr;
        im[b] = im[a] - vi;
        re[a] += vr;
        im[a] += vi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/**
 * Hann-windowed magnitude spectrum of up to `count` samples from `offset`,
 * zero-padded into a transform of `size` bins (a power of two).
 */
export function spectrum(samples: Float32Array, offset: number, count: number, size: number): Float32Array {
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  const n = Math.max(2, Math.min(count, size, samples.length - offset));
  // subtract the mean first: a DC offset would smear sidelobes across the low
  // bins that the pitch tracker then mistakes for notes
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[offset + i];
  mean /= n;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    re[i] = (samples[offset + i] - mean) * w;
  }
  fft(re, im);
  const mag = new Float32Array(size >> 1);
  for (let i = 0; i < mag.length; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
  return mag;
}

export function rms(samples: Float32Array, start: number, end: number): number {
  const n = Math.max(1, end - start);
  let sum = 0;
  for (let i = start; i < end; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / n);
}
