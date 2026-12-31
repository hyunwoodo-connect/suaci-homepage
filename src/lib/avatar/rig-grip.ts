import * as THREE from "three";

import type { FistShape } from "./fist";
import { fistDepth, toFist } from "./fist";
import type { ClothTest, SkinPixels } from "./fist-cloth";
import { isClothTriangle, isNotSkin, isTopCloth, pickFistPoints } from "./fist-cloth";
import type { FistShell } from "./fist-shell";
import { fistShell } from "./fist-shell";
import type { FistSkin } from "./fist-skin";
import { growPoints, paintFistSkin, pinFistSkin, readSkinPixels, setTriangles } from "./fist-skin";
import { isSuit } from "./parts";
import type { ArmSide } from "./rig-arm";
import type { Rig } from "./rig-body";

// 쥔 손. 몸 모델에는 손가락 뼈가 없어서 자루를 쥐여도 편 손바닥을 얹은 것으로 보인다. 편 손 위에 무엇을 덮으면 손가락이 삐져나온다.
// 그래서 손의 살(손뼈에 묶인 점)을 주먹 속으로 모으고(fist), 그 겉을 고른 달걀꼴 면(fist-shell)으로 그린다. 소매 끝동은 건드리지 않는다(fist-cloth).
// 부르지 않으면 몸은 받은 그대로다.
// 게임은 gripHand 로 쥐고, 자루를 fistCenter(주먹 가운데)를 지나게 놓는다

/** 손뼈에 이만큼은 묶여야 손의 살이다 */
const SOFT = 0.3;
/** 주먹 방향을 재는 점: 손뼈에 거의 다 묶인 점 */
const CORE = 0.9;
/** 아래팔 길이에 대한 몫: 손목에서 이만큼 뒤부터 손의 살로 치고, 이만큼 앞까지만 끝동이 있다고 본다 · 손목에서 주먹 가운데까지 · 주먹의 팔 방향 반지름 · 둘레 반지름 · 손의 살로 치는 거리 */
const WRIST = 0.2,
  CENTER = 0.28,
  LONG = 0.3,
  WIDE = 0.33,
  REACH = 1.4;

const HAND_BONES: Record<ArmSide, readonly [string, string]> = {
  left: ["LeftForeArm", "LeftHand"],
  right: ["RightForeArm", "RightHand"],
};

/** 속에 모으는 손의 점은 겉의 이 몫까지만 나간다 — 아래팔에도 묶인 점이 손목이 꺾일 때 겉을 뚫고 나오지 않게 */
const UNDER = 0.6;
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

/** 이만큼 넘게 쥐면 주먹은 한 가지 살색이다(손가락 사이 그늘이 그려진 그림을 읽지 않는다) */
const PAINTED = 0.5;

/** 한 메시의 한 손: 옮길 점들과, 점마다 편 손·쥔 손의 자리와 법선(여섯 값씩), 주먹의 살색(skin — 못 읽었으면 null) */
interface Fist {
  mesh: THREE.SkinnedMesh;
  handAt: number;
  center: THREE.Vector3;
  ids: number[];
  open: Float32Array;
  shut: Float32Array;
  skin: FistSkin | null;
  amount: number;
}

/** 한 겉몸(rig.skins)의 주먹들. 겉몸마다 한 번만 잰다 — 쥔 손을 다시 재면 주먹을 편 손으로 잘못 읽는다. */
interface Hands {
  sides: Partial<Record<ArmSide, Fist[]>>;
}

const handsOf = new WeakMap<THREE.SkinnedMesh[], Hands>();
/** 손마다 지금 쥔 만큼 — 겉몸을 갈아입어도 이어진다 */
const gripOf = new WeakMap<Rig, Partial<Record<ArmSide, number>>>();
/** 이 몸만의 점 자리를 갖게 한 메시(같은 모델을 나눠 쓰는 다른 몸의 손은 그대로 둔다) */
const owned = new WeakSet<THREE.SkinnedMesh>();

const at = new THREE.Vector3(),
  to = new THREE.Vector3(),
  way = new THREE.Vector3(),
  turn = new THREE.Matrix4();

/**
 * 그 손을 쥔다(amount 1 = 주먹, 0 = 받은 그대로의 편 손, 사이 값은 그만큼만). 자세와 따로다 — 한 번 부르면 다시 부를 때까지 그대로다
 */
