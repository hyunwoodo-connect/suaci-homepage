import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { AssetLoader } from "@/lib/asset-kit/load";
import type { Manifest } from "@/lib/asset-kit/manifest";
import { legacyAvatar } from "@/lib/avatar/legacy-record";
import { AvatarModels } from "@/lib/avatar/models";
import { ease } from "@/lib/avatar/motion";
import type { Locks } from "@/lib/avatar/outfit";
import { blankOutfit } from "@/lib/avatar/outfit-shader";
import { AVATAR_BODY } from "@/lib/avatar/parts";
import { AvatarProfile } from "@/lib/avatar/profile";
import { LocalAvatarStore } from "@/lib/avatar/record";
import type { RigHandle } from "@/lib/avatar/rig";
import type { Rig } from "@/lib/avatar/rig-body";
import { measureRig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import { stripSlot, wearPart } from "@/lib/avatar/rig-wear";
import { Wardrobe } from "@/lib/avatar/wardrobe";

import { INK, LIME } from "./palette";

// 퇴근하는 사람: 사이트의 내 아바타가 지금 차림 그대로 나온다. 틈에서는 떠다니지만 여기서는 살금살금 걷고,
// 숨을 때는 어디선가 떨어진 종이 상자를 뒤집어쓴다(상자 밑으로 신발만 보인다)

/** 몸짓: 서 있기 · 걷기 · 상자 쓰기 · 들켜서 굳기 · 신나서 뛰기 */
export type HeroAct = "idle" | "walk" | "hide" | "caught" | "cheer";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 이번 프레임에 걸은 길이(m) — 발은 간 만큼만 움직인다 */
  moved: number;
  /** 상자를 보고 있는 눈이 있나(상자가 바르르 떤다) */
  isWatched: boolean;
}

/** 발에서 몸 가운데까지(m) — 아바타의 키는 1.5 로 맞춰져 온다 */
const BODY_CENTER = 0.75;
/** 1m 걷는 동안 도는 걸음의 각(라디안) */
const STRIDE = 4.1;
/** 상자의 크기(m)와, 기다리는 높이 */
const BOX_WIDTH = 0.98,
  BOX_HEIGHT = 1.02,
  BOX_WAIT = 2.1;
/** 상자가 떨어지는 빠르기와 걷히는 빠르기(초당) */
const BOX_DROP = 26,
  BOX_RAISE = 15;
/** 숨을 때 쪼그라드는 만큼 */
const CROUCH = 0.36;

/** 내 아바타와 상자 */
export class Hero {
  readonly root = new THREE.Group();
  /** 기록을 읽어 차림이 정해졌다(그 뒤에 assetKeys 를 부른다) */
  readonly ready: Promise<void>;
  private readonly tilt = new THREE.Group();
  private readonly box: THREE.Mesh<RoundedBoxGeometry, THREE.MeshStandardMaterial>;
  private readonly models: AvatarModels;
  private readonly wardrobe: Wardrobe;
  private rig: Rig | null = null;
  private stride = 0;
  private time = 0;
  /** 상자를 얼마나 썼나(0..1)·걷기와 신남이 몸에 밴 정도(0..1) */
  private cover = 1;
  private walk = 0;
  private cheer = 0;

  constructor(manifest: Manifest, loader: AssetLoader, locks: () => Locks) {
    const outfit = blankOutfit();
    this.models = new AvatarModels(manifest, loader, outfit);
    const waiting: ((handle: RigHandle) => void)[] = [];
    this.models.when(AVATAR_BODY, (body) => {
      const rig = measureRig(body, { tiltG: this.tilt, standIns: [] });
      this.rig = rig;
      body.traverse((c) => {
        c.castShadow = true;
      });
      const handle: RigHandle = {
        hold: rig.hold,
        // 몸짓은 이 게임의 것을 쓴다(아래 pose) — 옷장은 끼우고 빼기만 부른다
        pose: () => {},
        wear: (key) => wearPart(rig, this.models, key),
        strip: (slot) => stripSlot(rig, slot),
      };
      for (const cb of waiting) cb(handle);
    });
    const store = new LocalAvatarStore();
    const profile = new AvatarProfile(store, legacyAvatar);
    const owner = { whenRig: (cb: (handle: RigHandle) => void) => void waiting.push(cb) };
    this.wardrobe = new Wardrobe(outfit, owner, profile, {
      dressNewcomer: true,
      rand: () => Math.random(),
      locks,
    });
    this.wardrobe.useLoader(loader);
    this.ready = this.wardrobe.ready;
    this.tilt.position.y = BODY_CENTER;
    this.box = createBox();
    this.root.add(this.tilt, this.box);
  }

  /** 첫 화면에 받을 것: 몸과 지금 차림(보드는 빼고 걷는다) */
  assetKeys(): string[] {
    const { board } = this.wardrobe.look;
    const worn = this.wardrobe.assetKeys().filter((key) => key !== board);
    return [AVATAR_BODY, ...worn];
  }

  /** 받은 모델을 넘긴다 */
  deliver(key: string, scene: THREE.Group) {
    this.models.deliver(key, scene);
  }

  /** 몸이 왔나(없으면 게임을 열 수 없다) */
  get hasBody(): boolean {
    return this.rig !== null;
  }

