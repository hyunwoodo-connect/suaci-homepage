import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";

import { REDUCED_MOTION } from "./theme";

// 끝 장면의 벌렁 눕기: 폴짝 뛰며 옆으로 돌고, 닿자마자 무릎을 접으며 뒤로 넘어가 통 튄다. 옆에서 보므로 치마 밑이 보이지 않는다

const HOP = 0.55,
  TURN = 0.04,
  FALL = 0.55,
  HIGH = 0.4;
/** 다 누웠다(초) */
export const FLOPPED = HOP + TURN + FALL;
/** 뒤로 넘어가는 각(rad): 머리가 베개에 얹히게 다 눕지는 않는다 */
const LIE = Math.PI / 2 - 0.12;
const SIDES: readonly ArmSide[] = ["left", "right"],
  STAND = new THREE.Vector3(0.55, -0.7, 0.12),
  FLAT = new THREE.Vector3(0.94, -0.34, -0.04);

// 매 프레임 새로 만들지 않게 하나를 돌려 쓴다
const way = new THREE.Vector3();

/** from 에서 to 로 옮겨 가며 눕는다. t: 시작하고 지난 시간(초), size: 몸의 크기 배수 */
export function flop(
  root: THREE.Object3D,
  rig: Rig | null,
  spot: { from: THREE.Vector3; to: THREE.Vector3 },
  t: number,
  size = 1,
) {
  const clamp = THREE.MathUtils.clamp,
    hopped = t / HOP,
    along = clamp(hopped, 0, 1),
    arc = along * Math.PI,
    lift = Math.sin(arc) * HIGH * size,
    turned = THREE.MathUtils.smoothstep(t, 0.06, HOP),
    falling = (t - HOP - TURN) / FALL,
    fell = clamp(falling, 0, 1),
    settling = (t - FLOPPED) / 0.45,
    after = clamp(settling, 0, 1),
    swing = after * Math.PI,
    rebound = REDUCED_MOTION ? 0 : Math.sin(swing) * (1 - after) * 0.16,
    laid = fell ** 2.2 - rebound;
  root.position.lerpVectors(spot.from, spot.to, along);
  root.position.y += lift + laid * 0.03 * size;
  root.scale.setScalar(size);
  root.rotation.set(0, 0, 0);
  const aside = -turned * (Math.PI / 2 - 0.18);
  root.rotateY(aside);
  const back = -laid * LIE;
  root.rotateX(back);
  if (!rig) return;
  rig.hold.position.set(0, 0, 0);
  const lollPhase = t * 1.7,
    loll = Math.sin(lollPhase) * 0.1 * fell,
    breathPhase = t * 2.2,
    breath = Math.sin(breathPhase) * 0.035 * fell,
    kickPhase = t * 5,
    kick = Math.sin(kickPhase) * 0.05 * fell,
    nod = -fell * 0.05;
  poseBone(rig, "Hips", 0, 0, 0);
  poseBone(rig, "Spine01", breath, 0, 0);
  poseBone(rig, "neck", 0, 0);
  poseBone(rig, "Head", nod, loll);
  // 넘어가는 동안 엉덩이부터 닿게 다리와 허리를 접는다
  const foldPhase = fell * Math.PI,
    fold = Math.sin(foldPhase),
    apart = 0.06 + fell * 0.1,
    leftKick = fell * 0.09 + fold * 0.75 + Math.max(0, kick),
    rightKick = fell * 0.09 + fold * 0.6 + Math.max(0, -kick);
  poseBone(rig, "LeftUpLeg", leftKick, apart);
  poseBone(rig, "RightUpLeg", rightKick, -apart);
  const knee = -fold * 0.8;
  for (const name of ["LeftLeg", "RightLeg"]) poseBone(rig, name, knee, 0);
  for (const name of ["LeftFoot", "RightFoot"]) poseBone(rig, name, 0, 0);
  root.updateMatrixWorld(true);
  for (const side of SIDES) {
    way.copy(STAND).lerp(FLAT, fell);
    if (side === "right") way.x *= -1;
    pointArm(rig, side, way, 0.12);
  }
  followHand(rig);
  if (rig.worn.hand) rig.worn.hand.visible = false;
}