export function gripHand(rig: Rig, side: ArmSide, amount = 1) {
  const much = THREE.MathUtils.clamp(amount, 0, 1);
  const hands = fists(rig, side);
  close(hands, much);
  const grips = gripOf.get(rig) ?? {};
  grips[side] = much;
  gripOf.set(rig, grips);
}

/** 겉몸을 갈아입었다: 쥐고 있던 손은 새 겉몸에서도 쥔다 */
export function regrip(rig: Rig) {
  const much = gripOf.get(rig);
  if (!much) return;
  for (const side of ["left", "right"] as const) {
    const amount = much[side];
    if (amount === undefined) continue;
    const hands = fists(rig, side);
    close(hands, amount);
  }
}

/**
 * 그 손의 주먹 가운데(세계의 자리)를 out 에 담는다 — 쥔 것의 자루가 여기를 지나면 주먹이 감싸 쥔 것으로 보인다.
 * 팔의 자세를 다 잡은 뒤에 부른다
 */
export function fistCenter(rig: Rig, side: ArmSide, out: THREE.Vector3) {
  const fist = fists(rig, side)[0];
  if (!fist) return out.set(0, 0, 0);
  const { mesh, handAt, center } = fist,
    bone = mesh.skeleton.bones[handAt];
  bone.updateWorldMatrix(true, false);
  out.copy(center).applyMatrix4(mesh.bindMatrix);
  return out.applyMatrix4(mesh.skeleton.boneInverses[handAt]).applyMatrix4(bone.matrixWorld);
}

/* ─── 내부 ─────────────────────────── */

// 지금 겉몸의 손들
function handsFor(rig: Rig): Hands {
  const kept = handsOf.get(rig.skins);
  if (kept) return kept;
  const fresh: Hands = { sides: {} };
  handsOf.set(rig.skins, fresh);
  return fresh;
}

function close(all: readonly Fist[], much: number) {
  for (const fist of all) {
    if (fist.amount === much) continue;
    fist.amount = much;
    shape(fist, much);
  }
}

// 그 손의 주먹들(메시마다 하나). 처음 부를 때 한 번 잰다
function fists(rig: Rig, side: ArmSide): Fist[] {
  const { sides } = handsFor(rig);
  let made = sides[side];
  if (!made) {
    made = [];
    for (const mesh of rig.skins) {
      const fist = measure(mesh, side);
      if (fist) made.push(fist);
    }
    sides[side] = made;
  }
  return made;
}

