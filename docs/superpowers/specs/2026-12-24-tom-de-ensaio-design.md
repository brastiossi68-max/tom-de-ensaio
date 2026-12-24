# App de tom e afinador para ensaio

Status: aprovado em 2026-12-24. Etapa 1 construída; falta o teste no ensaio e publicar.

## Para que serve

A banda ensaia em estúdio e costuma discutir sobre o tom das músicas. O app ouve
a própria banda tocando e diz o tom, com a certeza e o motivo, para encerrar a
discussão. Também serve de afinador.

(Dito pela banda: ensaio em estúdio, discussão sobre o tom, a banda tocando,
uso pelo navegador. O resto deste documento é proposta.)

## Objetivos

- Dar um primeiro palpite após cerca de 10 segundos de música e ir firmando.
- Ser legível a mais ou menos 2 metros, com o celular no pedestal ou no amplificador.
- Funcionar com bateria e volume alto de estúdio.
- Admitir dúvida: mostrar "ainda não sei" em vez de um palpite fraco.

## Fora da primeira versão

- Busca da original pelo nome (etapa 2).
- Reconhecer o nome da música ouvindo, cifra em tempo real, gravação, login, lojas de aplicativos.
- Abrir arquivo de música.
- Detectar sozinho o ponto em que a música muda de tom.

## O que seria um fracasso

- Dizer um tom errado com "certeza alta". É pior do que não responder.
- Precisar de mais de dois toques para começar a ouvir.

## Tela 1: Tom (abre primeiro)

- Botão grande "Ouvir". Na primeira vez, o navegador pede acesso ao microfone.
- Enquanto ouve: medidor de volume, tempo ouvido e palpite atual.
- "Parar" congela o resultado. "Ouvir de novo" zera tudo.
- Resultado: tom em português e em cifra (Sol maior / G), certeza (baixa, média,
  alta), segundo palpite e uma frase curta com o motivo.
- Análise em duas partes: tudo desde o início e os últimos 20 segundos. Se
  discordarem de forma firme, avisa "o tom pode ter mudado".
- Acordes naturais do tom, sem o diminuto.
- Mudar tom: de meio em meio tom, mostrando o novo tom e os novos acordes.
  O tom ouvido continua visível.
- Opção "afinamos meio tom abaixo": mostra o tom que soa e o tom do desenho
  dos acordes (soa Mi bemol, toca-se como Mi).

## Comparar com a original (etapa 1)

- Botão "Ouvir a original": a gravação toca em outro celular ou na caixa do
  estúdio, e o app escuta pelo microfone, como escuta a banda.
- O app guarda dois resultados, "Original" e "Banda". Ouvir um não apaga o outro.
- Com os dois, mostra a diferença pelo caminho mais curto: "vocês estão 1 tom
  abaixo da original". Se um for maior e o outro menor, mostra os dois tons e
  avisa que o modo difere, sem calcular a distância.
- Só compara resultados que tenham saído do "ainda não sei".

## Etapa 2: buscar a original pelo nome

- Consulta uma base de tons, como o GetSongBPM, e preenche "Original" com o
  aviso "segundo a base". Botão "Ouvir no Spotify" abre a música lá.
- Motivo de não usar o Spotify para o tom: o dado foi descontinuado em
  novembro de 2024 para apps novos.
- Exige internet e chave de acesso gratuita. Sem servidor: a API aceita chamadas
  do navegador (conferido em 2026-12-24). A chave não entra no código público:
  vai no link particular da banda (#chave=...) e fica guardada em cada aparelho.
- Regras da base: link visível para GetSongBPM.com é obrigatório, senão a conta é
  suspensa; limite de 3000 buscas por hora.

## Tela 2: Afinador

- Nota, frequência e desvio em cents. Verde até 5 cents de erro.
- Modos: cromático, violão/guitarra, baixo, ukulele e cavaquinho (Ré Sol Si Ré).
- Referência de 440 Hz, ajustável de 430 a 450.
- Com ruído ou várias notas juntas, não mostra nota nenhuma.
- O estúdio precisa estar razoavelmente quieto: o microfone ouve todo mundo.

## Problemas previstos

- Microfone negado: explica como liberar.
- Som distorcido: avisa "alto demais, afaste o celular da bateria e dos amplificadores".
- Som baixo ou só bateria: "ainda não sei".
- Tela não apaga enquanto ouve, quando o navegador permite.

## Restrições

- Chrome no Android e Safari no iPhone. O microfone exige endereço seguro (https).
- O som é analisado no celular. Nada é gravado nem enviado.
- Depois da primeira abertura, funciona sem internet.

## Caminhos considerados

1. Navegador (escolhido pela banda): todos abrem o mesmo link, sem instalar.
   Só ouve pelo microfone.
2. App de loja: mais controle do microfone, porém mais demorado, com custo e
   instalação para cada um.
3. Buscar pelo nome da música: rápido, mas depende de terceiros e não serve para
   músicas próprias ou versões em outro tom.

## Como será feito

- Etapa 1: site estático em TypeScript, sem servidor. Interface em português.
- Tom: energia de cada uma das 12 notas ao longo do tempo, reduzindo o peso da
  bateria e estimando a afinação geral da banda, comparada com perfis dos 24 tons
  maiores e menores. O baixo tem peso extra para separar tons relativos.
- A certeza vem da distância entre o primeiro e o segundo palpite, e da
  estabilidade no tempo.
- Desligar cancelamento de eco, redução de ruído e ganho automático do microfone.
- Afinador: detecção de altura de uma nota só (família YIN).

## Como saber que funciona

- Testes com sons gerados: os 24 tons, com e sem bateria, distorção e afinação
  deslocada; afinador com erro de até 2 cents em notas limpas.
- Som gerado não prova que funciona no estúdio. O teste real é um ensaio com
  pelo menos 10 músicas de tom conhecido. Meta: acertar 8, e nenhum erro com
  certeza alta. Os limites de certeza são ajustados com esse resultado.

## Decisões deixadas para quem constrói

- Visual detalhado, desde que escuro, com alto contraste e letras grandes.
- Tamanhos de janela, perfis e limites exatos da análise.

## Decisão para depois

- Onde publicar o link. Não impede a construção.
