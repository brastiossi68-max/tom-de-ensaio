import test from 'node:test'; import assert from 'node:assert/strict';
import { sameKey } from '../src/music.ts';
import { band, concat, SR, rng } from './synth.ts';
import { ALL, run } from './helpers.ts';
test('só bateria não vira tom', () => { for (let s = 1; s < 6; s++) { const r = run(band(ALL[0], { music: 0, drums: 1, seed: s })); assert.equal(r.key, null, JSON.stringify(r)); } });
test('ruído e silêncio não viram tom', () => {
  const q = rng(3); assert.equal(run(Float32Array.from({ length: SR * 15 }, () => q() * .4 - .2)).key, null);
  const s = run(new Float32Array(SR * 15)); assert.equal(s.key, null); assert.equal(s.heard, 0);
});
test('palpite aparece entre 6 e 13 s', () => { let t = 0, first = 0; run(band(ALL[7]), SR, r => { t += .17; if (r.key && !first) first = t + .68; }); console.log('primeiro palpite', first.toFixed(1)); assert.ok(first > 6 && first < 13); });
test('silêncio no meio preserva o resultado', () => {
  const a = band(ALL[2]), r = run(concat(a, new Float32Array(SR * 20))); assert.ok(r.key && sameKey(r.key, ALL[2])); assert.ok(r.heard < 26);
});
test('avisa mudança de tom', () => { const r = run(concat(band(ALL[0], { seconds: 60 }), band(ALL[2], { seconds: 26 }))); assert.ok(r.changedTo && sameKey(r.changedTo, ALL[2]), JSON.stringify(r)); assert.equal(run(band(ALL[0], { seconds: 60 })).changedTo, null); });
test('clipping avisa e nunca dá certeza alta', () => { const x = band(ALL[0], { drums: 1 }).map(v => Math.max(-1, Math.min(1, v * 6))); const r = run(x); assert.equal(r.clipping, true); assert.notEqual(r.confidence, 'alta'); });
test('44,1 kHz e 16 kHz', () => { for (const sr of [44100, 16000]) { const r = run(band(ALL[9], { sr }), sr); assert.ok(r.key && sameKey(r.key, ALL[9]), `${sr}`); } });
