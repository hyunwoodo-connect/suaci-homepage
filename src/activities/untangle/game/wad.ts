import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";

// 이어폰의 알과, 주머니에서 꼬여 나온 이어폰 한 뭉치. 알이 달려 있어야 이것이 이어폰인 줄 안다

/** 줄의 굵기 · 알의 크기(m) */
const WIRE = 0.0095,
  BUD = 0.036;
/** 뭉치의 크기 · 뭉치의 가운데가 탁자에서 뜬 높이 */
const WAD = 0.135,
  WAD_HIGH = 0.14;
/** 뭉치에서 삐져나온 두 알이 놓이는 자리(뭉치의 가운데에서, x·z) */
const ENDS: readonly (readonly [number, number])[] = [
  [-0.3, 0.12],
  [0.28, 0.17],
];

/** 뭉치가 탁자에 놓였을 때 가운데의 높이 */
export const WAD_REST = WAD_HIGH;

/** 이어폰 알 하나: 둥근 머리, 귀에 닿는 은빛 망, 줄로 이어지는 짧은 대. 대는 -z 쪽(줄이 오는 쪽)으로 눕는다 */
export function earbud(shell: THREE.Material, mesh: THREE.Material): THREE.Group {
  const bud = new THREE.Group();
  const ball = new THREE.SphereGeometry(BUD, 18, 14),
    disc = new THREE.CylinderGeometry(0.021, 0.021, 0.008, 16),
    rod = new THREE.CapsuleGeometry(0.013, 0.07, 4, 10);
  const head = new THREE.Mesh(ball, shell),
    grille = new THREE.Mesh(disc, mesh),
    stem = new THREE.Mesh(rod, shell);
  head.scale.set(1, 0.82, 1);
  grille.position.y = BUD * 0.78;
  stem.rotation.x = Math.PI / 2;
  stem.position.set(0, -0.004, -0.055);
  for (const part of [head, grille, stem]) {
    part.castShadow = true;
    bud.add(part);
  }
  return bud;
}

/** 꼬인 이어폰 한 뭉치(늘 같은 모양): 가는 줄이 마구 엉킨 덩어리에서 두 알이 양옆으로 삐져나와 있다 */
export function tangled(shell: THREE.Material, mesh: THREE.Material): THREE.Group {
  const wad = new THREE.Group();
  const [left, right] = ENDS,
    floor = BUD * 0.8 - WAD_HIGH;
  // 알에서 뭉치로 들어가는 줄(끝과, 뭉치에 조금 못 미친 자리)
  const lead = ([x, z]: readonly [number, number]) => {
    const end = new THREE.Vector3(x, floor, z),
      near = end.clone();
    near.x *= 0.55;
    near.z *= 0.4;
    return [end, near];
  };
  const knots: THREE.Vector3[] = lead(left);
  for (let i = 0; i < 44; i += 1) {
    const around = i * 2.4,
      wide = WAD * (0.55 + 0.45 * swing(i, 3.1)),
      x = Math.cos(around) * wide,
      y = swing(i, 1.7, 0.6) * WAD * 0.8,
      z = Math.sin(around) * wide,
      knot = new THREE.Vector3(x, y, z);
    knots.push(knot);
  }
  const [end, near] = lead(right);
  knots.push(near, end);
  const path = new THREE.CatmullRomCurve3(knots, false, "catmullrom", 0.6),
    tube = new THREE.TubeGeometry(path, 420, WIRE, 7, false),
    wire = new THREE.Mesh(tube, shell);
  wire.castShadow = true;
  wad.add(wire);
  for (const [x, z] of ENDS) {
    const bud = earbud(shell, mesh);
    bud.position.set(x, floor, z);
    // 대가 뭉치 쪽을 보게 돌린다
    bud.rotation.y = Math.atan2(-x, -z) + Math.PI;
    wad.add(bud);
  }
  return wad;
}

/** 이 파일이 지은 것(알·뭉치)의 모양을 치운다. 재질은 준 쪽이 치운다 */
export function disposeShapes(group: THREE.Object3D) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) child.geometry.dispose();
  });
}
