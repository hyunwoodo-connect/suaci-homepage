import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 회색 아기 고양이(식빵 자세의 장난감 모델). 처음에는 침대에 엎드려 있다가, 세 켤레를 넣으면 서랍장 위로 올라가 지켜본다.
// 걷지 않고 통통 뛰어다닌다: 서랍을 뒤져 한 켤레를 꺼내고, 양말 두 장을 몸으로 툭 쳐서 자리를 바꾸고, 마지막 양말 위에 식빵처럼 앉는다

/** 몸의 길이(m) */
const LENGTH = 0.62;
/** 받은 모델의 얼굴이 보는 쪽을 +z 로 돌리는 각(라디안) */
const FRONT = -1.8;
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
  /** 머리 위(세계) — 놓친 수 표시가 여기 뜬다 */
  readonly crown = new THREE.Vector3();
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
    const tall = 1 + breath + air * 0.16 - jolt * 0.32,
      wide = 1 - air * 0.07 + jolt * 0.2;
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
