import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";
import { ease } from "@/lib/avatar/motion";

import { ALERT } from "./palette";

// 돼지저금통: 머리에 이고 다닌다. 동전이 들어갈 때마다 꿀꺽 눌렸다 튀고, 모일수록 통통해지고, 고지서를 맞으면 빨개져서 부르르 떤다

/** 저금통의 폭(m) — 받는 폭(rules 의 reach)과 눈에 맞춘다 */
const WIDE = 0.62;
/** 거꾸로 들고 털 때 오르내리는 폭(m) */
const SHAKE_DROP = 0.2;
/** 거꾸로 들었을 때 얼마나 더 크게 보이나 — 폰 화면에서도 뒤집힌 배가 읽히게 */
const FLIP_SCALE = 0.3;
/** 다 모았을 때 얼마나 더 통통한가 */
const FULL_SCALE = 0.12;

/** 돼지저금통 */
export class Piggy {
  /** 놓는 자리(발이 원점) */
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly paints: THREE.MeshStandardMaterial[] = [];
  private readonly flash = new THREE.Color(ALERT);
  /** 눌린 정도와 그 빠르기(용수철) */
  private dip = 0;
  private dipSpeed = 0;
  private fill = 0;
  private wanted = 0;
  private red = 0;
  private shiver = 0;
  private time = 0;
  /** 몸의 높이(m) — 모델을 받아야 안다 */
  tall = 0.6;

  constructor() {
    this.root.add(this.body);
  }

  /** 받은 모델을 재서 앉힌다(얼굴이 +z 를 보게, 발이 원점에) */
  adopt(model: THREE.Group) {
    const box = new THREE.Box3().setFromObject(model),
      size = new THREE.Vector3(),
      center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    model.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const paint = c.material as THREE.MeshStandardMaterial;
      dropUnusedMaps(paint);
      paint.metalness = 0;
      paint.roughness = 0.3;
      paint.envMapIntensity = 0.7;
      this.paints.push(paint);
      c.castShadow = true;
    });
    const scale = WIDE / size.x;
    model.position.set(-center.x, -box.min.y, -center.z);
    const turned = new THREE.Group();
    turned.add(model);
    turned.scale.setScalar(scale);
    this.tall = size.y * scale;
    this.body.add(turned);
  }

  /** 동전이 들어갔다 — 무게만큼 꿀꺽 */
  gulp(power: number) {
    this.dipSpeed += power * 3.2;
  }

  /** 고지서를 맞았다 */
  flinch() {
    this.red = 1;
    this.shiver = 1;
    this.dipSpeed -= 2.4;
  }

  /** 얼마나 찼나(0..1) */
  setFill(ratio: number) {
    this.wanted = ratio;
  }

  /** flip: 거꾸로 뒤집힌 정도(0..1), shake: 거꾸로 들고 터는 손짓(-1..1) — 끝 장면에서 탈탈 턴다 */
  update(dt: number, lean: number, flip: number, shake: number) {
    this.time += dt;
    this.dipSpeed += (-this.dip * 260 - this.dipSpeed * 13) * dt;
    this.dip += this.dipSpeed * dt;
    this.fill += (this.wanted - this.fill) * ease(6, dt);
    this.red *= 1 - ease(4.5, dt);
    this.shiver *= 1 - ease(6, dt);
    const dip = Math.min(0.35, this.dip),
      squash = Math.max(-0.3, dip),
      fat = 1 + this.fill * FULL_SCALE + flip * FLIP_SCALE,
      wide = fat * (1 + squash * 0.5),
      high = fat * (1 - squash);
    this.body.scale.set(wide, high, wide);
    const fast = this.time * 58,
      shudder = Math.sin(fast) * 0.09 * this.shiver,
      rattle = shake * 0.2;
    // 가운데를 축으로 반 바퀴 돌린다(발이 원점이라 돌린 만큼 들어 올려야 제자리다). 털 때는 아래로 탁탁 내리친다
    this.body.rotation.z = -lean * 0.22 + shudder + rattle + flip * Math.PI;
    this.body.position.y = flip * this.tall + shake * SHAKE_DROP;
    for (const paint of this.paints) {
      paint.emissive.copy(this.flash);
      paint.emissiveIntensity = this.red * 0.75;
    }
  }
}
