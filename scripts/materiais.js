// Ajustes de material que o glTF não consegue guardar, e a troca de cor.
// O Dice So Nice chama isto (via DiceSystem.registerProcessMaterialCallback) para
// cada material dos nossos modelos; a prévia do build usa as mesmas funções.
//
// Por quê: na transmissão do three.js tudo o que é opaco e fica "atrás" do vidro é
// visto através dele. Isso tingia o recheio de azul e fazia os números das faces de
// trás aparecerem espelhados. Então só o que deve ser visto através da gelatina fica
// opaco; o resto é desenhado depois da casca, que não grava profundidade.

// THREE.AdditiveBlending (o Dice So Nice embute o three.js e não o exporta)
const ADDITIVE_BLENDING = 2;

const RECHEIO = new Set(['osso', 'sombra', 'aco', 'madeira', 'bronze', 'ouro', 'rubi', 'purpurina']);

export function ajustarMaterial(material, paleta = null) {
  if (!material) return material;
  switch (material.name) {
    case 'gelatina':
      material.depthWrite = false;
      if (paleta) {
        material.color.set(paleta.casca);
        material.attenuationColor.set(paleta.atenuacao);
      }
      break;
    case 'numeros':
      // fora da passada de transmissão: os números de trás não aparecem espelhados
      material.transparent = true;
      if (paleta) {
        // o atlas tem número branco e contorno preto; o shader troca o preto pela cor do contorno
        material.userData.contorno = new material.color.constructor(paleta.contorno);
      }
      break;
    case 'brilho':
      material.transparent = true;
      material.blending = ADDITIVE_BLENDING;
      material.depthWrite = false;
      if (paleta) {
        material.color.set(paleta.brilho);
        material.emissive.set(paleta.brilhoEmissivo);
      }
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

// Pinta o contorno dos números (chamado antes de compilar o shader do material).
export function ajustarShader(shader, material) {
  const contorno = material?.userData?.contorno;
  if (material?.name !== 'numeros' || !contorno) return;
  shader.uniforms.cuboGelContorno = { value: contorno };
  shader.fragmentShader = 'uniform vec3 cuboGelContorno;\n' + shader.fragmentShader.replace(
    '#include <map_fragment>',
    `#ifdef USE_MAP
      vec4 cuboGelTexel = texture2D( map, vMapUv );
      diffuseColor.rgb = mix( cuboGelContorno, diffuseColor.rgb, cuboGelTexel.r );
      diffuseColor.a *= cuboGelTexel.a;
    #endif`
  );
}
