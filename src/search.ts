import { mod12 } from './music.ts';
import type { Key } from './music.ts';
export interface Song { title: string; artist: string; key: Key; uri: string }

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "Em", "F♯m", "B♭"... */
export function parseKey(s: unknown): Key | null {
  const m = typeof s === 'string' && /^([A-G])([#♯b♭]?)(m?)$/.exec(s.trim());
  if (!m) return null;
  return { tonic: mod12(NOTE[m[1]] + (m[2] === '' ? 0 : '#♯'.includes(m[2]) ? 1 : -1)), mode: m[3] ? 'minor' : 'major' };
}
export function searchUrl(title: string, artist: string, apiKey: string): string {
  // chave no endereço, não em cabeçalho: o servidor deles recusa a consulta prévia que o navegador faria
  return 'https://api.getsong.co/search/?' + new URLSearchParams({ api_key: apiKey, type: artist ? 'both' : 'song', lookup: artist ? `song:${title} artist:${artist}` : title });
}
export function parseSongs(data: unknown): Song[] {
  const list = (data as { search?: unknown } | null)?.search;
  if (!Array.isArray(list)) return [];
  return list.flatMap(s => {
    const key = parseKey(s?.key_of);
    if (!key || typeof s.title !== 'string') return [];
    return [{ title: s.title, artist: typeof s.artist?.name === 'string' ? s.artist.name : '', key, uri: String(s.uri).startsWith('https://getsongbpm.com/') ? s.uri as string : '' }];
  });
}
export function keyFromHash(hash: string): string {
  try { return decodeURIComponent(/^#chave=(.+)$/.exec(hash)?.[1] ?? '').trim(); } catch { return ''; }
}
export async function search(title: string, artist: string, apiKey: string, get: (u: string, init?: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Promise<Song[]> {
  let r: Response;
  try { r = await get(searchUrl(title, artist, apiKey), { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' }); }
  catch { throw new Error('Não consegui buscar. Confira a internet e tente de novo, ou use "Ouvir a original".'); }
  if (r.status === 401 || r.status === 403) throw new Error('A base recusou a chave de acesso. Confira se ela foi copiada inteira e já ativada pelo e-mail.');
  if (r.status === 429) throw new Error('A base atingiu o limite de buscas. Tente de novo daqui a uma hora.');
  try { if (!r.ok) throw 0; return parseSongs(await r.json()); }
  catch { throw new Error('A base de tons está fora do ar. Tente mais tarde, ou use "Ouvir a original".'); }
}
