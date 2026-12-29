import * as THREE from "three";

import type { Rig } from "./rig-body";

// 팔은 각도가 아니라 "손이 갈 자리"로 잡는다. 몸의 처음 자세는 팔을 40도쯤 내린 자세라서, 어깨를 몇 도 돌리라고 적으면
// 게임마다 따로 어긋난다(팔이 몸을 지나 꼬이고 손바닥이 뒤집힌다). 여기서는 어깨에서 손목까지를 한 번에 푼다:
// 팔꿈치는 늘 아래·바깥·뒤쪽으로 접히고, 위팔과 아래팔은 처음 자세에서 가장 짧게 돌아 비틀리지 않는다

/** 어느 팔 */
export type ArmSide = "left" | "right";

/** 팔을 잡는 법 */
export interface ReachOpts {
  /** 팔꿈치가 향하는 쪽(몸 기준: +x 왼쪽·+y 위·+z 앞). 안 주면 아래·바깥·조금 뒤 */
  elbow?: THREE.Vector3;
}

const BONES: Record<ArmSide, readonly [string, string, string]> = {
  left: ["LeftArm", "LeftForeArm", "LeftHand"],
  right: ["RightArm", "RightForeArm", "RightHand"],
};
/** 팔을 다 펴지 않는다 — 끝까지 펴면 팔꿈치가 어느 쪽으로도 꺾일 수 있어 튄다 */
const MOST = 0.985;
/** 손이 어깨에 이보다 가까이 오지 않는다(팔 길이에 대한 몫) — 완전히 접힌 팔은 소매가 뭉친다 */
const LEAST = 0.35;
/** 팔이 몸 가운데 너머 반대쪽으로 넘어가는 한도(방향의 옆 성분) */
const CROSS = 0.5,
  OFF_SQUARED = 1 - CROSS * CROSS,
  OFF_CROSS = Math.sqrt(OFF_SQUARED);
const AX = new THREE.Vector3(1, 0, 0),
  AY = new THREE.Vector3(0, 1, 0),
  AZ = new THREE.Vector3(0, 0, 1);

const shoulder = new THREE.Vector3(),
  joint = new THREE.Vector3(),
  wrist = new THREE.Vector3(),
  aim = new THREE.Vector3(),
  toward = new THREE.Vector3(),
  pole = new THREE.Vector3(),
  bent = new THREE.Vector3(),
  from = new THREE.Vector3(),
  to = new THREE.Vector3(),
  spot = new THREE.Vector3(),
  upperWay = new THREE.Vector3(),
  foreWay = new THREE.Vector3();
const bodyTurn = new THREE.Quaternion(),
  parentTurn = new THREE.Quaternion(),
  boneTurn = new THREE.Quaternion(),
  swing = new THREE.Quaternion(),
  toWorld = new THREE.Quaternion(),
  toModel = new THREE.Quaternion(),
  step = new THREE.Quaternion();

/**
 * 그 팔의 손목을 target(세계의 자리)에 가져간다. 닿지 않으면 그쪽으로 뻗는다.
 * 몸통(Hips·Spine)을 다 잡은 뒤에 부른다 — 어깨의 자리를 지금 자세에서 읽는다
 */
export function reachHand(rig: Rig, side: ArmSide, target: THREE.Vector3, opts: ReachOpts = {}) {
  solve(rig, side, target, opts.elbow, false);
}

