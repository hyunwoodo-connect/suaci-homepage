import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { LIE, LIE_BACK, LIE_X } from "./hero";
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
/** 다 넣고 돌아서서 기지개를 켜고 뒤로 넘어갈 때의 카메라: 옷장 쪽 벽에 붙어 비스듬히 옆에서 본다 — 넘어가는 몸이 화면에서 옆으로 눕는다
 * (카메라의 x·눈높이·발끝보다 앞으로 온 거리(m), 보는 높이, 보는 곳이 발끝에서 머리 쪽으로 간 거리: 서 있을 때 stand → 누웠을 때 laid(m).
 * 눕힌 화면은 위아래가 좁다 — 머리가 위쪽 시계 알약 아래에 온전히 보이게 더 높은 데를 본다. 화각(도): 세운 화면은 좌우가 좁아 넓게 잡는다) */
const REST = {
  x: 1.1,
  eye: 1.35,
  ahead: 3,
  look: 0.7,
  wideLook: 0.85,
  stand: 0.15,
  laid: 0.75,
  fov: 50,
  wideFov: 36,
} as const;
/** 마지막 탑에서 문이 닫혀 가는 동안의 카메라: 옷장에서 back(m) 물러난 데까지 뒷걸음쳐, 걸어오는 아바타와 닫히는 문짝을 한 화면에 잡는다
 * (세운 화면은 좌우가 좁아서 평소 자리에서는 옷장이 카메라 뒤에 있다) */
const WATCH = { x: 0.4, eye: 1.9, look: 0.9, back: 3.8, wideLook: 1.3, wideBack: 4.5 } as const;
/** 누워 쉴 때의 카메라: 얼굴 위에서 곧게 내려다본다 — 머리가 화면 위쪽, 다리는 아래쪽으로 멀어진다(치마 밑이 보이지 않는다)
 * (눈높이, 카메라·보는 곳이 발끝에서 머리 쪽으로 간 거리(m), 보는 높이, 화각(도).
 * 눕힌 화면(wide)은 몸을 비스듬히 눕혀 크게 잡는다: 머리가 오른쪽 위로 가게 돌린 각 roll(rad), 왼쪽의 끝 한 줄을 비켜 몸을 오른쪽에 두는 거리 aside,
 * 왼쪽 벽이 걸리지 않게 화면 위쪽으로 비켜 보는 거리 above(m)) */
const DOWN = {
  eye: 3,
  over: 1.45,
  at: 1.36,
  look: 0.2,
  fov: 58,
  wide: { eye: 2.3, over: 0.82, at: 0.8, fov: 36, roll: 1.27, aside: 0.27, above: 0.1 },
} as const;
/** 누울 자리의 돗자리와 베개: 돗자리의 폭·길이, 가운데와 베개가 발끝에서 머리 쪽으로 간 거리(m) */
const MAT = { wide: 0.9, long: 1.96, mid: 0.88, pillow: 1.2 } as const;
/** 불이 나갔을 때의 벽 색과 남는 빛(하늘빛·햇빛의 몫) */
const NIGHT = { wall: "#2b2740", sky: 0.2, sun: 0.1 } as const,
  DAY = { wall: "#fff3e2", sky: 1.25, sun: 1.5 } as const;

/** 카메라가 따라가는 법: 다 넣은 아바타(발끝의 x 가 heroX)를 비스듬히 옆에서 잡은 정도 rest, 닫히는 문이 보이게 물러난 정도 watch,
 * 아바타가 뒤로 넘어간 정도 down, 누운 아바타를 위에서 내려다보는 정도 flat(모두 0..1) */
export interface View {
  rest: number;
  flat: number;
  down: number;
  heroX: number;
  watch: number;
}

