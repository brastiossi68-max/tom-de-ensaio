import test from 'node:test'; import assert from 'node:assert/strict';
import { parseKey, searchUrl, parseSongs, keyFromHash, search } from '../src/search.ts';
test('lê os formatos de tom da base', () => {
  const k = (s: unknown) => { const r = parseKey(s); return r && `${r.tonic}${r.mode === 'minor' ? 'm' : ''}`; };
  assert.deepEqual(['Em', 'F♯m', 'B♭', 'C#', 'Cb', 'G'].map(k), ['4m', '6m', '10', '1', '11', '7']);
  assert.deepEqual(['', null, undefined, 'H', 'Em7', 5].map(k), Array(6).fill(null));
});
test('endereço com e sem artista', () => {
  const u = new URL(searchUrl('Garota de Ipanema', '', 'k 1')); assert.equal(u.origin, 'https://api.getsong.co'); assert.equal(u.searchParams.get('type'), 'song'); assert.equal(u.searchParams.get('lookup'), 'Garota de Ipanema'); assert.equal(u.searchParams.get('api_key'), 'k 1');
  const b = new URL(searchUrl('Enter Sandman', 'Metallica', 'k')); assert.equal(b.searchParams.get('type'), 'both'); assert.equal(b.searchParams.get('lookup'), 'song:Enter Sandman artist:Metallica');
});
test('resposta: descarta sem tom, link estranho e formato inesperado', () => {
  const s = (o: object) => ({ id: '1', title: 'A', key_of: 'Em', uri: 'https://getsongbpm.com/song/a/1', artist: { name: 'B' }, ...o });
  const r = parseSongs({ search: [s({}), s({ key_of: null }), s({ uri: 'javascript:alert(1)' }), s({ artist: undefined }), null] });
  assert.equal(r.length, 3); assert.equal(r[0].artist, 'B'); assert.equal(r[1].uri, ''); assert.equal(r[2].artist, '');
  assert.deepEqual(parseSongs({ search: { error: 'no result' } }), []); assert.deepEqual(parseSongs(null), []);
});
test('chave no link', () => { assert.equal(keyFromHash('#chave=abc123'), 'abc123'); assert.equal(keyFromHash('#chave='), ''); assert.equal(keyFromHash('#x'), ''); assert.equal(keyFromHash('#chave=%'), ''); });
test('erros viram mensagens', async () => {
  const as = (status: number, body = '{}') => async () => new Response(body, { status });
  await assert.rejects(search('a', '', 'k', as(401)), /chave/); await assert.rejects(search('a', '', 'k', as(429)), /limite/);
  await assert.rejects(search('a', '', 'k', as(500)), /fora do ar/); await assert.rejects(search('a', '', 'k', as(200, '<html>')), /fora do ar/);
  await assert.rejects(search('a', '', 'k', async () => { throw new TypeError('x'); }), /internet/);
});
