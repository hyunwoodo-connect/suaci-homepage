import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";

import { GROUND_Y } from "./crateView";
import type { FruitView } from "./fruitView";

// 상자 밑에서 자는 고양이. 과일이 쏟아지면 폴짝 뛰고, 한 알을 머리에 얹은 채 다시 잔다

/** 몸길이(m)·눕는 자리 */
const LENGTH = 0.98,
  PLACE = new THREE.Vector3(-0.6, GROUND_Y, 0.42);
/** 비스듬히 앞을 본다(라디안) */
const FACING = 0.5;

/** 고양이 */
export class Cat {
  readonly root = new THREE.Group();
  private readonly model = new THREE.Group();
  private readonly gone: { dispose(): void }[] = [];
  private tall = 0.5;
  private headX = 0;
  private headZ = 0;
  private time = 0;
  private hop = 1;
  /** 머리에 얹은 과일(-1 이면 없다) */
  private hat = -1;

  constructor(private readonly fruits: FruitView) {
    this.root.position.copy(PLACE);
    this.root.add(this.model);
  }

  /** 받은 모델을 크기를 맞춰 앉힌다(모델은 +z 를 본다) */
  dress(scene: THREE.Group) {
    const box = new THREE.Box3().setFromObject(scene),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    const scale = LENGTH / Math.max(size.x, size.z);
    scene.position.set(-middle.x, -box.min.y, -middle.z);
    this.model.scale.setScalar(scale);
    this.model.rotation.y = FACING;
    this.tall = size.y * scale;
    const reach = size.z * scale * 0.3;
    this.headX = Math.sin(FACING) * reach;
    this.headZ = Math.cos(FACING) * reach;
    this.model.add(scene);
    scene.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const material = part.material as THREE.MeshStandardMaterial;
      dropUnusedMaps(material);
      material.metalness = 0;
      material.roughness = 0.42;
      material.envMapIntensity = 0.45;
      part.castShadow = true;
      part.receiveShadow = true;
      this.gone.push(part.geometry as THREE.BufferGeometry, material);
      if (material.map) this.gone.push(material.map);
    });
  }

  /** 놀라 뛰고, tier 과일을 머리에 얹는다 */
  startle(tier: number) {
    this.hop = 0;
    this.hat = tier;
  }

  /** 새 판: 머리를 비운다 */
  reset() {
    this.hat = -1;
    this.hop = 1;
  }

  /** 한 프레임(FruitView 의 begin 과 end 사이에 부른다) */
  update(dt: number) {
    this.time += dt;
    const further = this.hop + dt / 0.62;
    this.hop = Math.min(1, further);
    const swing = this.hop * Math.PI,
      arc = Math.sin(swing),
      up = arc * 0.42;
    const breathPhase = this.time * 1.9,
      breath = Math.sin(breathPhase) * 0.02;
    this.root.position.y = PLACE.y + up;
    const tall = 1 + breath + arc * 0.16,
      wide = 1 - breath * 0.5 - arc * 0.08;
    this.root.scale.set(wide, tall, wide);
    if (this.hat < 0 || this.hop < 0.5) return;
    const r = 0.1 + this.hat * 0.02,
      y = this.root.position.y + this.tall * tall + r * 0.8;
    this.fruits.put({
      tier: this.hat,
      x: PLACE.x + this.headX,
      y,
      z: PLACE.z + this.headZ,
      r,
      angle: 0.15,
      id: 3,
    });
  }

  dispose() {
    for (const item of this.gone) item.dispose();
  }
}
