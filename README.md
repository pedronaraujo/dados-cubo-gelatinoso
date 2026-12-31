# Dados de Cubo Gelatinoso

Conjunto de dados 3D para o [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice) no Foundry VTT, com cara de cubo gelatinoso: gelatina mole de cantos arredondados, superfície ondulada, glitter de luz colorida, bolhas, números brancos e o que sobrou dos aventureiros preso no meio: armas, tesouro e ossos.

Sete cores claras: azul, rosa, verde, amarelo, lilás, cereja e laranja. Cada cor vem em duas versões:

- **Cubo Gelatinoso**: o dado parado, com o mesmo visual do animado;
- **Cubo Gelatinoso Animado**: o interior se move como líquido. A gelatina treme e ondula, bolhas sobem e estouram, as armas balançam, moedas e chaves rodopiam e o glitter de luz deriva em correntes. O ciclo tem 8 segundos e se repete sem emenda ([vídeo](docs/preview-animacao.mp4)).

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

Ative o módulo no mundo (precisa do Dice So Nice ativo). Depois, cada jogador escolhe a cor em *Configurações do Dice So Nice → Aparência → Sistema* (no grupo **Cubo Gelatinoso**, por exemplo **Gelatina Rosa** ou **Gelatina Rosa Animada**). O Mestre também pode escolher uma cor (parada ou animada) em **Dado padrão do mundo**, nas configurações do módulo.

Os dados usam o modelo 3D próprio, então a cor e o material escolhidos no Dice So Nice não mudam a aparência deles.

## Como funciona

Cada `.glb` em `models/` tem estas partes:

- **casca**: a geometria do dado padrão do Dice So Nice, subdividida e amolecida (cantos arredondados, calombos e duas ondas em morph targets), com transmissão, dispersão e furta-cor. A física continua usando a forma padrão, então o dado cai e lê o resultado igual;
- **pele**: a mesma superfície, com a borda acesa na cor do dado;
- **bolhas**: bolhas de ar que sobem e estouram;
- **reflexo**: uma segunda casca, menor e espelhada por dentro, que faz as facetas brilharem por dentro;
- **brilho**: cerca de 1.700 partículas de luz de tamanhos misturados (muito grão fino, algumas médias e poucas grandes), somadas à cor;
- **números**: película branca com contorno, colada nas faces com o mesmo mapa UV do Dice So Nice;
- **recheio, purpurina e mica**: espada, machado, escudo, maça, adaga, moedas, ossos (caveira só no d12) etc., modelados de forma procedural, mais flocos dourados e flocos finos furta-cor.

Os `.glb` são um só conjunto. Cada cor é um `DiceSystem` próprio que, em `scripts/materiais.js`, troca as cores da casca, do brilho e do contorno dos números (`scripts/cores.js`). O mesmo ajuste desenha o recheio e os números depois da casca: assim o recheio não fica tingido e os números das faces de trás não aparecem espelhados através da gelatina. Se a API de sistemas do Dice So Nice não estiver disponível, só o conjunto azul é registrado.

### Versão animada

Os `.glb` de `models/animado/` trazem uma animação (`liquido`) que o Dice So Nice toca em loop. Só o interior se mexe: cada objeto, a purpurina, a mica e os grupos de partículas de luz. A casca e os números ficam parados, então a física e a leitura do resultado são as mesmas. O movimento é calculado para nada atravessar a casca em nenhum quadro.

## Regerar os modelos

```
cd tools
npm install
node build.mjs <caminho para foundryvtt-dice-so-nice/module/engine>             # animados
node build.mjs <caminho para foundryvtt-dice-so-nice/module/engine> --estatico # parados
```

O script abre um Chromium headless (Playwright), lê a geometria padrão do código-fonte do Dice So Nice e gera os `.glb` animados em `models/animado/` (ou, com `--estatico`, os parados em `models/`, congelados num instante do mesmo ciclo) e as prévias em `docs/` (com `--video`, grava `docs/preview-animacao.mp4` no lugar das imagens). Os vértices são compactados com `gltf-transform quantize` (extensão `KHR_mesh_quantization`, que o three.js lê direto).

## Créditos e licença

- Geometria das cascas derivada dos modelos do Dice So Nice! (AGPL-3.0). Por isso este módulo também é distribuído sob a AGPL-3.0 (veja `LICENSE`).
- Inspirado no *Gelatinous cube dice set* de NyanGato (CC BY-NC 4.0); nenhuma malha desse modelo foi usada.
- Números na fonte Fredoka (SIL Open Font License).
