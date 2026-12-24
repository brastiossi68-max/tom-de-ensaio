import { rng } from './synth.ts';
/** Corda dedilhada que vai morrendo, com chiado e ronco de sala, filtrada como microfone de celular (perde graves). */
export function weak(f: number, o: { peak: number; noise: number; hum?: number; seconds?: number; seed?: number; rate?: number }) {
  const { peak, noise, hum = 0, seconds = 3, seed = 1, rate = 48000 } = o, r = rng(seed), x = new Float32Array(seconds * rate);
  for (let h = 1; h <= 10; h++) { const fh = f * h, cut = 1 / Math.sqrt(1 + (110 / fh) ** 4), ph = r() * 6.28; for (let i = 0; i < x.length; i++) { const t = i / rate; x[i] += peak * .6 / h * cut * Math.exp(-t * (.8 + h * .25)) * Math.sin(2 * Math.PI * fh * t + ph); } }
  for (let i = 0; i < x.length; i++) x[i] += noise * (r() + r() + r() - 1.5) + hum * Math.sin(2 * Math.PI * 60 * i / rate);
  return x;
}
/** Fração dos trechos lidos certo (até 5 cents) e fração lida errado. */
export function rate(detect: (x: Float32Array, sr: number) => number | null, size: number, f: number, x: Float32Array, sr = 48000) {
  let ok = 0, bad = 0, n = 0;
  for (let i = 0; i + size <= x.length; i += sr * .08 | 0) { n++; const g = detect(x.subarray(i, i + size), sr); if (g) Math.abs(1200 * Math.log2(g / f)) <= 5 ? ok++ : bad++; }
  return { ok: ok / n, bad: bad / n };
}