const UP = new THREE.Vector3(0, 1, 0);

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
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly lean = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();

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
    const { camera, sun, eye, look, lean } = this,
      { rest, heroX, watch, flat } = view;
    const mix = THREE.MathUtils.lerp,
      isWide = camera.aspect > 1,
      walkZ = z + AHEAD,
      watchBack = isWide ? WATCH.wideBack : WATCH.back,
      watchLook = isWide ? WATCH.wideLook : WATCH.look,
      doorZ = HALL + watchBack,
      farZ = Math.max(walkZ, doorZ),
      walkX = mix(jolt, WATCH.x, watch),
      walkEye = mix(EYE, WATCH.eye, watch),
      backZ = mix(walkZ, farZ, watch),
      sideZ = z + SIDE.ahead,
      eyeX = mix(walkX, SIDE.x, pan),
      eyeY = mix(walkEye, SIDE.eye, pan),
      eyeZ = mix(backZ, sideZ, pan),
      aheadX = mix(0, WATCH.x, watch),
      lookX = mix(aheadX, SIDE.x, pan),
      plainLook = isWide ? LOOK.wide : LOOK.y,
      walkLook = mix(plainLook, watchLook, watch),
      lookY = mix(walkLook, SIDE.look, pan),
      lookAhead = mix(LOOK.ahead, 0, pan),
      lookZ = z + lookAhead,
      sunZ = z + 3.5;
    eye.set(eyeX, eyeY, eyeZ);
    look.set(lookX, lookY, lookZ);
    // 다 넣은 뒤: 비스듬히 옆에서 — 넘어가는 몸을 살짝 따라 본다(움직임 줄이기: 따라가지 않고 그 사이를 본다)
    const followed = mix(REST.stand, REST.laid, view.down),
      still = (REST.stand + REST.laid) / 2,
      along = REDUCED_MOTION ? still : followed,
      restLookX = heroX + LIE_BACK.x * along,
      restLookZ = z + LIE_BACK.z * along,
      restLookY = isWide ? REST.wideLook : REST.look,
      restZ = z + REST.ahead;
    this.spot.set(REST.x, REST.eye, restZ);
    eye.lerp(this.spot, rest);
    this.spot.set(restLookX, restLookY, restLookZ);
    look.lerp(this.spot, rest);
    // 누운 뒤: 얼굴 위에서 내려다본다. 화면의 위쪽이 머리 쪽이다(눕힌 화면은 오른쪽 위)
    const shot = isWide ? DOWN.wide : DOWN,
      roll = isWide ? DOWN.wide.roll : 0,
      aside = isWide ? DOWN.wide.aside : 0,
      cos = Math.cos(roll),
      sin = Math.sin(roll),
      headX = LIE_BACK.x * cos + LIE_BACK.z * sin,
      headZ = LIE_BACK.z * cos - LIE_BACK.x * sin,
      above = isWide ? DOWN.wide.above : 0,
      shiftX = headZ * aside + headX * above,
      shiftZ = headZ * above - headX * aside,
      overX = heroX + LIE_BACK.x * shot.over + shiftX,
      overZ = z + LIE_BACK.z * shot.over + shiftZ,
      atX = heroX + LIE_BACK.x * shot.at + shiftX,
      atZ = z + LIE_BACK.z * shot.at + shiftZ;
    this.spot.set(overX, shot.eye, overZ);
    eye.lerp(this.spot, flat);
    this.spot.set(atX, DOWN.look, atZ);
    look.lerp(this.spot, flat);
    this.spot.set(headX, 0, headZ);
    lean.copy(UP).lerp(this.spot, flat).normalize();
    camera.position.copy(eye);
    camera.up.copy(lean);
    camera.lookAt(look);
    const restFov = isWide ? REST.wideFov : REST.fov,
      stoodFov = mix(this.fov, restFov, rest),
      fov = mix(stoodFov, shot.fov, flat);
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
    // 누울 자리 옆의 벽은 비워 둔다 — 누운 장면을 위에서 볼 때 문짝이 큰 판으로 걸리지 않는다
    for (let z = 1.2, n = 0; z < HALL + 4; z += 2.6, n += 1) {
      const off = z - HALL,
        isByMat = Math.abs(off) < 1.5;
      if (isByMat) continue;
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
    // 빨래통: 테두리와 두 손잡이, 안에 아직 안 갠 빨래
    solid.tube(0.34, 0.27, 0.36, "#ffb347", { at: [-0.85, 0.18, -0.55] });
    solid.tube(0.365, 0.365, 0.05, "#ffc978", { at: [-0.85, 0.355, -0.55] });
    for (const z of [-0.93, -0.17])
      solid.box([0.2, 0.05, 0.07], "#ffc978", { at: [-0.85, 0.33, z] }, 0.022);
    solid.box(
      [0.36, 0.1, 0.32],
      "#fff7ec",
      { at: [-0.88, 0.37, -0.57], turn: [0, 0.4, 0.12] },
      0.045,
    );
    solid.box(
      [0.2, 0.08, 0.24],
      "#bfe3ff",
      { at: [-0.76, 0.4, -0.5], turn: [0.1, -0.5, 0] },
      0.035,
    );
    this.mat(solid);
    solid.box([0.5, TALL, 0.2], "#fff3e2", { at: [0, wallY, -3.1], size: [5.6, 1, 1] }, 0.01);
    const hall = solid.mesh(this.material);
    // 벽이 그림자를 드리우면 복도의 절반이 어두워진다
    hall.castShadow = false;
    return hall;
  }

  // 누울 자리: 옷장 앞 바닥에 비스듬히 깔린 돗자리와 베개 — 다 넣으면 여기에 벌렁 눕는다(머리가 베개 위)
  private mat(solid: Solid) {
    const turn = [0, LIE.yaw, 0] as const,
      midX = LIE_X + LIE_BACK.x * MAT.mid,
      midZ = HALL + LIE_BACK.z * MAT.mid,
      innerWide = MAT.wide - 0.12,
      innerLong = MAT.long - 0.12,
      pillowX = LIE_X + LIE_BACK.x * MAT.pillow,
      pillowZ = HALL + LIE_BACK.z * MAT.pillow;
    solid.box([MAT.wide, 0.02, MAT.long], "#8fc9ee", { at: [midX, 0.01, midZ], turn }, 0.008);
    solid.box([innerWide, 0.024, innerLong], "#d3ecfb", { at: [midX, 0.012, midZ], turn }, 0.008);
    // 베개는 납작하다 — 옷장으로 걸어가는 발이 그 위를 지나간다
    solid.box([0.86, 0.036, 0.5], "#fff7ec", { at: [pillowX, 0.03, pillowZ], turn }, 0.017);
    solid.box([0.74, 0.04, 0.38], "#ffe9a8", { at: [pillowX, 0.03, pillowZ], turn }, 0.017);
  }
}
