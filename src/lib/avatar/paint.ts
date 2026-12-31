import type * as THREE from "three";

import { dropUnusedMaps, KEY_HOLD_GLSL } from "@/lib/asset-kit/material";

import type { OutfitUniforms } from "./outfit-shader";
import {
  BODY_FRAGMENT_HEAD,
  BODY_RAW,
  BODY_VERTEX,
  BODY_VERTEX_HEAD,
  BROW_GLSL,
  FX_CLOCK,
  OUTFIT_GLSL,
  SHIMMER_GLSL,
  SHORTS_GLSL,
} from "./outfit-shader";

// 아바타의 칠: 몸과 부품 모델의 재질을 어느 놀이에서든 같은 톤으로 칠한다 — 채도를 올린 매끈한 팝 톤이고, 라임은 조명에도 제 색 그대로다.
// 몸만 하나 더: 몸과 옷이 한 덩어리인 모델이라 옷 자리를 색으로 가려 무늬·색을 덮는다(outfit-shader).
// 놀이가 세상에 거는 효과(지역 색·물들기 같은 것)는 아바타에 닿지 않는다 — 아바타는 제 색을 지킨다

/** 광택(거칠기): 바람 넣은 풍선처럼 매끈하게 */
const ROUGHNESS = 0.32;
/** 채도 배수. 재질마다 같은 값을 같이 쓴다 */
const SATURATION = { value: 1.35 };

/** 몸 조각 셰이더 머리, map_fragment 자리에 넣는 것: 텍스처 색의 채도를 올린다 */
const TONE_HEAD = `uniform float uSat;
`;
const TONE_GLSL = `
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, uSat);`;

/**
 * 아바타 모델의 재질을 칠한다(제자리에서 고친다). outfit 을 주면 몸이다 — 그 옷 값으로 옷 자리를 덮는다.
 * 부품(머리·안경·가방…)은 outfit 없이 톤만 입는다. isPearly 면 무지갯빛이 흐른다(전설 날개)
 */
export function paintAvatar(
  mat: THREE.MeshStandardMaterial,
  outfit: OutfitUniforms | null,
  isPearly = false,
) {
  mat.metalness = 0;
  dropUnusedMaps(mat);
  mat.roughness = ROUGHNESS;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSat = SATURATION;
    let head = TONE_HEAD,
      paint = `#include <map_fragment>${TONE_GLSL}`;
    if (outfit) {
      Object.assign(sh.uniforms, outfit);
      sh.vertexShader =
        BODY_VERTEX_HEAD + sh.vertexShader.replace("#include <begin_vertex>", BODY_VERTEX);
      head = TONE_HEAD + BODY_FRAGMENT_HEAD;
      // 몸은 톤을 칠하기 전의 텍스처 색(rawC)으로 옷 자리를 가린다
      paint = BODY_RAW + TONE_GLSL + OUTFIT_GLSL;
    }
    if (isPearly) {
      sh.uniforms.uFxT = FX_CLOCK;
      sh.vertexShader =
        BODY_VERTEX_HEAD + sh.vertexShader.replace("#include <begin_vertex>", BODY_VERTEX);
      head = `${TONE_HEAD}varying vec3 vOp;\n${SHIMMER_GLSL}\n`;
      paint = `#include <map_fragment>${TONE_GLSL}\n diffuseColor.rgb = shimmer(diffuseColor.rgb, vOp * 1.3);`;
    }
    sh.fragmentShader =
      head +
      sh.fragmentShader
        .replace("#include <map_fragment>", paint)
        .replace("#include <opaque_fragment>", `${KEY_HOLD_GLSL}\n#include <opaque_fragment>`);
  };
  const kind = outfit ? "avatar-body2" : isPearly ? "avatar-pearl1" : "avatar-part1";
  mat.customProgramCacheKey = () => kind;
  mat.needsUpdate = true;
}

/**
 * 겉몸(rig-suit)의 재질을 칠한다. isBody 면 몸 b 다 — 받은 몸처럼 무늬·색을 옷 자리에 덮는다.
 * 아니면 전신 의상이다 — 제 그림 그대로 두고, 몸 b 가 입었으면 얼굴에 눈썹만 그린다
 */
export function paintSkin(
  mat: THREE.MeshStandardMaterial,
  outfit: OutfitUniforms,
  isBody: boolean,
) {
  mat.metalness = 0;
  dropUnusedMaps(mat);
  mat.roughness = ROUGHNESS;
  const paint = isBody ? BODY_RAW + TONE_GLSL + SHORTS_GLSL : BODY_RAW + TONE_GLSL + BROW_GLSL;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSat = SATURATION;
    Object.assign(sh.uniforms, outfit);
    sh.vertexShader =
      BODY_VERTEX_HEAD + sh.vertexShader.replace("#include <begin_vertex>", BODY_VERTEX);
    const body = sh.fragmentShader
      .replace("#include <map_fragment>", paint)
      .replace("#include <opaque_fragment>", `${KEY_HOLD_GLSL}\n#include <opaque_fragment>`);
    sh.fragmentShader = `${TONE_HEAD}${BODY_FRAGMENT_HEAD}uniform float uBrow;\n${body}`;
  };
  const kind = isBody ? "avatar-bodyb1" : "avatar-suit1";
  mat.customProgramCacheKey = () => kind;
  mat.needsUpdate = true;
}
