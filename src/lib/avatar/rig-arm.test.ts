import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { pointArm, reachHand, swingArm } from "./rig-arm";
import type { Rig } from "./rig-body";

// 시험용 몸: 얼굴은 +x, 왼팔은 -z 쪽. 팔은 처음 자세에서 옆으로 40도쯤 내려와 있다(진짜 몸과 같다)
function makeRig(): Rig {
  const av = new THREE.Group(),
    tiltG = new THREE.Group(),
    chest = new THREE.Bone();
  chest.position.set(0, 0.76, 0);
  av.add(chest);
  tiltG.add(av);
  const B: Record<string, THREE.Bone> = {};
  const R0: Rig["R0"] = {};
  for (const [name, z] of [
    ["Left", -1],
    ["Right", 1],
  ] as const) {
    const upper = new THREE.Bone(),
      fore = new THREE.Bone(),
      hand = new THREE.Bone();
    upper.position.set(0, 0, 0.12 * z);
    fore.position.set(0, -0.085, 0.1 * z);
    hand.position.set(0, -0.085, 0.1 * z);
    chest.add(upper);
    upper.add(fore);
    fore.add(hand);
    B[`${name}Arm`] = upper;
    B[`${name}ForeArm`] = fore;
    B[`${name}Hand`] = hand;
  }
  tiltG.updateMatrixWorld(true);
  for (const k in B) {
    const w = new THREE.Quaternion();
    B[k].getWorldQuaternion(w);
    R0[k] = { q: B[k].quaternion.clone(), w, wi: w.clone().invert() };
  }
  return { av, tiltG, B, R0, faceDir: 1, leftDir: -1 } as unknown as Rig;
}

function at(bone: THREE.Bone) {
  bone.updateWorldMatrix(true, false);
  return new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
}

describe("rig-arm", () => {
  it("reachHand: 닿는 자리 → 손목이 그 자리에 간다", () => {
    const rig = makeRig(),
      target = new THREE.Vector3(0.18, 0.7, -0.08);
    reachHand(rig, "left", target);
    const gap = at(rig.B.LeftHand).distanceTo(target);
    expect(gap).toBeLessThan(0.002);
  });

  it("reachHand: 닿지 않는 자리 → 그쪽으로 뻗되 팔 길이는 그대로다", () => {
    const rig = makeRig(),
      before = at(rig.B.LeftForeArm).distanceTo(at(rig.B.LeftHand)),
      target = new THREE.Vector3(3, 0.76, -0.12);
    reachHand(rig, "left", target);
    const hand = at(rig.B.LeftHand),
      after = at(rig.B.LeftForeArm).distanceTo(hand);
    expect(after).toBeCloseTo(before, 5);
    expect(hand.x).toBeGreaterThan(0.2);
  });

  it("reachHand: 여러 번 불러도 → 같은 자세다(돌림이 쌓이지 않는다)", () => {
    const rig = makeRig(),
      target = new THREE.Vector3(0.15, 0.6, -0.1);
    reachHand(rig, "left", target);
    const once = rig.B.LeftArm.quaternion.clone();
    reachHand(rig, "left", target);
    const drift = once.angleTo(rig.B.LeftArm.quaternion);
    expect(drift).toBeLessThan(1e-6);
  });

  it("reachHand: 팔꿈치 → 어깨-손 선보다 아래로 접힌다", () => {
    const rig = makeRig(),
      target = new THREE.Vector3(0.14, 0.76, -0.12);
    reachHand(rig, "left", target);
    expect(at(rig.B.LeftForeArm).y).toBeLessThan(0.76);
  });

  it("pointArm: 앞으로 → 손이 어깨 앞에 온다", () => {
    const rig = makeRig(),
      // 몸 기준 앞(+z)은 틀이 돌리기 전이라 세계의 +z
      forward = new THREE.Vector3(0, 0, 1);
    pointArm(rig, "right", forward, 0);
    const hand = at(rig.B.RightHand);
    expect(hand.z).toBeGreaterThan(0.3);
  });

  it("swingArm: 값이 0 → 처음 자세의 방향 그대로다", () => {
    const rig = makeRig(),
      before = at(rig.B.LeftHand);
    swingArm(rig, "left", 0, 0, 0);
    const moved = at(rig.B.LeftHand).distanceTo(before);
    expect(moved).toBeLessThan(0.01);
  });

  it("swingArm: 가슴이 기울어 있어도 → 값이 0 이면 팔은 가슴을 따라간 처음 자세다", () => {
    const rig = makeRig(),
      chest = rig.B.LeftArm.parent as THREE.Bone;
    chest.rotation.set(0.3, 0.2, 0.5);
    const before = at(rig.B.LeftHand);
    swingArm(rig, "left", 0, 0);
    const moved = at(rig.B.LeftHand).distanceTo(before);
    expect(moved).toBeLessThan(0.01);
  });

  it("swingArm: 아래팔 값 → 예전처럼 위팔 돌림 위에 아래팔 돌림을 얹은 자리에 손이 간다", () => {
    const rig = makeRig(),
      sw = 0.9,
      lo = -0.6,
      foreLo = -0.6;
    // 예전 계산: 어깨 + D위팔·위팔 + D위팔·D아래팔·아래팔 (얼굴 +x, 값은 모델 축)
    const up = new THREE.Quaternion().setFromEuler(new THREE.Euler(lo, 0, sw, "ZYX")),
      low = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), foreLo),
      both = up.clone().multiply(low);
    const shoulder = at(rig.B.LeftArm),
      upper = at(rig.B.LeftForeArm).sub(shoulder).applyQuaternion(up),
      fore = at(rig.B.LeftHand).sub(at(rig.B.LeftForeArm)).applyQuaternion(both),
      wanted = shoulder.clone().add(upper).add(fore);
    swingArm(rig, "left", sw, lo, 0, 0, foreLo);
    const gap = at(rig.B.LeftHand).distanceTo(wanted);
    expect(gap).toBeLessThan(0.01);
  });

  it("swingArm: 수직을 한참 넘겨 내리라고 해도 → 손이 반대쪽 어깨 밖으로 넘어가지 않는다", () => {
    const rig = makeRig();
    // 왼팔(-z)을 142도 내린다: 예전에는 몸을 지나 오른쪽으로 꼬였다
    swingArm(rig, "left", 0, 2.5 * rig.leftDir, 0);
    const hand = at(rig.B.LeftHand);
    expect(hand.z).toBeLessThan(0.12);
  });

  it("swingArm: 앞으로 뻗지 않고 수직을 넘겨 내린 팔 → 몸통 속이 아니라 어깨 바깥에 매달린다", () => {
    const rig = makeRig();
    swingArm(rig, "left", 0.1, 1.2 * rig.leftDir, 0, 0.3);
    const hand = at(rig.B.LeftHand),
      shoulder = at(rig.B.LeftArm);
    expect(hand.z).toBeLessThan(shoulder.z);
  });

  it("swingArm: 앞으로 뻗은 팔 → 두 손이 가운데에서 만날 수 있다", () => {
    const rig = makeRig();
    swingArm(rig, "left", 1.2, 1.4 * rig.leftDir, 0);
    const hand = at(rig.B.LeftHand),
      shoulder = at(rig.B.LeftArm);
    expect(hand.z).toBeGreaterThan(shoulder.z);
  });
});
