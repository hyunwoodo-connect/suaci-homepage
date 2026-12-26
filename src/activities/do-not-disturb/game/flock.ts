import * as THREE from "three";

import type { Kind } from "./kinds";
import { CUT_FACE, CUT_FACE_NICE, SHIELD } from "./palette";
import type { Item } from "./round";
import type { Shapes } from "./shapes";
import { PLANE_Z } from "./stage";

// 날아가는 알림과, 그어서 갈라진 두 조각. 조각은 같은 모양을 두 번 그려 자른 면 너머를 가린 것이다 —
// 안쪽 면을 밝은 한 색으로 칠해 속이 꽉 찬 단면처럼 보인다

/** 튀어나오며 커지는 시간·조각이 사라지기까지(초) */
const POP_SECONDS = 0.26,
  HALF_SECONDS = 0.62;
/** 한꺼번에 날 수 있는 조각의 수(알림 일곱 개 분) */
const HALVES = 14;
/** 조각이 갈라지는 빠르기·그은 쪽으로 밀리는 빠르기(m/s), 떨어지는 빠르기(m/s²) */
const SPLIT = 0.95,
  PUSH = 0.9,
  HALF_GRAVITY = 4.2;
/** 알림의 크기(배) */
const ITEM_SIZE = 0.92;
/** 반가운 것의 방울에 붙는 하트의 색 */
const HEART_FILL = "#ff5f8f";
/** 다 끈 뒤 남은 알림이 스러지는 시간(초) */
const FADE_SECONDS = 0.28;

/** 날고 있는 알림 하나의 그림 */
interface View {
  holder: THREE.Group;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** 반가운 것을 감싼 방울 — '그어라'가 아니라 '지켜 주는 것'으로 읽히게 */
  halo: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  /** 스러지는 중이면 남은 시간(초), 아니면 -1 */
  fade: number;
  wait: number;
}

/** 잘린 조각 하나 */
interface Half {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  cap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  plane: THREE.Plane;
  /** 자른 면의 방향(조각 기준) */
  facing: THREE.Vector3;
  vx: number;
  vy: number;
  spin: number;
  left: number;
}

