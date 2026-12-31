import * as THREE from "three";

import type { PartFit, PartSlot } from "./parts";
import { isSkin, PARTS } from "./parts";
import type { Rig } from "./rig-body";
import { handSkinPoints, mainBoneOf, palmCenter } from "./rig-hand";
import { poseBone } from "./rig-pose";
import { tuckHair, untuckHair } from "./tuck-hair";
import { stripSuit, wearSuit } from "./rig-suit";

// 꾸미기: 칸(slot)마다 하나씩, 같은 칸에 새로 끼우면 바뀐다. 뼈에 끼울 때는 처음 선 자세(바인드) 기준으로 자리를 계산해서,
// 움직이는 도중에 갈아 끼워도 어긋나지 않는다

/** 몸과 부품 모델을 내주는 곳(놀이의 모델 창구가 이 모양을 맞춘다) */
export interface ModelSource {
  /** 이번 에셋 판에 그 모델이 있나 */
  has(key: string): boolean;
  /** 아직 안 받았으면 받아 달라고 한다 */
  need(key: string): void;
  /** 모델이 오면(이미 왔으면 바로) cb */
  when(key: string, cb: (root: THREE.Group) => void): void;
}

/** 늘어뜨리는 것의 끈 꼭대기가 손 가운데보다 이만큼 위에 온다(몸 기준) */
const HANG_GRIP = 0.02;
/** 날개가 몸 가운데에서 뒤로 떨어진 만큼(몸 키 비율) */
const BACK_GAP = 0.1;
/** 펫이 떠 있는 자리: 몸 가운데에서 앞·위·옆으로(몸 키 비율) */
const PET_AT = { front: 0.06, up: 0.2, side: 0.52 };
/** 쥔 자리 살의 이만큼이 한 뼈에 묶였으면 그 뼈에 끼운다(살과 함께 돌아서 정확하다). 아니면 살(점)을 매 프레임 따라간다 */
const RIGID_SHARE = 0.85;

/** 칸의 자리에 놓을 부품 하나: 가운데를 맞춘 모델(m)·그 상자 크기(bs)·얼굴 쪽 돌림(yaw)·담을 틀(G) */
interface Piece {
  m: THREE.Group;
  bs: THREE.Vector3;
  yaw: number;
  G: THREE.Group;
}

/** 그 칸을 비운다(고른 차례를 넘겨서, 오는 중인 모델이 나중에 끼워지지 않게) */
export function stripSlot(rig: Rig, slot: PartSlot) {
  if (slot === "suit") {
    stripSuit(rig);
    return;
  }
  if (slot === "hat" || slot === "hair") untuckHair(rig.worn.hair);
  rig.picks[slot] += 1;
  if (slot === "hand") rig.held = null;
  rig.worn[slot]?.removeFromParent();
  delete rig.worn[slot];
}

/** 부품을 끼운다(같은 칸의 것은 빠진다). 모델이 오는 사이 같은 칸에 다른 것을 고르면 늦게 온 것은 버린다 */
export function wearPart(rig: Rig, models: ModelSource, key: string) {
  if (isSkin(key)) {
    wearSuit(rig, models, key);
    return;
  }
  const d = PARTS[key];
  if (!d) return;
  stripSlot(rig, d.slot);
  const mine = rig.picks[d.slot];
  if (!models.has(key)) return;
  models.need(key);
  models.when(key, (root) => {
    if (rig.picks[d.slot] !== mine) return;
    const G = place(rig, d, root);
    if (!G) return;
    rig.worn[d.slot] = G;
    if (d.slot !== "hat" && d.slot !== "hair") return;
    const { hat, hair } = rig.worn;
    if (hat?.userData.isClosed && hair) tuckHair(hair, hat);
  });
}

/* ─── 내부 ─────────────────────────── */

