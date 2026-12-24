import test from 'node:test'; import assert from 'node:assert/strict';
import { detectPitch, midiHz, nearest, range, TUNINGS } from '../src/tuner.ts'; import type { Instrument } from '../src/tuner.ts'; import { rate, weak } from './weak.ts'; import { rng } from './synth.ts';
const N = 8192, cents = (a: number, b: number) => 1200 * Math.log2(a / b);
const pluck = (fs: number[], sr: number, odd = 1) => Float32Array.from({ length: N }, (_, i) => fs.reduce((s, f) => { for (let h = 1; h <= 8 && f * h < sr / 2.2; h++) s += Math.sin(2 * Math.PI * f * h * i / sr + h) * .2 / h * (h === 1 ? odd : 1); return s; }, 0));
test('erro de até 2 cents em todas as cordas', () => {
  for (const sr of [44100, 48000]) for (const t of Object.values(TUNINGS)) for (const m of t.strings) for (const off of [-30, 0, 17]) {
    const f = 440 * 2 ** ((m - 69 + off / 100) / 12), got = detectPitch(pluck([f], sr), sr);
    assert.ok(got && Math.abs(cents(got, f)) <= 2, `${f.toFixed(1)} → ${got?.toFixed(1)}`);
  }
});
test('fundamental fraca não erra a oitava', () => { const got = detectPitch(pluck([41.2], 48000, .15), 48000); assert.ok(got && Math.abs(cents(got, 41.2)) < 5, `${got}`); });
test('acorde, ruído e silêncio não mostram nota', () => {
  assert.equal(detectPitch(pluck([196, 246.9, 293.7], 48000), 48000), null);
  const r = rng(5); assert.equal(detectPitch(Float32Array.from({ length: N }, () => r() - .5), 48000), null);
  assert.equal(detectPitch(new Float32Array(N), 48000), null);
});
test('corda mais próxima e referência', () => {
  const n = nearest(445, 445, 'cromatico'); assert.equal(n.midi, 69); assert.ok(Math.abs(n.cents) < .01);
  const s = nearest(150, 440, 'violao'); assert.equal(s.midi, 50); assert.ok(s.cents > 30);
  assert.deepEqual(TUNINGS.cavaquinho.strings, [62, 67, 71, 74]);
});
test('corda fraca, com chiado e com ronco de amplificador', () => {
  const at = (inst: Instrument, m: number, o: Parameters<typeof weak>[1]) => { const f = midiHz(m, 440); return rate((x, sr) => detectPitch(x, sr, ...range(inst)), 8192, f, weak(f, { ...o, seed: m })); };
  for (const m of TUNINGS.violao.strings) {
    const low = at('violao', m, { peak: .02, noise: .0005 }); assert.ok(low.ok > .95 && !low.bad, `fraca ${m} ${JSON.stringify(low)}`);
    const hum = at('violao', m, { peak: .03, noise: .001, hum: .004 }); assert.ok(hum.ok > .8 && hum.bad < .1, `ronco ${m} ${JSON.stringify(hum)}`);
  }
  for (const m of TUNINGS.baixo.strings) { const b = at('baixo', m, { peak: .2, noise: .002 }); assert.ok(b.ok > .85, `baixo ${m} ${JSON.stringify(b)}`); }
});
test('corda bem desafinada continua dentro da faixa', () => { for (const i of ['violao', 'baixo', 'ukulele', 'cavaquinho'] as const) for (const m of TUNINGS[i].strings) for (const d of [-3, 3]) { const [a, b] = range(i), f = midiHz(m + d, 440); assert.ok(f > a && f < b); } });
