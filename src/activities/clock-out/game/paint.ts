import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";
import { LIME } from "@/lib/game-kit/theme";

// 사무실의 칠: 모든 것에서 색을 빼고, 층을 지나면 엘리베이터에서부터 라임이 번져 온 층이 물든다(바닥은 걸어온 길이 먼저 물든다).
// 번짐은 재질마다 따로 셈하지 않고 값 하나(SpreadUniforms)를 모두 같이 읽는다

/** 라임이 번지는 값: 어디서(uHeart) 얼마나(uSpread, m) 번졌나, 걸어온 길이 어디까지인가(uTrail, m) */
export interface SpreadUniforms {
  uHeart: { value: THREE.Vector3 };
  uSpread: { value: number };
  uTrail: { value: number };
  uLime: { value: THREE.Color };
}

/** 아무 데도 번지지 않은 값 */
export function blankSpread(): SpreadUniforms {
  return {
    uHeart: { value: new THREE.Vector3() },
    uSpread: { value: 0 },
    uTrail: { value: 0 },
    uLime: { value: new THREE.Color(LIME) },
  };
}

/** 걸어온 길의 반 너비(m) */
const TRAIL_HALF = 0.42;
/** 광택(거칠기): 매끈한 장난감 */
const TOY_ROUGHNESS = 0.38;
/** 방의 반사가 더하는 밝기 — 그대로 두면 흰 벽과 바닥이 날아간다 */
const REFLECTION = 0.45;

const VERTEX_HEAD = `varying vec3 vSpot;
`;
const VERTEX_BODY = `#include <project_vertex>
  vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const FRAGMENT_HEAD = `varying vec3 vSpot; uniform vec3 uHeart; uniform float uSpread; uniform float uTrail; uniform vec3 uLime;
`;
// 물든 자리는 제 밝기를 남긴다 — 온 층이 한 색이 되어도 모양이 읽힌다
const FRAGMENT_BODY = `#include <map_fragment>
  float wet = 0.0;
  { float grey = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    wet = 1.0 - smoothstep(uSpread - 0.7, uSpread, distance(vSpot, uHeart));
    #ifdef HAS_TRAIL
      float along = -vSpot.z;
      float side = 1.0 - smoothstep(${TRAIL_HALF.toFixed(2)} - 0.02, ${TRAIL_HALF.toFixed(2)}, abs(vSpot.x));
      wet = max(wet, side * step(-0.6, along) * step(along, uTrail));
    #endif
    diffuseColor.rgb = mix(vec3(grey), uLime * mix(0.42, 1.0, smoothstep(0.0, 0.6, grey)), wet); }`;

// 물든 자리는 조명을 더 받지 않는다 — 더해지면 초록 채널이 먼저 차서 라임이 누렇게 뜬다. 그늘만 조금 남긴다
const FRAGMENT_HOLD = `{ const vec3 LUMA = vec3(0.299, 0.587, 0.114);
    float lit = dot(outgoingLight, LUMA), own = dot(diffuseColor.rgb, LUMA);
    float shade = clamp(lit / max(0.05, own), 0.72, 1.0);
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * shade, wet); }
  #include <opaque_fragment>`;

/** 사무실 재질 하나를 만든다(hasTrail: 걸어온 길이 물드는 바닥) */
export function officeMaterial(
  spread: SpreadUniforms,
  options: { color?: string; map?: THREE.Texture; roughness?: number; hasTrail?: boolean },
): THREE.MeshStandardMaterial {
  const { hasTrail = false, roughness = 0.7, ...rest } = options;
  const material = new THREE.MeshStandardMaterial({ ...rest, roughness, metalness: 0 });
  tint(material, spread, hasTrail);
  return material;
}

/** 받은 소품 모델의 재질을 칠한다(제자리에서 고친다) */
export function paintProp(root: THREE.Object3D, spread: SpreadUniforms) {
  root.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const material = c.material as THREE.MeshStandardMaterial;
    dropUnusedMaps(material);
    material.metalness = 0;
    material.roughness = TOY_ROUGHNESS;
    tint(material, spread, false);
    c.castShadow = true;
    c.receiveShadow = true;
  });
}

/* ─── 내부 ─────────────────────────── */

function tint(material: THREE.MeshStandardMaterial, spread: SpreadUniforms, hasTrail: boolean) {
  if (hasTrail) material.defines = { ...material.defines, HAS_TRAIL: "" };
  material.envMapIntensity = REFLECTION;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, spread);
    shader.vertexShader =
      VERTEX_HEAD + shader.vertexShader.replace("#include <project_vertex>", VERTEX_BODY);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace("#include <map_fragment>", FRAGMENT_BODY)
        .replace("#include <opaque_fragment>", FRAGMENT_HOLD);
  };
  material.customProgramCacheKey = () => (hasTrail ? "office-floor" : "office");
}
