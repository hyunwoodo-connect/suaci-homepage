import * as THREE from "three";

// 주말의 색: 섬의 장난감들은 닿기 전에는 흰 종이빛이다가, 발이 닿은 자리에서부터 제 색이 확 번진다.
// 번짐은 재질마다 따로 셈하지 않고 섬마다 값 하나를 같이 읽는다

/** 어디서(uHeart) 얼마나(uSpread, m) 번졌나 */
export interface Bloom {
  uHeart: { value: THREE.Vector3 };
  uSpread: { value: number };
}

/** 아직 번지지 않은 값 */
export function blankBloom(): Bloom {
  return { uHeart: { value: new THREE.Vector3() }, uSpread: { value: 0 } };
}

const VERTEX_HEAD = `varying vec3 vSpot;
`;
const VERTEX_BODY = `#include <project_vertex>
  vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const FRAGMENT_HEAD = `varying vec3 vSpot; uniform vec3 uHeart; uniform float uSpread;
#ifdef HAS_BLANK
  uniform sampler2D uBlank;
#endif
`;
// 번지는 앞머리는 잠깐 더 밝다
const FRAGMENT_BODY = `#include <color_fragment>
  { float away = distance(vSpot, uHeart);
    float wet = 1.0 - smoothstep(uSpread - 0.35, uSpread, away);
    #ifdef HAS_BLANK
      vec3 dry = texture2D(uBlank, vMapUv).rgb;
    #else
      float grey = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      vec3 dry = mix(vec3(0.62, 0.68, 0.75), vec3(0.93, 0.95, 0.98), smoothstep(0.0, 0.5, grey));
    #endif
    diffuseColor.rgb = mix(dry, diffuseColor.rgb, wet); }`;

/** 재질에 번짐을 입힌다(blank: 번지기 전에 보일 그림. 없으면 흰 종이빛) */
export function paintBloom(material: THREE.Material, bloom: Bloom, blank?: THREE.Texture) {
  if (blank) material.defines = { ...material.defines, HAS_BLANK: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, bloom);
    if (blank) shader.uniforms.uBlank = { value: blank };
    shader.vertexShader =
      VERTEX_HEAD + shader.vertexShader.replace("#include <project_vertex>", VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD + shader.fragmentShader.replace("#include <color_fragment>", FRAGMENT_BODY);
  };
  const key = blank ? "bloom-blank" : "bloom";
  material.customProgramCacheKey = () => key;
}
