import { FFT, hann, makeDecimator } from './dsp.ts';
import { keyName, mod12, noteIn, notePt, sameKey, scale } from './music.ts';
import type { Key, Mode } from './music.ts';

export type Confidence = 'nenhuma' | 'baixa' | 'media' | 'alta';
export interface KeyResult {
  key: Key | null; second: Key | null; confidence: Confidence; reason: string;
  /** segundos de música com notas (silêncio e só bateria não contam) */
  heard: number;
  /** quanto cada nota apareceu, de 0 a 1 */
  notes: number[]; bass: number[];
  tuningCents: number; changedTo: Key | null; clipping: boolean;
}

const RES = 10;                 // divisões por semitom no histograma
const BINS = 12 * RES;
const RECENT = 20;              // segundos da janela recente
const FIRST_GUESS = 8;          // segundos ouvidos antes do primeiro palpite
const HARMONIC = .8;            // quanto cada harmônico cai em relação ao anterior
const MAX_HZ = 2000, BASS_HZ = 200;
// Perfis de quanto cada grau costuma soar em cada modo (Krumhansl e Temperley combinados).
const NOTES = {
  major: [6.0, 1.9, 3.5, 2.0, 4.5, 4.1, 2.1, 5.0, 2.1, 3.6, 2.2, 2.6],
  minor: [6.0, 2.3, 3.5, 5.0, 2.2, 3.8, 2.2, 4.8, 3.6, 2.3, 3.5, 2.6],
};
const BASS = {
  major: [6, 1, 3, 1, 2.5, 4.2, 1, 4.4, 1, 3, 1.8, 1.4],
  minor: [6, 1, 1.8, 3, 1, 3.8, 1, 4.2, 3, 1, 3.2, 1.2],
};
// Quanto cada acorde (raiz relativa ao tom, maior ou menor) combina com o tom.
const FITS: Record<Mode, { major: Record<number, number>; minor: Record<number, number> }> = {
  major: { major: { 0: 1, 5: .85, 7: .85, 10: .5 }, minor: { 2: .6, 4: .45, 9: .65 } },
  minor: { major: { 3: .65, 7: .65, 8: .7, 10: .75 }, minor: { 0: 1, 5: .8, 7: .5 } },
};
const KEYS: Key[] = (['major', 'minor'] as const).flatMap(mode => Array.from({ length: 12 }, (_, tonic) => ({ tonic, mode })));

function correlate(x: number[], profile: number[], shift: number): number {
  let mx = 0, mp = 0; for (let i = 0; i < 12; i++) { mx += x[i] / 12; mp += profile[i] / 12; }
  let xy = 0, xx = 0, pp = 0;
  for (let i = 0; i < 12; i++) { const a = x[i] - mx, b = profile[mod12(i - shift)] - mp; xy += a * b; xx += a * a; pp += b * b; }
  return xx > 1e-12 ? xy / Math.sqrt(xx * pp) : 0;
}
interface Frame { notes: Float32Array; bass: Float32Array; dt: number; chord: number }

export class KeyEngine {
  readonly frameSize: number;
  private rate: number; private n: number; private bins: number;
  private fft: FFT; private window: Float32Array; private decimate: (x: Float32Array) => Float32Array;
  private total = { notes: new Float32Array(BINS), bass: new Float32Array(BINS), chords: new Float32Array(24) };
  private recent: Frame[] = [];
  private heard = 0; private clip = 0; private everClipped = 0;
  private trail: { at: number; key: Key }[] = [];
  private lastChord = -1; private held = -1; private changes = 0; private resolved = new Array(24).fill(0);
  private cached: KeyResult | null = null;

  constructor(sampleRate: number) {
    const factor = Math.max(1, Math.round(sampleRate / 12000));
    this.rate = sampleRate / factor;
    this.n = 8192;
    this.frameSize = Math.min(32768, 2 ** Math.ceil(Math.log2(this.n * factor)));
    if (this.frameSize / factor < this.n) this.n = this.frameSize / factor >= 4096 ? 4096 : 2048;
    this.fft = new FFT(this.n); this.window = hann(this.n); this.decimate = makeDecimator(factor);
    this.bins = Math.min(this.n / 2, Math.ceil(MAX_HZ * this.n / this.rate) + 2);
  }

  push(frame: Float32Array, dt: number): void {
    this.cached = null;
    let hot = 0, energy = 0;
    for (const v of frame) { if (Math.abs(v) >= .985) hot++; energy += v * v; }
    const isHot = hot / frame.length > .002;
    this.clip = this.clip * .9 + (isHot ? .1 : 0);
    if (Math.sqrt(energy / frame.length) < .001) return;   // silêncio (-60 dB)
    if (isHot) this.everClipped += dt;
    const f = this.analyse(frame, dt);
    if (!f) return;
    this.heard += dt;
    for (let i = 0; i < BINS; i++) { this.total.notes[i] += f.notes[i]; this.total.bass[i] += f.bass[i]; }
    f.chord = this.chord(f);
    if (f.chord >= 0) this.total.chords[f.chord] += dt;
    this.cadence(f.chord);
    this.recent.push(f);
    let span = this.recent.reduce((s, r) => s + r.dt, 0);
    while (span > RECENT) span -= this.recent.shift()!.dt;
  }

