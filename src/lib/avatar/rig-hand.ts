import * as THREE from "three";

import type { Rig, SkinPoint } from "./rig-body";

// 손에 든 것은 손뼈가 아니라 보이는 손의 살을 따라간다. 자동 뼈대가 살과 어긋나 있어서다 — 손뼈는 가슴 앞뒤에 있고, 손 살은 손뼈가
// 아닌 뼈에 묶여 있다(한쪽은 머리 앞 뼈 headfront, 다른 쪽은 다리 뼈). 손뼈 자리에 놓으면 든 것이 몸 앞 허공에 뜬다.
// 그래서 손이 어디인지도 살에서 찾는다(처음 자세의 몸 옆 끝). 그 살이 거의 한 뼈에 묶였으면 그 뼈에 끼우고, 나눠 묶였으면
// 살(점) 몇 개를 매 프레임 따라간다 — 이때 방향은 몸에 대해 그대로 둔다(가방은 늘 몸 아래쪽으로 늘어진다)

/** 손에 든 것이 따라가는 손 살(점) 수 */
const PALM_POINTS = 12;
/** 처음 자세의 몸 옆 끝에서 이만큼 안쪽까지를 손으로 친다(몸 기준 — 키 1.2 의 손 길이) */
const HAND_DEPTH = 0.07;

const pv = new THREE.Vector3();

/** 지금 자세에서 점들의 가운데(몸 모델 기준)를 out 에 담는다 */
export function palmCenter(rig: Rig, points: readonly SkinPoint[], out: THREE.Vector3) {
  out.set(0, 0, 0);
  for (const mesh of rig.skins) mesh.skeleton.update();
  for (const p of points) {
    const at = skinAt(rig.av, p);
    out.add(at);
  }
  return out.divideScalar(points.length);
}

/** 손 살을 따라가는 것을 이번 프레임 자세의 그 살 자리로 옮긴다(몸짓을 다 잡은 뒤 부른다) */
export function followHand(rig: Rig) {
  const held = rig.held;
  if (!held) return;
  rig.av.updateMatrixWorld(true);
  palmCenter(rig, held.points, held.G.position).add(held.offset);
}

/**
 * 그 쪽(side — z 의 부호) 손의 살(점)들. 처음 자세는 팔을 옆(z)으로 뻗고 서 있어서, 몸 옆 끝에서 HAND_DEPTH 안쪽까지가 손이다.
 * 그중 손 가운데에 가까운 PALM_POINTS 개만 쓴다(가운데가 손끝 쪽으로 쏠리지 않게)
 */
export function handSkinPoints(rig: Rig, side: number): SkinPoint[] {
  const edge = rig.ct.z + (side * rig.sz.z) / 2;
  const hand: { p: SkinPoint; at: THREE.Vector3 }[] = [];
  const middle = new THREE.Vector3();
  for (const mesh of rig.skins) {
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const at = new THREE.Vector3().fromBufferAttribute(position, i);
      if (Math.abs(edge - at.z) > HAND_DEPTH) continue;
      hand.push({ p: { mesh, i }, at });
      middle.add(at);
    }
  }
  if (hand.length === 0) return [];
  middle.divideScalar(hand.length);
  hand.sort((a, b) => a.at.distanceToSquared(middle) - b.at.distanceToSquared(middle));
  return hand.slice(0, PALM_POINTS).map(({ p }) => p);
}

/** 점들이 가장 많이 묶인 뼈와 그 몫(0..1) */
export function mainBoneOf(points: readonly SkinPoint[]): {
  main: THREE.Bone | null;
  share: number;
} {
  const sum = new Map<THREE.Bone, number>();
  for (const { mesh, i } of points)
    for (const [b, w] of skinPairs(mesh, i)) {
      const bone = mesh.skeleton.bones[b],
        total = (sum.get(bone) ?? 0) + w;
      sum.set(bone, total);
    }
  let main: THREE.Bone | null = null,
    most = 0;
  for (const [bone, w] of sum)
    if (w > most) {
      main = bone;
      most = w;
    }
  const share = points.length ? most / points.length : 0;
  return { main, share };
}

/* ─── 내부 ─────────────────────────── */

// 지금 자세에서 점 하나의 자리(몸 모델 기준). 뼈 행렬(skeleton.update)은 부르는 쪽이 먼저 맞춘다.
// 돌려주는 벡터는 다음 부름에 덮인다
function skinAt(av: THREE.Group, { mesh, i }: SkinPoint) {
  mesh.getVertexPosition(i, pv);
  pv.applyMatrix4(mesh.matrixWorld);
  return av.worldToLocal(pv);
}

// 점 하나의 [뼈 차례, 무게] 넷
function skinPairs(mesh: THREE.SkinnedMesh, i: number): [number, number][] {
  const index = mesh.geometry.attributes.skinIndex,
    w = mesh.geometry.attributes.skinWeight;
  return [
    [index.getX(i), w.getX(i)],
    [index.getY(i), w.getY(i)],
    [index.getZ(i), w.getZ(i)],
    [index.getW(i), w.getW(i)],
  ];
}
