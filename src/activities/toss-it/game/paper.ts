import * as THREE from "three";

import { drawTexture } from "@/lib/game-kit/solid";
import { say } from "@/lib/game-words";

import type { Ball, FlightEvent, Target } from "./flight";
import { BALL_RADIUS, FLIGHT_STEP, stepBall } from "./flight";
import { PAPER, PAPER_SHADE, STAMP } from "./palette";

// 화면에 나가는 말
const REDO_TEXT = say({ ko: "반려", en: "REDO", ja: "却下" });

// 종이: 손에 쥔 것(반려 도장 찍힌 보고서 한 장이 뭉치로 구겨진다), 날아가는 뭉치, 바닥에 흩어진 빗나간 뭉치들.
// 빗나간 것은 치우지 않는다 — 어디로 빗나갔는지가 다음 던지기의 길잡이다

/** 바닥에 남겨 두는 뭉치의 수(넘으면 가장 오래된 것부터 치운다) */
const LITTER = 40;
/** 보이는 뭉치는 판정보다 조금 크다(m) */
const LOOK_RADIUS = BALL_RADIUS * 1.12;

interface Scrap {
  ball: Ball;
  spin: number;
  turn: number;
}

/** 종이들 */
export class Papers {
  readonly root = new THREE.Group();
  /** 손에 쥔 뭉치와 구겨지기 전의 한 장 */
  private readonly held: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly sheet: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly flying: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly litter: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly page: THREE.CanvasTexture;
  private readonly scraps: (Scrap | null)[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly noEvents: FlightEvent[] = [];
  private cursor = 0;
  private carry = 0;
  private turn = 0;
  /** 통에 들어간 뭉치가 가라앉는 중이면 그 깊이(m) */
  private sinking: { x: number; y: number; z: number; floor: number } | null = null;

  constructor() {
    const crumpled = crumple(),
      white = new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.9, flatShading: true });
    // 그늘에서도 종이는 희게 — 가장 먼저 눈에 띄어야 한다
    white.emissive.set(PAPER_SHADE);
    white.emissiveIntensity = 0.32;
    white.envMapIntensity = 0.3;
    this.held = new THREE.Mesh(crumpled, white);
    this.flying = new THREE.Mesh(crumpled, white);
    this.litter = new THREE.InstancedMesh(crumpled, white, LITTER);
    this.litter.frustumCulled = false;
    this.page = drawTexture(128, 180, paintReport);
    const leaf = new THREE.PlaneGeometry(0.21, 0.297),
      printed = new THREE.MeshStandardMaterial({
        map: this.page,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
    printed.emissive.set(PAPER_SHADE);
    printed.emissiveIntensity = 0.25;
    this.sheet = new THREE.Mesh(leaf, printed);
    for (const mesh of [this.held, this.flying, this.litter, this.sheet]) mesh.castShadow = true;
    this.flying.visible = false;
    this.root.add(this.held, this.flying, this.litter, this.sheet);
    for (let i = 0; i < LITTER; i += 1) this.scraps.push(null);
    this.sweep();
  }

  /** 손의 종이. made: 구겨진 정도(0 = 펴진 한 장 … 1 = 뭉치). null 이면 손이 비었다 */
  hold(at: THREE.Vector3 | null, made: number, time: number) {
    const { held, sheet } = this;
    held.visible = at !== null && made > 0.35;
    sheet.visible = at !== null && made < 0.6;
    if (!at) return;
    // 뭉치는 쥐락펴락하며 커지고, 한 장은 돌돌 말리며 줄어든다
    const grown = (made - 0.35) / 0.65,
      pulse = made * Math.PI * 4,
      squeeze = Math.sin(pulse) * 0.12 * (1 - made),
      size = LOOK_RADIUS * Math.max(0, grown) * (1 + squeeze);
    const roll = time * 0.6,
      yaw = time * 0.4;
    held.position.copy(at);
    held.scale.setScalar(size);
    held.rotation.set(roll, yaw, 0);
    const flat = 1 - made / 0.6,
      spread = Math.max(0.01, flat);
    const curl = -0.9 + made * 5,
      twirl = made * 7,
      tip = made * 3;
    sheet.position.copy(at);
    sheet.scale.setScalar(spread);
    sheet.rotation.set(curl, twirl, tip);
  }

  /** 날아가는 뭉치를 그린다. from: 손을 떠난 자리(처음 잠깐은 거기서 이어 붙인다) */
  fly(ball: Ball | null, from: THREE.Vector3, dt: number) {
    const { flying } = this;
    if (this.sinking) {
      this.sink(dt);
      return;
    }
    flying.visible = ball !== null;
    if (!ball) return;
    const since = ball.time / 0.09,
      joined = Math.min(1, since),
      apart = 1 - joined;
    flying.position.set(ball.x, ball.y, ball.z);
    flying.position.lerp(from, apart);
    this.turn += dt * 9;
    const yaw = this.turn * 0.6;
    flying.rotation.set(this.turn, yaw, 0);
    // 빠를수록 가는 쪽으로 길쭉하다
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz),
      pulled = speed * 0.03,
      stretch = Math.min(0.28, pulled),
      thin = LOOK_RADIUS * (1 - stretch * 0.5),
      long = LOOK_RADIUS * (1 + stretch);
    flying.scale.set(thin, long, LOOK_RADIUS);
  }

