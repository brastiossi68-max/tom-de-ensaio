import { makeDecimator } from './dsp.ts';
export type Instrument = 'cromatico' | 'violao' | 'baixo' | 'ukulele' | 'cavaquinho';
export const TUNINGS: Record<Instrument, { label: string; strings: number[] }> = {
  cromatico: { label: 'Cromático', strings: [] },
  violao: { label: 'Violão e guitarra', strings: [40, 45, 50, 55, 59, 64] },
  baixo: { label: 'Baixo', strings: [28, 33, 38, 43] },
  ukulele: { label: 'Ukulele', strings: [67, 60, 64, 69] },
  cavaquinho: { label: 'Cavaquinho', strings: [62, 67, 71, 74] },
};
/** Tamanho do trecho a analisar: cerca de 170 ms, o bastante para separar uma corda fraca do chiado. */
export const windowSize = (rate: number) => 2 ** Math.round(Math.log2(rate * .17));
/** Faixa útil de cada instrumento, com folga para corda bem desafinada. Abaixo dela fica o ronco de amplificador. */
export function range(inst: Instrument): [number, number] {
  const s = TUNINGS[inst].strings;
  return s.length ? [midiHz(Math.min(...s) - 4, 440), midiHz(Math.max(...s) + 5, 440)] : [30, 1500];
}
const decimators = new Map<number, (x: Float32Array) => Float32Array>();

/** Altura de uma nota só (método YIN). Devolve null para acorde, ruído ou silêncio. */
export function detectPitch(input: Float32Array, inputRate: number, minHz = 30, maxHz = 1500): number | null {
  const factor = Math.max(1, Math.round(inputRate / 12000)), rate = inputRate / factor;
  if (!decimators.has(factor)) decimators.set(factor, makeDecimator(factor));
  const raw = decimators.get(factor)!(input).slice();
  if (minHz > 62) for (const hum of [60, 50]) removeTone(raw, hum / rate);   // ronco da rede elétrica nos amplificadores
  const x = highpass(raw, minHz * .9 / rate);
  let energy = 0; for (const v of x) energy += v * v;
  if (Math.sqrt(energy / x.length) < .0001) return null;
  const maxLag = Math.min(Math.ceil(rate / minHz) + 1, x.length >> 1), w = x.length - maxLag;
  const d = new Float32Array(maxLag + 1); d[0] = 1;
  for (let lag = 1, run = 0; lag <= maxLag; lag++) { const s = differ(x, lag, w); run += s; d[lag] = run ? s * lag / run : 1; }
  // primeiro vale bem fundo; numa corda fraca, o vale mais fundo que houver, se ainda for claro
  const from = Math.max(2, Math.floor(rate / maxHz)); let best = 0;
  for (let lag = from; lag < maxLag && !best; lag++) if (d[lag] < .12) { while (lag + 1 < maxLag && d[lag + 1] < d[lag]) lag++; best = lag; }
  if (!best) {
    let min = .5; for (let lag = from; lag < maxLag; lag++) if (d[lag] < min) min = d[lag];
    if (min >= .5) return null;
    for (let lag = from; lag < maxLag && !best; lag++) if (d[lag] <= min + .06 && d[lag] <= d[lag - 1] && d[lag] <= d[lag + 1]) best = lag;
    if (!best) return null;
  }
  // mede sobre 2, 4, 8... ciclos: o erro por ciclo cai na mesma proporção
  let period = vertex(d[best - 1], d[best], d[best + 1], best);
  for (let k = 2; k * period < x.length * .5; k *= 2) {
    const guess = Math.round(k * period), span = Math.max(1, Math.min(3, Math.floor(period / 4))), n = x.length - guess - span - 1;
    let at = guess, low = Infinity;
    for (let l = guess - span; l <= guess + span; l++) { const v = differ(x, l, n); if (v < low) { low = v; at = l; } }
    period = vertex(differ(x, at - 1, n), low, differ(x, at + 1, n), at) / k;
  }
  const f = rate / period;
  return f >= minHz && f <= maxHz && lowHarmonics(x, rate, f) ? f : null;
}
/** Subtrai um tom fixo, ajustado por mínimos quadrados. */
function removeTone(x: Float32Array, freq: number): void {
  const w = 2 * Math.PI * freq; let cc = 0, ss = 0, cs = 0, xc = 0, xs = 0;
  for (let i = 0; i < x.length; i++) { const c = Math.cos(w * i), s = Math.sin(w * i); cc += c * c; ss += s * s; cs += c * s; xc += x[i] * c; xs += x[i] * s; }
  const det = cc * ss - cs * cs, a = (xc * ss - xs * cs) / det, b = (xs * cc - xc * cs) / det;
  for (let i = 0; i < x.length; i++) x[i] -= a * Math.cos(w * i) + b * Math.sin(w * i);
}
function differ(x: Float32Array, lag: number, n: number): number { let s = 0; for (let i = 0; i < n; i++) { const e = x[i] - x[i + lag]; s += e * e; } return s; }
function vertex(a: number, b: number, c: number, at: number): number { const q = a - 2 * b + c; return q > 0 ? at + Math.max(-.5, Math.min(.5, .5 * (a - c) / q)) : at; }
/** Passa-alta de 4ª ordem, em frequência relativa à taxa. */
function highpass(x: Float32Array, fc: number): Float32Array {
  let y = x;
  for (const q of [.541, 1.307]) {
    const w = 2 * Math.PI * fc, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = (1 + c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, out = new Float32Array(x.length);
    let x1 = y[0], x2 = y[0], y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) { const v = b0 * (y[i] - 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; out[i] = v; }
    y = out;
  }
  return y;
}
/** Um acorde também se repete, mas num período sem nada nos primeiros harmônicos. Uma corda sempre tem algo ali. */
function lowHarmonics(x: Float32Array, rate: number, f: number): boolean {
  let low = 0, all = 0;
  for (let h = 1; h <= 10 && f * h < rate / 2; h++) {
    const w = 2 * Math.PI * f * h / rate; let re = 0, im = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i] * (.5 - .5 * Math.cos(2 * Math.PI * i / x.length)); re += v * Math.cos(w * i); im += v * Math.sin(w * i); }
    const p = re * re + im * im; all += p; if (h <= 3) low += p;
  }
  return low > all * .03;
}
export const midiHz = (m: number, a4: number) => a4 * 2 ** ((m - 69) / 12);
export function nearest(f: number, a4: number, inst: Instrument): { midi: number; cents: number } {
  const m = 69 + 12 * Math.log2(f / a4), s = TUNINGS[inst].strings;
  const midi = s.length ? s.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a) : Math.round(m);
  return { midi, cents: (m - midi) * 100 };
}