// 어깨에서 손목까지를 푼다. elbow 는 팔꿈치가 향하는 쪽 — isWorld 면 세계 기준, 아니면 몸 기준(없으면 아래·바깥·조금 뒤)
function solve(
  rig: Rig,
  side: ArmSide,
  target: THREE.Vector3,
  elbow: THREE.Vector3 | undefined,
  isWorld: boolean,
) {
  const [upperName, foreName, handName] = BONES[side];
  const upper = rig.B[upperName],
    fore = rig.B[foreName],
    hand = rig.B[handName];
  if (!upper || !fore || !hand || !upper.parent) return;
  // 처음 자세에서 시작한다(지난 프레임의 돌림이 쌓이지 않게)
  upper.quaternion.copy(rig.R0[upperName].q);
  fore.quaternion.copy(rig.R0[foreName].q);
  hand.quaternion.copy(rig.R0[handName].q);
  upper.parent.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  shoulder.setFromMatrixPosition(upper.matrixWorld);
  joint.setFromMatrixPosition(fore.matrixWorld);
  wrist.setFromMatrixPosition(hand.matrixWorld);
  const upperLong = joint.distanceTo(shoulder),
    foreLong = wrist.distanceTo(joint),
    whole = upperLong + foreLong;
  toward.copy(target).sub(shoulder);
  const wanted = toward.length(),
    nearest = whole * LEAST,
    farthest = whole * MOST,
    far = THREE.MathUtils.clamp(wanted, nearest, farthest);
  if (wanted < 1e-5) toward.set(0, -1, 0);
  toward.normalize();
  aim.copy(shoulder).addScaledVector(toward, far);
  // 팔꿈치: 어깨-손 선에서 pole 쪽으로 벗어난 자리
  rig.tiltG.getWorldQuaternion(bodyTurn);
  if (isWorld && elbow) pole.copy(elbow);
  else elbowWay(side, elbow).applyQuaternion(bodyTurn);
  const lean = pole.dot(toward);
  pole.addScaledVector(toward, -lean);
  // 팔꿈치 쪽이 팔과 나란하면(편 팔) 기본 쪽으로 접는다
  if (pole.lengthSq() < 1e-6) {
    elbowWay(side).applyQuaternion(bodyTurn);
    const again = pole.dot(toward);
    pole.addScaledVector(toward, -again);
  }
  if (pole.lengthSq() < 1e-6) pole.set(0, 0, -1).applyQuaternion(bodyTurn);
  pole.normalize();
  const along = (upperLong * upperLong + far * far - foreLong * foreLong) / (2 * far),
    offSquared = upperLong * upperLong - along * along,
    offSafe = Math.max(0, offSquared),
    off = Math.sqrt(offSafe);
  bent.copy(shoulder).addScaledVector(toward, along).addScaledVector(pole, off);
  // 위팔: 어깨→팔꿈치를 새 방향으로
  from.copy(joint).sub(shoulder).normalize();
  to.copy(bent).sub(shoulder).normalize();
  turnBone(upper, from, to);
  // 아래팔: 팔꿈치→손목을 손이 갈 자리로
  upper.updateWorldMatrix(false, true);
  joint.setFromMatrixPosition(fore.matrixWorld);
  wrist.setFromMatrixPosition(hand.matrixWorld);
  from.copy(wrist).sub(joint).normalize();
  to.copy(aim).sub(joint).normalize();
  turnBone(fore, from, to);
  fore.updateWorldMatrix(false, true);
}

/**
 * 그 팔을 way 쪽(몸 기준: +x 왼쪽·+y 위·+z 앞)으로 뻗는다. bend 는 접는 정도(0 = 거의 다 폄, 1 = 가장 많이 접음)
 */
export function pointArm(
  rig: Rig,
  side: ArmSide,
  way: THREE.Vector3,
  bend = 0.15,
  opts: ReachOpts = {},
) {
  const [upperName, foreName, handName] = BONES[side];
  const upper = rig.B[upperName],
    fore = rig.B[foreName],
    hand = rig.B[handName];
  if (!upper || !fore || !hand || !upper.parent) return;
  upper.quaternion.copy(rig.R0[upperName].q);
  fore.quaternion.copy(rig.R0[foreName].q);
  upper.parent.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  shoulder.setFromMatrixPosition(upper.matrixWorld);
  joint.setFromMatrixPosition(fore.matrixWorld);
  wrist.setFromMatrixPosition(hand.matrixWorld);
  const whole = joint.distanceTo(shoulder) + wrist.distanceTo(joint),
    folded = THREE.MathUtils.clamp(bend, 0, 1),
    share = MOST - (MOST - LEAST) * folded,
    long = whole * share;
  rig.tiltG.getWorldQuaternion(bodyTurn);
  spot.copy(way).normalize().applyQuaternion(bodyTurn);
  spot.multiplyScalar(long).add(shoulder);
  reachHand(rig, side, spot, opts);
}

/**
 * 그 팔을 poseBone 과 같은 값으로 잡는다 — 위팔(sw = 앞뒤, lo = 내리기·들기, tw = 위에서 본 돌리기)과
 * 아래팔(foreSw·foreLo·foreTw)에 주던 값 그대로다. 팔꿈치와 손이 놓이는 자리는 그 값이 뜻하던 그대로이고,
 * 뼈는 그 자리로 가장 짧게 돌아서 손바닥이 뒤집히지 않는다. 손이 몸 가운데를 넘어 반대쪽으로 꼬이지도 않는다
 */
