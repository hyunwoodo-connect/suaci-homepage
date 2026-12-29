import * as THREE from "three";

// 받은 소품 모델을 무대에 맞게 놓는다: 발이 바닥에, 한가운데가 원점에 오게 하고 원하는 크기로 맞춘다.
// 도형과 그림은 원본과 같이 쓰고, 색을 바꿀 때만 재질을 따로 만든다

/** 맞출 크기(m). 안 준 쪽은 높이(없으면 처음 준 쪽)와 같은 비율로 따라간다 */
export interface Fit {
  wide?: number;
  tall?: number;
  long?: number;
}

/** 모델을 베껴 turn(라디안)만큼 돌린 뒤 그 크기로 맞춘 것. 발이 바닥(y 0), 한가운데가 원점이다 */
export function fit(source: THREE.Object3D, size: Fit, turn = 0): THREE.Group {
  const copy = source.clone(true),
    turned = new THREE.Group(),
    holder = new THREE.Group();
  turned.rotation.y = turn;
  turned.add(copy);
  turned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(turned),
    extent = new THREE.Vector3(),
    middle = new THREE.Vector3();
  box.getSize(extent);
  box.getCenter(middle);
  const x = size.wide ? size.wide / extent.x : 0,
    y = size.tall ? size.tall / extent.y : 0,
    z = size.long ? size.long / extent.z : 0,
    even = y || x || z || 1;
  holder.scale.set(x || even, y || even, z || even);
  turned.position.set(-middle.x, -box.min.y, -middle.z);
  holder.add(turned);
  holder.traverse((part) => {
    part.castShadow = true;
    part.receiveShadow = true;
  });
  return holder;
}

/** 그 모델의 재질을 따로 만들어 색을 곱한다(흰 몸이 그 색이 된다). 만든 재질들을 돌려준다 — 치울 때 dispose 한다 */
export function tint(model: THREE.Object3D, color: string): THREE.MeshStandardMaterial[] {
  const made: THREE.MeshStandardMaterial[] = [];
  model.traverse((part) => {
    const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    const material = mesh.material.clone();
    material.color.set(color);
    material.roughness = 0.38;
    material.metalness = 0;
    // 둘레의 반사를 다 받으면 밝은 색이 하얗게 날아간다
    material.envMapIntensity = 0.45;
    mesh.material = material;
    made.push(material);
  });
  return made;
}

/** 받은 모델의 도형·재질·그림을 치운다(베낀 것들이 같이 쓰던 것) */
export function scrapModel(model: THREE.Object3D) {
  model.traverse((part) => {
    const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    mesh.material.map?.dispose();
    mesh.material.dispose();
  });
}
