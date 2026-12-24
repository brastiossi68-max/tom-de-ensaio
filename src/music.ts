export type Mode = 'major' | 'minor';
export interface Key { tonic: number; mode: Mode }

const PT: Record<string, string> = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const STEPS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
/** [grau da escala, acorde menor?]; o acorde diminuto fica de fora */
const TRIADS: Record<Mode, [number, boolean][]> = {
  major: [[0, false], [1, true], [2, true], [3, false], [4, false], [5, true]],
  minor: [[0, true], [2, false], [3, true], [4, true], [5, false], [6, false]],
};

export const mod12 = (n: number) => ((n % 12) + 12) % 12;
export const sameKey = (a: Key, b: Key) => a.tonic === b.tonic && a.mode === b.mode;
export const root = (k: Key) => (k.mode === 'major' ? MAJOR : MINOR)[k.tonic];
export const notePt = (n: string) => PT[n[0]] + (n[1] === '#' ? ' sustenido' : n[1] === 'b' ? ' bemol' : '');
export const keySymbol = (k: Key) => root(k) + (k.mode === 'minor' ? 'm' : '');
export const keyName = (k: Key) => `${notePt(root(k))} ${k.mode === 'major' ? 'maior' : 'menor'}`;
export const scale = (k: Key) => STEPS[k.mode].map(s => mod12(k.tonic + s));
export const transpose = (k: Key, n: number): Key => ({ tonic: mod12(k.tonic + n), mode: k.mode });

/** Nomes da escala, uma letra por grau (Mi bemol usa Ab, nunca G#). */
export function spelled(k: Key): string[] {
  const start = LETTERS.indexOf(root(k)[0]);
  return scale(k).map((pc, i) => {
    const l = (start + i) % 7;
    const d = mod12(pc - NATURAL[l] + 6) - 6;
    return LETTERS[l] + (d > 0 ? '#'.repeat(d) : 'b'.repeat(-d));
  });
}
export function chords(k: Key): string[] {
  const s = spelled(k);
  return TRIADS[k.mode].map(([deg, min]) => s[deg] + (min ? 'm' : ''));
}
/** Nome de uma nota no contexto de um tom. */
export function noteIn(pc: number, k: Key): string {
  const i = scale(k).indexOf(pc);
  return i >= 0 ? spelled(k)[i] : (spelled(k).some(n => n.includes('b')) ? MAJOR : MINOR)[pc];
}
export function distance(semitones: number): string {
  const whole = Math.floor(semitones / 2), half = semitones % 2;
  if (!whole) return 'meio tom';
  return `${whole} ${whole === 1 ? 'tom' : 'tons'}${half ? ' e meio' : ''}`;
}
export function compare(band: Key, original: Key): string {
  if (band.mode !== original.mode) {
    if (scale(band).every(n => scale(original).includes(n)))
      return `A banda deu ${keyName(band)} e a original ${keyName(original)}. São tons com as mesmas notas: provavelmente é a mesma altura.`;
    return `Um está em maior e o outro em menor (banda ${keySymbol(band)}, original ${keySymbol(original)}), então a distância não se compara direto.`;
  }
  const d = mod12(band.tonic - original.tonic);
  if (d === 0) return 'Vocês estão no tom da original.';
  if (d === 6) return 'Vocês estão a 3 tons de distância da original.';
  return d < 6 ? `Vocês estão ${distance(d)} acima da original.` : `Vocês estão ${distance(12 - d)} abaixo da original.`;
}
