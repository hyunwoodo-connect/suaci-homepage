import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";

import { PIT_Z } from "./camp";

// 다람쥐: 통나무에 올라앉아 온다. 가만두면 두리번거리다 뛰어내리고, 그때 도끼를 휘두르면 놀라서 장작을 하나 물고 달아난다.
// 장작을 다 모으면 슬쩍 와서 불가에 같이 앉는다

/** 키(m) */
const TALL = 0.34;
/** 받은 모델이 보는 쪽을 +z 로 돌리는 각(라디안) */
const MODEL_TURN = 0;
/** 뛰는 시간(초)·달아나는 곳·불가의 자리 */
const LEAP = 0.42,
  FIRESIDE_Z = PIT_Z - 0.55,
  LOOT_Y = TALL * 0.55;
const AWAY = new THREE.Vector3(2.9, 0, -1.6),
  FIRESIDE = new THREE.Vector3(0.62, 0, FIRESIDE_Z);

/** 하는 일: 안 보임 · 통나무에 앉아 있음 · 뛰어 달아남 · 장작더미로 뜀 · 물고 달아남 · 불가에 앉음 */
type Mode = "away" | "ride" | "flee" | "raid" | "carry" | "fire";

/** 다람쥐 */
export class Squirrel {
  readonly root = new THREE.Group();
  private readonly model = new THREE.Group();
  private readonly loot: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly gone: { dispose(): void }[] = [];
  private mode: Mode = "away";
  private age = 0;
  private time = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly pile = new THREE.Vector3();
  /** 받은 모델의 키(크기를 맞추기 전) */
  private modelTall = 1;

  constructor() {
    this.root.visible = false;
    this.root.add(this.model);
    const piece = new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8),
      bark = new THREE.MeshStandardMaterial({ color: "#c98a52", roughness: 0.8 });
    this.loot = new THREE.Mesh(piece, bark);
    this.loot.rotation.z = Math.PI / 2;
    this.loot.position.set(0, LOOT_Y, 0.16);
    this.loot.visible = false;
    this.root.add(this.loot);
    this.gone.push(piece, bark);
  }

  /** 받은 모델을 크기를 맞춰 세운다 */
  dress(scene: THREE.Group) {
    const box = new THREE.Box3().setFromObject(scene),
      size = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(middle);
    scene.position.set(-middle.x, -box.min.y, -middle.z);
    this.modelTall = size.y;
    const fit = TALL / size.y;
    this.model.scale.setScalar(fit);
    this.model.rotation.y = MODEL_TURN;
    this.model.add(scene);
    scene.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const material = part.material as THREE.MeshStandardMaterial;
      dropUnusedMaps(material);
      material.metalness = 0;
      material.roughness = 0.6;
      material.envMapIntensity = 0.5;
      part.castShadow = true;
      this.gone.push(part.geometry as THREE.BufferGeometry, material);
      if (material.map) this.gone.push(material.map);
    });
  }

  /** 가만뒀다: 뛰어내려 숲으로 */
  flee() {
    this.leap("flee", AWAY);
  }

  /** 놀랐다: 장작더미(pile)로 뛰어 하나 물고 달아난다. isStealing 이 아니면 그냥 달아난다 */
  raid(pile: THREE.Vector3, isStealing: boolean) {
    if (!isStealing) {
      this.flee();
      return;
    }
    this.pile.copy(pile);
    this.leap("raid", this.pile);
  }

  /** 불가에 와 앉는다 */
  warm() {
    if (!this.root.visible) this.root.position.copy(AWAY);
    this.root.visible = true;
    this.loot.visible = false;
    this.leap("fire", FIRESIDE);
  }

  /** 치운다(한 번 더) */
  hide() {
    this.mode = "away";
    this.root.visible = false;
    this.loot.visible = false;
  }

  /** 한 프레임. perch: 다람쥐가 앉은 통나무의 꼭대기(없으면 null), eager: 곧 뛰어내릴 낌새(0..1) */
  update(dt: number, perch: THREE.Vector3 | null, eager: number) {
    this.time += dt;
    this.age += dt;
    const { root, model } = this;
    const isBusy = this.mode === "flee" || this.mode === "raid" || this.mode === "carry";
    if (perch && !isBusy && this.mode !== "fire") {
      this.mode = "ride";
      root.visible = true;
      root.position.copy(perch);
      // 두리번거리다, 뛰어내리기 직전에는 몸을 웅크린다
      const lookPhase = this.time * 5,
        look = Math.sin(lookPhase) * 0.5;
      root.rotation.y = look * (1 - eager) + 0.9 * eager;
      const bobPhase = this.time * 9,
        bob = Math.sin(bobPhase) * 0.04;
      model.scale.y = (TALL / this.modelTall) * (1 + bob - eager * 0.28);
      return;
    }
    if (this.mode === "ride") this.hide();
    if (this.mode === "away") return;
    model.scale.y = TALL / this.modelTall;
    const passed = this.age / LEAP,
      t = Math.min(1, passed);
    const swing = t * Math.PI,
      arc = Math.sin(swing) * 0.55;
    root.position.lerpVectors(this.from, this.to, t);
    root.position.y += arc;
    const dx = this.to.x - this.from.x,
      dz = this.to.z - this.from.z;
    if (t < 1) root.rotation.y = Math.atan2(dx, dz);
    if (t < 1) return;
    if (this.mode === "raid") {
      this.loot.visible = true;
      this.leap("carry", AWAY);
    } else if (this.mode === "fire") {
      // 불 쪽을 본다
      root.rotation.y = -0.7;
      const breathPhase = this.time * 3,
        breath = Math.sin(breathPhase) * 0.03;
      model.scale.y = (TALL / this.modelTall) * (1 + breath);
    } else this.hide();
  }

  dispose() {
    for (const item of this.gone) item.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private leap(mode: Mode, to: THREE.Vector3) {
    this.mode = mode;
    this.age = 0;
    this.from.copy(this.root.position);
    this.to.copy(to);
  }
}
