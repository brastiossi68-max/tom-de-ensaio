import { KeyEngine } from './key.ts';
import type { KeyResult } from './key.ts';
import { chords, compare, distance, keyName, keySymbol, mod12, noteIn, notePt, scale, transpose } from './music.ts';
import type { Key } from './music.ts';
import { Mic } from './mic.ts';
import type { MicProblem } from './mic.ts';
import { detectPitch, nearest, range, TUNINGS, windowSize } from './tuner.ts';
import type { Instrument } from './tuner.ts';
import { keyFromHash, search } from './search.ts';
import type { Song } from './search.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => { $(id).hidden = !on; };
const text = (id: string, t: string) => { if ($(id).textContent !== t) $(id).textContent = t; };
const saved = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } };
const PROBLEM: Record<MicProblem, string> = {
  negado: 'O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador e toque de novo.',
  'sem-microfone': 'Nenhum microfone encontrado neste aparelho.',
  inseguro: 'Este navegador não libera o microfone aqui. Abra o endereço que começa com https no Chrome ou no Safari.',
  ocupado: 'Não consegui abrir o microfone. Feche outros apps que estejam gravando e tente de novo.',
  interrompido: 'O microfone foi interrompido. O resultado até aqui ficou guardado.',
};
const mic = new Mic();

// ---------- Tom ----------
type Slot = 'band' | 'original';
const results: Record<Slot, KeyResult | null> = { band: null, original: null };
let base: Song | null = null;   // música da base que ocupa a original; null se ela foi ouvida
let view: Slot = 'band', listening: Slot | null = null, shift = 0, elapsed = 0, level = 0;
const CONF = { nenhuma: [0, ''], baixa: [1, 'Certeza baixa'], media: [2, 'Certeza média'], alta: [3, 'Certeza alta'] } as const;
const C: Key = { tonic: 0, mode: 'major' };

