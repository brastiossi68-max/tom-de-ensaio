# Tom de Ensaio

Ouve a banda pelo microfone, diz o tom com o motivo, compara com a gravação original e afina instrumentos. O som é analisado no aparelho; nada é gravado nem enviado.

- `npm install && npm run build` gera a pasta `dist/`, que pode ir para qualquer hospedagem com https (sem https o navegador bloqueia o microfone).
- `npm test` testa a análise com sons gerados. `npm run check` confere os tipos.
- Teste no navegador: `node test/wav.ts <pasta>` e `node test/e2e.cjs <pasta>` (precisa do Playwright).

A análise fica em `src/key.ts` (tom) e `src/tuner.ts` (afinador). Os limites de certeza foram calibrados só com sons gerados: falta ajustar com um ensaio real.

Limite conhecido: em músicas I-bVII-IV-I (ex.: G F C G) o primeiro palpite costuma ser o quarto grau (C), com certeza baixa; o tom certo aparece como segundo palpite.