// 부품 모델 하나를 칸의 자리에 놓는다(자리는 몸 모델 기준 — 몸 키 1.2). 놓지 못하면 null
function place(rig: Rig, d: PartFit, root: THREE.Group): THREE.Group | null {
  const m = root.clone(true),
    bb = new THREE.Box3().setFromObject(m),
    bs = new THREE.Vector3(),
    bc = new THREE.Vector3();
  bb.getSize(bs);
  bb.getCenter(bc);
  m.traverse((c) => {
    if (c instanceof THREE.Mesh) c.frustumCulled = false;
  });
  m.position.copy(bc).negate();
  const yaw = rig.faceDir > 0 ? 0 : Math.PI; // 뽑아 온 부품은 앞이 +x를 본다. 그 앞을 얼굴 쪽으로
  const G = new THREE.Group();
  const turned = "turn" in d ? (d.turn ?? 0) : 0;
  const piece: Piece = { m, bs, yaw: yaw + THREE.MathUtils.degToRad(turned), G };
  if (d.slot === "hair" || d.slot === "face") return placeOnHead(rig, d, piece);
  if (d.slot === "hat") return placeHat(rig, d, piece);
  if (d.slot === "ear") return placeEars(rig, d, piece);
  if (d.slot === "hand") return placeInHand(rig, d, piece);
  if (d.slot === "back") return placeOnBack(rig, d, piece);
  if (d.slot === "waist") return placeOnWaist(rig, d, piece);
  if (d.slot === "pet") return placePet(rig, d, piece);
  return d.slot === "board" ? placeBoard(rig, d, piece) : null;
}

