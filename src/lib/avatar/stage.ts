import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// 아바타를 그리는 틀 — 내 섬(room)과 나란히 선 사람들(lineup)이 같은 빛 아래 선다

/** 하늘빛·땅빛과 그 세기, 해의 세기 — 놀이(틈)의 꾸미기 씬과 같은 밝기 */
const SKY_LIGHT = 0xffffff,
  GROUND_LIGHT = 0xd2d5d4,
  SKY_POWER = 2.0,
  SUN_POWER = 1.3;
/** 발밑 그림자: 반지름(m)·짙기 */
const SHADOW_RADIUS = 0.72,
  SHADOW_INK = 0.2;

/** 발밑 그림자: 가운데가 짙고 가장자리로 사라지는 둥근 그림자(바닥에 눕힌 원판) */
export function createShadow(): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> {
  const size = 128,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    const fade = pen.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, `rgba(20,20,20,${SHADOW_INK})`);
    fade.addColorStop(0.55, `rgba(20,20,20,${SHADOW_INK * 0.45})`);
    fade.addColorStop(1, "rgba(20,20,20,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, size, size);
  }
  const map = new THREE.CanvasTexture(pad),
    geometry = new THREE.CircleGeometry(SHADOW_RADIUS, 40),
    material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

/** 그리는 틀: 렌더러·장면·카메라·빛·반사. isClear 면 바탕이 비쳐 뒤의 화면이 보인다 */
export function createStage(canvas: HTMLCanvasElement, isClear = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: isClear });
  // 고해상도 화면도 배율 2 까지만 그린다(배율을 올리면 그릴 픽셀 수가 제곱으로 는다)
  const deviceRatio = window.devicePixelRatio || 1;
  const pixelRatio = Math.min(deviceRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const sky = new THREE.HemisphereLight(SKY_LIGHT, GROUND_LIGHT, SKY_POWER);
  // 해는 얼굴 앞 위쪽에서 — 어느 쪽으로 돌려 봐도 얼굴과 옷의 앞이 밝다
  const sun = new THREE.DirectionalLight(SKY_LIGHT, SUN_POWER);
  sun.position.set(3, 7, 6);
  scene.add(sky, sun);
  // 몸과 부품이 바람 넣은 풍선처럼 매끈하게 빛나게 하는 반사
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  scene.environment = envTex;
  return {
    renderer,
    scene,
    camera,
    resize() {
      const width = canvas.clientWidth || innerWidth,
        height = canvas.clientHeight || innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    dispose() {
      envTex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
