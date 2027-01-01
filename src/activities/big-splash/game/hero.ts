import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm, reachHand } from "@/lib/avatar/rig-arm";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { clamp, smooth, swing } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { fade, hump, ramp } from "./beat";
import type { Diver } from "./rules";
import type { Lane } from "./water";
import { BALL, FLOP, TOUCH } from "./rules";

// 내 아바타: 옆모습으로 돈다. 누르면 무릎을 안고 공처럼 말리고, 떼면 차렷으로 쭉 펴진다.
// 배치기를 하면 납작해져 대자로 떠오르고 온몸이 분홍빛이 된다

/** 몸의 크기 배수 */
export const SIZE = 1.22;
/** 옆으로 선 각(rad): 얼굴이 조금 보이게 다 돌지는 않는다 */
const ASIDE = 1.02;
/** 배치기 뒤에 물 위로 떠오르는 때(초) */
const SURFACE = 0.3;
/** 만 채 풍덩 · 배치기 뒤에 고래가 머리로 건져 올리기 시작하는 때(초) */
const SCOOP_BALL = BALL - 0.28,
  SCOOP_FLOP = FLOP - 0.34;
/** 몸이 차지한 자리의 굵기(m): 공중 · 고래 위(벌린 팔까지) · 튜브에 누워(튜브까지) */
const SLIM = 0.55,
  BROAD = 0.85,
  ROUND = 1.2;
/** 잘 들어간 몸이 물속에서 고래 머리에 올라앉는 때와 걸리는 시간(초): 머리끝까지 잠긴 동안 끝난다 */
const BOARD = { at: 0.2, long: 0.17 } as const;
/** 다리를 펴고 선 만큼 몸 가운데가 높다(m) */
const STIFF = 0.17;
/** 거꾸로일 때 발끝을 뒤로 기울이는 각(rad) */
const UNDERSIDE = 0.45;
const PINK = new THREE.Color("#ff2f6e");
const SIDES: readonly ArmSide[] = ["left", "right"],
  /** 팔의 자리(몸 기준): 차렷 · 고래 위에서 균형 · 대자 · 튜브에 끼어 · 튜브에 누워 */
  STRAIGHT = new THREE.Vector3(0.42, -0.9, -0.05),
  BALANCE = new THREE.Vector3(0.9, -0.28, 0.25),
  STAR = new THREE.Vector3(0.96, 0.26, 0.05),
  JAM = new THREE.Vector3(0.94, 0.3, 0.12),
  LOUNGE = new THREE.Vector3(0.9, 0.34, 0.1);

interface Pose {
  /** 말린 정도 · 고래 위에 웅크린 정도 · 대자 · 튜브에 누운 정도(0..1) */
  tuck: number;
  crouch: number;
  star: number;
  lounge: number;
  /** 튜브에 허리가 낀 정도(0..1) */
  jam: number;
}

interface Skin {
  paint: THREE.MeshStandardMaterial;
  color: THREE.Color;
  power: number;
}

/** 내 아바타 */
export class Hero {
  /** 몸 가운데가 원점 */
  readonly pivot = new THREE.Group();
  private readonly turner = new THREE.Group();
  private readonly press = new THREE.Group();
  private readonly skins: Skin[] = [];
  /** 말고 도는 동안 몸을 따라 도는 바람 줄 */
  private readonly trail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** 똑바로 섰을 때 몸 뒤에 켜지는 둥근 빛 */
  private readonly halo = halo();
  private readonly room: Lane = { line: new THREE.Line3(), radius: 0 };
  private blush = 0;
  /** 똑바로 선 몸에 켜지는 불 · 기운 채 떼어 허우적대는 정도(0..1) */
  private glow = 0;
  private panic = 0;
  /** 튜브에 허리가 끼었다 */
  isStuck = false;
  private stretch = 0;
  private stretchSpeed = 0;
  private readonly way = new THREE.Vector3();
  private readonly shin = new THREE.Vector3();
  private readonly ankle = new THREE.Vector3();
  private readonly palm = new THREE.Vector3();
  private readonly facing = new THREE.Quaternion();
  private readonly flat = new THREE.Quaternion();
  private readonly upright = new THREE.Quaternion();
  private readonly hit = new THREE.Quaternion();
  private readonly pose: Pose = { tuck: 0, crouch: 0, star: 0, lounge: 0, jam: 0 };

