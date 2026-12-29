import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 회색 아기 고양이(식빵 자세의 장난감 모델). 러그 한쪽에 식빵처럼 앉아 내가 헛짚는 것을 센다.
// 걷지 않고 통통 뛰어다닌다: 두 번 헛짚으면 서랍을 뒤져 한 켤레를 꺼내고, 이따금 진짜 짝을 물고 러그를 빙빙 돌며 달아난다. 밑에 양말을 깔고 앉아 번쩍 들리기도 한다

/** 몸의 길이(m) */
const LENGTH = 0.62;
/** 받은 모델의 얼굴이 보는 쪽을 +z 로 돌리는 각(라디안) */
const FRONT = -1.8;
/** 달아날 때 도는 타원(러그 위): 가운데 z · 반지름 x · 반지름 z(m), 빠르기 1 일 때의 각속도(rad/s) */
const LAP_MIDDLE = 0.75,
  LAP_WIDE = 0.98,
  LAP_DEEP = 0.95,
  LAP_TURN = 1.7;
/** 입(문 것이 물리는 자리)은 코끝에서 이만큼 아래·앞에 있다(m) — 턱 높이, 얼굴 앞. 어느 쪽에서 봐도 문 것이 눈·이마에 닿지 않는다 */
const MOUTH_BELOW = 0.062,
  MOUTH_AHEAD = 0.024;
/** 툭 치는 시간(초) */
const BAT_SECONDS = 0.45;

/** 한 번 뛰기 */
interface Hop {
  to: THREE.Vector3;
  seconds: number;
  /** 닿은 뒤 볼 쪽(라디안). null 이면 뛴 쪽을 그대로 본다 */
  face: number | null;
  onLand: (() => void) | null;
}

/** 고양이 */
export class Cat {
  readonly root = new THREE.Group();
  /** 머리 위(세계) — 헛짚은 수 표시가 여기 뜬다 */
  readonly crown = new THREE.Vector3();
  /** 입(세계)과 입에 문 것을 다는 자리 — 주둥이 앞 아래. 몸이 돌고 뛰는 대로 따라간다 */
  readonly mouth = new THREE.Vector3();
  readonly jaw = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly height: number;
  private readonly queue: Hop[] = [];
  private hop: (Hop & { from: THREE.Vector3; t: number }) | null = null;
  private yaw = 0;
  private wantYaw = 0;
  private time = 0;
  /** 툭 치고 남은 시간(초) · 톡 맞아 납작해진 정도 · 약이 오른 정도(0..1) */
  private bat = 0;
  private jolt = 0;
  private mood = 0;
  /** 물고 달아나는 중이면 빠르기와 지금 도는 각 */
  private lap: { speed: number; angle: number; turnIn: number } | null = null;
  /** 번쩍 들렸으면 들린 자리(남의 벡터를 그대로 따라간다)와 늘어진 정도 */
  private held: THREE.Vector3 | null = null;
  private stretch = 0;

  /** scene: 받은 고양이 모델 */
  constructor(scene: THREE.Group) {
    const box = new THREE.Box3().setFromObject(scene),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    // 배가 바닥에, 몸 가운데가 원점에 오게
    const longest = Math.max(size.x, size.z),
      scale = LENGTH / longest;
    scene.position.set(-middle.x, -box.min.y, -middle.z).multiplyScalar(scale);
    scene.scale.setScalar(scale);
    scene.traverse((part) => {
      part.castShadow = true;
      const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (material) material.envMapIntensity = 0.5;
    });
    this.height = size.y * scale;
    const turned = new THREE.Group();
    turned.rotation.y = FRONT;
    turned.add(scene);
    this.body.add(turned);
    const nose = noseOf(turned, this.height);
    this.jaw.position.copy(nose);
    this.jaw.position.y -= MOUTH_BELOW;
    this.jaw.position.z += MOUTH_AHEAD;
    this.body.add(this.jaw);
    this.root.add(this.body);
  }

  /** 뛰고 있거나 뛸 일이 남았나 */
  get isBusy(): boolean {
    return this.hop !== null || this.queue.length > 0;
  }