  /** 한 프레임 */
  update({ dt, act, moved, isWatched }: HeroFrame) {
    this.time += dt;
    this.stride += moved * STRIDE;
    const isHiding = act === "hide";
    const rate = isHiding ? BOX_DROP : BOX_RAISE;
    this.cover += (Number(isHiding) - this.cover) * ease(rate, dt);
    this.walk += (Number(act === "walk") - this.walk) * ease(14, dt);
    this.cheer += (Number(act === "cheer") - this.cheer) * ease(10, dt);
    this.placeBox(isWatched && isHiding);
    const rig = this.rig;
    if (!rig) return;
    // 판이 바닥에 끌리므로 보드를 고른 사람도 걷는 동안은 내려놓는다
    const board = rig.worn.board;
    if (board) board.visible = false;
    const crouch = 1 - CROUCH * this.cover;
    this.tilt.scale.set(1, crouch, 1);
    const strideWave = Math.sin(this.stride);
    const step = Math.abs(strideWave) * 0.07 * this.walk;
    const jumpPhase = this.time * 9;
    const jumpWave = Math.sin(jumpPhase);
    const jump = Math.abs(jumpWave) * 0.22 * this.cheer;
    this.tilt.position.y = BODY_CENTER * crouch + step + jump;
    const shiverPhase = this.time * 55;
    const shiver = act === "caught" ? Math.sin(shiverPhase) * 0.02 : 0;
    this.tilt.position.x = shiver;
    this.pose(rig, act === "caught");
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.box.geometry.dispose();
    this.box.material.map?.dispose();
    this.box.material.dispose();
    this.models.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 상자: 숨으면 머리 위에서 떨어져 덮고, 걸으면 위로 튕겨 사라진다
  private placeBox(isShaking: boolean) {
    const { box, cover } = this;
    box.visible = cover > 0.04;
    const shakePhase = this.time * 48;
    const shake = isShaking ? Math.sin(shakePhase) * 0.018 : 0;
    const height = BOX_HEIGHT / 2 + 0.1 + (1 - cover) * BOX_WAIT;
    box.position.set(shake, height, 0);
    const size = 0.35 + 0.65 * cover;
    // 덮는 순간 살짝 눌렸다 편다
    const landing = cover * Math.PI,
      settle = Math.sin(landing) * 0.16;
    const wide = size * (1 + settle),
      tall = size * (1 - settle);
    box.scale.set(wide, tall, wide);
    box.rotation.y = (1 - cover) * 0.9 + shake;
  }

  // 살금살금: 무릎을 높이 들고 팔을 앞뒤로 젓는다. 들키면 두 팔을 번쩍 들고 굳는다
  private pose(rig: Rig, isCaught: boolean) {
    const { walk, cheer } = this;
    const swing = Math.sin(this.stride) * walk;
    const breathPhase = this.time * 2.2,
      breath = Math.sin(breathPhase) * 0.03;
    const lean = -0.16 * walk;
    poseBone(rig, "Hips", lean, 0);
    poseBone(rig, "Spine01", breath, 0);
    poseBone(rig, "neck", 0, 0);
    const nod = 0.1 * walk + (isCaught ? 0.25 : 0);
    poseBone(rig, "Head", nod, 0);
    const lift = 0.18 * walk;
    const leftThigh = swing * 0.75 + lift,
      rightThigh = -swing * 0.75 + lift;
    poseBone(rig, "LeftUpLeg", leftThigh, 0);
    poseBone(rig, "RightUpLeg", rightThigh, 0);
    const bend = Math.cos(this.stride) * walk;
    const leftKnee = -0.25 * walk - Math.max(0, bend) * 1.0,
      rightKnee = -0.25 * walk - Math.max(0, -bend) * 1.0;
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    // 팔: 양수면 내리고 음수면 든다
    const up = isCaught ? 1 : cheer;
    const wavePhase = this.time * 14,
      wave = Math.sin(wavePhase) * 0.25 * cheer;
    const drop = 0.95 * (1 - up) - 1.15 * up;
    const leftSide = (drop + wave) * rig.leftDir,
      rightSide = -(drop - wave) * rig.leftDir;
    const leftArm = -swing * 0.7,
      rightArm = swing * 0.7;
    poseBone(rig, "LeftArm", leftArm, leftSide);
    poseBone(rig, "RightArm", rightArm, rightSide);
    const elbow = 0.55 * walk + 0.15;
    poseBone(rig, "LeftForeArm", elbow, 0);
    poseBone(rig, "RightForeArm", elbow, 0);
    followHand(rig);
  }
}

/* ─── 내부 ─────────────────────────── */

// 종이 상자: 회색 골판지에 라임 테이프. 여섯 면이 같은 그림을 쓴다
function createBox(): THREE.Mesh<RoundedBoxGeometry, THREE.MeshStandardMaterial> {
  const size = 256;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#b7bbb8";
    pen.fillRect(0, 0, size, size);
    pen.fillStyle = "rgba(40,60,50,.10)";
    for (let x = 0; x < size; x += 8) pen.fillRect(x, 0, 3, size);
    pen.fillStyle = LIME;
    const tape = size / 2 - 23;
    pen.fillRect(tape, 0, 46, size);
    pen.fillStyle = INK;
    // 이쪽이 위: 화살표 둘
    for (const x of [44, 78]) {
      const left = x - 13,
        right = x + 13,
        stem = x - 4;
      pen.beginPath();
      pen.moveTo(x, 170);
      pen.lineTo(right, 190);
      pen.lineTo(left, 190);
      pen.fill();
      pen.fillRect(stem, 188, 8, 26);
    }
    pen.fillRect(30, 220, 62, 5);
    pen.beginPath();
    pen.roundRect(166, 62, 62, 20, 10);
    pen.fill();
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new RoundedBoxGeometry(BOX_WIDTH, BOX_HEIGHT, BOX_WIDTH, 3, 0.05);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85 });
  // 방의 반사까지 받으면 초록 채널이 먼저 차서 라임 테이프가 누렇게 뜬다
  material.envMapIntensity = 0.15;
  const box = new THREE.Mesh(geometry, material);
  box.castShadow = true;
  box.receiveShadow = true;
  return box;
}