function drawRing(r: KeyResult | null, key: Key | null) {
  const at = (i: number, rad: number) => { const a = (i * 30 - 90) * Math.PI / 180; return [200 + rad * Math.cos(a), 200 + rad * Math.sin(a)]; };
  const svg = $('ring') as unknown as SVGSVGElement;
  if (!svg.childElementCount) {
    let h = '<circle cx="200" cy="200" r="148" fill="none" stroke="var(--lona)" stroke-width="44"/><path id="arc" fill="none" stroke="var(--cor)" stroke-opacity=".38" stroke-width="44" stroke-linecap="round"/>';
    for (let i = 0; i < 12; i++) { const [x, y] = at(i, 148), [tx, ty] = at(i, 187); h += `<circle class="dot" cx="${x}" cy="${y}" r="4" fill="var(--fosco)"/><text x="${tx}" y="${ty}"></text>`; }
    svg.innerHTML = h;
  }
  const arc = svg.querySelector('#arc')!, dots = svg.querySelectorAll<SVGCircleElement>('.dot'), names = svg.querySelectorAll('text');
  if (key) {   // as 7 notas de um tom são vizinhas no círculo das quintas
    const major = key.mode === 'major' ? key.tonic : mod12(key.tonic + 3), p = mod12(major * 7);
    const [x0, y0] = at(p - 1, 148), [x1, y1] = at(p + 5, 148);
    arc.setAttribute('d', `M${x0} ${y0}A148 148 0 0 1 ${x1} ${y1}`);
  } else arc.removeAttribute('d');
  const inKey = key ? scale(key) : [];
  for (let i = 0; i < 12; i++) {
    const pc = i * 7 % 12, v = r && r.heard > 0 ? r.notes[pc] : 0;
    dots[i].style.setProperty('r', String(4 + 15 * v));
    dots[i].setAttribute('fill', key?.tonic === pc ? 'var(--cor)' : v ? 'var(--luz)' : 'var(--fosco)');
    names[i].textContent = noteIn(pc, key ?? C); names[i].setAttribute('class', inKey.includes(pc) ? 'in' : '');
  }
}
function status(r: KeyResult | null): string {
  if (!listening) return r && !r.key ? 'Ainda não sei: ouvi pouca música com harmonia. Tentem de novo com um trecho maior.' : r ? '' : 'Coloque o celular longe da bateria, toque no botão e deixem a música rolar.';
  if (!r) return 'Abrindo o microfone…';
  if (level < .001 && elapsed > 3) return 'Não estou ouvindo nada. Aproxime o celular do som.';
  if (elapsed > 12 && r.heard < elapsed * .3) return 'Só ouço bateria, voz falada ou barulho. Preciso de guitarra, teclado ou baixo.';
  if (!r.key) return r.heard < 8 ? `Ouvindo. Primeiro palpite após ${Math.ceil(8 - r.heard)} s de música.` : 'Ainda não sei. Continuem tocando.';
  return `Ouvindo há ${Math.round(r.heard)} s de música.`;
}
function render() {
  const r = results[view], key = r?.key ?? null;
  document.body.classList.toggle('original', view === 'original' && !$('tom').hidden);
  drawRing(r, key);
  text('symbol', key ? keySymbol(key) : ''); $('symbol').className = key && keySymbol(key).length > 2 ? 'long' : '';
  text('name', key ? keyName(key) : listening ? 'Ouvindo…' : r ? 'Ainda não sei' : 'Qual é o tom?');
  const st = status(r); text('status', st); show('status', !!st);
  show('meter', !!listening); $('level').style.transform = `scaleX(${Math.min(1, Math.max(0, 1 + Math.log10(level + 1e-6) / 3))})`;
  const fromBase = view === 'original' && !!base && !!key;
  show('verdict', !!key && !fromBase); show('from-base', fromBase);
  if (fromBase) {
    text('base-song', `${base!.title}${base!.artist ? `, ${base!.artist}` : ''}. Tom segundo o GetSongBPM: pode haver erro ou ser de outra versão. Na dúvida, ouça a original.`);
    $<HTMLAnchorElement>('base-spotify').href = 'https://open.spotify.com/search/' + encodeURIComponent(`${base!.title} ${base!.artist}`.trim());
    show('base-page', !!base!.uri); if (base!.uri) $<HTMLAnchorElement>('base-page').href = base!.uri;
  }
  if (r && key) {
    const [n, label] = CONF[r.confidence];
    text('sure', label); [...$('bars').children].forEach((b, i) => b.classList.toggle('on', i < n));
    text('second', r.second ? `Segundo palpite: ${keyName(r.second)} (${keySymbol(r.second)})` : ''); text('reason', r.reason);
  }
  const clip = !!listening && !!r?.clipping, warn = clip ? 'Alto demais: o som está distorcendo. Afaste o celular da bateria e dos amplificadores.'
    : r?.changedTo ? `O tom pode ter mudado: os últimos 20 s soam como ${keyName(r.changedTo)}. Para conferir, ouça só esse trecho.`
    : r?.key && Math.abs(r.tuningCents) > 38 ? 'A afinação geral está entre duas notas. O tom pode estar meio tom para cima ou para baixo.' : problem;
  text('warn', warn); show('warn', !!warn);
  show('slots', !!(results.band?.key || results.original?.key));
  for (const s of ['band', 'original'] as const) {
    const b = $('slot-' + s), k = results[s]?.key; b.setAttribute('aria-pressed', String(s === view));
    b.querySelector('strong')!.textContent = k ? keySymbol(k) : '–'; (b as HTMLButtonElement).disabled = !!listening;
  }
  const both = !!(results.band?.key && results.original?.key); show('compare', both);
  if (both) text('compare', compare(results.band!.key!, results.original!.key!));
  show('play', !!key && !listening); show('find', !listening);
  if (key) {
    const k = transpose(key, shift), half = $<HTMLInputElement>('halfstep').checked, fret = half ? transpose(k, 1) : k;
    text('shift', shift ? `${keyName(k)} (${distance(Math.abs(shift))} ${shift > 0 ? 'acima' : 'abaixo'})` : 'Mudar o tom');
    const list = chords(fret).map(c => `<li>${c}</li>`).join(''); if ($('chords').innerHTML !== list) $('chords').innerHTML = list;
    show('shape', half); text('shape', `Soa ${keyName(k)}, mas vocês tocam como ${keyName(fret)}. Os acordes acima são os que vocês fazem.`);
  }
  show('listen-band', !listening); show('listen-original', !listening); show('stop', !!listening);
  text('listen-band', results.band ? 'Ouvir a banda de novo' : 'Ouvir a banda'); text('listen-original', results.original && !base ? 'Ouvir a original de novo' : 'Ouvir a original');
}
let problem = '';
async function listen(slot: Slot) {
  problem = ''; view = listening = slot; shift = elapsed = level = 0; const before = results[slot], song = base; results[slot] = null; if (slot === 'original') base = null; render();
  const ok = await mic.start(170, rate => {
    const engine = new KeyEngine(rate);
    results[slot] = engine.result();
    return { size: engine.frameSize, frame(x, dt) {
      let e = 0; for (const v of x) e += v * v; level = Math.sqrt(e / x.length); elapsed += dt;
      engine.push(x, dt); results[slot] = engine.result(); render();
    } };
  });
  if (!ok && !results[slot]) { results[slot] = before; base = song; }   // não perde o resultado anterior se o microfone falhar
  render();
}
function stopKey() { mic.stop(); listening = null; render(); }

