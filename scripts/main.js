import { ajustarMaterial, ajustarShader } from './materiais.js';
import { CORES } from './cores.js';

const MOD = 'dados-cubo-gelatinoso';
const TIPOS = ['d4', 'd6', 'd8', 'd10', 'd100', 'd12', 'd20'];
// o azul mantém o id original do módulo, para não perder a escolha de quem já usa
const idDaCor = (cor, animado = false) => (cor === 'azul' && !animado ? MOD : `${MOD}-${cor}${animado ? '-animado' : ''}`);
// duas versões de cada cor: a parada (models/) e a com interior líquido animado (models/animado/)
// Textos em português embutidos: o Foundry só traz o pt-BR.json quando o mundo está em
// pt-BR, e no hook 'init' as traduções ainda nem foram carregadas. Sem isto aparecia a
// chave crua ("CUBOGEL.Sistema...") no lugar do nome.
const TEXTOS = {
  'CUBOGEL.Sistema': 'Cubo Gelatinoso',
  'CUBOGEL.Gelatina': 'Gelatina',
  'CUBOGEL.Animada': 'Animada',
  'CUBOGEL.Cor.azul': 'Azul', 'CUBOGEL.Cor.rosa': 'Rosa', 'CUBOGEL.Cor.verde': 'Verde', 'CUBOGEL.Cor.amarelo': 'Amarela',
  'CUBOGEL.Cor.lilas': 'Lilás', 'CUBOGEL.Cor.cereja': 'Cereja', 'CUBOGEL.Cor.laranja': 'Laranja',
  'CUBOGEL.Padrao.Nome': 'Dado padrão do mundo',
  'CUBOGEL.Padrao.Nenhum': 'Nenhum (cada jogador escolhe)',
  'CUBOGEL.Padrao.Dica': 'Quem ainda não escolheu um conjunto no Dice So Nice passa a rolar o cubo gelatinoso desta cor. Cada jogador continua podendo trocar nas configurações do Dice So Nice.',
};
const t = chave => (game.i18n?.has?.(chave) ? game.i18n.localize(chave) : TEXTOS[chave] ?? chave);
// nome curto, que cabe embaixo do dado na lista do Dice So Nice: "Gelatina Azul", "Gelatina Azul Animada"
const nomeDaCor = (cor, animado) => [t('CUBOGEL.Gelatina'), t(`CUBOGEL.Cor.${cor}`), animado ? t('CUBOGEL.Animada') : ''].join(' ').trim();

const VERSOES = [
  { animado: false, pasta: 'models' },
  { animado: true, pasta: 'models/animado' },
];

Hooks.once('init', () => {
  const choices = { nenhum: t('CUBOGEL.Padrao.Nenhum') };
  for (const cor of Object.keys(CORES)) {
    choices[cor] = nomeDaCor(cor, false);
    choices[`${cor}-animado`] = nomeDaCor(cor, true);
  }
  game.settings.register(MOD, 'padrao', {
    name: t('CUBOGEL.Padrao.Nome'),
    hint: t('CUBOGEL.Padrao.Dica'),
    scope: 'world',
    config: true,
    type: String,
    choices,
    default: 'nenhum',
    requiresReload: true,
  });
});

Hooks.once('diceSoNiceReady', async (dice3d) => {
  let DiceSystem = null;
  try {
    // caminho relativo a este arquivo, para funcionar também com prefixo de rota no servidor
    ({ DiceSystem } = await import('../../dice-so-nice/api.js'));
  } catch (err) {
    console.warn(`${MOD} | API de sistemas do Dice So Nice indisponível; só o conjunto azul será registrado.`, err);
  }
  let padrao = game.settings.get(MOD, 'padrao');
  if (padrao === true) padrao = 'azul'; // valor antigo (caixa de seleção)
  const base = t('CUBOGEL.Sistema');

  for (const { animado, pasta } of VERSOES) for (const [cor, paleta] of Object.entries(CORES)) {
    const id = idDaCor(cor, animado);
    const nome = nomeDaCor(cor, animado);
    const modo = padrao === (animado ? `${cor}-animado` : cor) ? 'preferred' : 'default';
    let sistema;
    if (DiceSystem) {
      sistema = new DiceSystem(id, nome, modo, base);
      sistema.registerProcessMaterialCallback((tipo, material) => ajustarMaterial(material, paleta));
      sistema.registerBeforeShaderCompileCallback((shader, material) => ajustarShader(shader, material));
    } else if (cor === 'azul' && !animado) {
      sistema = { id, name: nome };
    } else continue;
    dice3d.addSystem(sistema, modo);
    for (const type of TIPOS) {
      dice3d.addDicePreset({ type, modelFile: `modules/${MOD}/${pasta}/${type}.glb`, system: id });
    }
  }
});
