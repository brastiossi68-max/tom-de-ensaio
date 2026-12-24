// Gera os sons do teste de navegador: node test/wav.ts <pasta>
import { writeFileSync } from 'node:fs';
import { band } from './synth.ts';
import { weak } from './weak.ts';
const dir = process.argv[2], sr = 48000;
function wav(name: string, x: Float32Array) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2)); writeFileSync(`${dir}/${name}.wav`, b);
}
wav('sol', band({ tonic: 7, mode: 'major' }, { seconds: 32 })); wav('la', band({ tonic: 9, mode: 'major' }, { seconds: 32 }));
wav('bateria', band({ tonic: 0, mode: 'major' }, { seconds: 32, music: 0 }));
const f = 146.83 * 2 ** (-20 / 1200); wav('re-baixo', Float32Array.from({ length: sr * 10 }, (_, i) => { let s = 0; for (let h = 1; h < 8; h++) s += .2 / h * Math.sin(2 * Math.PI * f * h * i / sr); return s; }));
wav('la-afinado', Float32Array.from({ length: sr * 10 }, (_, i) => .3 * Math.sin(2 * Math.PI * 110 * i / sr) + .15 * Math.sin(2 * Math.PI * 220 * i / sr)));
wav('mi-fraco', weak(82.407, { peak: .01, noise: .0003, seconds: 4 }));
