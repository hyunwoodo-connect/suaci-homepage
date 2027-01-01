import * as THREE from "three";

import type { Friend } from "./crew";
import type { Yard } from "./yard";

// 말풍선이 피해 갈 얼굴과 손의 자리(세계)

/** 얼굴이나 손 하나: 가운데와 반지름(m) */
interface Face {
  spot: THREE.Vector3;
  r: number;
}

/** 머리의 가운데(머리 안에서)와 반지름 */
const HEADS = {
  bear: { y: 0.24, r: 0.38 },
  boss: { y: 0.24, r: 0.38 },
  rabbit: { y: 0.18, r: 0.3 },
  ears: { y: 0.6, r: 0.2 },
} as const;
/** 내 머리: 서 있을 때와 뛰어올랐을 때 */
const MINE = [0.95, 1.27],
  MINE_R = 0.28;
/** 동료의 머리 꼭대기(m) */
const CROWN = { cat: 0.72, boss: 1.32 } as const,
  BEAR_CROWN = 1.42;

/** 지금 보이는 얼굴들과 줄 잡는 손들 */
export function facesIn(yard: Yard): Face[] {
  const [bear, rabbit] = yard.turners,
    out: Face[] = MINE.map((y) => ({ spot: new THREE.Vector3(yard.x, y, 0), r: MINE_R }));
  const heads = [
    { head: bear.head, size: HEADS.bear },
    { head: rabbit.head, size: HEADS.rabbit },
    { head: rabbit.head, size: HEADS.ears },
  ];
  for (const { head, size } of heads) {
    const spot = new THREE.Vector3(0, size.y, 0);
    head.localToWorld(spot);
    out.push({ spot, r: size.r });
  }
  for (const one of yard.friends) {
    if (!one.root.visible) continue;
    const spot = one.root.position.clone(),
      isBoss = one.who === "boss",
      r = isBoss ? 0.36 : 0.26;
    spot.y += CROWN[one.who] - r;
    out.push({ spot, r });
  }
  for (const turner of yard.turners) {
    const spot = turner.paw.clone();
    out.push({ spot, r: 0.12 });
  }
  return out;
}

/** 말하는 동료의 머리 꼭대기. 들썩여도 말풍선은 따라 흔들리지 않는다 */
export function crownOf(friend: Friend): THREE.Vector3 {
  const { x, z } = friend.root.position;
  return new THREE.Vector3(x, CROWN[friend.who], z);
}

/** 수를 세는 곰의 머리 꼭대기 */
export function bearCrown(yard: Yard): THREE.Vector3 {
  const { x, z } = yard.turners[0].root.position;
  return new THREE.Vector3(x, BEAR_CROWN, z);
}

/** 그 자리에서 r(m)이 화면에서 차지하는 크기(px) */
export function pixelsOf(
  r: number,
  spot: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  high: number,
): number {
  const away = spot.distanceTo(camera.position),
    angle = (camera.fov * Math.PI) / 360,
    half = Math.tan(angle) * away;
  return (r / half) * (high / 2);
}
