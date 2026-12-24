import test from 'node:test'; import assert from 'node:assert/strict';
import { KeyEngine } from '../src/key.ts'; import type { KeyResult } from '../src/key.ts';
import { keySymbol, sameKey } from '../src/music.ts'; import type { Key } from '../src/music.ts';
import { band, concat, SR, rng } from './synth.ts'; import type { Opts } from './synth.ts';
export function run(x: Float32Array, sr = SR, each?: (r: KeyResult) => void) {
  const e = new KeyEngine(sr), hop = Math.round(sr * .17);
  for (let i = 0; i + e.frameSize <= x.length; i += hop) { e.push(x.subarray(i, i + e.frameSize), .17); const r = e.result(); each?.(r); }   // consulta a cada trecho, como o app
  return e.result();
}
export const ALL: Key[] = (['major', 'minor'] as const).flatMap(mode => Array.from({ length: 12 }, (_, tonic) => ({ tonic, mode })));
export function sweep(name: string, min: number, o: Opts) {
  test(name, () => {
    let ok = 0; const bad: string[] = [], conf: Record<string, number> = {};
    ALL.forEach((k, i) => {
      const r = run(band(k, { seed: i + 1, prog: i % 2, sr: 12000, ...o }), 12000);
      conf[r.confidence] = (conf[r.confidence] ?? 0) + 1;
      const hit = r.key && sameKey(r.key, k); if (hit) ok++; else bad.push(`${keySymbol(k)}→${r.key ? keySymbol(r.key) : '?'}(${r.confidence})`);
      assert.ok(hit || r.confidence !== 'alta', `erro com certeza alta: ${bad}`);
    });
    console.log(name, ok + '/24', JSON.stringify(conf), bad.join(' ')); assert.ok(ok >= min, `${ok}/24 ${bad}`);
  });
}

/** I-vi-ii-V e I-bVII-IV-I dividem até músicos: o certo tem que estar entre os dois palpites, sem certeza alta. */
export function ambiguous(prog: number) {
  test(`progressão ambígua ${prog} em maior`, () => {
    let first = 0;
    for (const k of ALL.slice(0, 12)) {
      const r = run(band(k, { prog, sr: 12000, seed: 40 + k.tonic }), 12000);
      if (sameKey(r.key!, k)) first++;
      assert.ok(sameKey(r.key!, k) || sameKey(r.second!, k), `${keySymbol(k)} → ${keySymbol(r.key!)}/${keySymbol(r.second!)}`);
      assert.notEqual(r.confidence, 'alta');
    }
    console.log(`ambígua ${prog}: ${first}/12 no primeiro palpite`);
  });
}
