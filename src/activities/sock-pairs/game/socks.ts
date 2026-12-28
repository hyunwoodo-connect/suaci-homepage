import * as THREE from "three";

import type { SockKind } from "./kinds";
import { INSIDE_CUFF, INSIDE_OUT, SOCK_TRIM } from "./palette";
import { paintPattern, PATTERN_SIZE } from "./patterns";
import { drawTexture } from "./solid";

// 러그 위의 양말들. 덮인 양말은 안팎이 뒤집힌 양말이다(다 똑같이 생겼다 — 크림색 안감에 발끝·뒤꿈치·고무단 줄만 보인다). 누르면 폴짝 뛰며 무늬 쪽으로 뒤집힌다.
// 맞춘 둘은 내 손으로 날아와 한 뭉치로 말려, 높은 포물선으로 서랍 칸까지 날아가 통 떨어진다. 여기서는 움직임만 한다 — 무엇이 맞는지는 round 가 안다

/** 양말이 뒤집히는 시간(ms) */
export const FLIP_MS = 170;
/** 맞춘 둘이 제자리에서 한 번 튕기는 시간 · 손으로 오는 시간 · 손에서 말리는 시간 · 서랍 칸까지 날아가는 시간(ms) */
export const POP_MS = 200,
  GATHER_MS = 230,
  ROLL_MS = 210,
  THROW_MS = 560;
/** 던진 뭉치가 뜨는 높이(m) */
const THROW_LIFT = 1.35;
/** 놓쳤을 때 떠는 시간과, 놓친 짝이 들썩이는 시간(ms) */
const SHAKE_MS = 320,
  HOP_MS = 460;
/** 양말의 길이(m)와, 뒤집힌 양말이 무늬 쪽보다 작고 납작한 정도 */
const SOCK_LENGTH = 0.46,
  INSIDE_SIZE = 0.9,
  INSIDE_FLAT = 0.62;
/** 서랍에 들어가는 켤레 뭉치의 반지름(m) */
export const PAIR_RADIUS = 0.075;

/** 한 번의 옮김: 어디서 어디로, 언제부터 얼마 동안, 얼마나 높이 뜨고 옆으로 얼마나 비켜 가나 */
interface Move {
  from: THREE.Vector3;
  to: THREE.Vector3;
  since: number;
  ms: number;
  lift: number;
  bow: number;
}

interface View {
  group: THREE.Group;
  ball: THREE.Mesh;
  sock: THREE.Mesh;
  /** 펴진 정도(0 = 뭉치, 1 = 무늬가 보이는 양말)와 가려는 쪽 */
  turn: number;
  want: number;
  /** 놓인 자리(바닥)와 놓인 각 */
  at: THREE.Vector3;
  yaw: number;
  move: Move | null;
  shakeUntil: number;
  hopAt: number;
  /** 손이 묶여 납작해진 정도(0..1) */
  sink: number;
}

/** 손으로 모였다가 서랍으로 가는 것 */
interface Flier {
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  /** 닿을 곳 — 움직이는 것(내 손)을 따라갈 수 있게 남의 벡터를 그대로 든다 */
  to: THREE.Vector3;
  since: number;
  ms: number;
  lift: number;
  /** 떠나기 전 제자리에서 보내는 시간(ms)과 그동안 하는 짓 */
  before: number;
  act: "pop" | "roll";
  grow: readonly [number, number];
  onLand: () => void;
}

/** 한 켤레를 서랍에 넣는 길 */
export interface Stow {
  a: number;
  b: number;
  kind: SockKind;
  now: number;
  /** 내 두 손 사이(움직인다) */
  hands: THREE.Vector3;
  /** 들어갈 서랍 칸 */
  slot: THREE.Vector3;
  /** 칸에 닿았을 때 */
  onLand: () => void;
}

/** 러그 위의 양말들 */
export class Socks {
  readonly root = new THREE.Group();
  private readonly views = new Map<number, View>();
  private fliers: Flier[] = [];
  private readonly sockGeometry = buildSock();
  private readonly pairGeometry = new THREE.SphereGeometry(PAIR_RADIUS, 14, 10);
  private readonly ballMaterial = insideMaterial();
  private readonly materials = new Map<SockKind, THREE.MeshStandardMaterial>();
  private readonly spot = new THREE.Vector3();

