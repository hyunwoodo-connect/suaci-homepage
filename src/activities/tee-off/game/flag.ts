import * as THREE from "three";

import { smooth, swing } from "@/lib/game-kit/maths";
import { drawTexture, Solid } from "@/lib/game-kit/solid";
import { INK } from "@/lib/game-kit/theme";

import type { Spot } from "./course";
import { CUP } from "./ground";
import { QUARTER, ROUND, share } from "./measure";

// 구멍 뒤에 꽂힌 번호 깃발. 공이 다가오면 들려서 비키고, 들어가면 신나게 흔들린다

/** 깃대 끝의 높이 · 깃발 천의 가로세로(m) */
const POLE = 2.05,
  CLOTH = { wide: 1, tall: 0.84 } as const;
/** 깃대가 공을 비키기 시작하는 거리(공의 겉에서, m) · 공의 꼭대기와 띄우는 틈(m) */
const DODGE = 1.5,
  CLEAR = 0.16;
/** 내려다보는 눈길이 1m 마다 내려가는 높이 · 깃발 옆으로 더 보는 폭(m) · 깃발이 접히는 빠르기(초당) */
const SLANT = 1.31,
  BESIDE = 0.35,
  FOLD = 14;
/** 깃발이 비켜 주는 거리(m) */
const SHY = 2.1;
/** 들어간 뒤 깃발이 물러나는 때(초): 공이 다시 솟기 전이다 · 떠난 공이 이만큼(m) 멀어지면 다시 선다 */
const BOW = 0.28,
  GONE = 4;

/** 깃발이 비켜야 하는 공: 세계의 자리와 반지름 */
export interface Passer {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** 깃발 하나 */
export class Flag {
  readonly root = new THREE.Group();
  /** 천 — 끝 장면에서 이불이 된다 */
  readonly cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly pole: THREE.Mesh;
  private readonly knob: THREE.Mesh;
  private isWide = false;
  /** 접힌 정도: 공이 뒤로 가면 얼굴 앞을 비킨다 · 들린 정도 · 신난 정도(1 → 0) */
  private folded = 0;
  private raised = 0;
  private cheer = 0;
  /** 공이 들어간 지(초). 물러나 있지 않으면 -1 */
  private bowing = -1;

  constructor(toy: THREE.Material, number: number, color: string, [cupX, cupY]: Spot) {
    this.cloth = flagCloth(number, color);
    this.cloth.position.x = 0.04;
    // 길이 1 로 만들어 늘였다 줄인다
    this.pole = new Solid().tube(0.045, 0.045, 1, "#ffffff", { at: [0, 0.5, 0] }).mesh(toy);
    this.knob = new Solid().ball(0.085, "#ffd23f").mesh(toy);
    this.root.add(this.pole, this.knob, this.cloth);
    // 구멍 뒤쪽 가장자리에 꽂는다: 들어오는 공을 가리지 않는다
    const behind = -cupY - CUP * 0.72;
    this.root.position.set(cupX, 0, behind);
  }

  /** 시연에서 흔들리던 깃발을 처음으로 되돌린다 */
  calm() {
    this.cheer = 0;
    this.raised = 0;
    this.bowing = -1;
  }

  /** 들어갔다: 신나게 흔들린다. isLast 가 아니면 공이 솟아 나갈 길에서 잠깐 물러난다 */
  celebrate(isLast: boolean) {
    this.cheer = 1;
    this.bowing = isLast ? -1 : 0;
  }

  /** 숫자가 카메라를 본다 */
  face(isWide: boolean) {
    this.isWide = isWide;
    this.root.rotation.order = "YXZ";
    this.root.rotation.y = isWide ? QUARTER : 0;
  }

