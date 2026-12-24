# Tom de Ensaio, etapa 1: plano de implementação

> Execução: nativa, nesta sessão (superpowers:executing-plans).

**Goal:** página que ouve a banda e diz o tom, compara com a original e afina instrumentos.
**Architecture:** núcleo de análise puro (sem navegador, testável em Node) + camada de microfone (AnalyserNode) + interface. Build gera um único HTML.
**Tech Stack:** TypeScript, esbuild, node:test, Playwright (já instalado).
**Spec:** docs/superpowers/specs/2026-12-24-tom-de-ensaio-design.md

## Global Constraints
- Sem servidor; nenhum som gravado ou enviado; interface em português.
- Primeiro palpite após ~10 s; janela recente de 20 s; verde até 5 cents; A4 de 430 a 450.
- eco, redução de ruído e ganho automático desligados.

## Review Focus
1. Só bateria ou ruído: "ainda não sei", nunca um tom.
2. Banda afinada fora de 440 (ex.: 30 cents): mesmo tom, sem trocar por vizinho.
3. Silêncio longo no meio: não conta como tempo ouvido nem derruba o resultado.
4. Microfone negado ou interrompido (ligação): mensagem clara e resultado mantido.
5. Som distorcido: aviso, e certeza nunca alta.

## Tasks
- [x] 1. `src/music.ts`: nomes, acordes, transposição, comparação. Teste `test/music.test.ts`:
  Sol maior = G Am Bm C D Em; Mi bemol maior usa bemóis; diferença A→G = 1 tom abaixo; modos diferentes não calculam distância.
- [x] 2. `src/dsp.ts` + `src/key.ts`: `KeyEngine(sampleRate)`, `push(frame, dt)`, `result(): KeyResult`.
  Teste `test/key.test.ts`: 24 tons gerados com e sem bateria, afinação deslocada, distorção, só bateria, silêncio, mudança de tom.
- [x] 3. `src/tuner.ts`: `detectPitch(buf, sr)`, `nearest(freq, a4, instrument)`. Teste `test/tuner.test.ts`: erro ≤ 2 cents; acorde e ruído = null.
- [x] 4. `src/mic.ts`, `src/app.ts`, `src/index.html`, `src/style.css`, `build.mjs`, `sw.js`: telas e uso offline.
- [x] 5. Teste no navegador com microfone falso (WAV): tom, comparação, afinador, microfone negado, tela de celular.
