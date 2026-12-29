import * as THREE from "three";

import type { FistShape } from "./fist";
import { fistDepth, toFist } from "./fist";
import type { FistSkin } from "./fist-skin";
import { paintFistSkin, pinFistSkin } from "./fist-skin";
import type { ArmSide } from "./rig-arm";
import type { Rig } from "./rig-body";

// 쥔 손. 몸 모델에는 손가락 뼈가 없어서 자루를 쥐여도 편 손바닥을 얹은 것으로 보인다. 손 위에 무엇을 덮으면 손가락이 삐져나온다.
// 그래서 손의 살(손뼈에 묶인 점)을 주먹 모양(fist)으로 옮겨 손 자체가 주먹이 되게 한다. 부르지 않으면 몸은 받은 그대로다.
// 게임은 gripHand 로 쥐고, 자루를 fistCenter(주먹 가운데)를 지나게 놓는다

/** 손뼈에 이만큼은 묶여야 손의 살이다 */
const SOFT = 0.3;
/** 주먹 방향을 재는 점: 손뼈에 거의 다 묶인 점 */
const CORE = 0.9;
/** 아래팔 길이에 대한 몫: 손목에서 이만큼 뒤부터 주먹을 따르기 시작해 이만큼 앞에서 온전히 따른다 · 손목에서 주먹 가운데까지 · 주먹의 팔 방향 반지름 · 둘레 반지름 · 손의 살로 치는 거리 */
const WRIST = 0.2,
  CENTER = 0.28,
  LONG = 0.3,
  WIDE = 0.33,
  REACH = 1.4;

const HAND_BONES: Record<ArmSide, readonly [string, string]> = {
  left: ["LeftForeArm", "LeftHand"],
  right: ["RightForeArm", "RightHand"],
};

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

const fistsOf = new WeakMap<Rig, Partial<Record<ArmSide, Fist[]>>>();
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
  for (const fist of fists(rig, side)) {
    if (fist.amount === much) continue;
    fist.amount = much;
    shape(fist, much);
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

// 그 손의 주먹들(메시마다 하나). 처음 부를 때 한 번 잰다
function fists(rig: Rig, side: ArmSide): Fist[] {
  let sides = fistsOf.get(rig);
  if (!sides) {
    sides = {};
    fistsOf.set(rig, sides);
  }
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

// 한 메시에서 그 손의 살을 찾고, 점마다 주먹 겉의 자리를 미리 셈해 둔다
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
  const { skinIndex, skinWeight } = mesh.geometry.attributes,
    found = mesh.geometry.attributes.position;
  const wrist = restSpot(mesh, handAt),
    elbow = restSpot(mesh, foreAt),
    fore = wrist.distanceTo(elbow),
    reach = fore * REACH;
  // 손이 뻗는 방향: 손목에서 손뼈에 거의 다 묶인 점들의 가운데로
  const middle = new THREE.Vector3();
  let core = 0;
  for (let i = 0; i < found.count; i++) {
    const share = shareOf(skinIndex, skinWeight, i, handAt);
    if (share < CORE) continue;
    at.fromBufferAttribute(found, i);
    if (at.distanceTo(wrist) > reach) continue;
    middle.add(at);
    core += 1;
  }
  if (core === 0) return null;
  const axis = middle.divideScalar(core).sub(wrist).normalize(),
    centerOut = fore * CENTER,
    center = wrist.clone().addScaledVector(axis, centerOut),
    ramp = fore * WRIST;
  // 손의 살: 손뼈에 묶였고 손목 언저리부터 손 쪽에 있는 점. 그보다 뒤(소매 끝동)는 손뼈에 묶였어도 두지 않으면 주먹으로 끌려와 뾰족하게 선다
  const ids: number[] = [],
    shares: number[] = [];
  for (let i = 0; i < found.count; i++) {
    const share = shareOf(skinIndex, skinWeight, i, handAt);
    if (share < SOFT) continue;
    at.fromBufferAttribute(found, i);
    if (at.distanceTo(wrist) > reach) continue;
    const past = at.sub(wrist).dot(axis);
    if (past <= -ramp) continue;
    // 얼마나 따를지는 손목에서의 자리로만 정한다 — 이웃한 점끼리 고르게 넘어가야 손목이 뾰족하게 서지 않는다
    const near = THREE.MathUtils.smoothstep(past, -ramp, ramp);
    ids.push(i);
    shares.push(near);
  }
  const egg: FistShape = { center, axis, long: fore * LONG, wide: fore * WIDE };
  // 주먹의 살색을 준비한다 — 손목 쪽 세모를 위해 베낀 점들도 같이 옮긴다(이때 메시의 값 줄이 새것으로 바뀐다)
  // 살색은 손목까지(옮기는 점 모두) 한 가지로 읽는다 — 손목 안쪽에 그려진 그늘이 주먹 가장자리에 얼룩으로 남지 않게
  const moved = new Set(ids),
    pinned = pinFistSkin(mesh, moved);
  for (const [from, copy] of pinned?.copies ?? []) {
    const k = ids.indexOf(from);
    ids.push(copy);
    shares.push(shares[k]);
  }
  const { position, normal } = mesh.geometry.attributes;
  const values = ids.length * 6,
    open = new Float32Array(values),
    shut = new Float32Array(values);
  ids.forEach((i, k) => {
    const follow = shares[k];
    at.fromBufferAttribute(position, i);
    way.fromBufferAttribute(normal, i);
    const o = k * 6,
      n = o + 3;
    at.toArray(open, o);
    way.toArray(open, n);
    // 가운데를 보던 면(접힌 손가락 안쪽)은 겉보다 속에 둔다
    out.copy(at).sub(center).normalize();
    const facing = way.dot(out),
      depth = fistDepth(facing);
    toFist(at, egg, to, turnedOut);
    to.sub(center).multiplyScalar(depth).add(center);
    at.lerp(to, follow);
    way.lerp(turnedOut, follow).normalize();
    at.toArray(shut, o);
    way.toArray(shut, n);
  });
  const skin = pinned?.skin ?? null;
  return { mesh, handAt, center, ids, open, shut, skin, amount: 0 };
}

const turnedOut = new THREE.Vector3(),
  out = new THREE.Vector3();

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
