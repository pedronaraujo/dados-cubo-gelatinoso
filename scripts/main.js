import { ajustarMaterial } from './materiais.js';

const MOD = 'dados-cubo-gelatinoso';
const TIPOS = ['d4', 'd6', 'd8', 'd10', 'd100', 'd12', 'd20'];

Hooks.once('init', () => {
  game.settings.register(MOD, 'padrao', {
    name: 'CUBOGEL.Padrao.Nome',
    hint: 'CUBOGEL.Padrao.Dica',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true,
  });
});

Hooks.once('diceSoNiceReady', async (dice3d) => {
  const nome = game.i18n.localize('CUBOGEL.Sistema');
  const modo = game.settings.get(MOD, 'padrao') ? 'preferred' : 'default';
  let sistema = { id: MOD, name: nome };
  try {
    // caminho relativo a este arquivo, para funcionar também com prefixo de rota no servidor
    const { DiceSystem } = await import('../../dice-so-nice/api.js');
    sistema = new DiceSystem(MOD, nome, modo, 'Land of Eem');
    sistema.registerProcessMaterialCallback((tipo, material) => ajustarMaterial(material));
  } catch (err) {
    console.warn(`${MOD} | API de sistemas do Dice So Nice indisponível; os objetos internos vão sair mais azulados.`, err);
  }
  dice3d.addSystem(sistema, modo);
  for (const type of TIPOS) {
    dice3d.addDicePreset({ type, modelFile: `modules/${MOD}/models/${type}.glb`, system: MOD });
  }
});
