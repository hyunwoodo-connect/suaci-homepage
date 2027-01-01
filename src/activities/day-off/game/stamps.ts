import * as THREE from "three";

import { smooth, swing } from "@/lib/game-kit/maths";

import type { Stamp } from "./course";
import { hash } from "./motion";
import * as C from "./palette";
import { stampFace } from "./print";

// 하늘에 줄지어 뜬 여행 도장. 흰 도장은 한 묶음, 금빛 도장은 또 한 묶음으로 그린다(드로콜 둘)

const ROOM = 36,
  GOLD_ROOM = 6;
/** 도장의 반지름(m) */
const SIZE = 0.44,
  GOLD_SIZE = 0.6;
/** 이만큼 앞에서부터 보인다(m) — 멀리서 톡 피어난다 */
const SIGHT = 30;
/** 앞면이 카메라를 보게 돌린 각(라디안) */
const FACING = -0.85;

const spot = new THREE.Object3D();

/** 도장들 */
export class Stamps {
  readonly root = new THREE.Group();
  private readonly plain: THREE.InstancedMesh;
  private readonly gold: THREE.InstancedMesh;
  private readonly faces: THREE.Texture[];

  constructor() {
    const white = stampFace(false),
      golden = stampFace(true);
    this.faces = [white, golden];
    this.plain = coins(SIZE, 28, white, C.INK_BLUE, ROOM);
    // 금빛은 모서리가 진 열두 모 — 빛깔 말고 모양으로도 갈린다
    this.gold = coins(GOLD_SIZE, 12, golden, C.GOLD_DEEP, GOLD_ROOM);
    this.root.add(this.plain, this.gold);
  }

  /** 길 위의 도장들을 비행기(x) 둘레에 그린다. shift: 길의 자리에 더해 세계의 자리로 옮기는 만큼(m) */
  update(stamps: readonly Stamp[], x: number, shift: number, time: number) {
    let plain = 0,
      gold = 0;
    for (const stamp of stamps) {
      const ahead = stamp.x - x;
      if (ahead < -6) continue;
      if (ahead > SIGHT) break;
      const fromEdge = (SIGHT - ahead) / 4,
        grown = smooth(fromEdge),
        phase = hash(stamp.id) * 6.28,
        bob = swing(time, 2.4, phase) * 0.07,
        at = stamp.x + shift,
        height = stamp.y + bob;
      spot.position.set(at, height, 0);
      if (stamp.isGold && gold < GOLD_ROOM) {
        // 금빛은 좌우로 까딱인다 — 한 바퀴 돌리면 옆면만 보이는 순간에 선 하나가 된다
        const pulse = 1 + swing(time, 6) * 0.08,
          spin = FACING + swing(time, 3.2) * 0.6,
          size = grown * pulse;
        spot.rotation.set(0, spin, 0);
        spot.scale.setScalar(size);
        spot.updateMatrix();
        this.gold.setMatrixAt(gold, spot.matrix);
        gold += 1;
      } else if (!stamp.isGold && plain < ROOM) {
        const turn = FACING + swing(time, 1.7, phase) * 0.3,
          tip = swing(time, 1.1, phase) * 0.12;
        spot.rotation.set(0, turn, tip);
        spot.scale.setScalar(grown);
        spot.updateMatrix();
        this.plain.setMatrixAt(plain, spot.matrix);
        plain += 1;
      }
    }
    show(this.plain, plain);
    show(this.gold, gold);
  }

  /** 치운다 */
  dispose() {
    for (const face of this.faces) face.dispose();
    for (const mesh of [this.plain, this.gold]) {
      mesh.geometry.dispose();
      for (const material of mesh.material as THREE.Material[]) material.dispose();
      mesh.dispose();
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function coins(
  size: number,
  sides: number,
  face: THREE.Texture,
  rim: string,
  room: number,
): THREE.InstancedMesh {
  const disc = new THREE.CylinderGeometry(size, size, 0.09, sides);
  // 눕힌 원통을 세워 앞면이 +z 를 보게
  const upright = Math.PI / 2;
  disc.rotateX(upright);
  const edge = new THREE.MeshLambertMaterial({ color: rim }),
    front = new THREE.MeshLambertMaterial({ map: face, emissive: "#ffffff", emissiveIntensity: 0.22, emissiveMap: face }), // prettier-ignore
    mesh = new THREE.InstancedMesh(disc, [edge, front, front], room);
  mesh.frustumCulled = false;
  return mesh;
}

function show(mesh: THREE.InstancedMesh, count: number) {
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
}