  /** 그 자리에 바로 둔다(하던 것은 그만둔다) */
  put(at: THREE.Vector3, face = 0) {
    this.queue.length = 0;
    this.hop = null;
    this.lap = null;
    this.held = null;
    this.root.position.copy(at);
    this.yaw = face;
    this.wantYaw = face;
    this.bat = 0;
    this.jolt = 0;
    this.mood = 0;
  }

  /** 그 자리로 한 번 뛴다(앞의 뛰기가 끝난 뒤에). 닿으면 face 를 본다 */
  hopTo(to: THREE.Vector3, seconds: number, face: number | null = 0) {
    const goal = to.clone();
    this.queue.push({ to: goal, seconds, face, onLand: null });
  }

  /** 마지막에 넣은 뛰기가 닿았을 때 할 일 */
  then(onLand: () => void) {
    const last = this.queue.at(-1);
    if (last) last.onLand = onLand;
    else onLand();
  }

  /** 러그를 빙빙 돌며 달아난다(speed 가 크면 빠르고 자주 방향을 바꾼다). 0 이면 그 자리에 얼어붙는다 */
  scamper(speed: number) {
    const { x, z } = this.root.position,
      away = z - LAP_MIDDLE,
      angle = Math.atan2(x, away);
    this.lap = speed > 0 ? { speed, angle, turnIn: 2.2 } : null;
    if (speed > 0) this.queue.length = 0;
  }

  /** 달아나는 중인가 */
  get isLoose(): boolean {
    return this.lap !== null;
  }

  /** 번쩍 들린다: at 을 따라다니며 길게 늘어진다. null 이면 놓는다 */
  carry(at: THREE.Vector3 | null) {
    this.held = at;
    if (at) this.wantYaw = 0;
  }

  /** 몸으로 툭 친다 */
  swat() {
    this.bat = BAT_SECONDS;
  }

  /** 톡 맞았다: 납작해지며 옆으로(dx, dz) 밀려난다 */
  nudge(dx: number, dz: number) {
    this.jolt = 1;
    this.root.position.x += dx;
    this.root.position.z += dz;
  }

  /** 문 것을 안 놓으려고 움찔한다(힘 0..1) — 납작해졌다 돌아오기를 되풀이한다 */
  flinch(force: number) {
    if (this.jolt < 0.1) this.jolt = force * 0.45;
  }

  /** 약이 오른 정도(0..1): 엉덩이를 씰룩거린다 */
  setMood(mood: number) {
    this.mood = mood;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const batLeft = this.bat - dt;
    this.bat = Math.max(0, batLeft);
    this.jolt *= 1 - ease(6, dt);
    const hung = this.held ? 1 : 0;
    this.stretch += (hung - this.stretch) * ease(10, dt);
    this.travel(dt);
    const gap = this.wantYaw - this.yaw,
      sine = Math.sin(gap),
      cosine = Math.cos(gap),
      turn = Math.atan2(sine, cosine);
    this.yaw += turn * ease(12, dt);
    this.arrange();
    this.root.updateMatrixWorld(true);
    this.crown.copy(this.root.position);
    this.crown.y += this.height + 0.08;
    this.jaw.getWorldPosition(this.mouth);
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((part) => {
      const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      mesh.geometry?.dispose();
      mesh.material?.map?.dispose();
      mesh.material?.dispose();
    });
  }

  /* ─── 내부 ─────────────────────────── */

  // 뛰기: 포물선으로 넘어가고, 닿으면 다음 뛰기를 꺼낸다
  private travel(dt: number) {
    if (this.held) {
      this.root.position.copy(this.held);
      return;
    }
    if (this.lap && !this.hop) {
      this.runLap(this.lap, dt);
      return;
    }
    if (!this.hop) {
      const next = this.queue.shift();
      if (!next) return;
      const from = this.root.position.clone();
      this.hop = { ...next, from, t: 0 };
      const dx = next.to.x - from.x,
        dz = next.to.z - from.z;
      if (Math.hypot(dx, dz) > 0.05) this.wantYaw = Math.atan2(dx, dz);
    }
    const hop = this.hop;
    hop.t += REDUCED_MOTION ? 1 : dt / hop.seconds;
    const along = Math.min(1, hop.t),
      span = hop.from.distanceTo(hop.to),
      height = 0.2 + span * 0.24,
      swing = along * Math.PI,
      arc = Math.sin(swing) * height;
    this.root.position.lerpVectors(hop.from, hop.to, along);
    this.root.position.y += arc;
    if (along < 1) return;
    if (hop.face !== null) this.wantYaw = hop.face;
    this.hop = null;
    this.jolt = Math.max(this.jolt, 0.55);
    hop.onLand?.();
  }

