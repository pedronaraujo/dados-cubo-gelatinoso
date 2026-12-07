# Dados de Cubo Gelatinoso

Conjunto de dados 3D para o [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice) no Foundry VTT, com cara de cubo gelatinoso: gelatina translúcida e brilhante, luz colorida lá dentro, purpurina, números brancos e tralha de aventureiro presa no meio.

Sete cores claras: azul, rosa, verde, amarelo, lilás, cereja e laranja. Cada cor vem em duas versões:

- **Cubo Gelatinoso**: o dado parado, com brilho contínuo;
- **Cubo Gelatinoso Animado**: o interior se move como líquido. Os objetos flutuam devagar e o brilho vira centenas de partículas de luz que derivam em correntes. O ciclo tem 8 segundos e se repete sem emenda ([vídeo](docs/preview-animacao.mp4)).

![As sete cores](docs/preview-cores.png)

![Prévia do conjunto azul](docs/preview-mesa.png)

| Dado | O que tem dentro |
| --- | --- |
| d20 | caveira, espada, moeda |
| d12 | caveira com coroa, osso |
| d10 | caveira, ossos cruzados |
| d100 | poção, moedas, chave |
| d8 | caveira, chave |
| d6 | caveira, flecha, espada |
| d4 | caveira, moeda |

## Instalação

No Foundry, em **Módulos complementares → Instalar módulo**, cole o manifesto:

```
https://raw.githubusercontent.com/pedronaraujo/dados-cubo-gelatinoso/main/module.json
```

Ative o módulo no mundo (precisa do Dice So Nice ativo). Depois, cada jogador escolhe a cor em *Configurações do Dice So Nice → Aparência → Sistema* (por exemplo **Cubo Gelatinoso (Rosa)** ou **Cubo Gelatinoso Animado (Rosa)**). O Mestre também pode escolher uma cor (parada ou animada) em **Dado padrão do mundo**, nas configurações do módulo.

Os dados usam o modelo 3D próprio, então a cor e o material escolhidos no Dice So Nice não mudam a aparência deles.

## Como funciona

Cada `.glb` em `models/` tem três partes:

- **casca**: a mesma geometria do dado padrão do Dice So Nice (por isso o dado cai e lê o resultado igual), com transmissão, dispersão e furta-cor;
- **brilho**: três camadas com a forma do dado, somadas à cor, que enchem o volume de luz;
- **números**: película branca com contorno, colada nas faces com o mesmo mapa UV do Dice So Nice;
- **recheio e purpurina**: caveira, espada etc., modelados de forma procedural.

Os `.glb` são um só conjunto. Cada cor é um `DiceSystem` próprio que, em `scripts/materiais.js`, troca as cores da casca, do brilho e do contorno dos números (`scripts/cores.js`). O mesmo ajuste desenha o recheio e os números depois da casca: assim o recheio não fica tingido e os números das faces de trás não aparecem espelhados através da gelatina. Se a API de sistemas do Dice So Nice não estiver disponível, só o conjunto azul é registrado.

### Versão animada

Os `.glb` de `models/animado/` trazem uma animação (`liquido`) que o Dice So Nice toca em loop. Só o interior se mexe: cada objeto, a purpurina e os grupos de partículas de luz. A casca e os números ficam parados, então a física e a leitura do resultado são as mesmas. O movimento é calculado para nada atravessar a casca em nenhum quadro.

## Regerar os modelos

```
cd tools
npm install
node build.mjs <caminho para foundryvtt-dice-so-nice/module/engine>
```

O script abre um Chromium headless (Playwright), lê a geometria padrão do código-fonte do Dice So Nice e gera os `.glb` animados em `models/animado/` e as prévias em `docs/` (com `--video`, grava `docs/preview-animacao.mp4` no lugar das imagens). Os `.glb` parados de `models/` vieram da versão anterior do script (commit `67dee95`).

## Créditos e licença

- Geometria das cascas derivada dos modelos do Dice So Nice! (AGPL-3.0). Por isso este módulo também é distribuído sob a AGPL-3.0 (veja `LICENSE`).
- Inspirado no *Gelatinous cube dice set* de NyanGato (CC BY-NC 4.0); nenhuma malha desse modelo foi usada.
- Números na fonte Fredoka (SIL Open Font License).
