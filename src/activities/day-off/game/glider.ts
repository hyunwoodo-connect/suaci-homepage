import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";

import * as C from "./palette";
import { leaveForm } from "./print";

// 연차 신청서로 접은 종이비행기. 기울기를 따라 코를 들고 숙이며, 누르는 순간 톡 튀고 부딪히면 덜컹거린다

/** 코·꼬리의 자리와 날개 끝(m) */
const NOSE = 1.6,
  TAIL = -1.3,
  HALF_SPAN = 1.08;

/** 그리는 크기(배) */
const SHOWN = 1.15;

/** 이번 프레임 */
export interface GliderFrame {
  dt: number;
  x: number;
  y: number;
  slope: number;
  /** 빠른 정도(0..1) */
  rush: number;
  /** 섬에 내려앉았다 */
  isLanded: boolean;
}

/** 종이비행기 */
export class Glider {
  readonly root = new THREE.Group();
  /** 코를 들고 숙이는 몸 — 사람이 여기 올라탄다 */
  readonly body = new THREE.Group();
  private readonly paper: THREE.Mesh;
  private readonly form: THREE.CanvasTexture;
  private pitch = 0;
  private roll = 0;
  private flick = 0;
  private rattle = 0;
  private squash = 0;
  private time = 0;

  constructor() {
    this.form = leaveForm();
    const material = new THREE.MeshLambertMaterial({
      map: this.form,
      side: THREE.DoubleSide,
      emissive: C.PAPER,
      emissiveIntensity: 0.18,
    });
    const folded = foldPaper();
    this.paper = new THREE.Mesh(folded, material);
    this.paper.castShadow = true;
    this.paper.receiveShadow = true;
    this.body.add(this.paper);
    this.root.add(this.body);
    // 장난감처럼 조금 크게 그린다 — 판정의 크기는 그대로라 그림이 스쳐도 봐주는 셈이다
    this.root.scale.setScalar(SHOWN);
  }

  /** 누르는 순간: 코가 톡 들린다(up) 또는 떼는 순간 톡 숙인다 */
  flickNose(isUp: boolean) {
    this.flick = isUp ? 1 : -0.6;
  }

  /** 부딪혀 덜컹거린다(0..1) */
  shudder(power: number) {
    this.rattle = Math.max(this.rattle, power);
  }

  /** 도장을 낚아채며 살짝 부푼다 */
  swell(power: number) {
    this.squash = Math.max(this.squash, power);
  }

  /** 한 프레임 */
  update(frame: GliderFrame) {
    const { dt, x, y, slope, rush, isLanded } = frame;
    this.time += dt;
    // 내려갈 때는 덜 숙인다 — 꼬리가 들려 그 위의 사람을 가리지 않게
    const share = slope < 0 ? 0.4 : 0.7,
      wanted = isLanded ? 0.06 : Math.atan(slope) * share;
    this.pitch += (wanted - this.pitch) * ease(18, dt);
    this.flick *= 1 - ease(9, dt);
    this.rattle *= 1 - ease(4.5, dt);
    this.squash *= 1 - ease(10, dt);
    // 바람을 타면 날개가 살랑이고, 부딪히면 크게 뒤뚱거린다
    const sway = isLanded ? 0 : swing(this.time, 2.3) * 0.05 + swing(this.time, 7.1) * 0.02 * rush,
      wobble = swing(this.time, 31) * 0.5 * this.rattle;
    this.roll += (sway + wobble - this.roll) * ease(14, dt);
    const bob = isLanded ? 0 : swing(this.time, 3.1) * 0.035,
      jolt = swing(this.time, 43) * 0.12 * this.rattle;
    const height = y + bob + jolt;
    this.root.position.set(x, height, 0);
    const nose = this.pitch + this.flick * 0.16 + wobble * 0.3;
    this.body.rotation.set(this.roll, 0, nose);
    const puff = 1 + this.squash * 0.16,
      thin = 1 / puff;
    this.body.scale.set(puff, thin, puff);
  }

  /** 치운다 */
  dispose() {
    this.form.dispose();
    this.paper.geometry.dispose();
    (this.paper.material as THREE.Material).dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 종이 한 장을 접은 모양: 양 날개와, 가운데 아래로 접혀 내려간 손잡이
function foldPaper(): THREE.BufferGeometry {
  const nose = [NOSE, 0.02, 0],
    keel = [TAIL, -0.5, 0],
    points: number[] = [],
    uvs: number[] = [];
  const add = (...corners: number[][]) => {
    for (const [x, y, z] of corners) {
      points.push(x, y, z);
      // 날개는 신청서의 글이 보이게, 손잡이는 빈 종이 쪽을 쓴다
      const u = y < -0.2 ? 0.04 : (x - TAIL) / (NOSE - TAIL),
        v = y < -0.2 ? 0.04 : 0.5 + z / (HALF_SPAN * 2);
      uvs.push(u, v);
    }
  };
  for (const side of [1, -1]) {
    const tip = [TAIL, 0.2, HALF_SPAN * side],
      ridge = [TAIL, 0, 0.11 * side],
      notch = [TAIL + 0.42, 0.1, HALF_SPAN * 0.52 * side],
      // 날개 뒷전의 가운데 — 살짝 내려앉아 접힌 종이처럼 꺾인다
      crease = [TAIL, 0.13, HALF_SPAN * 0.5 * side];
    add(nose, ridge, notch);
    add(nose, notch, tip);
    add(notch, ridge, crease);
    add(notch, crease, tip);
    add(nose, keel, ridge);
  }
  const geometry = new THREE.BufferGeometry();
  const places = new THREE.Float32BufferAttribute(points, 3),
    prints = new THREE.Float32BufferAttribute(uvs, 2);
  geometry.setAttribute("position", places);
  geometry.setAttribute("uv", prints);
  geometry.computeVertexNormals();
  return geometry;
}