  // 달아나기: 러그 위를 타원으로 돌며 통통 뛴다. 빠른 판에서는 이따금 방향을 바꾼다
  private runLap(lap: { speed: number; angle: number; turnIn: number }, dt: number) {
    lap.turnIn -= dt;
    if (lap.turnIn <= 0 && Math.abs(lap.speed) > 1.2) {
      lap.speed = -lap.speed;
      const whimPhase = this.time * 7,
        whim = Math.sin(whimPhase);
      lap.turnIn = 1.6 + Math.abs(whim) * 1.4;
    }
    lap.angle += lap.speed * LAP_TURN * dt;
    const sine = Math.sin(lap.angle),
      cosine = Math.cos(lap.angle),
      bouncePhase = this.time * 13,
      bounceWave = Math.sin(bouncePhase),
      bounce = Math.abs(bounceWave) * 0.14,
      x = sine * LAP_WIDE,
      z = LAP_MIDDLE + cosine * LAP_DEEP;
    this.root.position.set(x, bounce, z);
    const side = Math.sign(lap.speed),
      headX = cosine * side,
      headZ = -sine * side;
    this.wantYaw = Math.atan2(headX, headZ);
  }

  // 몸의 모양: 숨 쉬고, 뛰면 늘어나며 코를 들고, 닿거나 맞으면 납작해지고, 약이 오르면 씰룩거린다
  private arrange() {
    const { time, jolt, mood, hop, body } = this;
    const still = REDUCED_MOTION ? 0.3 : 1;
    const breathPhase = time * 2.4,
      breath = Math.sin(breathPhase) * 0.02;
    const flight = hop ? hop.t : 1,
      flightPhase = flight * Math.PI,
      air = hop ? Math.sin(flightPhase) : 0,
      // 뛰어오를 때는 코를 들고, 내려올 때는 숙인다
      pitchPhase = flight * Math.PI,
      pitch = hop ? -Math.cos(pitchPhase) * 0.45 : 0;
    const tall = 1 + breath + air * 0.16 - jolt * 0.32 + this.stretch * 0.75,
      wide = 1 - air * 0.07 + jolt * 0.2 - this.stretch * 0.12;
    body.scale.set(wide, tall, wide);
    const wigglePhase = time * (3 + mood * 14),
      wiggle = Math.sin(wigglePhase) * (0.03 + mood * 0.14) * still;
    // 툭 치기: 앞으로 몸을 던졌다 돌아온다
    const done = 1 - this.bat / BAT_SECONDS,
      lungePhase = done * Math.PI,
      lunge = this.bat > 0 ? Math.sin(lungePhase) : 0;
    const reach = lunge * 0.16,
      dip = pitch + lunge * 0.3;
    body.position.set(0, 0, reach);
    body.rotation.set(dip, wiggle, 0);
    this.root.rotation.y = this.yaw;
  }
}

/* ─── 내부 ─────────────────────────── */

// 코끝(몸 틀): 모델에서 가장 앞으로 나온 점들의 가운데. 앞발이 아니라 얼굴에서 찾도록 몸 높이의 아래 3할은 보지 않는다
function noseOf(model: THREE.Object3D, height: number): THREE.Vector3 {
  model.updateMatrixWorld(true);
  const spots: THREE.Vector3[] = [],
    at = new THREE.Vector3();
  let front = -Infinity;
  model.traverse((part) => {
    const { geometry } = part as THREE.Mesh;
    if (!geometry) return;
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      at.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      if (at.y < height * 0.3) continue;
      front = Math.max(front, at.z);
      const spot = at.clone();
      spots.push(spot);
    }
  });
  const nose = new THREE.Vector3(),
    tip = spots.filter((spot) => spot.z > front - 0.02),
    share = 1 / Math.max(1, tip.length);
  for (const spot of tip) nose.addScaledVector(spot, share);
  if (tip.length === 0) nose.y = height * 0.5;
  return nose;
}
