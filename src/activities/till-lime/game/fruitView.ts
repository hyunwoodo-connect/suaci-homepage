import * as THREE from "three";

import { FRUITS } from "./fruits";
import { fruitShape } from "./fruitShapes";
import { fruitSkin } from "./fruitSkins";

// 과일 그리기: 품종 하나를 한 번에 그린다(InstancedMesh). 프레임마다 begin → put… → end 로 다시 채운다.
// 자리와 각은 판정에서 오고, 눌리고 늘어나는 것과 반짝임은 부르는 쪽이 준다

/** 품종 하나를 한 화면에 그릴 수 있는 수 */
const CAPACITY = 72;
/** 꼭지를 보는 사람 쪽으로 기울인 각(라디안) — 품종마다 다른 꼭지가 앞에서 보인다 */
const NOD = 0.62;
/** 품종마다의 거칠기(작을수록 반들거린다) */
const ROUGHNESS: Record<(typeof FRUITS)[number]["key"], number> = {
  blueberry: 0.42,
  cherry: 0.12,
  tangerine: 0.34,
  apple: 0.16,
  peach: 0.52,
  melon: 0.24,
  lime: 0.22,
};

/** 멀리 작게 보이는 진열 과일은 성기게 */
const PILE_FINENESS = 0.38;

/** 과일 하나를 그리는 데 쓰는 값 */
export interface FruitPose {
  tier: number;
  x: number;
  y: number;
  z: number;
  /** 반지름(m) */
  r: number;
  /** 구른 각(라디안) */
  angle: number;
  /** 품종 안에서 조금씩 다른 방향을 주는 수(과일의 번호) */
  id: number;
  /** 눌림(+)·늘어남(-) */
  squash?: number;
  /** 번쩍임(0 이면 제 색) */
  glow?: number;
}

/** 모든 과일을 그리는 것 */
export class FruitView {
  readonly root = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] =
    [];
  private readonly spot = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly nod = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();
  private readonly squashed = new THREE.Matrix4();
  private readonly tint = new THREE.Color();

  constructor() {
    for (const { key } of FRUITS) {
      const geometry = fruitShape(key);
      const map = fruitSkin(key);
      const material = new THREE.MeshStandardMaterial({ map, roughness: ROUGHNESS[key] });
      sheen(material, key === "lime");
      const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      // 색 버퍼를 처음부터 둔다 — 나중에 생기면 셰이더를 다시 엮느라 첫 합치기에서 멈칫한다
      mesh.setColorAt(0, this.tint);
      this.meshes.push(mesh);
      this.root.add(mesh);
    }
  }

  begin() {
    for (const mesh of this.meshes) mesh.count = 0;
  }

  /** 과일 하나를 이번 프레임에 그린다 */
  put(pose: FruitPose) {
    const mesh = this.meshes[pose.tier];
    if (mesh.count >= CAPACITY) return;
    const { r, squash = 0, glow = 0 } = pose;
    const mark = pose.id * 12.9,
      yaw = Math.sin(mark) * 0.55;
    NOD_EULER.set(NOD, yaw, pose.angle, "ZXY");
    this.nod.setFromEuler(NOD_EULER);
    this.size.setScalar(r);
    this.matrix.compose(ORIGIN, this.nod, this.size);
    // 눌림은 구른 각과 상관없이 늘 화면의 위아래로
    const sunk = pose.y - squash * r * 0.5,
      wide = 1 + squash * 0.6,
      tall = 1 - squash;
    this.spot.set(pose.x, sunk, pose.z);
    this.size.set(wide, tall, wide);
    this.squashed.compose(this.spot, this.turn, this.size).multiply(this.matrix);
    mesh.setMatrixAt(mesh.count, this.squashed);
    const bright = 1 + glow;
    this.tint.setScalar(bright);
    mesh.setColorAt(mesh.count, this.tint);
    mesh.count += 1;
  }

  end() {
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** 움직이지 않는 과일 더미(가게 진열)를 한 품종으로 만든다. 재질은 같이 쓰고, 모양은 받은 쪽이 dispose 한다 */
  pile(tier: number, spots: readonly THREE.Vector3[], r: number): THREE.InstancedMesh {
    const { material } = this.meshes[tier];
    const geometry = fruitShape(FRUITS[tier].key, PILE_FINENESS);
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    const size = new THREE.Vector3().setScalar(r);
    spots.forEach((spot, i) => {
      const mark = i * 7.7,
        lean = Math.sin(mark) * 0.9,
        yaw = i * 2.1;
      NOD_EULER.set(NOD, yaw, lean, "ZXY");
      this.nod.setFromEuler(NOD_EULER);
      this.matrix.compose(spot, this.nod, size);
      mesh.setMatrixAt(i, this.matrix);
    });
    mesh.receiveShadow = true;
    return mesh;
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

const ORIGIN = new THREE.Vector3();
const NOD_EULER = new THREE.Euler();

// 노을빛은 붉은 쪽을 먼저 채워 라임을 누렇게 만든다 — 라임만 붉은 빛을 덜어 낸다
const COOL = "outgoingLight.r *= 0.88;";

// 속살이 비치는 느낌: 가장자리가 어두워지지 않고 제 색으로 환하게 돈다
function sheen(material: THREE.MeshStandardMaterial, isLime: boolean) {
  material.envMapIntensity = 0.75;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `{ vec3 toEye = normalize(vViewPosition);
        float edge = 1.0 - saturate(dot(normal, toEye));
        outgoingLight += diffuseColor.rgb * (0.10 + 0.55 * edge * edge * edge);
        ${isLime ? COOL : ""} }
      #include <opaque_fragment>`,
    );
  };
  // 덧붙인 셈이 다른 재질과 셰이더를 나눠 쓰지 않게
  material.customProgramCacheKey = () => (isLime ? "fruit-lime" : "fruit");
}
