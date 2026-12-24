export type Instrument = 'cromatico' | 'violao' | 'baixo' | 'ukulele' | 'cavaquinho';
export const TUNINGS: Record<Instrument, { label: string; strings: number[] }> = {
  cromatico: { label: 'Cromático', strings: [] },
  violao: { label: 'Violão e guitarra', strings: [40, 45, 50, 55, 59, 64] },
  baixo: { label: 'Baixo', strings: [28, 33, 38, 43] },
  ukulele: { label: 'Ukulele', strings: [67, 60, 64, 69] },
  cavaquinho: { label: 'Cavaquinho', strings: [62, 67, 71, 74] },
};
const MIN_HZ = 30, MAX_HZ = 1500;

/** Altura de uma nota só (método YIN). Devolve null para acorde, ruído ou silêncio. */
export function detectPitch(x: Float32Array, rate: number): number | null {
  const maxLag = Math.min(Math.ceil(rate / MIN_HZ), Math.floor(x.length / 2) - 1), w = x.length - maxLag - 1;
  let energy = 0; for (const v of x) energy += v * v;
  if (Math.sqrt(energy / x.length) < .002) return null;
  const d = new Float32Array(maxLag + 1); d[0] = 1;
  let run = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i < w; i++) { const e = x[i] - x[i + lag]; s += e * e; }
    run += s; d[lag] = run ? s * lag / run : 1;
  }
  const minLag = Math.max(2, Math.floor(rate / MAX_HZ));
  for (let lag = minLag; lag < maxLag; lag++) {
    if (d[lag] >= .12) continue;
    while (lag + 1 < maxLag && d[lag + 1] < d[lag]) lag++;
    const a = d[lag - 1], b = d[lag], c = d[lag + 1], q = a - 2 * b + c, f = rate / (lag + (q ? .5 * (a - c) / q : 0));
    return lowHarmonics(x, rate, f) ? f : null;
  }
  return null;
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