  /** near: 공에서 구멍까지의 거리, offset: 섬이 뒤로 밀린 z */
  update(near: number, ball: Passer, offset: number, dt: number, time: number) {
    const goal = near < SHY ? 1 : 0,
      step = dt * 9,
      calmer = this.cheer - dt * 0.9;
    if (this.bowing >= 0) this.bowing += dt;
    this.raised += (goal - this.raised) * Math.min(1, step);
    this.cheer = Math.max(0, calmer);
    this.root.rotation.z = swing(time, 16) * this.cheer * 0.12;
    this.cloth.rotation.y = swing(time, 2.6) * 0.16 - 0.1;
    this.dodge(ball, offset, dt);
  }

  /* ─── 내부 ─────────────────────────── */

  // 공이 지나갈 때 깃대는 밑동을 공의 꼭대기 위로 뽑아 올리고, 천도 그 위에 뜬다. 공의 자리만으로 정해지므로 늦는 일이 없다
  private dodge({ x, y, z, r }: Passer, offset: number, dt: number) {
    const { position } = this.root,
      dx = x - position.x,
      dz = z - offset - position.z,
      // 천이 뻗은 쪽으로, 그리고 그 옆으로 얼마나 떨어졌나
      ahead = this.isWide ? -dz : dx,
      aside = this.isWide ? dx : dz,
      past = ahead - share(ahead, 0, CLOTH.wide) * CLOTH.wide,
      top = y + r + CLEAR,
      toPole = Math.hypot(dx, dz) - r - 0.1,
      toCloth = Math.hypot(past, aside) - r - 0.2,
      nearPole = share(toPole, DODGE, 0),
      nearCloth = share(toCloth, DODGE, 0),
      wantedFoot = top * smooth(nearPole),
      wantedHem = (top + 0.15) * smooth(nearCloth),
      foot = Math.max(-0.05, wantedFoot),
      usual = POLE - CLOTH.tall + this.raised * 0.3,
      above = foot + 0.1,
      hem = Math.max(usual, wantedHem, above),
      high = hem + CLOTH.tall;
    // 공이 깃발 뒤에 있으면 깃대가 얼굴 앞을 가로지른다: 그동안 접어 둔다
    const behind = -aside,
      isAcross = ahead > -r - BESIDE && ahead < CLOTH.wide + r + BESIDE,
      seenAt = y - r + behind * SLANT,
      isCovering = behind > 0.05 && isAcross && seenAt < high + 0.25,
      isBowed = this.bowing > BOW,
      turned = isCovering || isBowed ? dt : -dt,
      folding = this.folded + turned * FOLD;
    this.folded = share(folding, 0, 1);
    if (isBowed && toPole > GONE) this.bowing = -1;
    const open = 1 - smooth(this.folded),
      thin = Math.max(0.001, open),
      long = (high - foot) * open + 0.001,
      tip = foot + long;
    this.root.visible = open > 0.03;
    this.pole.position.y = foot;
    this.pole.scale.set(thin, long, thin);
    this.knob.position.y = tip;
    this.knob.scale.setScalar(thin);
    this.cloth.scale.setScalar(thin);
    this.cloth.position.y = tip - (CLOTH.tall / 2) * open;
  }
}

/* ─── 내부 ─────────────────────────── */

/** 홀 번호가 적힌 깃발의 천 */
function flagCloth(number: number, color: string) {
  const word = String(number);
  const map = drawTexture(192, 160, (pen) => {
    pen.fillStyle = color;
    pen.fillRect(0, 0, 192, 160);
    pen.fillStyle = "#ffffff";
    pen.beginPath();
    pen.arc(96, 80, 58, 0, ROUND);
    pen.fill();
    pen.fillStyle = INK;
    pen.font = "800 92px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(word, 96, 86);
  });
  const shape = new THREE.PlaneGeometry(CLOTH.wide, CLOTH.tall, 8, 4);
  shape.translate(0.5, 0, 0);
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i += 1) {
    const x = at.getX(i),
      wave = swing(x, 6) * 0.06 * x;
    at.setZ(i, wave);
  }
  shape.computeVertexNormals();
  const cloth = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8 }),
  );
  cloth.castShadow = true;
  return cloth;
}
