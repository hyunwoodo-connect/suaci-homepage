import * as THREE from "three";

// 받은 모델(glb)을 무대에 놓기 좋게 다듬는다: 크기와 원점을 맞추고, 장난감 재질의 반사를 다른 소품과 같게 누른다

/** 원점을 어디에 두나: 한가운데 · 바닥의 가운데 */
export type Anchor = "center" | "bottom";

/** 받은 모델을 가장 긴 변이 size 인 덩이로 감싼다(원점은 anchor). 그림자는 드리우지 않는다 — 하늘과 먼 데에 놓는 것들이다 */
export function fitModel(scene: THREE.Object3D, size: number, anchor: Anchor): THREE.Group {
  const box = new THREE.Box3().setFromObject(scene),
    extent = new THREE.Vector3(),
    center = new THREE.Vector3();
  box.getSize(extent);
  box.getCenter(center);
  const longest = Math.max(extent.x, extent.y, extent.z, 0.0001),
    scale = size / longest,
    floor = anchor === "bottom" ? box.min.y : center.y;
  scene.position.set(-center.x, -floor, -center.z).multiplyScalar(scale);
  scene.scale.setScalar(scale);
  scene.traverse((part) => {
    const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (material) material.envMapIntensity = 0.5;
    part.castShadow = false;
    part.receiveShadow = false;
  });
  const group = new THREE.Group();
  group.add(scene);
  return group;
}

/** 받은 모델이 스스로 조금 빛나게 한다(밤하늘에서 색이 죽지 않게). amount: 0..1 */
export function glowModel(model: THREE.Object3D, amount: number) {
  model.traverse((part) => {
    const { material } = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!material) return;
    material.emissive = new THREE.Color("#ffffff");
    material.emissiveMap = material.map;
    material.emissiveIntensity = amount;
  });
}

/** 받은 모델의 도형·재질·그림을 치운다 */
export function disposeModel(model: THREE.Object3D) {
  model.removeFromParent();
  model.traverse((part) => {
    const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    mesh.geometry?.dispose();
    mesh.material?.map?.dispose();
    mesh.material?.dispose();
  });
}
