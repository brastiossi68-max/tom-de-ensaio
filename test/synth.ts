import type { Key } from '../src/music.ts';
export const SR = 48000;
export function rng(seed: number) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export interface Opts { seconds?: number; drums?: number; cents?: number; drive?: number; music?: number; seed?: number; prog?: number; sr?: number; melody?: number }
// graus [semitons, menor?]
const PROGS = {
  major: [[[0,0],[7,0],[9,1],[5,0]],[[0,0],[5,0],[7,0],[0,0]],[[0,0],[9,1],[2,1],[7,0]],[[0,0],[10,0],[5,0],[0,0]]],
  minor: [[[0,1],[10,0],[8,0],[7,0]],[[0,1],[5,1],[7,0],[0,1]],[[0,1],[8,0],[10,0],[0,1]],[[0,1],[5,1],[10,0],[0,1]]],
};
export function band(key: Key, o: Opts = {}): Float32Array {
  const { seconds = 24, drums = 0.5, cents = 0, drive = 0, music = 1, seed = 1, prog = 0, sr = SR, melody = .12 } = o;
  const r = rng(seed), out = new Float32Array(seconds * sr);
  const hz = (m: number) => 440 * 2 ** ((m - 69 + cents / 100) / 12);
  const tone = (m: number, at: number, len: number, amp: number, harm: number) => {
    const f = hz(m), n = Math.min(out.length, ((at + len) * sr) | 0);
    for (let h = 1; h <= harm && f * h < 6000; h++) {
      const ph = r() * 6.28, w = 2 * Math.PI * f * h / sr, a = amp / h;
      // oscilador por recorrência: bem mais rápido que chamar sin e exp por amostra
      const c = 2 * Math.cos(w), d = Math.exp(-(0.6 + h * .15) / sr); let s1 = Math.sin(ph - w), s0 = Math.sin(ph), g = a;
      for (let i = (at * sr) | 0, k = 0; i < n; i++, k++) { out[i] += g * s0 * (k < 200 ? k / 200 : 1); const s = c * s0 - s1; s1 = s0; s0 = s; g *= d; }
    }
  };
  const bar = 2, P = PROGS[key.mode][prog % 4], sc = key.mode === 'major' ? [0,2,4,5,7,9,11] : [0,2,3,5,7,8,10];
  if (music) for (let b = 0; b * bar < seconds; b++) {
    const [deg, min] = P[b % 4], pc = (key.tonic + deg) % 12, t = b * bar;
    for (let e = 0; e < 4; e++) tone(28 + ((pc - 4 + 12) % 12), t + e * .5, .5, .3 * music, 8);
    for (const iv of [0, min ? 3 : 4, 7, 12]) for (const s of [0, 1]) tone(48 + pc + iv, t + s, 1, .09 * music, 12);
    if (melody) for (let e = 0; e < 4; e++) tone(60 + key.tonic + sc[(r() * 7) | 0], t + e * .5, .5, melody * music, 5);
  }
  if (drums) for (let b = 0; b * .5 < seconds; b++) {
    const s = (b * .5 * sr) | 0, snare = b % 2;
    for (let i = 0; i < .25 * sr && s + i < out.length; i++) {
      const t = i / sr;
      out[s + i] += drums * (snare ? (r() * 2 - 1) * Math.exp(-t * 18) + .4 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 20) : Math.sin(2 * Math.PI * (50 * t + 70 / 30 * (1 - Math.exp(-30 * t)))) * Math.exp(-t * 14));
    }
    for (let q = 0; q < 2; q++) { const h = s + ((q * .25 * sr) | 0); let p = 0; for (let i = 0; i < .2 * sr && h + i < out.length; i++) { const x = r() * 2 - 1; out[h + i] += drums * .35 * (x - p) * Math.exp(-i / sr * 15); p = x; } }
  }
  if (drive) for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * drive);
  let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v));
  if (pk > .8) for (let i = 0; i < out.length; i++) out[i] *= .8 / pk;   // microfone sem distorção
  return out;
}
export const concat = (...p: Float32Array[]) => { const o = new Float32Array(p.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
