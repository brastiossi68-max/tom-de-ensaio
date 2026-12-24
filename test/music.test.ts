import test from 'node:test'; import assert from 'node:assert/strict';
import { keyName, keySymbol, chords, transpose, compare } from '../src/music.ts';
const K=(tonic:number,mode:'major'|'minor'='major')=>({tonic,mode});
test('nomes e acordes',()=>{
  assert.equal(keyName(K(7)),'Sol maior'); assert.equal(keySymbol(K(4,'minor')),'Em');
  assert.deepEqual(chords(K(7)),['G','Am','Bm','C','D','Em']);
  assert.deepEqual(chords(K(3)),['Eb','Fm','Gm','Ab','Bb','Cm']);
  assert.deepEqual(chords(K(4,'minor')),['Em','G','Am','Bm','C','D']);
  assert.deepEqual(chords(K(6)),['F#','G#m','A#m','B','C#','D#m']);
  assert.equal(keyName(K(3)),'Mi bemol maior');
});
test('transpor dá a volta',()=>{ assert.deepEqual(transpose(K(0),-1),K(11)); assert.deepEqual(transpose(K(11),2),K(1)); });
test('comparação',()=>{
  assert.equal(compare(K(7),K(9)),'Vocês estão 1 tom abaixo da original.');
  assert.equal(compare(K(0),K(11)),'Vocês estão meio tom acima da original.');
  assert.equal(compare(K(2),K(11)),'Vocês estão 1 tom e meio acima da original.');
  assert.equal(compare(K(2),K(2)),'Vocês estão no tom da original.');
  assert.match(compare(K(6),K(0)),/3 tons de distância/);
  assert.match(compare(K(9,'minor'),K(0)),/mesmas notas/);
  assert.match(compare(K(7,'minor'),K(0)),/maior.*menor|menor.*maior/);
});
