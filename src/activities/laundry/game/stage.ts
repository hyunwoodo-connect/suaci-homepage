import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { HALL, RUG } from "./rules";

// 무대: 빨래방에서 옷장까지 이어진 복도. 아바타가 카메라 쪽으로 걸어오고 카메라는 뒷걸음으로 따라간다 —
// 발 앞에 놓인 것(장난감·고양이·러그)이 화면 아래쪽에 먼저 보인다

/** 복도의 반폭과 천장 높이(m) */
export const HALF = 1.3;
const TALL = 3.2;
/** 카메라: 아바타보다 이만큼 앞에서, 이 높이로 */
const AHEAD = 4.9,
  EYE = 2.3,
  LOOK = { y: 0.78, wide: 1.2, ahead: 1.1 } as const;
/** 옷장 앞의 카메라: 옆에서, 아바타와 열린 선반이 한 화면에 든다(x·눈높이·보는 높이) */
const SIDE = { x: 0.47, eye: 1.45, look: 0.88, ahead: 4.9 } as const;
/** 다 넣고 돌아서서 기지개를 켤 때의 카메라: 아바타를 가운데에 두고, 발까지 든다(눈높이·보는 높이·거리).
 * 눕힌 화면은 위아래가 좁다 — 돌아서서 기지개를 켤 때 머리가 위쪽 시계 알약 아래에 온전히 보이게 더 높은 데를 보고 조금 물러난다 */
const REST = { eye: 1.3, look: 0.5, wideLook: 0.98, ahead: 5.3, wideAhead: 5.2 } as const;
/** 마지막 탑에서 문이 닫혀 가는 동안의 카메라: 옷장에서 back(m) 물러난 데까지 뒷걸음쳐, 걸어오는 아바타와 닫히는 문짝을 한 화면에 잡는다
 * (세운 화면은 좌우가 좁아서 평소 자리에서는 옷장이 카메라 뒤에 있다) */
const WATCH = { x: 0.4, eye: 1.9, look: 0.9, back: 3.8, wideLook: 1.3, wideBack: 4.5 } as const;
/** 누워 쉴 때의 카메라: 천장 바로 아래에서 거의 곧게 내려다본다 — 누운 얼굴이 바로 보이고 벌린 두 팔이 다 든다
 * (눈높이·누운 몸의 가운데보다 발 쪽으로 온 거리·보는 높이·보는 곳이 몸 가운데에서 머리 쪽으로 간 거리(m) — 세운 화면은 위에 끝 한 줄이, 눕힌 화면은 시계 알약이 있어 몸을 아래로 내린다, 넓혀 잡는 화각(도): 세운 화면·눕힌 화면,
 * 눕힌 화면에서 넘어가는 도중에 잠깐 더 높은 데를 보는 정도(m) — 넘어가는 머리가 시계 알약 뒤로 가지 않는다) */
const DOWN = {
  eye: 3,
  ahead: 1.1,
  look: 0.15,
  up: 0.6,
  wideUp: 0.3,
  fov: 52,
  wideFov: 50,
  wideHump: 0.45,
} as const;
/** 불이 나갔을 때의 벽 색과 남는 빛(하늘빛·햇빛의 몫) */
const NIGHT = { wall: "#2b2740", sky: 0.2, sun: 0.1 } as const,
  DAY = { wall: "#fff3e2", sky: 1.25, sun: 1.5 } as const;

/** 카메라가 따라가는 법: 다 넣은 아바타(x 가 heroX)를 가운데로 잡은 정도 rest, 닫히는 문이 보이게 물러난 정도 watch,
 * 누운 아바타(가운데가 z 에서 lieBack 뒤)를 내려다보는 정도 flat(모두 0..1) */
export interface View {
  rest: number;
  flat: number;
  lieBack: number;
  heroX: number;
  watch: number;
}