export function swingArm(
  rig: Rig,
  side: ArmSide,
  sw: number,
  lo: number,
  tw = 0,
  foreSw = 0,
  foreLo = 0,
  foreTw = 0,
) {
  const [upperName, foreName, handName] = BONES[side];
  const upper = rig.B[upperName],
    fore = rig.B[foreName],
    hand = rig.B[handName];
  if (!upper || !fore || !hand || !upper.parent) return;
  upper.quaternion.copy(rig.R0[upperName].q);
  fore.quaternion.copy(rig.R0[foreName].q);
  hand.quaternion.copy(rig.R0[handName].q);
  upper.parent.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  shoulder.setFromMatrixPosition(upper.matrixWorld);
  joint.setFromMatrixPosition(fore.matrixWorld);
  wrist.setFromMatrixPosition(hand.matrixWorld);
  // 값은 처음 자세의 몸 모델 축으로 준 것이다 — 지금 가슴이 기운 만큼을 걷어 내고 돌린 뒤 다시 얹는다
  const chestRest = rig.R0[upper.parent.name];
  upper.parent.getWorldQuaternion(toWorld);
  if (chestRest) toWorld.multiply(chestRest.wi);
  toModel.copy(toWorld).invert();
  upperWay.copy(joint).sub(shoulder).applyQuaternion(toModel);
  foreWay.copy(wrist).sub(joint).applyQuaternion(toModel);
  const forward = sw * rig.faceDir,
    foreForward = foreSw * rig.faceDir;
  turnOf(forward, lo, tw, swing);
  turnOf(foreForward, foreLo, foreTw, boneTurn);
  boneTurn.premultiply(swing);
  upperWay.applyQuaternion(swing);
  foreWay.applyQuaternion(boneTurn);
  spot.copy(upperWay).add(foreWay);
  // 손이 몸 가운데 너머로는 CROSS 까지만(두 손이 가운데에서 만날 만큼)
  const long = spot.length(),
    outward = side === "left" ? rig.leftDir : -rig.leftDir;
  if (long > 1e-6) spot.divideScalar(long);
  const across = spot.z * outward;
  if (across < -CROSS) {
    // 옆 성분만 한도로 줄이고 나머지(앞뒤·위아래)를 그만큼 키운다. 나머지가 없으면 아래로 내린다
    const rest = Math.hypot(spot.x, spot.y),
      isFlat = rest < 1e-3;
    if (isFlat) spot.set(0, -1, 0);
    const size = isFlat ? 1 : rest,
      kept = OFF_CROSS / size,
      x = spot.x * kept,
      y = spot.y * kept,
      z = -CROSS * outward;
    spot.set(x, y, z);
  }
  spot.multiplyScalar(long).applyQuaternion(toWorld).add(shoulder);
  upperWay.applyQuaternion(toWorld);
  solve(rig, side, spot, upperWay, true);
}

/** 그 팔의 어깨가 지금 있는 자리(세계)를 out 에 담는다 */
export function shoulderAt(rig: Rig, side: ArmSide, out: THREE.Vector3) {
  const upper = rig.B[BONES[side][0]];
  if (!upper) return out.set(0, 0, 0);
  upper.updateWorldMatrix(true, false);
  return out.setFromMatrixPosition(upper.matrixWorld);
}

/* ─── 내부 ─────────────────────────── */

// 팔꿈치가 향하는 쪽(몸 기준)을 pole 에 담는다: 준 것이 없으면 아래·그 팔의 바깥·조금 뒤
function elbowWay(side: ArmSide, given?: THREE.Vector3) {
  if (given) return pole.copy(given);
  const out = side === "left" ? 1 : -1;
  const x = out * 0.55;
  return pole.set(x, -1, -0.45);
}

// poseBone 과 같은 차례의 돌림(앞뒤 → 위에서 본 돌리기 → 내리기)을 out 에 담는다
function turnOf(forward: number, lo: number, tw: number, out: THREE.Quaternion) {
  out.setFromAxisAngle(AZ, forward);
  step.setFromAxisAngle(AY, tw);
  out.multiply(step);
  step.setFromAxisAngle(AX, lo);
  return out.multiply(step);
}

// 뼈를 세계에서 from → to 로 가장 짧게 돌린다
function turnBone(bone: THREE.Bone, a: THREE.Vector3, b: THREE.Vector3) {
  if (!bone.parent) return;
  swing.setFromUnitVectors(a, b);
  bone.parent.getWorldQuaternion(parentTurn);
  bone.getWorldQuaternion(boneTurn);
  boneTurn.premultiply(swing);
  parentTurn.invert();
  bone.quaternion.copy(parentTurn).multiply(boneTurn);
}
