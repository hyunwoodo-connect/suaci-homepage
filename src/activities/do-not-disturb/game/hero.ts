import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";

import { PHONE_CASE, PHONE_LENS, PHONE_SCREEN } from "./palette";
import type { SitPose } from "./poses";
import { CALM, LOUNGE, POSE_KEYS, SHOCK, STRETCH, TENSE } from "./poses";
import { SEAT } from "./room";
import { join, part } from "./solid";

// 소파의 사람: 사이트의 내 아바타가 지금 차림 그대로 앉아 폰을 붙들고 있다. 알림에 시달릴 때는 웅크려 다리를 떨고,
// 끌수록 등받이에 기대 다리를 뻗는다. 반가운 것을 그으면 두 팔을 번쩍 들고, 다 끄면 폰을 뒤로 던지고 늘어진다

/** 몸짓: 앉아 있기 · 반가운 것을 그어 놀람 · 다 끄고 기지개 · 늘어지기 */
export type HeroAct = "sit" | "shock" | "stretch" | "lounge";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 얼마나 편해졌나(0..1) */
  calm: number;
}

/** 사람의 크기(배) — 소파에 앉아도 화면에서 잘 보이게 */
const SIZE = 1.12;
/** 엉덩이뼈에서 앉은 면까지(m) */
const SIT_DEPTH = 0.13;
/** 엉덩이 뼈를 못 찾았을 때의 높이, 카메라 구멍이 우리를 보게 눕히는 돌림 */
const HIP_GUESS = 0.6 * SIZE,
  LENS_TURN = [Math.PI / 2, 0, 0] as const;
/** 목에서 머리 위(말풍선 자리)까지(m) */
const HEAD_ROOM = 0.62;
/** 다리 떠는 빠르기(라디안/초) */
const JITTER = 31;
/** 폰이 던져지는 속도(m/s)와 떨어지는 빠르기(m/s²) */
const TOSS = new THREE.Vector3(0.9, 3.6, -1.5),
  TOSS_GRAVITY = 7;

/** 내 아바타와 폰 */
export class Hero {
  readonly root: THREE.Group;
  /** 폰의 자리와 머리 위(말풍선이 오는 자리) */
  readonly phoneSpot = new THREE.Vector3(0, 0.95, 0.4);
  readonly headSpot = new THREE.Vector3(0, 1.4, 0);
  /** 엉덩이를 축으로 몸을 눕히는 자리 */
  private readonly seat = new THREE.Group();
  private readonly phone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly flash: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly now: SitPose = { ...TENSE };
  private readonly hipHeight: number;
  private readonly palms: { left: SkinPoint[]; right: SkinPoint[] } | null;
  private time = 0;
  /** 움찔(알림이 튀어나올 때)·끄덕(껐을 때)의 남은 세기(0..1) */
  private jolt = 0;
  private nod = 0;
  private buzz = 0;
  /** 던져진 폰의 속도. 손에 있으면 null */
  private tossed: THREE.Vector3 | null = null;
  private readonly palmL = new THREE.Vector3();
  private readonly palmR = new THREE.Vector3();