  /** 골: 통 속으로 쏙 가라앉는다 */
  swallow(ball: Ball, target: Target) {
    this.sinking = { x: ball.x, y: ball.y, z: ball.z, floor: target.floor + 0.12 };
    this.flying.visible = true;
  }

  /** 빗나간 뭉치를 넘겨받는다 — 멈출 때까지 굴리고 그 자리에 둔다 */
  drop(ball: Ball) {
    this.scraps[this.cursor] = { ball, spin: 6 + Math.random() * 6, turn: Math.random() * 6 };
    this.cursor = (this.cursor + 1) % LITTER;
  }

  /** 굴러가는 뭉치들을 나아가게 한다. 통에 부딪히고 바람에 밀린다 */
  roll(target: Target, wind: number, dt: number) {
    this.carry += dt;
    let steps = 0;
    while (this.carry >= FLIGHT_STEP && steps < 8) {
      this.carry -= FLIGHT_STEP;
      steps += 1;
      for (const scrap of this.scraps)
        if (scrap && scrap.ball.state !== "rest") {
          stepBall(scrap.ball, target, wind, this.noEvents);
          scrap.turn += scrap.spin * FLIGHT_STEP;
        }
    }
    this.noEvents.length = 0;
    const { dummy, litter } = this;
    this.scraps.forEach((scrap, i) => {
      if (!scrap) return;
      const { ball } = scrap;
      dummy.position.set(ball.x, ball.y, ball.z);
      const yaw = scrap.turn * 0.7;
      dummy.rotation.set(scrap.turn, yaw, 0);
      dummy.scale.setScalar(LOOK_RADIUS);
      dummy.updateMatrix();
      litter.setMatrixAt(i, dummy.matrix);
    });
    litter.instanceMatrix.needsUpdate = true;
  }

  /** 바닥을 치운다(한 번 더) */
  sweep() {
    this.sinking = null;
    this.flying.visible = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < LITTER; i += 1) {
      this.scraps[i] = null;
      this.litter.setMatrixAt(i, this.dummy.matrix);
    }
    this.litter.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.held.geometry.dispose();
    this.held.material.dispose();
    this.sheet.geometry.dispose();
    this.sheet.material.dispose();
    this.page.dispose();
    this.litter.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private sink(dt: number) {
    const { sinking, flying } = this;
    if (!sinking) return;
    sinking.y -= 3.2 * dt;
    flying.position.set(sinking.x, sinking.y, sinking.z);
    flying.scale.setScalar(LOOK_RADIUS);
    if (sinking.y > sinking.floor) return;
    this.sinking = null;
    flying.visible = false;
  }
}

/* ─── 내부 ─────────────────────────── */

// 구겨진 뭉치: 공의 꼭짓점을 들쭉날쭉 밀고 당겨 각진 면을 낸다(반지름 1)
function crumple(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const position = geometry.attributes.position,
    spot = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    spot.fromBufferAttribute(position, i);
    // 같은 자리의 꼭짓점은 같이 움직여야 면이 벌어지지 않는다
    const mix = spot.x * 12.9898 + spot.y * 78.233 + spot.z * 37.719,
      seed = Math.sin(mix) * 43758.5453,
      dent = 0.8 + (seed - Math.floor(seed)) * 0.34;
    spot.multiplyScalar(dent);
    position.setXYZ(i, spot.x, spot.y, spot.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// 보고서 한 장: 글줄과 표, 그리고 비스듬한 빨간 '반려' 도장
function paintReport(pen: CanvasRenderingContext2D) {
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, 128, 180);
  pen.fillStyle = "#3b478f";
  pen.fillRect(14, 16, 62, 9);
  pen.fillStyle = "#aab2d6";
  for (let y = 38; y < 150; y += 11) {
    const width = y % 3 ? 100 : 76;
    pen.fillRect(14, y, width, 4);
  }
  pen.translate(80, 104);
  pen.rotate(-0.32);
  pen.strokeStyle = STAMP;
  pen.fillStyle = STAMP;
  pen.lineWidth = 5;
  pen.strokeRect(-40, -22, 80, 44);
  pen.font = "800 30px sans-serif";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(REDO_TEXT, 0, 2, 70);
}
