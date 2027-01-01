import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { distance, LIVELY } from "./math";
import type { Round } from "./rules";
import { SUNK } from "./snowball";
import { nearestThaw } from "./town";

// 바라는 크기의 점선 테: 눈덩이 둘레에도, 눈사람 자리에도 같은 테가 선다. 눈덩이가 커져 테를 채우면 이어진 테가 되어 뛰고,
// 눈덩이가 더 크면 주황 테가 눈덩이 안쪽에 이어져 보인다

const DASHES = 14;
/** 눈덩이가 너무 클 때의 테 */
const ORANGE = "#ff7a1a";
/** 그리는 차례: 바닥 바로 다음(눈덩이와 사람이 그 위를 덮는다) · 맨 나중 */
const UNDER = -3,
  OVER = 3;

/** 테를 그릴 때 보는 것 */
export interface Fit {
  /** 눈덩이의 가운데와 반지름 */
  x: number;
  y: number;
  z: number;
  r: number;
  /** 바라는 반지름 */
  wish: number;
  isFit: boolean;
}

/** 바라는 크기의 테 */
export class SizeRing {
  readonly root = new THREE.Group();
  private readonly paints: THREE.MeshBasicMaterial[] = [];
  private readonly dashes: THREE.Group;
  private readonly whole: THREE.Group;
  private readonly face = new THREE.Color();
  private shown = 0;

  constructor() {
    this.dashes = this.hoop(true);
    this.whole = this.hoop(false);
    this.root.add(this.dashes, this.whole);
  }

  /** 새 판: 테가 바라는 크기에서 시작한다 */
  reset(wish: number) {
    this.shown = wish;
  }

  update(dt: number, time: number, fit: Fit, camera: THREE.Camera) {
    const { root, dashes, whole } = this;
    this.shown += (fit.wish - this.shown) * ease(8, dt);
    const isOver = !fit.isFit && fit.r > fit.wish,
      // 눈덩이가 더 크면 테가 속에 묻히므로 맨 앞에 그린다
      order = isOver ? OVER : UNDER;
    root.position.set(fit.x, fit.y, fit.z);
    root.quaternion.copy(camera.quaternion);
    for (const paint of this.paints) paint.transparent = isOver;
    for (const group of [dashes, whole])
      for (const mesh of group.children) mesh.renderOrder = order + (mesh.userData.isFace ? 1 : 0);
    const beat = time * 8,
      pulse = 1.05 + Math.sin(beat) * 0.05 * LIVELY,
      hugging = Math.max(fit.r, this.shown) * pulse,
      size = fit.isFit ? hugging : this.shown;
    const isWhole = fit.isFit || isOver,
      color = isOver ? ORANGE : LIME;
    this.face.set(color);
    dashes.visible = !isWhole;
    whole.visible = isWhole;
    for (const mesh of whole.children)
      if (mesh.userData.isFace && mesh instanceof THREE.Mesh) mesh.material.color.copy(this.face);
    dashes.scale.setScalar(size);
    whole.scale.setScalar(size);
    if (!REDUCED_MOTION) dashes.rotation.z = time * 0.25;
  }

  dispose() {
    this.root.traverse((each) => {
      if (each instanceof THREE.Mesh) each.geometry.dispose();
    });
    for (const paint of this.paints) paint.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 짙은 테 위에 라임 테 — 흰 눈 위에서도 읽히게
  private hoop(isDashed: boolean): THREE.Group {
    const group = new THREE.Group();
    const layers = [
      { color: INK, half: 0.062, trim: 0, isFace: false },
      { color: LIME, half: 0.034, trim: 0.035, isFace: true },
    ];
    for (const { color, half, trim, isFace } of layers) {
      const paint = new THREE.MeshBasicMaterial({
        color,
        depthTest: false,
        depthWrite: false,
        fog: false,
      });
      this.paints.push(paint);
      const inner = 1 - half,
        outer = 1 + half,
        count = isDashed ? DASHES : 1,
        turn = (Math.PI * 2) / count,
        from = isDashed ? trim : 0,
        long = isDashed ? turn * 0.62 - trim * 2 : turn;
      for (let i = 0; i < count; i += 1) {
        const at = i * turn + from,
          steps = isDashed ? 6 : 72,
          arc = new THREE.RingGeometry(inner, outer, steps, 1, at, long),
          mesh = new THREE.Mesh(arc, paint);
        mesh.userData.isFace = isFace;
        group.add(mesh);
      }
    }
    return group;
  }
}

/** 갈 데를 가리키는 화살표: 눈덩이 둘레에서 그쪽을 본다 */
class Arrow {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    this.mesh = wedge(0.07, INK);
    this.face = wedge(0, LIME);
    this.face.position.y = 0.01;
    this.face.renderOrder = 1;
    this.mesh.add(this.face);
  }