  constructor(private readonly actor: Actor) {
    this.root = new THREE.Group();
    const { rig } = actor;
    actor.root.scale.setScalar(SIZE);
    this.seat.add(actor.root);
    this.root.add(this.seat);
    actor.root.updateMatrixWorld(true);
    const hips = rig?.B.Hips;
    this.hipHeight = hips ? hips.getWorldPosition(this.palmL).y : HIP_GUESS;
    actor.root.position.y = -this.hipHeight;
    this.palms = rig
      ? { left: handSkinPoints(rig, rig.leftDir), right: handSkinPoints(rig, -rig.leftDir) }
      : null;
    this.phone = createPhone();
    const halo = new THREE.CircleGeometry(0.12, 24);
    const glow = new THREE.MeshBasicMaterial({
      color: PHONE_SCREEN,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flash = new THREE.Mesh(halo, glow);
    this.root.add(this.phone, this.flash);
  }

  /** 알림이 튀어나왔다·놓쳤다: 폰이 부르르 떨고 사람이 움찔한다 */
  startle(power: number) {
    this.jolt = Math.max(this.jolt, power);
    this.buzz = 1;
  }

  /** 껐다: 고개를 까딱한다 */
  cheer(power: number) {
    this.nod = Math.max(this.nod, power);
  }

  /** 폰을 등 뒤로 던진다 */
  toss() {
    if (!this.tossed) this.tossed = TOSS.clone();
  }

  /** 폰을 다시 손에 쥔다(판을 새로 시작할 때) */
  reset() {
    this.tossed = null;
    this.phone.visible = true;
    this.jolt = 0;
    this.nod = 0;
    Object.assign(this.now, TENSE);
  }

  /** 한 프레임 */
  update({ dt, act, calm }: HeroFrame) {
    this.time += dt;
    this.jolt *= 1 - ease(7, dt);
    this.nod *= 1 - ease(6, dt);
    this.buzz *= 1 - ease(9, dt);
    const target = targetOf(act),
      rate = act === "shock" ? 16 : act === "sit" ? 5 : 6,
      blend = ease(rate, dt);
    for (const key of POSE_KEYS) {
      const wanted = target ? target[key] : TENSE[key] + (CALM[key] - TENSE[key]) * calm;
      this.now[key] += (wanted - this.now[key]) * blend;
    }
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    // 손에 든 것(가방 등)은 내려놓는다 — 두 손은 폰의 것이다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    const tension = act === "sit" ? 1 - calm : 0;
    this.pose(rig, tension);
    this.holdPhone(rig, dt, act);
  }

  /** 치운다 */
  dispose() {
    this.phone.geometry.dispose();
    this.phone.material.dispose();
    this.flash.geometry.dispose();
    this.flash.material.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private pose(rig: Rig, tension: number) {
    const pose = this.now,
      { time } = this,
      side = rig.leftDir;
    // 숨·다리 떨기·발 까딱임·몸 떨림의 박자
    const breathAt = time * 2.1,
      jitterAt = time * JITTER,
      swingAt = time * 2.6,
      shiverAt = time * 43,
      nodAt = this.nod * Math.PI;
    const breath = Math.sin(breathAt) * 0.025,
      flinch = this.jolt * 0.12,
      nod = Math.sin(nodAt) * 0.3,
      shrug = this.jolt * 0.2;
    // 시달릴 때는 한쪽 다리를 달달 떨고, 편해지면 두 발을 까딱인다
    const loose = 1 - tension,
      jitter = Math.sin(jitterAt) * 0.07 * tension,
      swing = Math.sin(swingAt) * 0.16 * loose;
    const seatY = SEAT.y + SIT_DEPTH + flinch * 0.25,
      seatZ = SEAT.z + pose.slide;
    this.seat.position.set(0, seatY, seatZ);
    this.seat.rotation.x = -pose.recline;
    this.actor.tilt.rotation.z = Math.sin(shiverAt) * 0.012 * this.jolt;
    const spine = pose.lean + breath - flinch,
      head = pose.head + nod + flinch;
    poseBone(rig, "Hips", 0, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    poseBone(rig, "Head", head, 0, pose.look);
    const spread = pose.spread * side,
      thighR = pose.thighR + jitter,
      kneeL = pose.kneeL + swing,
      kneeR = pose.kneeR - swing - jitter;
    poseBone(rig, "LeftUpLeg", pose.thighL, spread);
    poseBone(rig, "RightUpLeg", thighR, -spread);
    poseBone(rig, "LeftLeg", kneeL, 0);
    poseBone(rig, "RightLeg", kneeR, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    const armL = pose.armL + shrug,
      armR = pose.armR + shrug,
      dropL = pose.dropL * side,
      dropR = -pose.dropR * side,
      inL = pose.inL * side,
      inR = -pose.inR * side;
    poseBone(rig, "LeftArm", armL, dropL, inL);
    poseBone(rig, "RightArm", armR, dropR, inR);
    poseBone(rig, "LeftForeArm", pose.elbowL, 0);
    poseBone(rig, "RightForeArm", pose.elbowR, 0);
  }

  // 폰은 두 손바닥 사이에 둔다(뼈가 아니라 보이는 손의 살을 따라간다). 던져진 뒤에는 혼자 날아간다
  private holdPhone(rig: Rig, dt: number, act: HeroAct) {
    const { phone, flash, tossed } = this;
    if (tossed) {
      tossed.y -= TOSS_GRAVITY * dt;
      phone.position.addScaledVector(tossed, dt);
      phone.rotation.x -= dt * 11;
      if (phone.position.y < 0.3) phone.visible = false;
      flash.material.opacity = 0;
      return;
    }
    if (!this.palms) return;
    this.root.updateMatrixWorld(true);
    palmCenter(rig, this.palms.left, this.palmL);
    rig.av.localToWorld(this.palmL);
    palmCenter(rig, this.palms.right, this.palmR);
    rig.av.localToWorld(this.palmR);
    // 편해지면 한 손(오른손)으로만 든다
    const eased = this.now.slide / CALM.slide,
      held = act === "sit" && eased < 1 ? 0.5 * (1 - eased) : 0,
      both = act === "sit" ? held : 0.5;
    phone.position.copy(this.palmR).lerp(this.palmL, both);
    phone.position.y += 0.07;
    const tremble = this.time * 70,
      shake = Math.sin(tremble) * 0.25 * this.buzz;
    phone.rotation.set(-0.35, 0, shake);
    this.phoneSpot.copy(phone.position);
    flash.position.copy(phone.position);
    flash.position.z += 0.03;
    flash.material.opacity = this.buzz * 0.45;
    const spread = 0.6 + (1 - this.buzz) * 0.9;
    flash.scale.setScalar(spread);
    const head = rig.B.Head;
    if (head) head.getWorldPosition(this.headSpot);
    this.headSpot.y += HEAD_ROOM;
  }
}

/* ─── 내부 ─────────────────────────── */

function targetOf(act: HeroAct): SitPose | null {
  if (act === "shock") return SHOCK;
  if (act === "stretch") return STRETCH;
  if (act === "lounge") return LOUNGE;
  return null;
}

// 폰: 둥근 몸에 불 켜진 화면(사람 쪽)과 카메라 구멍(우리 쪽)
function createPhone(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const body = new RoundedBoxGeometry(0.115, 0.21, 0.022, 3, 0.011),
    screen = new THREE.BoxGeometry(0.098, 0.19, 0.004),
    lens = new THREE.CylinderGeometry(0.014, 0.014, 0.006, 12);
  const geometry = join([
    part(body, PHONE_CASE),
    part(screen, PHONE_SCREEN, { at: [0, 0, -0.011] }),
    part(lens, PHONE_LENS, { at: [-0.03, 0.07, 0.012], turn: LENS_TURN }),
  ]);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
  const phone = new THREE.Mesh(geometry, material);
  phone.castShadow = true;
  return phone;
}
