import * as THREE from "three";

import { HANDLE, STEEL } from "./palette";

// 도끼: 빨간 자루에 큼직한 날. 손잡이 끝이 원점이고 +y 로 뻗으며, 날은 +z 를 본다

/** 자루의 길이(m) */
export const AXE_LONG = 0.74;
/** 날이 자루 끝에서 안쪽으로 들어온 거리(m) */
const HEAD_IN = 0.08,
  GRIP_TO_HEAD = AXE_LONG - HEAD_IN;

/** 도끼 */
export class Axe {
  readonly root = new THREE.Group();
  private readonly parts: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly basis = new THREE.Matrix4();
  private readonly across = new THREE.Vector3();
  private readonly edge = new THREE.Vector3();
  private readonly along = new THREE.Vector3();

  constructor() {
    const wood = new THREE.MeshStandardMaterial({ color: HANDLE, roughness: 0.45 }),
      steel = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.25, metalness: 0.6 });
    const shaft = new THREE.CylinderGeometry(0.024, 0.03, AXE_LONG, 10),
      handle = new THREE.Mesh(shaft, wood);
    handle.position.y = AXE_LONG / 2;
    // 날: 자루 쪽은 두껍고 끝으로 갈수록 넓고 얇아지는 쐐기
    const wedge = new THREE.CylinderGeometry(0.1, 0.05, 0.2, 4, 1),
      head = new THREE.Mesh(wedge, steel);
    const flat = Math.PI / 2,
      turned = Math.PI / 4,
      near = AXE_LONG - HEAD_IN;
    head.rotation.set(flat, turned, 0);
    head.scale.set(0.42, 1.25, 1.55);
    head.position.set(0, near, 0.075);
    for (const mesh of [handle, head]) {
      mesh.castShadow = true;
      this.parts.push(mesh);
      this.root.add(mesh);
    }
  }

  /** 날의 머리를 head 에 두고 자루를 along(머리 쪽을 가리키는 방향)에 맞춘다 */
  aim(head: THREE.Vector3, along: THREE.Vector3) {
    this.along.copy(along).normalize();
    // 날은 휘두르는 쪽(자루에 수직, 옆으로 눕지 않게)을 본다
    this.across.set(1, 0, 0);
    this.edge.crossVectors(this.across, this.along).normalize();
    this.across.crossVectors(this.along, this.edge);
    this.basis.makeBasis(this.across, this.along, this.edge);
    this.root.quaternion.setFromRotationMatrix(this.basis);
    this.root.position.copy(head).addScaledVector(this.along, -GRIP_TO_HEAD);
  }

  dispose() {
    for (const part of this.parts) {
      part.geometry.dispose();
      part.material.dispose();
    }
    this.root.removeFromParent();
  }
}