  constructor(private readonly actor: Actor) {
    this.pivot.add(this.press);
    this.press.add(this.turner);
    this.turner.add(actor.root);
    actor.root.scale.setScalar(SIZE);
    const arcs = [0, 2.1, 4.2].map((turn, i) => {
      const radius = 0.98 + i * 0.1,
        arc = new THREE.TorusGeometry(radius, 0.018, 5, 20, 1.15);
      return arc.rotateZ(turn);
    });
    this.trail = new THREE.Mesh(
      mergeGeometries(arcs),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }),
    );
    for (const arc of arcs) arc.dispose();
    this.pivot.add(this.trail, this.halo);
    actor.root.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      const paints: THREE.Material[] = Array.isArray(each.material)
        ? each.material
        : [each.material];
      for (const paint of paints) {
        if (!(paint instanceof THREE.MeshStandardMaterial)) continue;
        if (this.skins.some((skin) => skin.paint === paint)) continue;
        const color = paint.emissive.clone();
        this.skins.push({ paint, color, power: paint.emissiveIntensity });
      }
    });
    this.reset();
  }

  reset() {
    this.blush = 0;
    this.isStuck = false;
    this.glow = 0;
    this.panic = 0;
    this.tint(0);
    this.stretch = 0;
    this.stretchSpeed = 0;
    this.pivot.visible = true;
    this.pivot.quaternion.identity();
    this.press.scale.setScalar(1);
  }

  /** 떼는 순간 몸이 쭉 늘었다 돌아온다 */
  snap(power = 5) {
    this.stretchSpeed += power;
  }

  /** 켜진 불을 끈다 */
  dim() {
    this.glow = 0;
    this.halo.visible = false;
  }

  /** 튜브에 끼었다: 물속으로 들어가지 못하고 버둥거린다 */
  jam() {
    this.isStuck = true;
  }

  /** 배치기: 그 순간의 몸을 기억하고 물 위에서 얼굴이 위로 가게 구른다 */
  smack() {
    this.blush = 1;
    this.hit.copy(this.pivot.quaternion);
    // 지금 머리가 있는 쪽으로 눕는다
    this.way.set(0, 1, 0).applyQuaternion(this.hit);
    const head = this.way.x >= 0 ? 1 : -1;
    this.lay(head, 0.16, 0.62);
  }

  /** 노는 동안 */
  update(diver: Diver, dt: number, time: number, perch: number) {
    const { phase, since } = diver,
      pull = -this.stretch * 420 - this.stretchSpeed * 17;
    this.stretchSpeed += pull * dt;
    this.stretch += this.stretchSpeed * dt;
    const { pose } = this;
    pose.star = 0;
    pose.lounge = 0;
    pose.crouch = 0;
    pose.tuck = diver.tuck;
    pose.jam = 0;
    if (phase !== "under" && phase !== "sit") this.isStuck = false;
    if (phase === "flop") this.float(since, time, perch);
    else {
      const isPerched = phase === "sit" || phase === "ready";
      let y = diver.y,
        turned = -diver.angle;
      if (isPerched) {
        y = perch;
        turned = 0;
        pose.crouch = 1;
        pose.tuck = 0;
        if (this.isStuck) {
          // 튜브에 낀 몸은 다리를 못 굽혀 뻣뻣이 선다
          pose.crouch = 0.15;
          pose.jam = 1;
          y = perch + STIFF;
        }
      } else if (phase === "under") {
        y = TOUCH - since * 9;
        if (this.isStuck) {
          // 물에 닿을 때 잠깐 버둥대다가, 올라오는 고래 머리에 얹힌다
          const lifted = since > 0.24 ? perch + STIFF : 0;
          y = Math.max(0.45, y, lifted) + swing(since, 22) * 0.06;
          pose.jam = ramp(since, 0, 0.1);
        } else {
          // 물속에서 고래 머리에 올라앉아 같이 떠오른다
          const seated = ramp(since, BOARD.at, BOARD.long);
          y = THREE.MathUtils.lerp(y, perch, seated);
          pose.crouch = seated;
        }
        const turns = diver.angle / Math.PI,
          halves = Math.round(turns),
          upright = halves * Math.PI,
          settled = ramp(since, 0, 0.2);
        turned = -THREE.MathUtils.lerp(diver.angle, upright, settled);
        if (this.isStuck && halves % 2 !== 0) {
          // 거꾸로 낀 몸은 떠오르며 훌쩍 바로 선다
          const flipped = ramp(since, 0.2, 0.2);
          turned -= flipped * Math.PI;
          y += hump(flipped) * 0.5;
        }
      } else if (phase === "ball") {
        // 가라앉았다가 공처럼 퐁 떠오른다
        const sink = since < 0.4 ? -since * 5 : -2 + ramp(since, 0.4, 0.25) * 2.25;
        y = sink + swing(since, 9) * 0.05;
        // 고래가 머리로 건져 올리는 동안 몸을 편다
        const lifted = ramp(since, SCOOP_BALL, 0.22);
        y = THREE.MathUtils.lerp(y, perch, lifted);
        pose.tuck = 1 - lifted;
        pose.crouch = lifted;
        turned = -diver.angle * (1 - ramp(since, 0, 0.4));
      }
      // 기운 채 떼면 팔다리를 허우적댄다
      const isLost = phase === "air" && !diver.isHeld && !diver.isSet && diver.angle > 0.3;
      const wilder = this.panic + dt * 8;
      this.panic = isLost ? Math.min(1, wilder) : 0;
      if (phase === "air") pose.star = this.panic;
      // 고래 머리를 박차는 발끝이 머리 속으로 들어가지 않게
      if (phase === "air") y += 0.12 * (1 - ramp(since, 0.02, 0.15));
      this.pivot.position.set(0, y, 0);
      const leaned = lean(turned);
      this.pivot.rotation.set(leaned, 0, turned);
      this.turner.rotation.y = ASIDE;
      const stretched = 1 + this.stretch,
        tall = clamp(stretched, 0.78, 1.22),
        wide = 1 / Math.sqrt(tall);
      this.press.scale.set(wide, tall, wide);
    }
    // 분홍빛은 떠 있는 동안 가득하고, 다시 쏘아 올려진 뒤 천천히 가신다
    if (phase !== "flop") this.blush = fade(this.blush, 0.55, dt);
    const isLit = phase === "air" && diver.isLit && (diver.isHeld || diver.isSet);
    this.glow = isLit ? 1 : fade(this.glow, 9, dt);
    this.tint(this.blush);
    this.halo.visible = this.glow > 0 && phase === "air";
    // 도는 동안은 은은하게 스치고(번쩍이지 않게), 똑바로 떼면 환하게 남는다
    const isSteady = diver.isSet || diver.isLesson,
      bright = isSteady ? 1 : 0.4;
    this.halo.material.opacity = this.glow * bright;
    this.trail.visible = phase === "air" && diver.tuck > 0.3;
    const streak = isLit ? "#caf15e" : "#ffffff";
    this.trail.material.color.set(streak);
    this.trail.material.opacity = (diver.tuck - 0.3) * 0.9;
    const held = diver.isHeld ? 1 : 0;
    this.shape(time, held);
  }

  /** 물이 들어오지 못하는 자리. 온몸이 물에 잠겼으면 null */
  get lane(): Lane | null {
    const { pivot, pose, room, way } = this,
      { x, y, z } = pivot.position,
      { start, end } = room.line;
    if (y < -0.9) return null;
    if (pose.lounge > 0) {
      // 누운 몸과 튜브를 함께 덮는 둥근 자리
      room.radius = ROUND;
      const top = y - 0.25;
      start.set(x, -2, z);
      end.set(x, top, z);
      return room;
    }
    if (pose.crouch > 0 || this.isStuck) {
      // 고래 위에 선 몸은 머리 위까지 통째로 비운다
      room.radius = BROAD;
      start.set(x, 0, z);
      end.set(x, 9, z);
      return room;
    }
    const half = 0.42 * (1 - pose.tuck * 0.7);
    room.radius = SLIM + pose.star * 0.2;
    way.set(0, half, 0).applyQuaternion(pivot.quaternion);
    start.copy(pivot.position).sub(way);
    end.copy(pivot.position).add(way);
    return room;
  }

  /** 고래가 눌러 담는 만큼 웅크린다 */
  squat(amount: number) {
    // 튜브에 낀 허리는 옆으로 퍼지지 못한다
    const wide = this.isStuck ? 1 : 1 + amount * 0.12,
      tall = 1 - amount * 0.2;
    this.press.scale.set(wide, tall, wide);
  }

  /** 끝: 튜브 위에 벌렁 누워 둥둥. share: 누운 정도 */
  lounge(at: THREE.Vector3, share: number, time: number) {
    const { pose } = this;
    pose.tuck = 0;
    pose.crouch = 0;
    pose.star = 0;
    pose.lounge = 1;
    pose.jam = 0;
    this.lay(-1, 0.34, 0.5);
    this.pivot.quaternion.copy(this.flat);
    const sway = REDUCED_MOTION ? 0 : swing(time, 1.1) * 0.05,
      roll = sway + (1 - share) * 0.5;
    this.pivot.rotateZ(roll);
    this.pivot.position.copy(at);
    this.press.scale.setScalar(1);
    this.trail.visible = false;
    this.halo.visible = false;
    this.turner.rotation.y = 0;
    this.blush = 0;
    this.glow = 0;
    this.tint(0);
    this.shape(time, 0);
  }

  /* ─── 내부 ─────────────────────────── */

  // 물 위의 대자: 물기둥 속으로 꺼졌다가 납작한 채 떠오른다
  private float(since: number, time: number, perch: number) {
    const sunk = since < SURFACE ? since / SURFACE : 1 - ramp(since, SURFACE, 0.16),
      rolled = ramp(since, 0, SURFACE),
      // 고래가 코로 톡 밀면 들썩하고, 곧 머리로 건져 올린다
      push = (since - 0.72) / 0.3,
      poked = hump(push),
      lifted = ramp(since, SCOOP_FLOP, 0.26),
      bob = swing(time, 5) * 0.04,
      floating = 0.3 - sunk * 0.5 + bob + poked * 0.22,
      y = THREE.MathUtils.lerp(floating, perch, lifted),
      z = (0.15 + poked * 0.35) * (1 - lifted),
      unrolled = 1 - rolled;
    this.pivot.position.set(0, y, z);
    this.upright.identity();
    this.pivot.quaternion.slerpQuaternions(this.hit, this.flat, rolled).slerp(this.upright, lifted);
    this.turner.rotation.y = ASIDE * Math.max(unrolled, lifted);
    // 종잇장처럼 얇아졌다가 푸르르 돌아온다
    const after = since - SURFACE,
      calming = -after * 2.2,
      shaking = after * 15,
      wobble = after > 0 ? Math.exp(calming) * Math.cos(shaking) * 0.1 : 0,
      plumped = ramp(since, 0.75, 0.5),
      thin = 0.42 + plumped * 0.58,
      wide = 1.14 - plumped * 0.14 + wobble;
    this.press.scale.set(wide, wide, thin);
    this.pose.tuck = 0;
    this.pose.star = 1 - lifted;
    this.pose.crouch = lifted;
  }

  // 누운 방향: head 쪽으로 머리를 두고, 얼굴은 위를 보며 앞으로 기운다
  private lay(head: number, rise: number, tilt: number) {
    const upX = Math.cos(rise) * head,
      upY = Math.sin(rise),
      faceY = Math.cos(tilt),
      faceZ = Math.sin(tilt),
      up = new THREE.Vector3(upX, upY, 0),
      face = new THREE.Vector3(0, faceY, faceZ),
      along = -face.dot(up);
    face.addScaledVector(up, along).normalize();
    const side = new THREE.Vector3().crossVectors(up, face),
      turn = new THREE.Matrix4().makeBasis(side, up, face);
    this.flat.setFromRotationMatrix(turn);
  }

  private tint(amount: number) {
    for (const { paint, color, power } of this.skins) {
      paint.emissive.copy(color).lerp(PINK, amount);
      paint.emissiveIntensity = THREE.MathUtils.lerp(power, 0.55, amount);
    }
  }

  private shape(time: number, held: number) {
    const { rig, root } = this.actor;
    if (!rig) return;
    const { tuck, crouch, star, lounge, jam } = this.pose,
      lively = REDUCED_MOTION ? 0 : 1,
      open = 1 - tuck,
      flutter = swing(time, 15) * lively,
      sway = swing(time, 1.8) * lively;
    // 말면 몸의 가운데가 배 앞으로 옮겨 간다: 그 점을 축으로 돈다
    const rootY = -BODY_CENTER * SIZE - tuck * 0.05,
      rootZ = -tuck * 0.2;
    root.position.set(0, rootY, rootZ);
    rig.hold.position.set(0, 0, 0);
    const hips = -tuck * 0.15 - crouch * 0.2,
      spine = -tuck * 0.55 - crouch * 0.12 + open * 0.02 + lounge * 0.1,
      neck = -tuck * 0.2 + crouch * 0.15,
      nod = -tuck * 0.25 + crouch * (0.18 + held * 0.1) - lounge * 0.2,
      shiver = star * flutter * 0.03;
    poseBone(rig, "Hips", hips, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", neck, 0);
    poseBone(rig, "Head", nod, 0, shiver);
    const thigh = tuck * 2.2 + crouch * 0.95 + lounge * 0.5,
      apart = 0.03 - tuck * 0.17 + crouch * 0.22 + star * 0.5 + lounge * 0.04,
      knee = -tuck * 2.35 - crouch * 1.35 + lounge * 0.05,
      kick = (star * 0.05 + jam * 0.12) * flutter,
      leftThigh = thigh + kick,
      rightThigh = thigh - kick + lounge * 0.12,
      leftKnee = knee - lounge * (0.12 + sway * 0.08),
      rightKnee = knee - lounge * (0.2 - sway * 0.08);
    poseBone(rig, "LeftUpLeg", leftThigh, apart);
    poseBone(rig, "RightUpLeg", rightThigh, -apart);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    // 편 몸은 발끝까지 편다
    const toe = (open - crouch) * 0.55 * (1 - star) * (1 - lounge) + crouch * 0.4;
    poseBone(rig, "LeftFoot", toe, 0);
    poseBone(rig, "RightFoot", toe, 0);
    root.updateWorldMatrix(true, true);
    const bend = 0.06 + lounge * 0.25;
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way.copy(STRAIGHT).lerp(BALANCE, crouch).lerp(STAR, star);
      this.way.lerp(JAM, jam).lerp(LOUNGE, lounge);
      this.way.y += (crouch * 0.12 + star * 0.05 + jam * 0.15) * flutter * sign * 0.6;
      this.way.x *= sign;
      pointArm(rig, side, this.way, bend);
      if (tuck > 0.01) this.hug(rig, side, tuck);
    }
    followHand(rig);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }

  // 두 손으로 정강이를 안는다. share: 차렷에서 안기까지 온 정도
  private hug(rig: Rig, side: ArmSide, share: number) {
    const name = side === "left" ? "Left" : "Right",
      knee = rig.B[`${name}Leg`],
      foot = rig.B[`${name}Foot`],
      hand = rig.B[`${name}Hand`];
    if (!knee || !foot || !hand) return;
    knee.getWorldPosition(this.shin);
    foot.getWorldPosition(this.ankle);
    this.shin.lerp(this.ankle, 0.45);
    // 살이 아니라 뼈의 자리라서, 정강이 바깥 겉면으로 옮긴다
    const out = side === "left" ? 0.065 : -0.065;
    rig.tiltG.getWorldQuaternion(this.facing);
    this.way.set(out, 0, 0).applyQuaternion(this.facing);
    this.shin.add(this.way);
    hand.getWorldPosition(this.palm);
    this.palm.lerp(this.shin, share);
    reachHand(rig, side, this.palm);
  }
}

/* ─── 내부 ─────────────────────────── */

// 거꾸로 선 만큼 발끝을 화면 뒤로 기울인다: 카메라가 조금 내려다보므로 그대로면 치마 밑이 보인다
function lean(turned: number): number {
  const down = 0.3 - Math.cos(turned),
    share = smooth(down);
  return -share * UNDERSIDE;
}

// 가운데가 밝고 가장자리로 사라지는 라임 빛
function halo(): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d");
  if (pen) {
    const light = pen.createRadialGradient(64, 64, 8, 64, 64, 64);
    light.addColorStop(0, "rgba(226, 255, 120, 1)");
    light.addColorStop(0.62, "rgba(202, 241, 94, .85)");
    light.addColorStop(0.72, "rgba(202, 241, 94, .35)");
    light.addColorStop(1, "rgba(202, 241, 94, 0)");
    pen.fillStyle = light;
    pen.fillRect(0, 0, 128, 128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const paint = new THREE.SpriteMaterial({ map, depthWrite: false }),
    sprite = new THREE.Sprite(paint);
  sprite.scale.setScalar(3.4);
  sprite.position.z = -0.9;
  sprite.renderOrder = -1;
  return sprite;
}
