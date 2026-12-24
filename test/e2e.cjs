// node test/e2e.cjs <pasta temporária>   (depois de npm run build e node test/wav.ts <pasta>)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const tmp = process.argv[2], dist = path.join(__dirname, '../dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(dist, q.url === '/' ? 'index.html' : path.basename(q.url)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(d); }); });
async function open(id, wav, grant = true, viewport = { width: 390, height: 844 }) {
  const mic = `${tmp}/mic-${id}.wav`; fs.copyFileSync(`${tmp}/${wav}.wav`, mic);
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${mic}`] });
  const c = await b.newContext({ viewport, hasTouch: true }), p = await c.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  // o Chromium de teste não sabe recusar o microfone: simula a recusa
  if (!grant) await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); });
  await p.goto(`http://localhost:${srv.address().port}/`);
  return { b, c, p, errors, swap: w => fs.copyFileSync(`${tmp}/${w}.wav`, mic), shot: n => p.screenshot({ path: `${tmp}/${n}.png`, fullPage: true }) };
}
const T = (p, s) => p.locator(s).innerText();
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const cases = {
  async 'banda, original e comparação'() {
    const s = await open('a', 'sol'), { p } = s; await s.shot('inicio');
    await p.click('#listen-band'); await p.waitForFunction(() => document.querySelector('#symbol').textContent, null, { timeout: 20000 }); await p.waitForTimeout(9000); await s.shot('ouvindo');
    await p.click('#stop'); assert.equal(await T(p, '#symbol'), 'G'); assert.match(await T(p, '#sure'), /média|alta/); assert.match(await T(p, '#chords'), /G\s+Am\s+Bm\s+C\s+D\s+Em/);
    s.swap('la'); await p.click('#listen-original'); await p.waitForTimeout(12500); await p.click('#stop');
    assert.equal(await T(p, '#symbol'), 'A'); assert.equal(await T(p, '#compare'), 'Vocês estão 1 tom abaixo da original.');
    await p.click('#slot-band'); await p.click('#down'); await p.click('#down'); assert.match(await T(p, '#shift'), /Fá maior \(1 tom abaixo\)/); assert.match(await T(p, '#chords'), /F\s+Gm/);
    await p.check('#halfstep'); assert.match(await T(p, '#shape'), /como Fá sustenido maior/); await s.shot('resultado');
    for (const w of [320, 360]) { await p.setViewportSize({ width: w, height: 640 }); assert.ok(await wide(p) <= 0, `vaza em ${w}`); } await s.shot('pequeno');
    await p.setViewportSize({ width: 1100, height: 700 }); await s.shot('largo');
    await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500); await s.c.setOffline(true); await p.reload(); assert.match(await T(p, '#name'), /Qual é o tom/);
    return s;
  },
  async 'só bateria'() { const s = await open('b', 'bateria'); await s.p.click('#listen-band'); await s.p.waitForTimeout(15500); assert.match(await T(s.p, '#status'), /Só ouço bateria/); await s.p.click('#stop'); assert.equal(await T(s.p, '#name'), 'Ainda não sei'); await s.shot('bateria'); return s; },
  async 'microfone negado'() { const s = await open('c', 'sol', false); await s.p.click('#listen-band'); await s.p.waitForTimeout(800); assert.match(await T(s.p, '#warn'), /bloqueado/); assert.ok(await s.p.isVisible('#listen-band')); await s.shot('negado'); await s.p.click('#tab-afinador'); await s.p.click('#t-go'); await s.p.waitForTimeout(500); assert.match(await T(s.p, '#t-warn'), /bloqueado/); return s; },
  async 'busca pelo nome (base simulada)'() {
    const s = await open('e', 'sol'), { p, c } = s; let mode = 'ok', last = '';
    await c.route('https://api.getsong.co/**', r => { last = r.request().url(); if (mode === 'offline') return r.abort(); const h = { 'access-control-allow-origin': '*', 'content-type': 'text/html' };
      return r.fulfill(mode === 'vazio' ? { headers: h, body: '{"search":{"error":"no result"}}' } : { headers: h, body: JSON.stringify({ search: [
        { title: 'Tempo <b>Perdido</b>', key_of: 'A', uri: 'https://getsongbpm.com/song/x/1', artist: { name: 'Banda Teste' } }, { title: 'Sem tom', key_of: '', artist: {} }, { title: 'Outra versão', key_of: 'F♯m', uri: '', artist: { name: 'Outro' } }] }) }); });
    assert.ok(await p.isVisible('.credit a[href="https://getsongbpm.com"]'));
    await p.click('#find summary'); await p.fill('#api-key', 'chave1'); await p.click('#key-form button');
    await p.fill('#song', 'Tempo Perdido'); await p.fill('#artist', 'Banda Teste'); await p.click('#find-go'); await p.waitForSelector('#songs button');
    assert.equal(await p.locator('#songs button').count(), 2); assert.match(await T(p, '#songs li:first-child'), /<b>Perdido<\/b>/); assert.match(last, /api_key=chave1.*type=both/); await s.shot('busca');
    await p.click('#songs li:first-child button'); assert.equal(await T(p, '#symbol'), 'A'); assert.match(await T(p, '#base-song'), /pode haver erro/); assert.match(await p.getAttribute('#base-spotify', 'href'), /^https:\/\/open\.spotify\.com\/search\/Tempo/); await s.shot('base');
    await p.click('#listen-band'); await p.waitForTimeout(12500); await p.click('#stop'); assert.equal(await T(p, '#compare'), 'Vocês estão 1 tom abaixo da original.');
    await p.click('#find summary'); mode = 'vazio'; await p.click('#find-go'); await p.waitForTimeout(300); assert.match(await T(p, '#find-status'), /Não achei/);
    await p.setViewportSize({ width: 320, height: 600 }); assert.ok(await wide(p) <= 0);
    await p.click('#drop-key'); assert.ok(await p.isVisible('#key-form'));
    const q = await c.newPage(); await q.goto(p.url().split('#')[0] + '#chave=daBanda'); await q.click('#find summary'); assert.ok(await q.isVisible('#find-form'));
    return s;
  },
  async 'afinador'() {
    const s = await open('d', 're-baixo'), { p } = s; await p.click('#tab-afinador'); await p.selectOption('#inst', 'violao'); await p.click('#t-go'); await p.waitForTimeout(2500);
    assert.match(await T(p, '#t-hint'), /Ré: baixa, aperte/); assert.match(await T(p, '#t-num'), /−(19|20|21) cents/); await s.shot('afinador-baixo'); await p.click('#t-go');
    s.swap('la-afinado'); await p.click('#t-go'); await p.waitForTimeout(2500); assert.match(await T(p, '#t-hint'), /Lá: afinada/); await s.shot('afinador-ok');
    await p.click('#t-go'); s.swap('mi-fraco'); await p.click('#t-go'); await p.waitForTimeout(2500); assert.match(await T(p, '#t-hint'), /Mi: afinada/);
    for (let i = 0; i < 12; i++) await p.click('#a4up'); assert.equal(await T(p, '#a4'), '450 Hz'); await p.reload(); await p.click('#tab-afinador'); assert.equal(await T(p, '#a4'), '450 Hz');
    await p.setViewportSize({ width: 320, height: 568 }); assert.ok(await wide(p) <= 0); return s;
  },
};
srv.listen(0, async () => {
  let bad = 0;
  await Promise.all(Object.entries(cases).map(async ([n, f]) => { try { const s = await f(); assert.deepEqual(s.errors, []); await s.b.close(); console.log('ok  ', n); } catch (e) { bad++; console.log('ERRO', n, e.message); } }));
  process.exit(bad ? 1 : 0);
});