// ---------- Busca da original pelo nome ----------
let apiKey = keyFromHash(location.hash) || saved('chave') || '', asked = 0;
if (apiKey) save('chave', apiKey);
function findStatus(t: string) { text('find-status', t); show('find-status', !!t); }
function setupFind() { show('key-form', !apiKey); show('find-form', !!apiKey); show('key-tools', !!apiKey); }
function pick(s: Song) {
  base = s; problem = ''; shift = 0; view = 'original';
  results.original = { key: s.key, second: null, confidence: 'nenhuma', reason: '', heard: 0, notes: Array(12).fill(0), bass: Array(12).fill(0), tuningCents: 0, changedTo: null, clipping: false };
  $('songs').replaceChildren(); findStatus(''); $<HTMLDetailsElement>('find').open = false; render();
  $('ring').scrollIntoView({ block: 'center' });
}
async function find() {
  const title = $<HTMLInputElement>('song').value.trim(), artist = $<HTMLInputElement>('artist').value.trim(), me = ++asked;
  if (!title) return;
  document.activeElement instanceof HTMLElement && document.activeElement.blur();   // recolhe o teclado
  $('songs').replaceChildren(); findStatus('Buscando…');
  try {
    const songs = await search(title, artist, apiKey);
    if (me !== asked) return;   // já fizeram outra busca
    findStatus(songs.length ? 'Toque na versão certa.' : 'Não achei essa música com tom na base. Confira o nome, tente sem o artista ou use "Ouvir a original".');
    $('songs').replaceChildren(...songs.slice(0, 12).map(s => {
      const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('span'), k = document.createElement('strong'), by = document.createElement('small');
      name.textContent = s.title; k.textContent = keySymbol(s.key); by.textContent = s.artist; b.append(name, k, by); b.addEventListener('click', () => pick(s)); li.append(b); return li;
    }));
    $('find-status').scrollIntoView({ block: 'start' });
  } catch (e) { if (me === asked) findStatus((e as Error).message); }
}
async function copyLink() {
  const link = `${location.origin}${location.pathname}#chave=${encodeURIComponent(apiKey)}`;
  try { await navigator.clipboard.writeText(link); findStatus('Link copiado. Envie só para a banda: ele leva a chave junto.'); } catch { findStatus(`Copie este link e envie só para a banda: ${link}`); }
}