  /** 반지름 r 인 눈덩이(from)에서 to 를 가리킨다. isUrgent: 커져서 들썩인다. color: 화살표의 색 */
  point(time: number, from: Fit, to: { x: number; z: number }, isUrgent: boolean, color: string) {
    const dx = to.x - from.x,
      dz = to.z - from.z,
      far = Math.hypot(dx, dz) || 1,
      phase = time * 9,
      wave = Math.sin(phase),
      push = isUrgent ? Math.abs(wave) * 0.32 * LIVELY : 0,
      out = from.r + 0.5 + push,
      x = from.x + (dx / far) * out,
      z = from.z + (dz / far) * out;
    this.mesh.position.set(x, 0.07, z);
    this.mesh.rotation.y = Math.atan2(dx, dz);
    const size = isUrgent ? 1.5 : 0.8;
    this.mesh.scale.setScalar(size);
    this.mesh.material.opacity = isUrgent ? 1 : 0.55;
    this.face.material.opacity = isUrgent ? 1 : 0.55;
    this.face.material.color.set(color);
  }
}

/** 눈덩이 둘레의 테와 갈 데를 가리키는 화살표: 맞으면 자리로(라임), 너무 크면 녹일 데로(주황) */
export class Marks {
  readonly root = new THREE.Group();
  private readonly ring = new SizeRing();
  private readonly arrow = new Arrow();
  private wasFit = false;

  constructor() {
    this.root.add(this.ring.root, this.arrow.mesh);
  }

  /** 새 눈덩이: 바라는 크기가 바뀌었다 */
  reset(wish: number) {
    this.ring.reset(wish);
    this.wasFit = false;
  }

  /** 한 장. 크기가 막 맞은 순간에 true 를 돌려준다 */
  update(dt: number, time: number, round: Round, isShown: boolean, camera: THREE.Camera): boolean {
    const { ball, wish, size, site, town } = round,
      isFit = size === 0,
      y = ball.r - SUNK,
      fit = { x: ball.x, y, z: ball.z, r: ball.r, wish: wish.r, isFit },
      isNew = isFit && !this.wasFit && isShown,
      isBig = size > 0,
      goal = isBig ? nearestThaw(town, ball) : site,
      color = isBig ? ORANGE : LIME,
      isFar = distance(ball, goal) > round.touch + 1.3;
    this.wasFit = isFit && isShown;
    this.root.visible = isShown;
    this.ring.update(dt, time, fit, camera);
    this.arrow.mesh.visible = isFar;
    this.arrow.point(time, fit, goal, size >= 0, color);
    return isNew;
  }

  /** 도형과 재질을 치운다 */
  dispose() {
    this.ring.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 땅에 누운 세모. grow: 테두리로 쓸 때 키우는 폭
function wedge(
  grow: number,
  color: string,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const shape = new THREE.Shape(),
    tip = -0.34 - grow * 1.5,
    half = 0.3 + grow * 1.3,
    back = 0.16 + grow;
  shape.moveTo(0, tip);
  shape.lineTo(half, back);
  shape.lineTo(-half, back);
  const flat = new THREE.ShapeGeometry(shape);
  const flatways = -Math.PI / 2;
  flat.rotateX(flatways);
  flat.rotateY(Math.PI);
  const paint = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
  return new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(flat, paint);
}