// 머리·얼굴: 머리 상자에 맞춰 키우고 머리뼈에 끼운다
function placeOnHead(
  rig: Rig,
  d: Extract<PartFit, { slot: "hair" | "face" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group {
  const { hs, hc, hb, faceDir, B } = rig;
  const k = (hs.z * d.w) / bs.z,
    half = (bs.y * k) / 2;
  G.add(m);
  G.scale.setScalar(k);
  G.rotation.y = yaw;
  if (d.slot === "hair") {
    const partX = hc.x + faceDir * (d.f ?? 0) * hs.x,
      partY = hb.max.y + d.top * hs.y - half;
    G.position.set(partX, partY, hc.z);
  } else {
    const partX = hc.x + faceDir * (hs.x / 2 + d.f * hs.x - (bs.x * k) / 2),
      partY = hc.y + d.y * hs.y;
    G.position.set(partX, partY, hc.z);
  }
  toBind(rig);
  attachTo(rig.av, B.Head, G);
  return G;
}

// 머리 위: 머리(와 머리카락) 꼭대기에 얹어 조금 눌러 쓰고 머리뼈에 끼운다
function placeHat(
  rig: Rig,
  d: Extract<PartFit, { slot: "hat" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group {
  const { hs, hc, hb, B } = rig;
  const k = (hs.z * d.w) / bs.z,
    hatY = hb.max.y + (bs.y * k) / 2 - d.sink * hs.y;
  G.add(m);
  G.scale.setScalar(k);
  G.rotation.y = yaw;
  G.position.set(hc.x, hatY, hc.z);
  G.userData.isClosed = d.isClosed === true;
  toBind(rig);
  attachTo(rig.av, B.Head, G);
  return G;
}

// 귀: 좌우 한 쌍을 머리 양옆에 놓고 머리뼈에 끼운다
function placeEars(
  rig: Rig,
  d: Extract<PartFit, { slot: "ear" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group {
  const { hs, hc, B } = rig;
  const k = (hs.y * d.h) / bs.y;
  for (const side of [-1, 1]) {
    const E = new THREE.Group();
    const piece = side < 0 ? m : m.clone();
    E.add(piece);
    E.scale.setScalar(k);
    E.rotation.y = yaw;
    const earY = hc.y + d.y * hs.y - (bs.y * k) / 2,
      earZ = hc.z + side * (hs.z / 2 + bs.z * k * 0.3);
    E.position.set(hc.x, earY, earZ);
    G.add(E);
  }
  toBind(rig);
  attachTo(rig.av, B.Head, G);
  return G;
}

// 손에 든 것: 지금 선 자세의 보이는 손(살)에 놓고, 그 살이 한 뼈에 묶였으면 그 뼈에, 아니면 살을 따라가게 둔다
function placeInHand(
  rig: Rig,
  d: Extract<PartFit, { slot: "hand" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group | null {
  const { av, faceDir, leftDir } = rig;
  const side = d.bone === "LeftHand" ? leftDir : -leftDir,
    points = handSkinPoints(rig, side);
  if (points.length === 0) return null;
  const k = d.size / Math.max(bs.x, bs.y, bs.z);
  toIdle(rig);
  av.updateMatrixWorld(true);
  const hand = new THREE.Vector3();
  palmCenter(rig, points, hand);
  G.add(m);
  G.scale.setScalar(k);
  // 드는 것(부케)은 손목에서 앞으로 기울이고, 늘어뜨리는 것(가방)은 손 아래로 곧게
  const tilt = d.hang ? 0 : -faceDir * 0.45;
  G.rotation.set(0, yaw, tilt);
  // 늘어뜨리는 것은 끈 꼭대기가 손을 살짝 넘게(손이 끈 고리 안에 들어가 쥔 것으로 보인다), 드는 것은 손이 아래쪽 줄기를 쥐게
  const height = bs.y * k,
    lift = d.hang ? HANG_GRIP - height / 2 : height * 0.22,
    forward = d.hang ? 0 : faceDir * 0.03;
  G.position.copy(hand);
  G.position.x += forward;
  G.position.y += lift;
  const { main, share } = mainBoneOf(points);
  if (main && share >= RIGID_SHARE) {
    attachTo(av, main, G);
    return G;
  }
  av.add(G);
  const offset = G.position.clone().sub(hand);
  rig.held = { G, points, offset };
  return G;
}

// 보드: 처음 자세의 발밑(몸 모델 원점)에 긴 변을 앞뒤로 놓고 엉덩이뼈에 끼운다 — 몸을 눕혀 날 때도 발 쪽을 따라간다
function placeBoard(
  rig: Rig,
  d: Extract<PartFit, { slot: "board" }>,
  { m, bs, G }: Piece,
): THREE.Group {
  const k = d.len / Math.max(bs.x, bs.z);
  G.add(m);
  G.scale.setScalar(k);
  G.rotation.y = bs.z > bs.x ? Math.PI / 2 : 0;
  const boardY = (-bs.y * k) / 2 - 0.015;
  G.position.set(0, boardY, 0);
  toBind(rig);
  attachTo(rig.av, rig.B.Hips, G);
  return G;
}

// 등: 어깨뼈 사이에 날개의 가운데를 두고 가슴뼈에 끼운다 — 몸을 숙이면 날개도 같이 숙는다
function placeOnBack(
  rig: Rig,
  d: Extract<PartFit, { slot: "back" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group {
  const { sz, ct, faceDir, B } = rig;
  const k = (sz.y * d.w) / bs.z,
    thin = d.thin ?? 1,
    behind = sz.y * BACK_GAP + (bs.x * k * thin) / 2,
    feet = -sz.y / 2;
  G.add(m);
  if (d.isTwoFaced) {
    const reverse = new THREE.Group();
    const twin = m.clone();
    reverse.add(twin);
    reverse.rotation.y = Math.PI;
    G.add(reverse);
  }
  const kx = k * thin;
  G.scale.set(kx, k, k);
  G.rotation.y = yaw;
  const x = -faceDir * behind,
    y = feet + sz.y * d.y;
  G.position.set(x, y, 0);
  G.position.add(ct);
  toBind(rig);
  const spine = B.Spine02 ?? B.Spine01 ?? B.Spine ?? B.Hips;
  attachTo(rig.av, spine, G);
  return G;
}

// 허리: 고리의 가운데를 골반에 맞추고 골반뼈에 끼운다 — 엉덩이를 흔들면 같이 흔들린다
function placeOnWaist(
  rig: Rig,
  d: Extract<PartFit, { slot: "waist" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group {
  const { sz, B } = rig;
  const longest = Math.max(bs.x, bs.z),
    k = (sz.y * d.w) / longest;
  G.add(m);
  G.scale.setScalar(k);
  G.rotation.y = yaw;
  toBind(rig);
  const hips = new THREE.Vector3();
  B.Hips.getWorldPosition(hips);
  rig.av.worldToLocal(hips);
  G.position.copy(hips);
  G.position.y += sz.y * d.y;
  attachTo(rig.av, B.Hips, G);
  return G;
}

// 펫: 뼈에 끼우지 않고 몸 곁(왼쪽 어깨 위)에 띄운다 — 몸짓에 흔들리지 않고 제 박자로 둥실거린다
function placePet(
  rig: Rig,
  d: Extract<PartFit, { slot: "pet" }>,
  { m, bs, yaw, G }: Piece,
): THREE.Group {
  const { sz, ct, leftDir, faceDir } = rig;
  const k = (sz.y * d.size) / Math.max(bs.x, bs.y, bs.z);
  G.add(m);
  G.scale.setScalar(k);
  G.rotation.y = yaw;
  const home = ct.clone();
  home.x += faceDir * sz.y * PET_AT.front;
  home.y += sz.y * PET_AT.up;
  home.z += leftDir * sz.y * PET_AT.side;
  G.position.copy(home);
  rig.av.add(G);
  floatAlong(m, bs.y);
  return G;
}

// 펫의 둥실거림: 그려지기 직전에 제 높이와 고개를 조금 바꾼다(어느 놀이의 몸짓도 펫을 모른다)
function floatAlong(m: THREE.Group, height: number) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rest = m.position.y;
  let isHooked = false;
  m.traverse((c) => {
    if (isHooked || !(c instanceof THREE.Mesh)) return;
    isHooked = true;
    c.onBeforeRender = () => {
      const t = performance.now() / 1000,
        rise = t * 1.9,
        nod = t * 1.3,
        lift = Math.sin(rise);
      m.position.y = rest + lift * height * 0.07;
      m.rotation.z = Math.sin(nod) * 0.06;
    };
  });
}

// 끼우는 순간만 처음 자세로 되돌린다(다음 프레임에 몸짓이 자세를 다시 잡는다)
function toBind(rig: Rig) {
  for (const [bone, p, q, sc] of rig.bind) {
    bone.position.copy(p);
    bone.quaternion.copy(q);
    bone.scale.copy(sc);
  }
  rig.av.updateMatrixWorld(true);
}

// 손에 드는 것은 팔을 내리고 선 자세 기준으로 끼운다. 처음 자세는 팔을 옆으로 뻗고 있어서, 거기 맞추면 팔을 내릴 때 물건이 눕는다
function toIdle(rig: Rig) {
  toBind(rig);
  const leftDir = rig.leftDir;
  const leftArmDown = 0.8 * leftDir,
    rightArmDown = -0.8 * leftDir,
    leftElbowIn = 0.15 * leftDir,
    rightElbowIn = -0.15 * leftDir;
  poseBone(rig, "LeftArm", 0, leftArmDown, 0);
  poseBone(rig, "RightArm", 0, rightArmDown, 0);
  poseBone(rig, "LeftForeArm", 0.3, leftElbowIn, 0);
  poseBone(rig, "RightForeArm", 0.3, rightElbowIn, 0);
  rig.av.updateMatrixWorld(true);
}

// 몸 안에 넣었다가 뼈로 옮겨 붙인다(세계 자리를 그대로 두고 뼈를 따라가게)
function attachTo(av: THREE.Group, bone: THREE.Bone, G: THREE.Group) {
  av.add(G);
  G.updateMatrixWorld(true);
  bone.attach(G);
}