/** 날아가는 알림들 */
export class Flock {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.26,
  });
  private readonly haloShape = new THREE.CircleGeometry(0.4, 40);
  private readonly haloMap = paintShield();
  // 다른 알림에 가려지지 않게 늘 맨 위에 그린다
  private readonly haloMaterial = new THREE.MeshBasicMaterial({
    map: this.haloMap,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  private readonly views = new Map<number, View>();
  private readonly spare: View[] = [];
  private readonly fading: View[] = [];
  private readonly halves: Half[] = [];
  private nextHalf = 0;
  private time = 0;
  private readonly normal = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();

  constructor(private readonly shapes: Shapes) {
    for (let i = 0; i < HALVES; i += 1) {
      const half = this.createHalf();
      this.halves.push(half);
    }
  }

  /** 한 프레임: 판의 알림들을 그 자리에 놓고 조각을 날린다. dt 는 판이 멈춘 동안(히트스톱) 0 이다 */
  update(items: readonly Item[], dt: number) {
    this.time += dt;
    for (const item of items) {
      const view = this.views.get(item.id) ?? this.add(item);
      this.placeView(view, item);
    }
    for (const half of this.halves) this.moveHalf(half, dt);
    for (const view of this.fading) this.fadeView(view, dt);
    while (this.fading.length > 0 && this.fading[0].fade === -1) this.fading.shift();
  }

  /** 그 알림이 (dx, dy) 방향으로 그어졌다: 두 조각으로 갈라진다 */
  split(item: Item, dx: number, dy: number) {
    const view = this.views.get(item.id);
    if (!view) return;
    const { mesh } = view;
    const face = item.isNice ? CUT_FACE_NICE : CUT_FACE;
    for (const side of [-1, 1]) {
      const half = this.halves[this.nextHalf];
      this.nextHalf = (this.nextHalf + 1) % HALVES;
      half.mesh.geometry = mesh.geometry;
      half.cap.geometry = mesh.geometry;
      half.cap.material.color.set(face);
      half.mesh.position.copy(view.holder.position);
      half.mesh.quaternion.copy(mesh.quaternion);
      half.mesh.scale.setScalar(ITEM_SIZE);
      half.mesh.visible = true;
      // 그은 선의 옆(법선)으로 갈라진다
      const nx = -dy * side,
        ny = dx * side;
      this.normal.set(nx, ny, 0);
      this.turn.copy(mesh.quaternion).invert();
      half.facing.copy(this.normal).applyQuaternion(this.turn);
      // 오르던 기세는 조금 남기고, 떨어지던 것은 받쳐 올린다
      const carry = item.vy > 0 ? item.vy * 0.4 : 0;
      half.vx = item.vx * 0.4 + nx * SPLIT + dx * PUSH;
      half.vy = carry + ny * SPLIT + dy * PUSH + 0.7;
      half.spin = side * (2.5 + Math.abs(item.spin));
      half.left = HALF_SECONDS;
      this.aimPlane(half);
    }
    this.release(item.id);
  }

  /** 화면을 벗어난 알림을 거둔다 */
  drop(id: number) {
    this.release(id);
  }

  /** 다 껐다: 날고 있던 것들이 차례로 스러진다 */
  hush() {
    let wait = 0;
    for (const [id, view] of this.views) {
      view.fade = FADE_SECONDS;
      view.wait = wait;
      wait += 0.05;
      this.fading.push(view);
      this.views.delete(id);
    }
  }

  /** 모두 거둔다(판을 새로 시작할 때) */
  clear() {
    for (const id of [...this.views.keys()]) this.release(id);
    for (const view of this.fading) this.retire(view);
    this.fading.length = 0;
    for (const half of this.halves) half.mesh.visible = false;
  }

  /** 치운다 */
  dispose() {
    this.material.dispose();
    this.haloShape.dispose();
    this.haloMap.dispose();
    this.haloMaterial.dispose();
    for (const half of this.halves) {
      half.mesh.material.dispose();
      half.cap.material.dispose();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private add(item: Item): View {
    const view = this.spare.pop() ?? this.createView();
    view.mesh.geometry = this.shapes.of(item.kind);
    view.halo.visible = item.isNice;
    view.holder.visible = true;
    view.fade = -1;
    this.views.set(item.id, view);
    return view;
  }

  private createView(): View {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(this.shapes.of("chat"), this.material);
    mesh.castShadow = true;
    const halo = new THREE.Mesh(this.haloShape, this.haloMaterial);
    halo.renderOrder = 12;
    holder.add(mesh, halo);
    this.root.add(holder);
    return { holder, mesh, halo, fade: -1, wait: 0 };
  }

  private placeView(view: View, item: Item) {
    const { holder, mesh, halo } = view;
    holder.position.set(item.x, item.y, PLANE_Z);
    // 튀어나올 때 살짝 넘치게 커졌다 제 크기로
    const pop = item.age / POP_SECONDS,
      grown = pop < 1 ? pop : 1,
      arc = grown * Math.PI,
      size = (grown + Math.sin(arc) * 0.22) * ITEM_SIZE;
    holder.scale.setScalar(size);
    const phase = item.age * 2.3 + item.id,
      swing = item.isNice ? 0.35 : 0.6,
      sway = Math.sin(phase) * swing;
    mesh.rotation.set(0, sway, item.angle);
    if (!item.isNice) return;
    const pulse = this.time * 7 + item.id,
      beat = 1 + Math.sin(pulse) * 0.06;
    halo.scale.setScalar(beat);
  }

  private release(id: number) {
    const view = this.views.get(id);
    if (!view) return;
    this.views.delete(id);
    this.retire(view);
  }

  private retire(view: View) {
    view.holder.visible = false;
    view.fade = -1;
    this.spare.push(view);
  }

  private fadeView(view: View, dt: number) {
    if (view.fade === -1) return;
    view.wait -= dt;
    if (view.wait > 0) return;
    view.fade -= dt;
    const left = view.fade > 0 ? view.fade / FADE_SECONDS : 0;
    view.holder.scale.setScalar(left);
    view.mesh.rotation.z += dt * 14;
    if (view.fade <= 0) this.retire(view);
  }

  private createHalf(): Half {
    const plane = new THREE.Plane();
    const material = this.material.clone();
    material.clippingPlanes = [plane];
    // 꺼진 것은 빛이 바랜다
    material.color.set("#c9cfe6");
    const capMaterial = new THREE.MeshBasicMaterial({
      color: CUT_FACE,
      side: THREE.BackSide,
      clippingPlanes: [plane],
    });
    const mesh = new THREE.Mesh(this.shapes.of("chat"), material),
      cap = new THREE.Mesh(this.shapes.of("chat"), capMaterial);
    mesh.add(cap);
    mesh.visible = false;
    this.root.add(mesh);
    return { mesh, cap, plane, facing: new THREE.Vector3(), vx: 0, vy: 0, spin: 0, left: 0 };
  }

  private moveHalf(half: Half, dt: number) {
    if (!half.mesh.visible) return;
    half.left -= dt;
    if (half.left <= 0) {
      half.mesh.visible = false;
      return;
    }
    half.vy -= HALF_GRAVITY * dt;
    const { mesh } = half;
    mesh.position.x += half.vx * dt;
    mesh.position.y += half.vy * dt;
    mesh.rotation.z += half.spin * dt;
    const spent = 1 - half.left / HALF_SECONDS,
      size = (1 - spent * spent * spent) * ITEM_SIZE;
    mesh.scale.setScalar(size);
    this.aimPlane(half);
  }

  // 가리는 면은 세계 기준이라 조각이 돌고 나는 대로 따라 옮긴다
  private aimPlane(half: Half) {
    this.normal.copy(half.facing).applyQuaternion(half.mesh.quaternion);
    half.plane.setFromNormalAndCoplanarPoint(this.normal, half.mesh.position);
  }
}

/** 그 알림의 대표 색들(조각이 튈 때 쓴다) */
export const SHARD_COLORS: Readonly<Record<Kind, readonly string[]>> = {
  chat: ["#3fa9ff", "#ffffff", "#ff3d55"],
  mail: ["#f6f8ff", "#aebcf5", "#ff3d55"],
  call: ["#27d3ae", "#ffffff", "#ff3d55"],
  meet: ["#f6f8ff", "#7b6cff", "#ff3d55"],
  chicken: ["#f2a23a", "#d9822b", "#fff4de"],
  parcel: ["#e0a56b", "#fff1cf", "#e0a56b"],
  heart: ["#ff6fa5", "#ffd0e2", "#ff6fa5"],
};

/* ─── 내부 ─────────────────────────── */

// 비눗방울: 속은 옅고 테두리가 밝고, 왼쪽 위에 빛이 한 점 맺힌다
function paintShield(): THREE.CanvasTexture {
  const size = 256,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    const tint = new THREE.Color(SHIELD),
      rgb = `${Math.round(tint.r * 255)},${Math.round(tint.g * 255)},${Math.round(tint.b * 255)}`;
    const body = pen.createRadialGradient(half, half, 0, half, half, half);
    body.addColorStop(0, `rgba(${rgb},0.06)`);
    body.addColorStop(0.72, `rgba(${rgb},0.2)`);
    body.addColorStop(0.9, `rgba(${rgb},0.95)`);
    body.addColorStop(0.96, `rgba(${rgb},0.95)`);
    body.addColorStop(1, `rgba(${rgb},0)`);
    pen.fillStyle = body;
    pen.fillRect(0, 0, size, size);
    pen.strokeStyle = "rgba(255,255,255,0.95)";
    pen.lineWidth = 9;
    pen.lineCap = "round";
    pen.beginPath();
    const glint = half * 0.7,
      from = Math.PI * 1.08,
      to = Math.PI * 1.36;
    pen.arc(half, half, glint, from, to);
    pen.stroke();
    const badge = { x: size * 0.8, y: size * 0.2, r: size * 0.11 };
    paintHeart(pen, badge);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// 방울 어깨의 작은 하트 — '터뜨려라'가 아니라 '아끼는 것'이라는 표시
function paintHeart(
  pen: CanvasRenderingContext2D,
  { x, y, r }: { x: number; y: number; r: number },
) {
  const top = y - r * 0.35,
    tip = y + r * 1.05,
    side = r * 2.1,
    lobe = r * 0.9,
    waist = y - r * 0.2,
    crown = top - r * 1.3;
  pen.beginPath();
  pen.moveTo(x, tip);
  const [far, near, close, wide] = [x - side, x - lobe, x + lobe, x + side];
  pen.bezierCurveTo(far, waist, near, crown, x, top);
  pen.bezierCurveTo(close, crown, wide, waist, x, tip);
  pen.closePath();
  pen.fillStyle = HEART_FILL;
  pen.fill();
  pen.lineWidth = r * 0.28;
  pen.strokeStyle = "#ffffff";
  pen.stroke();
}
