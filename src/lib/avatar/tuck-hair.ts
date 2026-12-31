import * as THREE from "three";

// 머리를 통째로 덮는 것(우주 헬멧)을 쓰면 긴 머리와 묶은 머리가 껍데기를 뚫고 나온다. 안쪽에 든 머리카락만 남긴다

/** 껍데기 안쪽 — 쓴 것의 바깥 상자에 견준 반지름(장식·테를 뺀 만큼) */
const INSIDE = new THREE.Vector3(0.8, 0.78, 0.78);
/** 앞은 얼굴이 보이는 창이라 앞머리를 남긴다 */
const FRONT_ROOM = 0.76;

/** 감추기 전의 머리카락 모양(벗으면 되돌린다) */
const wholeOf = new WeakMap<THREE.Mesh, THREE.BufferGeometry>();

/** 쓴 것(hat) 밖으로 나오는 머리카락의 면을 뺀다 */
export function tuckHair(hair: THREE.Object3D, hat: THREE.Object3D) {
  untuckHair(hair);
  hair.updateWorldMatrix(true, true);
  hat.updateWorldMatrix(true, true);
  const box = localBox(hat);
  const middle = new THREE.Vector3(),
    reach = new THREE.Vector3();
  box.getCenter(middle);
  box.getSize(reach).multiplyScalar(0.5).multiply(INSIDE);
  const toHat = hat.matrixWorld.clone().invert();
  hair.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const whole = node.geometry as THREE.BufferGeometry;
    const toLocal = toHat.clone().multiply(node.matrixWorld);
    const isIn = insideOf(whole, toLocal, middle, reach);
    wholeOf.set(node, whole);
    node.geometry = keepFaces(whole, isIn);
  });
}

/** 감춘 머리카락을 되돌린다 */
export function untuckHair(hair: THREE.Object3D | undefined) {
  hair?.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const whole = wholeOf.get(node);
    if (!whole) return;
    // 점은 원래 모양과 같이 쓴다 — 떼어 내고 치워야 다른 아바타의 머리까지 지워지지 않는다
    const cut = node.geometry as THREE.BufferGeometry;
    for (const name of Object.keys(cut.attributes)) cut.deleteAttribute(name);
    cut.dispose();
    node.geometry = whole;
    wholeOf.delete(node);
  });
}

/* ─── 내부 ─────────────────────────── */

// 부품 자신의 자리에서 잰 상자(머리가 기울어 있어도 같다)
function localBox(part: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3(),
    toPart = part.matrixWorld.clone().invert();
  part.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const geometry = node.geometry as THREE.BufferGeometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const toLocal = toPart.clone().multiply(node.matrixWorld);
    if (!geometry.boundingBox) return;
    const own = geometry.boundingBox.clone().applyMatrix4(toLocal);
    box.union(own);
  });
  return box;
}

// 점마다 타원 안에 드는가
function insideOf(
  geometry: THREE.BufferGeometry,
  toLocal: THREE.Matrix4,
  middle: THREE.Vector3,
  reach: THREE.Vector3,
): boolean[] {
  const { position } = geometry.attributes,
    at = new THREE.Vector3();
  return Array.from({ length: position.count }, (_, i) => {
    at.fromBufferAttribute(position, i).applyMatrix4(toLocal).sub(middle).divide(reach);
    if (at.x > 0) at.x *= FRONT_ROOM;
    return at.lengthSq() < 1;
  });
}

// 세 점이 모두 안에 든 면만 남긴 모양. 점은 원래 것을 같이 쓴다
function keepFaces(whole: THREE.BufferGeometry, isIn: boolean[]): THREE.BufferGeometry {
  const { index, attributes } = whole,
    count = index ? index.count : attributes.position.count,
    kept: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const face = [i, i + 1, i + 2].map((k) => (index ? index.getX(k) : k));
    if (face.every((k) => isIn[k])) kept.push(...face);
  }
  const left = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries(attributes)) left.setAttribute(name, values);
  left.setIndex(kept);
  return left;
}
