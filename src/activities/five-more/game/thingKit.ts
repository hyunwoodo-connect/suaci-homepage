import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";
import { LIME } from "@/lib/game-kit/theme";

import { ALARM } from "./palette";
import type { ThingKind } from "./round";
import { Solid, lathe } from "./solid";
import { paintTexture } from "./texture";

// 솟는 것들의 몸: 모양과 재질은 한 번만 만들어 두고, 솟을 때마다 그것을 나눠 쓰는 몸을 하나씩 조립한다

/** 조립한 몸. 까딱이는 조각은 따로 내어 준다 */
export interface Body {
  root: THREE.Group;
  /** 종을 치는 망치 · 도망가는 알람의 두 다리(없으면 빈 목록) */
  hammer: THREE.Object3D | null;
  legs: THREE.Object3D[];
  /** 휴대폰의 화면 */
  screen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
}

/** 알람의 반지름(m) */
const RADIUS = 0.2;
/** 고양이의 키(m) */
const CAT_HEIGHT = 0.6;

/** 솟는 것들의 모양과 재질 */
export class ThingKit {
  /** 소리가 퍼지는 고리와, 키보드로 고른 것의 고리 */
  readonly wave: THREE.Texture;
  /** 곧 솟을 자리의 굵은 고리 */
  readonly tell: THREE.Texture;
  readonly cursor: THREE.SpriteMaterial;
  private readonly glossy = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    envMapIntensity: 0.4,
  });
  private readonly clock = clockGeometry(ALARM.coral, ALARM.bell);
  private readonly runner = clockGeometry(ALARM.yellow, ALARM.bellCoral);
  private readonly hammer = hammerGeometry();
  private readonly leg = legGeometry();
  private readonly phone = phoneGeometry();
  private readonly screen = new THREE.PlaneGeometry(0.27, 0.48);
  private readonly awake: THREE.MeshBasicMaterial;
  private readonly snoozed: THREE.MeshBasicMaterial;
  private cat: THREE.Object3D | null = null;

  constructor() {
    const bright = screenTexture(true),
      dim = screenTexture(false);
    this.awake = new THREE.MeshBasicMaterial({ map: bright });
    this.snoozed = new THREE.MeshBasicMaterial({ map: dim });
    this.wave = ringTexture(5);
    this.tell = ringTexture(16);
    this.cursor = new THREE.SpriteMaterial({
      map: ringTexture(13),
      color: LIME,
      depthTest: false,
      transparent: true,
    });
  }

  /** 받은 고양이를 키와 발밑에 맞춰 둔다 */
  storeCat(scene: THREE.Group) {
    const box = new THREE.Box3().setFromObject(scene),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    const scale = CAT_HEIGHT / size.y;
    scene.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      const material = each.material as THREE.MeshStandardMaterial;
      dropUnusedMaps(material);
      material.metalness = 0;
      material.roughness = 0.42;
      material.envMapIntensity = 0.3;
      each.castShadow = true;
    });
    scene.position.set(-middle.x, -box.min.y, -middle.z);
    const cat = new THREE.Group();
    cat.add(scene);
    cat.scale.setScalar(scale);
    this.cat = cat;
  }

  /** 몸 하나를 조립한다 */
  build(kind: ThingKind): Body {
    const root = new THREE.Group();
    const body: Body = { root, hammer: null, legs: [], screen: null };
    if (kind === "cat") {
      const cat = this.cat?.clone();
      if (cat) root.add(cat);
      return body;
    }
    if (kind === "phone") {
      this.addMesh(root, this.phone);
      body.screen = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(
        this.screen,
        this.awake,
      );
      body.screen.position.set(0, 0.3, 0.041);
      root.add(body.screen);
      return body;
    }
    const isRunner = kind === "runner";
    const lift = isRunner ? 0.13 : 0,
      shape = isRunner ? this.runner : this.clock;
    const shell = this.addMesh(root, shape);
    shell.position.y = lift;
    body.hammer = this.addMesh(root, this.hammer);
    body.hammer.position.y = RADIUS * 2 + 0.04 + lift;
    if (!isRunner) return body;
    for (const side of [-1, 1]) {
      const leg = this.addMesh(root, this.leg);
      const x = side * 0.09;
      leg.position.set(x, 0.2, 0);
      body.legs.push(leg);
    }
    return body;
  }

  /** 휴대폰 화면을 켜고 끈다 */
  lightScreen(body: Body, isAwake: boolean) {
    if (body.screen) body.screen.material = isAwake ? this.awake : this.snoozed;
  }

  /** 치운다(장면에 붙어 있지 않은 것까지) */
  dispose() {
    for (const shape of [this.clock, this.runner, this.hammer, this.leg, this.phone, this.screen])
      shape.dispose();
    for (const paint of [this.awake, this.snoozed, this.cursor]) {
      paint.map?.dispose();
      paint.dispose();
    }
    this.wave.dispose();
    this.tell.dispose();
    this.glossy.dispose();
    this.cat?.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      const material = each.material as THREE.MeshStandardMaterial;
      each.geometry.dispose();
      material.map?.dispose();
      material.dispose();
    });
  }

  /* ─── 내부 ─────────────────────────── */

  private addMesh(root: THREE.Group, geometry: THREE.BufferGeometry): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.glossy);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  }
}

