# Dados de Cubo Gelatinoso

Conjunto de dados 3D para o [Dice So Nice!](https://gitlab.com/riccisi/foundryvtt-dice-so-nice) no Foundry VTT, com cara de cubo gelatinoso: gelatina azul translúcida, números brancos e tralha de aventureiro presa lá dentro.

![Prévia do conjunto](docs/preview-set.png)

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

Ative o módulo no mundo (precisa do Dice So Nice ativo). Depois, cada jogador escolhe **Cubo Gelatinoso** em *Configurações do Dice So Nice → Aparência → Sistema*. O Mestre também pode marcar **Usar como dado padrão** nas configurações do módulo.

Os dados usam o modelo 3D próprio, então a cor e o material escolhidos no Dice So Nice não mudam a aparência deles.

## Como funciona

Cada `.glb` em `models/` tem três partes:

- **casca**: a mesma geometria do dado padrão do Dice So Nice (por isso o dado cai e lê o resultado igual), com material de transmissão (`KHR_materials_transmission` + `KHR_materials_volume`) azul;
- **números**: uma película branca opaca colada nas faces, usando o mesmo mapa UV do Dice So Nice;
- **recheio**: caveira, espada etc., modelados de forma procedural.

O glTF sozinho faria o recheio sair tão azul quanto a gelatina, porque a transmissão do three.js tinge tudo que está atrás do vidro. Por isso o módulo registra um `DiceSystem` e, em `scripts/materiais.js`, desenha o recheio depois da casca e quase opaco: ele mantém a própria cor com um véu azul por cima. É uma aproximação (não há refração real do recheio), escolhida para os objetos ficarem legíveis.

## Regerar os modelos

```
cd tools
npm install
node build.mjs <caminho para foundryvtt-dice-so-nice/module/engine>
```

O script abre um Chromium headless (Playwright), lê a geometria padrão do código-fonte do Dice So Nice, gera os `.glb` em `models/` e as prévias em `docs/`.

## Créditos e licença

- Geometria das cascas derivada dos modelos do Dice So Nice! (AGPL-3.0). Por isso este módulo também é distribuído sob a AGPL-3.0 (veja `LICENSE`).
- Inspirado no *Gelatinous cube dice set* de NyanGato (CC BY-NC 4.0); nenhuma malha desse modelo foi usada.
- Números na fonte Fredoka (SIL Open Font License).