/** 장면과 카메라 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  /** 화면 모양에 맞춘 평소 화각(도) */
  private fov = 40;
  /** 러그를 얻었을 때 번쩍이는 고리 */
  readonly rugGlow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sun = new THREE.DirectionalLight("#fff4e0", DAY.sun);
  private readonly sky = new THREE.HemisphereLight("#ffffff", "#f2b98f", DAY.sky);
  private readonly day = new THREE.Color(DAY.wall);
  private readonly night = new THREE.Color(NIGHT.wall);
  private readonly wall = new THREE.Color(DAY.wall);
  private readonly material = toyMaterial();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    const ratio = Math.min(2, window.devicePixelRatio);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.scene.background = this.wall;
    const { sun, sky } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const box = sun.shadow.camera;
    box.left = -3;
    box.right = 3;
    box.top = 4;
    box.bottom = -4;
    box.far = 20;
    const hall = this.hall();
    this.scene.add(sky, sun, sun.target, hall);
    const ring = new THREE.RingGeometry(0.62, 0.82, 40),
      glow = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0 });
    this.rugGlow = new THREE.Mesh(ring, glow);
    this.rugGlow.rotation.x = -Math.PI / 2;
    this.rugGlow.position.set(0, 0.03, RUG);
    this.scene.add(this.rugGlow);
    this.resize();
  }

  resize() {
    const width = this.canvas.clientWidth,
      height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // 눕힌 화면은 가까이서, 세운 화면은 넓게
    this.fov = width > height ? 30 : 40;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }

  /** 복도의 밝기(0 어둠..1 환함) */
  dim(level: number) {
    const mix = THREE.MathUtils.lerp;
    this.sky.intensity = mix(NIGHT.sky, DAY.sky, level);
    this.sun.intensity = mix(NIGHT.sun, DAY.sun, level);
    this.wall.lerpColors(this.night, this.day, level);
  }

  /** 아바타(z)를 따라간다. jolt: 휘청일 때 화면이 흔들리는 정도(m), pan: 옷장 쪽으로 옮겨 간 정도(0..1),
   * view: 다 넣은 뒤와 마지막 탑에서 카메라가 옮겨 가는 정도(View) */
  follow(z: number, jolt: number, pan: number, view: View) {
    const { camera, sun } = this,
      { rest, heroX, watch, lieBack } = view,
      // 넘어가는 동안 카메라가 몸보다 먼저 올라간다 — 넘어가는 머리가 화면 위(시계 알약)로 나가지 않는다
      // 움직임 줄이기: 위로 날아오르지 않고, 다 누운 뒤에 한 번에 내려다보는 자리로 바꾼다(컷)
      risen = Math.sqrt(view.flat),
      cut = view.flat >= 0.999 ? 1 : 0,
      flat = REDUCED_MOTION ? cut : risen;
    const mix = THREE.MathUtils.lerp,
      isWide = camera.aspect > 1,
      restAhead = isWide ? REST.wideAhead : REST.ahead,
      sideX = mix(SIDE.x, heroX, rest),
      sideEye = mix(SIDE.eye, REST.eye, rest),
      restLook = isWide ? REST.wideLook : REST.look,
      sideLook = mix(SIDE.look, restLook, rest),
      sideAhead = mix(SIDE.ahead, restAhead, rest),
      walkZ = z + AHEAD,
      watchBack = isWide ? WATCH.wideBack : WATCH.back,
      watchLook = isWide ? WATCH.wideLook : WATCH.look,
      doorZ = HALL + watchBack,
      farZ = Math.max(walkZ, doorZ),
      walkX = mix(jolt, WATCH.x, watch),
      walkEye = mix(EYE, WATCH.eye, watch),
      backZ = mix(walkZ, farZ, watch),
      sideZ = z + sideAhead,
      eyeX = mix(walkX, sideX, pan),
      lieZ = z - lieBack,
      downZ = lieZ + DOWN.ahead,
      downUp = isWide ? DOWN.wideUp : DOWN.up,
      downLookZ = lieZ - downUp,
      downFov = isWide ? DOWN.wideFov : DOWN.fov,
      panEye = mix(walkEye, sideEye, pan),
      panZ = mix(backZ, sideZ, pan),
      eyeY = mix(panEye, DOWN.eye, flat),
      eyeZ = mix(panZ, downZ, flat),
      aheadX = mix(0, WATCH.x, watch),
      lookX = mix(aheadX, sideX, pan),
      plainLook = isWide ? LOOK.wide : LOOK.y,
      walkLook = mix(plainLook, watchLook, watch),
      panLook = mix(walkLook, sideLook, pan),
      hump = isWide ? DOWN.wideHump * 4 * flat * (1 - flat) : 0,
      lookY = mix(panLook, DOWN.look, flat) + hump,
      lookAhead = mix(LOOK.ahead, 0, pan),
      panLookZ = z + lookAhead,
      lookZ = mix(panLookZ, downLookZ, flat),
      sunZ = z + 3.5;
    camera.position.set(eyeX, eyeY, eyeZ);
    camera.lookAt(lookX, lookY, lookZ);
    const fov = mix(this.fov, downFov, flat);
    if (fov !== camera.fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    sun.position.set(-1.6, 5, sunZ);
    sun.target.position.set(0, 0, z);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
    this.rugGlow.material.dispose();
    this.renderer.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 복도: 마루·양쪽 벽·걸레받이·문과 액자·러그·빨래방의 건조대(옷장은 closet.ts)
  private hall(): THREE.Object3D {
    const solid = new Solid();
    const from = -3.5,
      upto = HALL + 8,
      long = upto - from,
      mid = (from + upto) / 2;
    const wide = HALF * 2,
      slab = wide + 0.4,
      wallY = TALL / 2,
      ceilY = TALL + 0.1;
    solid.box([slab, 0.2, long], "#f4c99a", { at: [0, -0.1, mid] }, 0.01);
    // 천장: 옷장 앞에서 옆으로 볼 때 방 밖이 보이지 않는다
    solid.box([slab, 0.2, long], "#fff7ec", { at: [0, ceilY, mid] }, 0.01);
    for (let z = from; z < upto; z += 1.1)
      solid.box([wide, 0.012, 0.03], "#e2ab76", { at: [0, 0.004, z] }, 0.004);
    for (const side of [-1, 1]) {
      const x = side * (HALF + 0.1);
      solid.box([0.2, TALL, long], "#fff3e2", { at: [x, wallY, mid] }, 0.01);
      solid.box([0.24, 0.16, long], "#ffd8b0", { at: [x, 0.08, mid] }, 0.02);
    }
    // 왼쪽 벽: 문과 액자가 번갈아 지나간다
    const wall = -HALF + 0.02,
      knobX = wall + 0.06,
      paperX = wall + 0.01;
    for (let z = 1.2, n = 0; z < HALL + 4; z += 2.6, n += 1) {
      if (n % 2 === 0) {
        solid.box([0.06, 1.9, 0.9], "#bfe3d0", { at: [wall, 0.95, z] }, 0.03);
        const knobZ = z + 0.32;
        solid.ball(0.045, "#ffd23f", { at: [knobX, 0.95, knobZ] });
      } else {
        solid.box([0.05, 0.5, 0.6], "#ff9e7a", { at: [wall, 1.45, z] }, 0.03);
        solid.box([0.06, 0.36, 0.46], "#fff7ec", { at: [paperX, 1.45, z] }, 0.02);
      }
    }
    // 러그: 여기까지 가눈 채 오면 다음에는 여기서 든다
    solid.tube(0.62, 0.62, 0.02, "#ff8fa3", { at: [0, 0.01, RUG] });
    solid.tube(0.44, 0.44, 0.024, "#ffd6de", { at: [0, 0.012, RUG] });
    // 빨래방: 건조대와 바구니
    solid.box([1.5, 0.04, 0.05], "#c9d6e8", { at: [0, 1.05, -1.5] }, 0.02);
    solid.box([1.5, 0.04, 0.05], "#c9d6e8", { at: [0, 1.05, -1.9] }, 0.02);
    for (const x of [-0.75, 0.75]) {
      solid.box([0.05, 1.05, 0.05], "#c9d6e8", { at: [x, 0.53, -1.5] }, 0.02);
      solid.box([0.05, 1.05, 0.05], "#c9d6e8", { at: [x, 0.53, -1.9] }, 0.02);
    }
    for (const [x, color] of [
      [-0.45, "#bfe3ff"],
      [0, "#ffd6e0"],
      [0.42, "#fff2a8"],
    ] as const)
      solid.box([0.36, 0.5, 0.03], color, { at: [x, 0.8, -1.5] }, 0.012);
    solid.tube(0.34, 0.27, 0.36, "#ffb347", { at: [-0.85, 0.18, -0.55] });
    solid.box([0.5, TALL, 0.2], "#fff3e2", { at: [0, wallY, -3.1], size: [5.6, 1, 1] }, 0.01);
    const hall = solid.mesh(this.material);
    // 벽이 그림자를 드리우면 복도의 절반이 어두워진다
    hall.castShadow = false;
    return hall;
  }
}