/* ─── 내부 ─────────────────────────── */

const QUARTER = Math.PI / 2,
  FULL_TURN = Math.PI * 2;
const FACING: readonly [number, number, number] = [QUARTER, 0, 0];

// 종 두 개 달린 탁상 알람. 바닥이 원점이고 판이 +z 를 본다
function clockGeometry(shell: string, bell: string): THREE.BufferGeometry {
  const solid = new Solid();
  const y = RADIUS + 0.045;
  const can = lathe(
    [
      [0, -0.085],
      [RADIUS * 0.86, -0.085],
      [RADIUS * 0.97, -0.06],
      [RADIUS, -0.02],
      [RADIUS, 0.05],
      [RADIUS * 0.985, 0.078],
      [RADIUS * 0.93, 0.09],
      [RADIUS * 0.87, 0.08],
      [RADIUS * 0.85, 0.06],
    ],
    36,
  );
  solid.add(can, shell, { at: [0, y, 0], turn: FACING });
  const inner = RADIUS * 0.87;
  const dial = new THREE.CylinderGeometry(inner, inner, 0.02, 36);
  solid.add(dial, ALARM.dial, { at: [0, y, 0.056], turn: FACING });
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2,
      isBig = i % 3 === 0;
    const wide = isBig ? 0.016 : 0.01,
      long = isBig ? 0.034 : 0.02;
    const tick = new THREE.BoxGeometry(wide, long, 0.006);
    const reach = RADIUS * 0.72;
    solid.add(tick, ALARM.dark, {
      at: [Math.sin(angle) * reach, y + Math.cos(angle) * reach, 0.068],
      turn: [0, 0, -angle],
    });
  }
  // 바늘은 일곱 시 언저리
  const hands: readonly [number, number, number][] = [
    [0.088, 3.55, 0.026],
    [0.125, 6.15, 0.019],
  ];
  for (const [length, angle, wide] of hands) {
    const half = length / 2;
    solid.box(
      [wide, length, 0.012],
      ALARM.dark,
      { at: [Math.sin(angle) * half, y + Math.cos(angle) * half, 0.075], turn: [0, 0, -angle] },
      0.005,
    );
  }
  const pin = new THREE.SphereGeometry(0.021, 12, 8);
  solid.add(pin, shell, { at: [0, y, 0.08] });
  for (const side of [-1, 1]) {
    const dome = lathe(
      [
        [0.112, 0],
        [0.118, 0.008],
        [0.112, 0.04],
        [0.086, 0.078],
        [0.045, 0.1],
        [0, 0.106],
      ],
      24,
    );
    const tilt = -side * 0.62,
      bellX = side * 0.13,
      bellY = y + RADIUS * 0.86,
      tipX = side * 0.196,
      tipY = bellY + 0.092;
    solid.add(dome, bell, { at: [bellX, bellY, 0], turn: [0, 0, tilt] });
    const under = new THREE.CylinderGeometry(0.112, 0.112, 0.006, 24);
    solid.add(under, ALARM.dark, { at: [bellX, bellY, 0], turn: [0, 0, tilt] });
    const tip = new THREE.SphereGeometry(0.024, 12, 8);
    solid.add(tip, bell, { at: [tipX, tipY, 0] });
    const foot = new THREE.CapsuleGeometry(0.026, 0.05, 4, 12);
    const footX = side * 0.12,
      splay = side * 0.5;
    solid.add(foot, shell, { at: [footX, 0.05, 0], turn: [0, 0, splay] });
  }
  return solid.build();
}

