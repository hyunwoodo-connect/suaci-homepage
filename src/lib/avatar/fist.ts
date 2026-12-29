import * as THREE from "three";

// 쥔 손의 모양: 손을 덮지 않고 손의 살(점)을 주먹 겉으로 옮긴다. 주먹은 손목에서 손 쪽으로 조금 나간 자리의 달걀꼴이고,
// 점마다 주먹 가운데에서 본 방향은 그대로 둔 채 거리만 겉에 맞춘다 — 손가락·엄지가 따로 남지 않고 한 덩어리가 된다

/** 주먹: 가운데, 팔이 뻗는 방향(길이 1), 그 방향의 반지름(long)과 둘레의 반지름(wide) */
export interface FistShape {
  center: THREE.Vector3;
  axis: THREE.Vector3;
  long: number;
  wide: number;
}

/** 주먹 가운데를 보는 면은 겉에서 이 몫만큼 속으로 넣는다 */
const SINK = 0.12;
/** 면이 보는 쪽(facing)이 이 사이에서 속 → 겉으로 넘어간다 */
const INWARD = -0.1,
  OUTWARD = 0.35;

/**
 * 그 점을 겉에서 얼마나 속으로 넣을지(가운데에서의 거리에 곱하는 값, 1 = 겉). facing 은 점의 면이 보는 쪽과
 * 가운데에서 그 점을 보는 방향의 내적이다. 접힌 손가락의 안쪽 면처럼 가운데를 보던 면은 겉으로 옮기면 뒤집힌 채 바깥 면과 겹쳐
 * 어둡게 얼룩진다 — 속으로 넣어 바깥을 보던 면 밑에 깔리게 한다
 */
export function fistDepth(facing: number): number {
  const share = (facing - INWARD) / (OUTWARD - INWARD),
    t = THREE.MathUtils.clamp(share, 0, 1),
    eased = t * t * (3 - 2 * t);
  return 1 - SINK * (1 - eased);
}

/**
 * 점 p 를 주먹 겉으로 옮긴 자리를 out 에, 그 자리에서 바깥을 보는 방향(길이 1)을 normal 에 담는다.
 * 가운데와 겹친 점은 팔이 뻗는 쪽 끝으로 보낸다
 */
export function toFist(
  p: THREE.Vector3,
  shape: FistShape,
  out: THREE.Vector3,
  normal: THREE.Vector3,
) {
  const { center, axis, long, wide } = shape;
  out.copy(p).sub(center);
  const far = out.length();
  if (far < 1e-9) out.copy(axis);
  else out.divideScalar(far);
  // 그 방향에서 겉까지의 거리: 달걀꼴의 식 (along/long)² + (around/wide)² = 1
  const along = out.dot(axis),
    aroundLeft = 1 - along * along,
    aroundSquared = Math.max(0, aroundLeft),
    alongPart = (along * along) / (long * long),
    aroundPart = aroundSquared / (wide * wide),
    level = alongPart + aroundPart,
    reach = 1 / Math.sqrt(level);
  // 바깥 방향은 식의 기울기: 축 성분은 long², 둘레 성분은 wide² 로 나눈다
  const alongOut = (along * reach) / (long * long),
    aroundOut = reach / (wide * wide);
  normal.copy(out).addScaledVector(axis, -along).multiplyScalar(aroundOut);
  normal.addScaledVector(axis, alongOut).normalize();
  out.multiplyScalar(reach).add(center);
}
