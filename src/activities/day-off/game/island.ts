import * as THREE from "three";

import * as C from "./palette";

// 내릴 섬: 모래 언덕 하나에 야자수·파라솔·수건. 다 모은 순간 저 앞에 놓인다

/** 모래 언덕의 꼭대기 높이(m) */
const SAND_TOP = -0.1;

/** 섬 */
export class Island {
  readonly root = new THREE.Group();
  private readonly owned: (THREE.BufferGeometry | THREE.Material)[] = [];

  constructor() {
    this.root.visible = false;
    const sand = this.matte(C.SAND),
      white = this.matte("#ffffff"),
      ball = new THREE.SphereGeometry(1, 28, 14),
      mound = this.keep(ball),
      hill = new THREE.Mesh(mound, sand),
      hillY = SAND_TOP - 1.5;
    hill.scale.set(9.5, 1.5, 5.2);
    hill.position.set(0.5, hillY, -0.6);
    hill.receiveShadow = true;
    // 물가의 흰 거품 한 겹
    const foam = new THREE.Mesh(mound, white);
    foam.scale.set(10.3, 0.5, 5.9);
    foam.position.set(0.5, -1.12, -0.6);
    const near = this.palm(1.2, -2.7, 0.9),
      far = this.palm(-2.6, -3.3, 0.7),
      parasol = this.parasol(2.5, -1.5),
      towel = this.towel(2.3, -0.5);
    this.root.add(hill, foam, near, far, parasol, towel);
  }

  /** 비행기가 설 자리(x)에 섬을 놓는다 */
  place(x: number) {
    this.root.position.set(x, 0, 0);
    this.root.visible = true;
  }

  /** 거둔다(새 판) */
  hide() {
    this.root.visible = false;
  }

  /** 치운다 */
  dispose() {
    for (const it of this.owned) it.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private keep<T extends THREE.BufferGeometry | THREE.Material>(it: T): T {
    this.owned.push(it);
    return it;
  }

  private matte(color: string): THREE.MeshLambertMaterial {
    const material = new THREE.MeshLambertMaterial({ color });
    return this.keep(material);
  }

  // 휘어 올라간 기둥과 늘어진 잎 여섯
  private palm(x: number, z: number, size: number): THREE.Group {
    const group = new THREE.Group(),
      curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, -0.4, 0),
        new THREE.Vector3(0.2, 2.2, 0),
        new THREE.Vector3(1.1, 3.6, 0),
      ),
      tube = new THREE.TubeGeometry(curve, 8, 0.17, 7),
      bark = this.matte(C.TRUNK),
      trunk = new THREE.Mesh(tube, bark),
      ball = new THREE.SphereGeometry(1, 10, 6),
      green = this.matte(C.LEAF);
    this.keep(tube);
    this.keep(ball);
    const frond = ball;
    group.add(trunk);
    for (let i = 0; i < 6; i += 1) {
      const leaf = new THREE.Mesh(frond, green),
        turn = (i / 6) * Math.PI * 2;
      leaf.scale.set(1.25, 0.1, 0.36);
      const out = 1.1 + Math.cos(turn) * 0.95,
        deep = Math.sin(turn) * 0.95;
      leaf.position.set(out, 3.5, deep);
      leaf.rotation.set(0, -turn, -0.45);
      group.add(leaf);
    }
    group.position.set(x, SAND_TOP, z);
    group.scale.setScalar(size);
    return group;
  }

  private parasol(x: number, z: number): THREE.Group {
    const group = new THREE.Group(),
      stick = new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6),
      cone = new THREE.ConeGeometry(1.35, 0.5, 10),
      white = this.matte("#ffffff"),
      red = this.matte(C.PARASOL),
      pole = new THREE.Mesh(stick, white),
      shade = new THREE.Mesh(cone, red),
      foot = SAND_TOP - 0.1;
    this.keep(stick);
    this.keep(cone);
    pole.position.y = 1.15;
    shade.position.y = 2.3;
    group.add(pole, shade);
    group.position.set(x, foot, z);
    group.rotation.z = -0.14;
    return group;
  }

  private towel(x: number, z: number): THREE.Mesh {
    const slab = new THREE.BoxGeometry(1.9, 0.05, 0.85),
      blue = this.matte("#7fd8ff"),
      cloth = new THREE.Mesh(slab, blue),
      top = SAND_TOP + 0.02;
    this.keep(slab);
    cloth.position.set(x, top, z);
    cloth.rotation.y = 0.25;
    cloth.receiveShadow = true;
    return cloth;
  }
}
