import { ajustarMaterial, ajustarShader } from './materiais.js';
import { CORES } from './cores.js';

const MOD = 'dados-cubo-gelatinoso';
const TIPOS = ['d4', 'd6', 'd8', 'd10', 'd100', 'd12', 'd20'];
// o azul mantém o id original do módulo, para não perder a escolha de quem já usa
const idDaCor = (cor, animado = false) => (cor === 'azul' && !animado ? MOD : `${MOD}-${cor}${animado ? '-animado' : ''}`);
// duas versões de cada cor: a parada (models/) e a com interior líquido animado (models/animado/)
const VERSOES = [
  { animado: false, pasta: 'models' },
  { animado: true, pasta: 'models/animado' },
];

Hooks.once('init', () => {
  const choices = { nenhum: game.i18n.localize('CUBOGEL.Padrao.Nenhum') };
  for (const cor of Object.keys(CORES)) {
    const nome = game.i18n.localize(`CUBOGEL.Cor.${cor}`);
    choices[cor] = nome;
    choices[`${cor}-animado`] = `${nome} (${game.i18n.localize('CUBOGEL.Animado')})`;
  }
  game.settings.register(MOD, 'padrao', {
    name: 'CUBOGEL.Padrao.Nome',
    hint: 'CUBOGEL.Padrao.Dica',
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
  const base = game.i18n.localize('CUBOGEL.Sistema');

  for (const { animado, pasta } of VERSOES) for (const [cor, paleta] of Object.entries(CORES)) {
    const id = idDaCor(cor, animado);
    const titulo = animado ? `${base} ${game.i18n.localize('CUBOGEL.Animado')}` : base;
    const nome = `${titulo} (${game.i18n.localize(`CUBOGEL.Cor.${cor}`)})`;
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
