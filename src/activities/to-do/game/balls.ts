import * as THREE from "three";

import type { Ball } from "./bounce";
import { BALL, BALL_STRIPE } from "./palette";
import { BALL_RADIUS, MAX_BALLS, PADDLE_Y } from "./rules";

// 말랑한 공들: 가는 쪽으로 늘어나고, 부딪히면 납작해졌다 돌아오고, 뒤로 꼬리가 남는다

/** 공이 도는 깊이(m) — 벽에서 살짝 떠 있어 벽에 그림자가 진다 */
export const BALL_Z = 0.3;
/** 꼬리의 마디 수 */
const TAIL = 9;
/** 납작해졌다 돌아오는 시간(초) */
const SQUISH_SECONDS = 0.2;

interface View {
  id: number;
  holder: THREE.Group;
  skin: THREE.Mesh;
  squish: number;
  grow: number;
  /** 지나온 자리들(가장 최근이 앞) */
  trail: THREE.Vector3[];
}

/** 공들 */
export class Balls {
  readonly root = new THREE.Group();
  private readonly shape = new THREE.SphereGeometry(BALL_RADIUS, 28, 20);
  private readonly art = paintBall();
  private readonly material = new THREE.MeshStandardMaterial({ map: this.art, roughness: 0.35 });
  private readonly tails: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly views: View[] = [];
  private readonly spare: View[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const dotRadius = BALL_RADIUS * 0.82,
      most = (MAX_BALLS + 1) * TAIL,
      dot = new THREE.SphereGeometry(dotRadius, 10, 8),
      glow = new THREE.MeshBasicMaterial({ color: BALL, transparent: true, opacity: 0.32 });
    glow.depthWrite = false;
    this.tails = new THREE.InstancedMesh(dot, glow, most);
    this.tails.frustumCulled = false;
    this.tails.count = 0;
    this.root.add(this.tails);
  }

  /** 공이 부딪혔다: 납작해진다 */
  squish(ball: Ball) {
    const view = this.views.find((v) => v.id === ball.id);
    if (view) view.squish = SQUISH_SECONDS;
  }

  /** 공의 화면 속 자리(없으면 null) */
  spotOf(ball: Ball): THREE.Vector3 | null {
    const view = this.views.find((v) => v.id === ball.id);
    return view ? view.holder.position : null;
  }

  /** 한 프레임: 판의 공들을 그대로 따라간다 */
  update(balls: readonly Ball[], dt: number) {
    for (let i = this.views.length - 1; i >= 0; i -= 1) {
      const view = this.views[i];
      if (balls.some((ball) => ball.id === view.id)) continue;
      view.holder.visible = false;
      this.views.splice(i, 1);
      this.spare.push(view);
    }
    let dots = 0;
    for (const ball of balls) {
      const view = this.viewOf(ball);
      this.place(view, ball, dt);
      if (ball.isHeld) continue;
      for (let i = 1; i < view.trail.length; i += 1) {
        const size = 1 - i / TAIL;
        this.dummy.position.copy(view.trail[i]);
        this.dummy.position.z -= 0.05;
        this.dummy.scale.setScalar(size);
        this.dummy.updateMatrix();
        this.tails.setMatrixAt(dots, this.dummy.matrix);
        dots += 1;
      }
    }
    this.tails.count = dots;
    this.tails.instanceMatrix.needsUpdate = true;
  }

  /** 치운다 */
  dispose() {
    this.shape.dispose();
    this.art.dispose();
    this.material.dispose();
    this.tails.geometry.dispose();
    this.tails.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private viewOf(ball: Ball): View {
    const known = this.views.find((v) => v.id === ball.id);
    if (known) return known;
    const view = this.spare.pop() ?? this.create();
    view.id = ball.id;
    view.squish = 0;
    view.grow = 0;
    view.trail.length = 0;
    view.holder.visible = true;
    this.views.push(view);
    return view;
  }

  private create(): View {
    const holder = new THREE.Group(),
      skin = new THREE.Mesh(this.shape, this.material);
    skin.castShadow = true;
    holder.add(skin);
    this.root.add(holder);
    return { id: 0, holder, skin, squish: 0, grow: 0, trail: [] };
  }

  private place(view: View, ball: Ball, dt: number) {
    const { holder, skin } = view;
    // 쿠션 아래로 빠진 공은 사람 앞으로 떨어진다(몸을 뚫고 지나가지 않게)
    const under = PADDLE_Y - 0.25 - ball.y,
      sunk = Math.max(0, under),
      z = BALL_Z + sunk * 0.5;
    holder.position.set(ball.x, ball.y, z);
    const grown = view.grow + dt * 7,
      settled = view.squish - dt;
    view.grow = Math.min(1, grown);
    view.squish = Math.max(0, settled);
    const speed = Math.hypot(ball.vx, ball.vy),
      heading = speed > 0.1 ? Math.atan2(ball.vy, ball.vx) : Math.PI / 2;
    holder.rotation.z = heading;
    // 가는 쪽으로 살짝 길고, 부딪힌 직후에는 그 쪽이 눌렸다가 출렁이며 돌아온다
    const t = view.squish / SQUISH_SECONDS,
      swing = (1 - t) * Math.PI * 2.5,
      wobble = Math.cos(swing) * t,
      stretch = speed * 0.02,
      long = 1 + Math.min(0.16, stretch) - wobble * 0.34,
      thin = 1 / Math.sqrt(long),
      pop = view.grow * (2 - view.grow);
    const along = long * pop,
      across = thin * pop;
    holder.scale.set(along, across, across);
    skin.rotation.z -= (ball.vx * dt) / BALL_RADIUS;
    skin.rotation.x += dt * 1.3;
    if (ball.isHeld) return;
    const head = view.trail.length < TAIL ? new THREE.Vector3() : view.trail.pop();
    if (!head) return;
    head.copy(holder.position);
    view.trail.unshift(head);
  }
}

/* ─── 내부 ─────────────────────────── */

// 흰 바탕에 굵은 띠 둘 — 구르는 것이 보인다
function paintBall(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = BALL;
    pen.fillRect(0, 0, 128, 64);
    pen.fillStyle = BALL_STRIPE;
    pen.fillRect(0, 22, 128, 20);
    pen.fillRect(18, 0, 22, 64);
    pen.fillRect(82, 0, 22, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
