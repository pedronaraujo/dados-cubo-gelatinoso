// Ajustes de material que o glTF não consegue guardar.
// O Dice So Nice chama isto (via DiceSystem.registerProcessMaterialCallback) para
// cada material dos nossos modelos; a prévia do build usa a mesma função.
//
// Por quê: na transmissão do three.js tudo que fica "atrás" do vidro recebe a cor
// do vidro, então a caveira branca sairia tão azul quanto a gelatina. Em vez disso,
// a casca não grava profundidade e os objetos de dentro são desenhados depois dela,
// quase opacos: ficam com a cor deles e só um véu azul por cima.
const RECHEIO = new Set(['osso', 'sombra', 'aco', 'madeira', 'bronze', 'ouro', 'rubi']);

export function ajustarMaterial(material) {
  if (!material) return material;
  if (material.name === 'gelatina') {
    material.depthWrite = false;
  } else if (material.name === 'nevoa') {
    material.transparent = true;
    material.opacity = 0.5;
    material.depthWrite = false;
  } else if (RECHEIO.has(material.name)) {
    material.transparent = true;
    material.opacity = 0.82;
  }
  material.needsUpdate = true;
  return material;
}
