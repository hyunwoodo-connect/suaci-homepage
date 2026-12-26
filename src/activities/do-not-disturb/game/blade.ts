import * as THREE from "three";

import { BLADE, BLADE_EDGE } from "./palette";
import { PLANE_Z } from "./stage";

// 그은 자국: 손가락을 따라오는 흰 띠. 머리는 굵고 꼬리로 갈수록 가늘어지며 금방 사라진다.
// 점마다 가운데 둘(흰색)과 바깥 둘(투명한 하늘색)을 두어 가장자리가 번진다

/** 자국에 남기는 점의 수와, 점 하나가 남아 있는 시간(초) */
/** 끊긴 획의 색 */
const DULL = "#6f6a9c";
const POINTS = 28,
  LIFE = 0.26;
/** 점마다 꼭짓점 넷: 자리(3칸)·색(4칸)의 길이, 면을 잇는 마지막 꼭짓점 */
const VERTS_3 = POINTS * 4 * 3,
  VERTS_4 = POINTS * 4 * 4,
  LAST_ROW = (POINTS - 1) * 4;
/** 머리의 굵기(m): 흰 심과 번지는 가장자리 */
const CORE = 0.038,
  EDGE = 0.11;

/** 그은 자국 */
export class Blade {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly xs = new Float32Array(POINTS);
  private readonly ys = new Float32Array(POINTS);
  private readonly ages = new Float32Array(POINTS).fill(LIFE);
  /** 가장 새 점의 칸 */
  private head = 0;
  private readonly positions: THREE.BufferAttribute;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(VERTS_3),
      colors = new Float32Array(VERTS_4);
    const core = new THREE.Color(BLADE),
      edge = new THREE.Color(BLADE_EDGE);
    // 한 점마다 네 꼭짓점: 바깥(투명)·속·속·바깥(투명)
    const outer = [edge.r, edge.g, edge.b, 0],
      inner = [core.r, core.g, core.b, 1],
      across = [...outer, ...inner, ...inner, ...outer];
    for (let at = 0; at < VERTS_4; at += 16) colors.set(across, at);
    const index: number[] = [];
    for (let a = 0; a < LAST_ROW; a += 1) {
      // 넷째 꼭짓점은 다음 줄과 면을 잇지 않는다
      if (a % 4 === 3) continue;
      const b = a + 4,
        a2 = a + 1,
        b2 = b + 1;
      index.push(a, b, a2, a2, b, b2);
    }
    this.positions = new THREE.BufferAttribute(positions, 3);
    this.positions.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.positions);
    const paint = new THREE.BufferAttribute(colors, 4);
    geometry.setAttribute("color", paint);
    geometry.setIndex(index);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  /** 손가락이 판의 그 자리(m)에 닿았다. isNew 면 앞의 자국과 잇지 않는다 */
  touch(x: number, y: number, isNew: boolean) {
    if (isNew) this.ages.fill(LIFE);
    this.head = (this.head + 1) % POINTS;
    this.xs[this.head] = x;
    this.ys[this.head] = y;
    this.ages[this.head] = 0;
  }

  /** 자국을 바로 지운다(획이 끊겼다) */
  cut() {
    this.ages.fill(LIFE);
  }

  /** 한 프레임: 점들이 늙는 만큼 띠가 가늘어진다 */
  update(dt: number) {
    const array = this.positions.array as Float32Array;
    let lastX = this.xs[this.head],
      lastY = this.ys[this.head],
      sideX = 0,
      sideY = 1;
    for (let step = 0; step < POINTS; step += 1) {
      const at = (this.head - step + POINTS) % POINTS;
      const age = this.ages[at] + dt;
      this.ages[at] = Math.min(LIFE, age);
      const isLive = age < LIFE;
      const x = isLive ? this.xs[at] : lastX,
        y = isLive ? this.ys[at] : lastY;
      const dx = x - lastX,
        dy = y - lastY,
        gone = Math.hypot(dx, dy);
      if (gone > 0.0001) {
        sideX = -dy / gone;
        sideY = dx / gone;
      }
      const fresh = isLive ? 1 - age / LIFE : 0;
      const core = CORE * fresh,
        edge = EDGE * fresh;
      // 리본의 단면: 바깥·속·속·바깥
      let slot = step * 12;
      for (const reach of [edge, core, -core, -edge]) {
        array[slot] = x + sideX * reach;
        array[slot + 1] = y + sideY * reach;
        // 손가락의 자리와 어긋나지 않게 알림이 나는 판 위에 그린다
        array[slot + 2] = PLANE_Z;
        slot += 3;
      }
      lastX = x;
      lastY = y;
    }
    this.positions.needsUpdate = true;
  }

  /** 반가운 것을 그어 끊긴 획은 손을 뗄 때까지 흐린 자국만 남긴다 — 입력이 씹힌 것이 아니라 끊긴 것이다 */
  setDull(isDull: boolean) {
    const tint = isDull ? DULL : "#ffffff";
    this.mesh.material.color.set(tint);
    this.mesh.material.opacity = isDull ? 0.55 : 1;
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