  /** Picos do espectro bem acima do fundo. Bateria e ruído espalham energia e não formam picos. */
  private analyse(frame: Float32Array, dt: number): Frame | null {
    const x = this.decimate(frame), w = new Float32Array(this.n), off = Math.max(0, x.length - this.n);
    for (let i = 0; i < this.n; i++) w[i] = x[off + i] * this.window[i];
    const m = this.fft.magnitude(w, this.bins), hz = this.rate / this.n;
    const peaks: { f: number; a: number }[] = []; let max = 0;
    const R = 16, buf = new Float32Array(2 * R + 1);
    for (let i = Math.ceil(38 / hz); i < this.bins - 1; i++) {
      if (m[i] <= m[i - 1] || m[i] < m[i + 1]) continue;
      const lo = Math.max(1, i - R), hi = Math.min(this.bins, i + R + 1), part = buf.subarray(0, hi - lo);
      part.set(m.subarray(lo, hi)); part.sort();
      if (m[i] < 4 * part[part.length >> 1]) continue;
      const a = Math.log(m[i - 1] + 1e-9), b = Math.log(m[i] + 1e-9), c = Math.log(m[i + 1] + 1e-9);
      const shift = .5 * (a - c) / (a - 2 * b + c || -1);
      peaks.push({ f: (i + shift) * hz, a: m[i] }); max = Math.max(max, m[i]);
    }
    const strong = peaks.filter(p => p.a > max * .02);
    if (strong.filter(p => p.f > 90).length < 4) return null;
    const notes = new Float32Array(BINS), bass = new Float32Array(BINS);
    const add = (h: Float32Array, f: number, v: number) => { const b = Math.round(12 * Math.log2(f / 440) * RES + 69 * RES); h[((b % BINS) + BINS) % BINS] += v; };
    let sn = 0, bassMax = 0;
    for (const p of strong) if (p.f < BASS_HZ) bassMax = Math.max(bassMax, p.a);
    // Cada nota tocada gera harmônicos (o 3º é uma quinta, o 5º uma terça maior). Do grave para o
    // agudo, desconta de cada pico o que as notas mais graves já explicam.
    const own: { f: number; a: number }[] = [];
    for (const p of strong) {
      let explained = 0;
      for (const q of own) {
        const h = Math.round(p.f / q.f);
        if (h >= 2 && h <= 10 && Math.abs(1200 * Math.log2(p.f / (q.f * h))) < 30) explained += q.a * HARMONIC ** (h - 1);
      }
      const a = Math.max(p.a * .05, p.a - explained);
      own.push({ f: p.f, a });
      const v = Math.sqrt(a / max);
      add(notes, p.f, v); sn += v;
      // no grave, só a nota mais forte e as próximas dela
      if (p.f < BASS_HZ && p.a > bassMax * .5) add(bass, p.f, a / bassMax);
    }
    for (let i = 0; i < BINS; i++) notes[i] /= sn;
    return { notes, bass, dt, chord: -1 };
  }

  /** Desvio geral da afinação, em divisões do histograma. */
  private tuning(h: Float32Array): number {
    let re = 0, im = 0;
    for (let i = 0; i < BINS; i++) { const a = 2 * Math.PI * i / RES; re += h[i] * Math.cos(a); im += h[i] * Math.sin(a); }
    return Math.atan2(im, re) / (2 * Math.PI) * RES;
  }
  private fold(h: Float32Array, tune: number): number[] {
    const out = new Array(12).fill(0);
    for (let i = 0; i < BINS; i++) {
      const p = (i - tune) / RES, n = Math.round(p), d = Math.abs(p - n);
      out[mod12(n)] += h[i] * (d < .35 ? 1 : .3);
    }
    const s = out.reduce((a, b) => a + b, 0) || 1;
    return out.map(v => v / s);
  }
  /** Conta resoluções dominante → tônica (Sol → Dó). Um acorde só vale após dois trechos iguais. */
  private cadence(c: number): void {
    if (c < 0 || c !== this.lastChord) { this.lastChord = c; return; }
    if (c === this.held) return;
    if (this.held >= 0) { this.changes++; if (this.held < 12 && mod12(this.held - 7) === c % 12) this.resolved[c]++; }
    this.held = c;
  }
  /** Tríade mais parecida com o trecho: 0-11 maiores, 12-23 menores, -1 se nenhuma. */
  private chord(f: Frame): number {
    const tune = this.tuning(this.total.notes), n = this.fold(f.notes, tune), b = this.fold(f.bass, tune);
    let best = -1, score = .5;
    for (let c = 0; c < 24; c++) {
      const root = c % 12, third = c < 12 ? 4 : 3, shape = new Array(12).fill(0);
      shape[0] = 1; shape[third] = .8; shape[7] = .9;
      const s = correlate(n, shape, root) + .25 * b[root];
      if (s > score) { score = s; best = c; }
    }
    return best;
  }
  private rank(notes: number[], bass: number[], chords: Float32Array) {
    const time = chords.reduce((a, b) => a + b, 0) || 1;
    const fit = (k: Key) => { let s = 0; for (let c = 0; c < 24; c++) if (chords[c]) s += chords[c] / time * (FITS[k.mode][c < 12 ? 'major' : 'minor'][mod12(c - k.tonic)] ?? 0); return s; };
    return KEYS.map(key => ({ key, score: .4 * correlate(notes, NOTES[key.mode], key.tonic) + .25 * correlate(bass, BASS[key.mode], key.tonic) + .35 * fit(key)
      + .15 * this.resolved[key.tonic + (key.mode === 'minor' ? 12 : 0)] / Math.max(4, this.changes) }))
      .sort((a, b) => b.score - a.score);
  }

