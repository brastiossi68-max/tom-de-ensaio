export class FFT {
  readonly size: number;
  private cos: Float32Array; private sin: Float32Array; private rev: Uint32Array;
  constructor(size: number) {
    this.size = size;
    this.cos = new Float32Array(size / 2); this.sin = new Float32Array(size / 2); this.rev = new Uint32Array(size);
    for (let i = 0; i < size / 2; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / size); this.sin[i] = Math.sin(2 * Math.PI * i / size); }
    const bits = Math.log2(size);
    for (let i = 0; i < size; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); this.rev[i] = r; }
  }
  /** Módulo do espectro de um sinal real, bins 0..bins-1. */
  magnitude(x: Float32Array, bins: number): Float32Array {
    const n = this.size, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 0; i < n; i++) re[this.rev[i]] = x[i];
    for (let len = 2; len <= n; len *= 2) {
      const half = len / 2, step = n / len;
      for (let s = 0; s < n; s += len) for (let k = 0; k < half; k++) {
        const c = this.cos[k * step], d = this.sin[k * step], a = s + k, b = a + half;
        const tr = re[b] * c + im[b] * d, ti = im[b] * c - re[b] * d;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    const out = new Float32Array(bins);
    for (let i = 0; i < bins; i++) out[i] = Math.hypot(re[i], im[i]);
    return out;
  }
}
export const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n));
/** Filtro passa-baixa (sinc com janela) seguido de redução de taxa. */
export function makeDecimator(factor: number) {
  if (factor === 1) return (x: Float32Array) => x;
  const half = 12 * factor, taps = new Float32Array(2 * half + 1), fc = .4 / factor;
  let sum = 0;
  for (let i = -half; i <= half; i++) { const s = i ? Math.sin(2 * Math.PI * fc * i) / (Math.PI * i) : 2 * fc; sum += taps[i + half] = s * (.5 + .5 * Math.cos(Math.PI * i / (half + 1))); }
  for (let i = 0; i < taps.length; i++) taps[i] /= sum;
  return (x: Float32Array) => {
    const out = new Float32Array(Math.floor(x.length / factor));
    for (let o = 0; o < out.length; o++) {
      const c = o * factor; let v = 0;
      if (c >= half && c + half < x.length) {   // miolo: filtro simétrico, metade das contas
        v = taps[half] * x[c];
        for (let t = 1; t <= half; t++) v += taps[half + t] * (x[c + t] + x[c - t]);
        out[o] = v; continue;
      }
      for (let t = Math.max(-half, -c); t <= half && c + t < x.length; t++) v += taps[t + half] * x[c + t];
      out[o] = v;
    }
    return out;
  };
}