function hammerGeometry(): THREE.BufferGeometry {
  const solid = new Solid();
  const stick = new THREE.CylinderGeometry(0.01, 0.01, 0.12, 10);
  solid.add(stick, ALARM.dark, { at: [0, 0.03, 0] });
  const head = new THREE.CapsuleGeometry(0.024, 0.045, 4, 12);
  return solid.add(head, ALARM.dark, { at: [0, 0.09, 0], turn: [0, 0, QUARTER] }).build();
}

// 도망가는 알람의 다리: 엉덩이가 원점
function legGeometry(): THREE.BufferGeometry {
  const solid = new Solid();
  const shin = new THREE.CapsuleGeometry(0.02, 0.12, 4, 10);
  solid.add(shin, ALARM.dark, { at: [0, -0.09, 0] });
  const shoe = new THREE.SphereGeometry(1, 16, 10);
  const size: [number, number, number] = [0.05, 0.04, 0.078];
  return solid.add(shoe, ALARM.coral, { at: [0, -0.17, 0.03], size }).build();
}

function phoneGeometry(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.box([0.32, 0.56, 0.07], ALARM.mint, { at: [0, 0.3, 0] }, 0.034);
  solid.box([0.292, 0.512, 0.02], ALARM.dark, { at: [0, 0.3, 0.03] }, 0.009);
  return solid.build();
}

// 휴대폰 화면: 울릴 때는 종과 밀어서 끄는 막대, 껐을 때는 어둡게 zz
function screenTexture(isAwake: boolean): THREE.CanvasTexture {
  return paintTexture(144, 256, (pen) => {
    const sky = pen.createLinearGradient(0, 0, 0, 256);
    const [high, low] = isAwake ? ["#7af7ff", "#ff6fae"] : ["#2c2450", "#1b1536"];
    sky.addColorStop(0, high);
    sky.addColorStop(1, low);
    pen.fillStyle = sky;
    pen.fillRect(0, 0, 144, 256);
    pen.fillStyle = isAwake ? "#ffffff" : "#8d83c9";
    pen.textAlign = "center";
    if (!isAwake) {
      pen.font = "800 84px sans-serif";
      pen.fillText("zz", 72, 150);
      return;
    }
    // 종
    pen.beginPath();
    pen.moveTo(30, 138);
    pen.quadraticCurveTo(44, 124, 44, 98);
    pen.arc(72, 90, 28, Math.PI, 0);
    pen.quadraticCurveTo(100, 124, 114, 138);
    pen.closePath();
    pen.fill();
    pen.beginPath();
    pen.arc(72, 146, 12, 0, Math.PI);
    pen.fill();
    pen.beginPath();
    pen.arc(72, 60, 8, 0, FULL_TURN);
    pen.fill();
    pen.globalAlpha = 0.4;
    pen.beginPath();
    pen.roundRect(18, 196, 108, 34, 17);
    pen.fill();
    pen.globalAlpha = 1;
    pen.beginPath();
    pen.arc(35, 213, 13, 0, FULL_TURN);
    pen.fill();
  });
}

function ringTexture(width: number): THREE.CanvasTexture {
  return paintTexture(128, 128, (pen) => {
    pen.strokeStyle = "#ffffff";
    pen.lineWidth = width;
    pen.beginPath();
    const radius = 62 - width;
    pen.arc(64, 64, radius, 0, FULL_TURN);
    pen.stroke();
  });
}
