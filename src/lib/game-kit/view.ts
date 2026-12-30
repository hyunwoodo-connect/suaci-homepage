import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { lowerRatio, Pace } from "./pace";

/** 화면 배율의 위 끝 — 배율을 올리면 그릴 픽셀 수가 제곱으로 는다 */
const TOP_RATIO = 2;

/**
 * 게임의 캔버스에 그리는 것(부드러운 그림자). 폰이 따라오지 못하면 스스로 화면 배율을 낮춘다 —
 * 조금 흐려지는 것이 끊기는 것보다 낫다. 한 번 낮춘 배율은 그 판 동안 올리지 않는다(오르내리면 더 눈에 띈다)
 */
export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }),
    ratio = Math.min(window.devicePixelRatio || 1, TOP_RATIO),
    pace = new Pace(),
    draw = renderer.render.bind(renderer);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.render = (scene, camera) => {
    const now = performance.now();
    if (renderer.getRenderTarget() === null && pace.isSlow(now)) {
      const current = renderer.getPixelRatio(),
        next = lowerRatio(current);
      if (next < current) renderer.setPixelRatio(next);
    }
    draw(scene, camera);
  };
  // 개발 빌드에서만: 한 장에 몇 번·얼마나 그리는지 재는 도구가 읽는다
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __drawn: renderer.info });
  return renderer;
}

/** 방 안의 빛이 비치는 반사(장난감 같은 광택) — scene.environment 에 건다. 다 쓰면 dispose */
export function roomReflection(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    { texture } = pmrem.fromScene(room, 0.04);
  pmrem.dispose();
  return texture;
}