// 한 메시에서 그 손의 살을 찾고, 점마다 쥔 손의 자리를 미리 셈해 둔다: 손의 점은 주먹 속에 모으고 겉은 고른 면(shell)을 덧붙인다
function measure(mesh: THREE.SkinnedMesh, side: ArmSide): Fist | null {
  const [foreName, handName] = HAND_BONES[side],
    bones = mesh.skeleton.bones,
    foreAt = bones.findIndex((b) => b.name === foreName),
    handAt = bones.findIndex((b) => b.name === handName);
  if (foreAt < 0 || handAt < 0 || !mesh.geometry.attributes.skinIndex) return null;
  if (!owned.has(mesh)) {
    mesh.geometry = mesh.geometry.clone();
    owned.add(mesh);
  }
  const geometry = mesh.geometry,
    wrist = restSpot(mesh, handAt),
    elbow = restSpot(mesh, foreAt),
    fore = wrist.distanceTo(elbow),
    reach = fore * REACH,
    frame = handFrame(geometry, handAt, wrist, reach);
  if (!frame) return null;
  const axis = frame,
    centerOut = fore * CENTER,
    center = wrist.clone().addScaledVector(axis, centerOut),
    egg: FistShape = { center, axis, long: fore * LONG, wide: fore * WIDE },
    pixels = readSkinPixels(mesh),
    clothTest = isSuit(mesh.name) ? isNotSkin : isTopCloth,
    moved = fistPoints(geometry, handAt, { wrist, axis, fore }, pixels, clothTest);
  if (moved.size === 0) return null;
  // 주먹의 살색을 준비한다 — 손목 쪽 세모를 위해 베낀 점들도 같이 옮긴다(이때 메시의 값 줄이 새것으로 바뀐다)
  const pinned = pinFistSkin(mesh, moved, pixels),
    ids = [...moved],
    open: number[] = [],
    shut: number[] = [];
  for (const [, copy] of pinned?.copies ?? []) ids.push(copy);
  const { position, normal } = geometry.attributes;
  for (const i of ids) {
    at.fromBufferAttribute(position, i);
    way.fromBufferAttribute(normal, i);
    open.push(at.x, at.y, at.z, way.x, way.y, way.z);
    // 가운데를 보던 면(접힌 손가락 안쪽)은 더 속에 둔다
    out.copy(at).sub(center).normalize();
    const facing = way.dot(out),
      depth = fistDepth(facing) * UNDER;
    toFist(at, egg, to, turnedOut);
    to.sub(center).multiplyScalar(depth).add(center);
    shut.push(to.x, to.y, to.z, turnedOut.x, turnedOut.y, turnedOut.z);
  }
  // 겉: 고른 달걀꼴 면. 편 손일 때는 주먹 가운데의 한 점으로 모여 그려지지 않는다
  const skin = pinned?.skin ?? null,
    shell = fistShell(egg),
    first = appendShell(geometry, shell, ids[0], handAt);
  if (skin) pinShell(geometry, first, shell, skin);
  for (let k = 0; k < shell.positions.length; k += 3) {
    const y = k + 1,
      z = k + 2,
      facing = [shell.normals[k], shell.normals[y], shell.normals[z]],
      i = first + k / 3;
    ids.push(i);
    open.push(center.x, center.y, center.z, ...facing);
    shut.push(shell.positions[k], shell.positions[y], shell.positions[z], ...facing);
  }
  const fist: Fist = {
    mesh,
    handAt,
    center,
    ids,
    open: Float32Array.from(open),
    shut: Float32Array.from(shut),
    skin,
    amount: 0,
  };
  shape(fist, 0);
  return fist;
}

const turnedOut = new THREE.Vector3(),
  out = new THREE.Vector3();

// 손이 뻗는 방향: 손목에서 손뼈에 거의 다 묶인 점들의 가운데로(그런 점이 없으면 null)
function handFrame(
  geometry: THREE.BufferGeometry,
  handAt: number,
  wrist: THREE.Vector3,
  reach: number,
): THREE.Vector3 | null {
  const { skinIndex, skinWeight, position } = geometry.attributes,
    middle = new THREE.Vector3();
  let core = 0;
  for (let i = 0; i < position.count; i++) {
    if (shareOf(skinIndex, skinWeight, i, handAt) < CORE) continue;
    at.fromBufferAttribute(position, i);
    if (at.distanceTo(wrist) > reach) continue;
    middle.add(at);
    core += 1;
  }
  if (core === 0) return null;
  return middle.divideScalar(core).sub(wrist).normalize();
}

// 주먹으로 옮길 점들: 손뼈에 묶였고 손목 언저리부터 손 쪽에 있는 살. 끝동 색이 걸친 세모의 점은 뺀다(fist-cloth)
function fistPoints(
  geometry: THREE.BufferGeometry,
  handAt: number,
  arm: { wrist: THREE.Vector3; axis: THREE.Vector3; fore: number },
  pixels: SkinPixels | null,
  clothTest: ClothTest,
): Set<number> {
  const { skinIndex, skinWeight, position, uv } = geometry.attributes,
    { wrist, axis, fore } = arm,
    reach = fore * REACH,
    ramp = fore * WRIST,
    // 그림을 못 읽으면 끝동을 가려낼 수 없다 — 손목 앞의 점만 옮긴다
    from = pixels && uv ? -ramp : 0,
    hand = new Set<number>();
  const pastOf = (i: number) => at.fromBufferAttribute(position, i).sub(wrist).dot(axis);
  for (let i = 0; i < position.count; i++) {
    if (shareOf(skinIndex, skinWeight, i, handAt) < SOFT) continue;
    at.fromBufferAttribute(position, i);
    if (at.distanceTo(wrist) > reach) continue;
    if (pastOf(i) > from) hand.add(i);
  }
  if (!geometry.index) {
    const order = Array.from({ length: position.count }, (_, i) => i);
    geometry.setIndex(order);
  }
  const corners = geometry.index!.array;
  if (!pixels || !uv) return hand;
  // 손목에서 먼 세모는 색을 읽지 않는다(그림의 손톱·그늘을 옷으로 잘못 읽지 않게)
  const isCloth = (t: number) => {
    const three = [corners[t], corners[t + 1], corners[t + 2]],
      pasts = three.map(pastOf),
      nearest = Math.min(...pasts);
    if (nearest > ramp) return false;
    const uvs = three.flatMap((i) => [uv.getX(i), uv.getY(i)]);
    return isClothTriangle(pixels, uvs, clothTest);
  };
  // 끝동은 손목 언저리에만 있다 — 옷이 걸친 세모의 점이라도 그보다 앞(손가락 쪽)에 있으면 옮긴다(제자리에 두면 주먹 겉 밖으로 뾰족하게 남는다)
  const isNearCuff = (i: number) => pastOf(i) <= ramp;
  return pickFistPoints(corners, hand, isCloth, isNearCuff);
}