  /** 그 무늬의 재질(양말과 서랍 속 뭉치가 같이 쓴다) */
  materialOf(kind: SockKind): THREE.MeshStandardMaterial {
    const known = this.materials.get(kind);
    if (known) return known;
    const map = drawTexture(PATTERN_SIZE, PATTERN_SIZE, (pen) => paintPattern(pen, kind));
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.82 });
    material.envMapIntensity = 0.35;
    this.materials.set(kind, material);
    return material;
  }

  /** 서랍에 넣을 켤레 뭉치 하나를 만든다 */
  pairBall(kind: SockKind): THREE.Mesh {
    const material = this.materialOf(kind),
      mesh = new THREE.Mesh(this.pairGeometry, material);
    mesh.castShadow = true;
    return mesh;
  }

  /** 있나 */
  has(id: number): boolean {
    return this.views.has(id);
  }

  /** 양말 하나를 그 자리에 둔다. 이미 있으면 자리만 고친다(화면이 돌아갔을 때) */
  place(id: number, x: number, z: number, yaw: number) {
    const view = this.views.get(id) ?? this.create(id);
    view.at.set(x, 0, z);
    view.yaw = yaw;
  }

  /** 새 양말이 from 에서 제자리로 날아와 떨어진다(since 부터) */
  drop(id: number, from: THREE.Vector3, since: number) {
    const view = this.views.get(id);
    if (!view) return;
    const start = from.clone(),
      to = view.at;
    view.move = { from: start, to, since, ms: 440, lift: 0.7, bow: 0 };
    view.group.visible = false;
  }

  /** 덮인 양말을 다른 자리로 민다(고양이가 자리를 바꿀 때). bow: 옆으로 비켜 가는 폭 */
  slide(
    id: number,
    to: { x: number; z: number; turn: number },
    since: number,
    ms: number,
    bow: number,
  ) {
    const view = this.views.get(id);
    if (!view) return;
    const from = view.at.clone();
    view.at = new THREE.Vector3(to.x, 0, to.z);
    view.yaw = to.turn;
    view.move = { from, to: view.at, since, ms, lift: 0.16, bow };
  }

  /** 덮인 양말을 방 안의 어디로든 보낸다(없어진 한 짝이 숨는다) — 바닥이 아니어도 된다 */
  stash(id: number, to: THREE.Vector3, since: number, ms: number) {
    const view = this.views.get(id);
    if (!view) return;
    const from = view.at.clone();
    view.at = to.clone();
    view.move = { from, to: view.at, since, ms, lift: 0.3, bow: 0 };
  }

  /** 뒤집어 무늬를 보인다 */
  open(id: number, kind: SockKind) {
    const view = this.views.get(id);
    if (!view) return;
    view.sock.material = this.materialOf(kind);
    view.want = 1;
  }

  /** 도로 덮는다 */
  close(id: number) {
    const view = this.views.get(id);
    if (view) view.want = 0;
  }

  /** 부르르 떤다(놓쳤다, 벌써 열렸다). scale: 떠는 시간의 배수 */
  shake(id: number, now: number, scale = 1) {
    const view = this.views.get(id);
    if (view) view.shakeUntil = now + SHAKE_MS * scale;
  }

  /** at 부터 들썩인다('나 여기 있었는데') */
  hop(id: number, at: number) {
    const view = this.views.get(id);
    if (view) view.hopAt = at;
  }

  /** 지금 보이는 자리(세계)를 out 에 담는다. 없으면 false */
  centerOf(id: number, out: THREE.Vector3): boolean {
    const view = this.views.get(id);
    if (!view) return false;
    out.copy(view.group.position);
    out.y += 0.08;
    return true;
  }

  /** 놓인 자리(움직이는 중이면 닿을 곳) */
  homeOf(id: number, out: THREE.Vector3): boolean {
    const view = this.views.get(id);
    if (!view) return false;
    out.copy(view.at);
    return true;
  }

  /** 맞춘 둘: 제자리에서 튕기고 → 내 손으로 모여 → 한 뭉치로 말려 → 서랍 칸으로 */
  stow({ a, b, kind, now, hands, slot, onLand }: Stow) {
    const gatherAt = now + POP_MS;
    for (const id of [a, b]) {
      const view = this.views.get(id);
      if (!view) continue;
      this.views.delete(id);
      // 뒤집히던 중이어도 무늬를 다 보인 채로 간다
      this.show(view, 1);
      const from = view.group.position.clone(),
        gone = () => view.group.removeFromParent();
      this.fliers.push({
        mesh: view.group,
        from,
        to: hands,
        since: now,
        ms: GATHER_MS,
        lift: 0.35,
        before: POP_MS,
        act: "pop",
        grow: [1, 0.45],
        onLand: gone,
      });
    }
    const ball = this.pairBall(kind);
    ball.visible = false;
    this.root.add(ball);
    const land = () => {
      ball.removeFromParent();
      onLand();
    };
    this.fliers.push({
      mesh: ball,
      // 손에서 말리는 동안은 손을 따라다닌다
      from: hands,
      to: slot,
      since: gatherAt + GATHER_MS,
      ms: THROW_MS,
      lift: THROW_LIFT,
      before: ROLL_MS,
      act: "roll",
      grow: [1.5, 1],
      onLand: land,
    });
  }

  /** 한 프레임. isBlocked: 손이 묶였다(덮인 양말이 납작 엎드린다) */
  update(now: number, dt: number, isBlocked: boolean) {
    for (const view of this.views.values()) this.step(view, now, dt, isBlocked);
    this.fly(now);
  }

  /** 다 치운다(새 판) */
  clear() {
    for (const view of this.views.values()) view.group.removeFromParent();
    this.views.clear();
    for (const flier of this.fliers) flier.mesh.removeFromParent();
    this.fliers = [];
  }

  dispose() {
    this.clear();
    this.root.removeFromParent();
    this.sockGeometry.dispose();
    this.pairGeometry.dispose();
    this.ballMaterial.map?.dispose();
    this.ballMaterial.dispose();
    for (const material of this.materials.values()) {
      material.map?.dispose();
      material.dispose();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  private create(id: number): View {
    const group = new THREE.Group(),
      ball = new THREE.Mesh(this.sockGeometry, this.ballMaterial),
      sock = new THREE.Mesh(this.sockGeometry, this.ballMaterial);
    ball.castShadow = true;
    sock.castShadow = true;
    sock.visible = false;
    group.add(ball, sock);
    this.root.add(group);
    const view: View = {
      group,
      ball,
      sock,
      turn: 0,
      want: 0,
      at: new THREE.Vector3(),
      yaw: 0,
      move: null,
      shakeUntil: -Infinity,
      hopAt: -Infinity,
      sink: 0,
    };
    this.views.set(id, view);
    return view;
  }

  private step(view: View, now: number, dt: number, isBlocked: boolean) {
    const { group } = view;
    const stride = (dt * 1000) / FLIP_MS,
      gap = view.want - view.turn,
      far = Math.abs(gap),
      turned = Math.min(far, stride);
    view.turn += Math.sign(gap) * turned;
    this.show(view, view.turn);
    const isDown = view.want === 0 && isBlocked,
      sinkWanted = Number(isDown),
      quick = dt * 14,
      follow = Math.min(1, quick);
    view.sink += (sinkWanted - view.sink) * follow;

    group.position.copy(view.at);
    group.visible = true;
    const move = view.move;
    if (move) {
      const along = (now - move.since) / move.ms;
      if (along >= 1) view.move = null;
      else if (along < 0) {
        group.position.copy(move.from);
        // 아직 바구니 속이다(자리를 바꾸는 양말은 제자리에서 기다린다)
        group.visible = move.lift < 0.5;
      } else placeAlong(group.position, move, along);
    }
    const flipPhase = view.turn * Math.PI,
      flipWave = Math.sin(flipPhase),
      hopFor = (now - view.hopAt) / HOP_MS,
      isHopping = hopFor > 0 && hopFor < 1,
      hopPhase = hopFor * Math.PI * 2,
      hopSwing = Math.sin(hopPhase),
      hopWave = isHopping ? Math.abs(hopSwing) : 0,
      shakeLeft = view.shakeUntil - now,
      shakePhase = now / 22,
      shakeWave = shakeLeft > 0 ? Math.sin(shakePhase) : 0;
    group.position.y += flipWave * 0.24 + hopWave * 0.16;
    group.position.x += shakeWave * 0.03;
    group.rotation.y = view.yaw + shakeWave * 0.12;
    const squash = 1 - view.sink * 0.3,
      spread = 1 + view.sink * 0.08;
    const across = INSIDE_SIZE * spread,
      thick = INSIDE_FLAT * squash;
    view.ball.scale.set(across, thick, across);
  }

  // 펴진 정도에 맞춰 뭉치와 양말을 바꿔 보인다(반쯤에서 바뀐다)
  private show(view: View, turn: number) {
    const isOpen = turn >= 0.5;
    view.ball.visible = !isOpen;
    view.sock.visible = isOpen;
    const spin = (1 - turn) * Math.PI;
    view.sock.rotation.x = spin;
    view.ball.rotation.x = -turn * Math.PI;
    // 펴질 때 살짝 부풀었다 가라앉는다
    const phase = turn * Math.PI,
      swell = 1 + Math.sin(phase) * 0.18;
    view.sock.scale.setScalar(swell);
  }

  private fly(now: number) {
    if (this.fliers.length === 0) return;
    const landed: Flier[] = [];
    for (const flier of this.fliers) {
      const waited = now - flier.since,
        along = (waited - flier.before) / flier.ms,
        { mesh } = flier;
      if (waited < 0) continue;
      mesh.visible = true;
      if (along >= 1) {
        landed.push(flier);
        continue;
      }
      const [small, big] = flier.grow;
      if (along < 0) {
        const done = waited / flier.before,
          phase = done * Math.PI,
          wave = Math.sin(phase);
        mesh.position.copy(flier.from);
        if (flier.act === "pop") {
          mesh.position.y += wave * 0.14;
          const puffed = 1 + wave * 0.28;
          mesh.scale.setScalar(puffed);
        } else {
          mesh.rotation.x = done * 9;
          mesh.scale.setScalar(small);
        }
        continue;
      }
      const eased = along * along * (3 - 2 * along),
        swing = along * Math.PI,
        arc = Math.sin(swing) * flier.lift,
        size = small + (big - small) * eased;
      this.spot.lerpVectors(flier.from, flier.to, eased);
      mesh.position.copy(this.spot);
      mesh.position.y += arc;
      mesh.rotation.x += 0.3;
      mesh.scale.setScalar(size);
    }
    if (landed.length === 0) return;
    this.fliers = this.fliers.filter((flier) => !landed.includes(flier));
    for (const flier of landed) flier.onLand();
  }
}

/* ─── 내부 ─────────────────────────── */

const SIDE = new THREE.Vector3();
const QUARTER_TURN = Math.PI / 2;

// 옮기는 길 위의 한 점: 부드럽게 떠나 부드럽게 닿고, 가운데서 가장 높이 뜨고 가장 멀리 비켜 간다
function placeAlong(out: THREE.Vector3, move: Move, along: number) {
  const eased = along * along * (3 - 2 * along),
    swing = along * Math.PI,
    wave = Math.sin(swing),
    aside = wave * move.bow;
  SIDE.subVectors(move.to, move.from);
  const { x, z } = SIDE;
  SIDE.set(-z, 0, x).normalize();
  out.lerpVectors(move.from, move.to, eased);
  out.addScaledVector(SIDE, aside);
  out.y += wave * move.lift;
}

// 뒤집힌 양말의 안쪽: 크림색 안감에 고무단의 줄, 색이 다른 뒤꿈치와 발끝 — 무늬는 없어도 한눈에 양말이다
function insideMaterial(): THREE.MeshStandardMaterial {
  const size = PATTERN_SIZE,
    map = drawTexture(size, size, (pen) => {
      pen.fillStyle = INSIDE_OUT;
      pen.fillRect(0, 0, size, size);
      // 고무단(그림의 위가 목이다): 굵은 줄 둘
      pen.fillStyle = SOCK_TRIM;
      const bandTop = size * 0.04,
        bandThick = size * 0.07,
        lineTop = size * 0.16,
        lineThick = size * 0.05;
      pen.fillRect(0, bandTop, size, bandThick);
      pen.fillRect(0, lineTop, size, lineThick);
      // 뒤꿈치(왼쪽 아래)와 발끝(오른쪽)
      pen.beginPath();
      const heelX = size * 0.1,
        heelY = size * 0.9,
        heel = size * 0.24,
        round = Math.PI * 2,
        toeLeft = size * 0.8,
        half = size * 0.5,
        toeWide = size * 0.2;
      pen.arc(heelX, heelY, heel, 0, round);
      pen.fill();
      pen.fillRect(toeLeft, half, toeWide, half);
      // 안감의 솔기
      pen.fillStyle = INSIDE_CUFF;
      const seamTop = size * 0.3,
        seamThick = size * 0.015;
      pen.fillRect(0, seamTop, size, seamThick);
    }),
    material = new THREE.MeshStandardMaterial({ map, roughness: 0.92 });
  material.envMapIntensity = 0.3;
  return material;
}

// 통통한 양말: 양말 모양을 두껍게 밀어 올리고 가장자리를 둥글린 뒤 바닥에 눕힌다. 무늬는 위에서 본 그대로 입힌다
function buildSock(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.08, 1);
  shape.lineTo(0.5, 1);
  shape.lineTo(0.52, 0.56);
  shape.quadraticCurveTo(0.54, 0.46, 0.66, 0.46);
  shape.lineTo(0.8, 0.46);
  shape.absarc(0.8, 0.23, 0.23, QUARTER_TURN, -QUARTER_TURN, true);
  shape.lineTo(0.26, 0);
  shape.quadraticCurveTo(0, 0, 0.03, 0.3);
  shape.lineTo(0.08, 1);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSize: 0.07,
    bevelThickness: 0.09,
    bevelSegments: 3,
    curveSegments: 8,
  });
  const position = geometry.attributes.position,
    uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const u = (position.getX(i) + 0.07) / 1.17,
      v = (position.getY(i) + 0.07) / 1.14;
    uv.setXY(i, u, v);
  }
  geometry.translate(-0.5, -0.5, 0.09);
  geometry.rotateX(-QUARTER_TURN);
  geometry.scale(SOCK_LENGTH, SOCK_LENGTH, SOCK_LENGTH);
  return geometry;
}