  result(): KeyResult {
    if (this.cached) return this.cached;
    const tune = this.tuning(this.total.notes);
    const notes = this.fold(this.total.notes, tune), bass = this.fold(this.total.bass, tune);
    const top = Math.max(...notes) || 1, topB = Math.max(...bass) || 1;
    const r: KeyResult = {
      key: null, second: null, confidence: 'nenhuma', reason: '', heard: this.heard,
      notes: notes.map(v => v / top), bass: bass.map(v => v / topB),
      tuningCents: Math.round(tune * 100 / RES), changedTo: null, clipping: this.clip > .15,
    };
    this.cached = r;
    if (this.heard < FIRST_GUESS) return r;
    const [a, b] = this.rank(notes, bass, this.total.chords), margin = a.score - b.score;
    if (a.score < .55) return r;
    if (!this.trail.length || this.heard - this.trail[this.trail.length - 1].at >= 1) this.trail.push({ at: this.heard, key: a.key });
    const last = this.trail.slice(-6), steady = last.length >= 6 && last.every(t => sameKey(t.key, a.key));
    r.key = a.key; r.second = b.key;
    const distorted = this.everClipped > this.heard * .15, between = Math.abs(r.tuningCents) > 38;
    r.confidence = margin > .15 && a.score > .7 && steady && !distorted && !between ? 'alta' : margin > .08 && a.score > .6 ? 'media' : 'baixa';
    r.reason = explain(a.key, b.key, r);
    if (this.heard > RECENT * 1.5) {
      const rn = new Float32Array(BINS), rb = new Float32Array(BINS), rc = new Float32Array(24);
      for (const f of this.recent) { if (f.chord >= 0) rc[f.chord] += f.dt; for (let i = 0; i < BINS; i++) { rn[i] += f.notes[i]; rb[i] += f.bass[i]; } }
      const [ra, rs] = this.rank(this.fold(rn, tune), this.fold(rb, tune), rc);
      const relative = scale(ra.key).every(n => scale(a.key).includes(n));
      if (!sameKey(ra.key, a.key) && !relative && ra.score > .75 && ra.score - rs.score > .07) { r.changedTo = ra.key; if (r.confidence === 'alta') r.confidence = 'media'; }
    }
    return r;
  }
}

/** Só afirma o que os números mostram. */
export function explain(key: Key, other: Key, r: Pick<KeyResult, 'notes' | 'bass'>): string {
  const n = (pc: number, k: Key) => notePt(noteIn(pc, k)), pt = keyName(other);
  const mine = scale(key).filter(x => !scale(other).includes(x)), theirs = scale(other).filter(x => !scale(key).includes(x));
  if (mine.length) {
    const m = mine.reduce((a, b) => r.notes[a] > r.notes[b] ? a : b), t = theirs.reduce((a, b) => r.notes[a] > r.notes[b] ? a : b);
    if (r.notes[m] > r.notes[t] * 1.25) return `Por que não ${pt}? Soa mais ${n(m, key)} do que ${n(t, other)}.`;
  }
  if (r.bass[key.tonic] > r.bass[other.tonic] * 1.2) return `Por que não ${pt}? O baixo toca mais ${n(key.tonic, key)} do que ${n(other.tonic, other)}.`;
  if (r.notes[key.tonic] > r.notes[other.tonic] * 1.2) return `Por que não ${pt}? A nota ${n(key.tonic, key)} aparece mais do que ${n(other.tonic, other)}.`;
  return `${pt} está muito perto. Confiram em qual acorde a música descansa.`;
}