// ---------- Afinador ----------
let a4 = Math.min(450, Math.max(430, Number(saved('a4')) || 440)), tuning = false, recent: number[] = [], quiet = 0;
const inst = $<HTMLSelectElement>('inst');
inst.innerHTML = Object.entries(TUNINGS).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join('');
if (saved('inst')! in TUNINGS) inst.value = saved('inst')!;
function idleTuner(hint: string) {
  text('t-note', '–'); text('t-hint', hint); text('t-num', '\u00a0'); $('needle').style.opacity = '0'; $('afinador').classList.remove('tuned');
  document.querySelectorAll('#strings span').forEach(s => s.classList.remove('on'));
}
function setupTuner() {
  text('a4', `${a4} Hz`); const strings = TUNINGS[inst.value as Instrument].strings;
  $('strings').innerHTML = strings.map(m => `<span data-m="${m}">${noteIn(m % 12, C)}</span>`).join(''); recent = [];
}
function pitch(f: number | null) {
  if (!f) { if (++quiet > 30) { recent = []; idleTuner('Toque uma corda por vez.'); } return; }
  quiet = 0;
  if (recent.length && Math.abs(12 * Math.log2(f / recent[recent.length - 1])) > .8) recent = [];
  recent.push(f); if (recent.length > 5) recent.shift(); if (recent.length < 2) return;
  const mid = [...recent].sort((a, b) => a - b)[recent.length >> 1], n = nearest(mid, a4, inst.value as Instrument), name = noteIn(n.midi % 12, C), c = Math.round(n.cents), ok = Math.abs(n.cents) <= 5;
  text('t-note', name); $('afinador').classList.toggle('tuned', ok);
  text('t-hint', `${notePt(name)}: ${ok ? 'afinada' : c < 0 ? 'baixa, aperte' : 'alta, afrouxe'}`);
  text('t-num', `${mid.toFixed(1).replace('.', ',')} Hz, ${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)} cents`);
  $('needle').style.opacity = '1'; $('needle').style.transform = `translateX(${50 + Math.max(-50, Math.min(50, n.cents))}%)`;
  document.querySelectorAll<HTMLElement>('#strings span').forEach(s => s.classList.toggle('on', Number(s.dataset.m) === n.midi));
}
function stopTuner() { mic.stop(); tuning = false; text('t-go', 'Começar a afinar'); idleTuner('Toque uma corda por vez.'); }
async function startTuner() {
  tuning = true; quiet = 0; recent = []; show('t-warn', false); text('t-go', 'Parar');
  await mic.start(80, rate => ({ size: windowSize(rate), frame: x => pitch(detectPitch(x, rate, ...range(inst.value as Instrument))) }));
}

// ---------- Ligações ----------
mic.onProblem = p => {
  if (tuning) { stopTuner(); text('t-warn', p === 'interrompido' ? 'O microfone foi interrompido. Toque em Começar a afinar.' : PROBLEM[p]); show('t-warn', true); }
  else { listening = null; problem = PROBLEM[p]; render(); }
};
function tab(id: 'tom' | 'afinador') {
  if (listening) stopKey(); if (tuning) stopTuner();
  for (const t of ['tom', 'afinador']) { show(t, t === id); if (t === id) $('tab-' + t).setAttribute('aria-current', 'page'); else $('tab-' + t).removeAttribute('aria-current'); }
  render();
}
const click = (id: string, f: () => void) => $(id).addEventListener('click', f);
click('tab-tom', () => tab('tom')); click('tab-afinador', () => tab('afinador'));
click('listen-band', () => void listen('band')); click('listen-original', () => void listen('original')); click('stop', stopKey);
click('slot-band', () => { view = 'band'; shift = 0; render(); }); click('slot-original', () => { view = 'original'; shift = 0; render(); });
click('down', () => { shift = shift <= -11 ? 0 : shift - 1; render(); }); click('up', () => { shift = shift >= 11 ? 0 : shift + 1; render(); });
$<HTMLInputElement>('halfstep').checked = saved('meio-tom') === '1';
$('halfstep').addEventListener('change', () => { save('meio-tom', $<HTMLInputElement>('halfstep').checked ? '1' : '0'); render(); });
click('t-go', () => { if (tuning) stopTuner(); else void startTuner(); });
inst.addEventListener('change', () => { save('inst', inst.value); setupTuner(); });
const setA4 = (d: number) => { a4 = Math.min(450, Math.max(430, a4 + d)); save('a4', String(a4)); setupTuner(); };
click('a4down', () => setA4(-1)); click('a4up', () => setA4(1));
document.addEventListener('visibilitychange', () => void mic.keepAwake());
$('key-form').addEventListener('submit', e => { e.preventDefault(); apiKey = $<HTMLInputElement>('api-key').value.trim(); if (apiKey) { save('chave', apiKey); findStatus('Chave guardada neste aparelho.'); setupFind(); } });
$('find-form').addEventListener('submit', e => { e.preventDefault(); void find(); });
click('copy-link', () => void copyLink());
click('drop-key', () => { asked++; apiKey = ''; save('chave', ''); history.replaceState(null, '', location.pathname); $('songs').replaceChildren(); findStatus(''); setupFind(); });
addEventListener('hashchange', () => { const k = keyFromHash(location.hash); if (k) { apiKey = k; save('chave', k); setupFind(); } });
setupFind(); setupTuner(); tab('tom');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