// 겉면의 점과 세모를 메시에 덧붙인다(다른 값은 like 점의 것을 받고, 손뼈 하나에만 묶는다). 돌려주는 것은 덧붙인 첫 점의 번호
function appendShell(
  geometry: THREE.BufferGeometry,
  shell: FistShell,
  like: number,
  handAt: number,
): number {
  const first = geometry.attributes.position.count,
    added = shell.positions.length / 3,
    count = first + added,
    copies = Array.from({ length: added }, (_, k) => [like, first + k] as const);
  growPoints(geometry, count, copies);
  const corners = Array.from(geometry.index!.array);
  for (const corner of shell.corners) {
    const i = first + corner;
    corners.push(i);
  }
  setTriangles(geometry, corners, count);
  const { skinIndex, skinWeight } = geometry.attributes;
  for (let i = first; i < count; i++) {
    skinIndex.setXYZW(i, handAt, 0, 0, 0);
    skinWeight.setXYZW(i, 1, 0, 0, 0);
  }
  return first;
}

// 겉면의 점은 늘 주먹의 살색 자리를 읽는다
function pinShell(geometry: THREE.BufferGeometry, first: number, shell: FistShell, skin: FistSkin) {
  const uv = geometry.attributes.uv,
    end = first + shell.positions.length / 3;
  for (let i = first; i < end; i++) uv.setXY(i, skin.u, skin.v);
}

// 점들을 편 손과 쥔 손 사이의 그 자리로 옮긴다
function shape(fist: Fist, amount: number) {
  const { position, normal } = fist.mesh.geometry.attributes,
    { ids, open, shut } = fist;
  ids.forEach((i, k) => {
    const o = k * 6;
    at.fromArray(open, o);
    to.fromArray(shut, o);
    at.lerp(to, amount);
    position.setXYZ(i, at.x, at.y, at.z);
    const n = o + 3;
    at.fromArray(open, n);
    to.fromArray(shut, n);
    at.lerp(to, amount).normalize();
    normal.setXYZ(i, at.x, at.y, at.z);
  });
  position.needsUpdate = true;
  normal.needsUpdate = true;
  if (fist.skin) paintFistSkin(fist.mesh, fist.skin, amount > PAINTED);
}

// 뼈 하나의 처음 자세 자리(메시 기준)
function restSpot(mesh: THREE.SkinnedMesh, boneAt: number): THREE.Vector3 {
  turn.copy(mesh.skeleton.boneInverses[boneAt]).invert();
  const spot = new THREE.Vector3().setFromMatrixPosition(turn);
  // 묶을 때의 메시 자리(bindMatrix)를 걷어 낸다 — bindMatrixInverse 는 몸을 틀에 넣은 뒤로 매 프레임 바뀐다
  turn.copy(mesh.bindMatrix).invert();
  return spot.applyMatrix4(turn);
}

// 점 하나가 그 뼈에 묶인 몫
function shareOf(index: Attribute, weight: Attribute, i: number, boneAt: number): number {
  let share = 0;
  if (index.getX(i) === boneAt) share += weight.getX(i);
  if (index.getY(i) === boneAt) share += weight.getY(i);
  if (index.getZ(i) === boneAt) share += weight.getZ(i);
  if (index.getW(i) === boneAt) share += weight.getW(i);
  return share;
}
