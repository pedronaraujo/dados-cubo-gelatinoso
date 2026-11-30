// Ajustes de material que o glTF não consegue guardar.
// O Dice So Nice chama isto (via DiceSystem.registerProcessMaterialCallback) para
// cada material dos nossos modelos; a prévia do build usa a mesma função.
//
// Por quê: na transmissão do three.js tudo o que é opaco e fica "atrás" do vidro é
// visto através dele. Isso tingia o recheio de azul e fazia os números das faces de
// trás aparecerem espelhados. Então só o que deve ser visto através da gelatina fica
// opaco; o resto é desenhado depois da casca, que não grava profundidade.
// THREE.AdditiveBlending (o Dice So Nice embute o three.js e não o exporta)
const ADDITIVE_BLENDING = 2;

const RECHEIO = new Set(['osso', 'sombra', 'aco', 'madeira', 'bronze', 'ouro', 'rubi', 'purpurina']);

export function ajustarMaterial(material) {
  if (!material) return material;
  switch (material.name) {
    case 'gelatina':
      material.depthWrite = false;
      break;
    case 'numeros':
      // fora da passada de transmissão: os números de trás não aparecem espelhados
      material.transparent = true;
      break;
    case 'brilho':
      material.transparent = true;
      material.blending = ADDITIVE_BLENDING;
      material.depthWrite = false;
      break;
    default:
      if (RECHEIO.has(material.name)) {
        material.transparent = true;
        material.opacity = 0.88;
      }
  }
  material.needsUpdate = true;
  return material;
}
