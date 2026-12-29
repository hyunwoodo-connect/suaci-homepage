import * as THREE from "three";

// 소매의 점을 가려낸다. 몸과 옷이 한 덩어리인 모델이라 소매도 몸 메시의 점이다 — 팔을 내리고 선 처음 자세에서는
// 소매 아랫면이 허리 아래까지 내려와 치마 자락과 높이가 겹친다. 높이만 보고 치마로 알면 소매가 다리뼈에 묶여 팔꿈치에서 찢긴다.
// 그래서 팔 뼈대(어깨→팔꿈치→손목)에서 가까운 점은 소매로 친다

/** 팔 뼈대의 한 마디(메시 기준, 처음 자세) */
export type ArmSegment = readonly [THREE.Vector3, THREE.Vector3];

const ARM_CHAINS = [
  ["LeftArm", "LeftForeArm", "LeftHand"],
  ["RightArm", "RightForeArm", "RightHand"],
] as const;

const turn = new THREE.Matrix4(),
  along = new THREE.Vector3(),
  off = new THREE.Vector3();

/** 메시의 두 팔 마디들(위팔·아래팔). 그 이름의 뼈가 없으면 그 팔은 뺀다 */
export function armSegments(mesh: THREE.SkinnedMesh): ArmSegment[] {
  const segments: ArmSegment[] = [];
  for (const chain of ARM_CHAINS) {
    const spots = chain.map((name) => restSpot(mesh, name));
    const [shoulder, elbow, wrist] = spots;
    if (!shoulder || !elbow || !wrist) continue;
    segments.push([shoulder, elbow], [elbow, wrist]);
  }
  return segments;
}

/** 점 p 에서 마디(a→b)까지의 거리 */
export function distanceToSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  along.subVectors(b, a);
  off.subVectors(p, a);
  const long = along.lengthSq(),
    share = long > 0 ? off.dot(along) / long : 0,
    t = THREE.MathUtils.clamp(share, 0, 1);
  return off.addScaledVector(along, -t).length();
}

/** 점 p 가 팔 마디 어느 하나에서 reach 안에 있나(소매의 점인가) */
export function isSleevePoint(
  p: THREE.Vector3,
  segments: readonly ArmSegment[],
  reach: number,
): boolean {
  return segments.some(([a, b]) => distanceToSegment(p, a, b) < reach);
}

/* ─── 내부 ─────────────────────────── */

// 그 이름의 뼈가 처음 자세에서 있는 자리(메시 기준). 없으면 null
function restSpot(mesh: THREE.SkinnedMesh, name: string): THREE.Vector3 | null {
  const at = mesh.skeleton.bones.findIndex((b) => b.name === name);
  if (at < 0) return null;
  turn.copy(mesh.skeleton.boneInverses[at]).invert();
  const spot = new THREE.Vector3().setFromMatrixPosition(turn);
  // 묶을 때의 메시 자리(bindMatrix)를 걷어 낸다 — bindMatrixInverse 는 몸을 틀에 넣은 뒤로 매 프레임 바뀐다
  turn.copy(mesh.bindMatrix).invert();
  return spot.applyMatrix4(turn);
}
