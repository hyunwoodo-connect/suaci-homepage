import * as THREE from "three";

import type { FistShape } from "./fist";

// 주먹의 겉. 손의 점은 180개쯤이고 손가락 쪽에 몰려 있어서, 그 점들만 달걀꼴에 올리면 윤곽이 각지고 군데군데 패인다.
// 그래서 손의 점은 속에 모으고, 겉은 고르게 나눈 달걀꼴 면을 같은 메시에 덧붙여 그린다(같은 살색·같은 손뼈)

/** 덧붙일 면: 점의 자리·바깥 방향(셋씩)과 세모의 꼭짓점(이 면 안에서의 차례, 셋씩) */
export interface FistShell {
  positions: number[];
  normals: number[];
  corners: number[];
}

/** 둘레를 나누는 수 · 축을 따라 나누는 수 */
const AROUND = 28,
  RINGS = 16;

const side = new THREE.Vector3(),
  other = new THREE.Vector3(),
  ring = new THREE.Vector3(),
  spot = new THREE.Vector3(),
  facing = new THREE.Vector3();

/** 그 달걀꼴(shape)의 겉면을 만든다. 세모는 바깥에서 볼 때 시계 반대 방향으로 돈다 */
export function fistShell(shape: FistShape, around = AROUND, rings = RINGS): FistShell {
  const { center, axis, long, wide } = shape,
    positions: number[] = [],
    normals: number[] = [],
    corners: number[] = [];
  // 축에 수직인 두 방향
  if (Math.abs(axis.x) < 0.9) side.set(1, 0, 0);
  else side.set(0, 1, 0);
  const lean = side.dot(axis);
  side.addScaledVector(axis, -lean).normalize();
  other.crossVectors(axis, side);
  for (let j = 0; j <= rings; j++) {
    const tilt = (Math.PI * j) / rings,
      up = Math.cos(tilt),
      outward = Math.sin(tilt),
      along = long * up,
      width = wide * outward,
      upOut = up / long,
      sideOut = outward / wide;
    for (let i = 0; i < around; i++) {
      const turn = (Math.PI * 2 * i) / around,
        x = Math.cos(turn),
        y = Math.sin(turn);
      ring.copy(side).multiplyScalar(x).addScaledVector(other, y);
      spot.copy(center).addScaledVector(axis, along).addScaledVector(ring, width);
      facing.copy(ring).multiplyScalar(sideOut).addScaledVector(axis, upOut).normalize();
      positions.push(spot.x, spot.y, spot.z);
      normals.push(facing.x, facing.y, facing.z);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < around; i++) {
      const next = (i + 1) % around,
        a = j * around + i,
        b = j * around + next,
        c = a + around,
        d = b + around;
      corners.push(a, c, b, b, c, d);
    }
  }
  return { positions, normals, corners };
}
