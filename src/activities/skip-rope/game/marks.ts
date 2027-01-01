import * as THREE from "three";

// 발밑의 자리: 줄이 바닥을 치는 곳. 칠 때마다 번쩍인다

const PAD = 0.46;
const TONES = { beat: "#ffffff", perfect: "#caf15e" } as const;

/** 발밑의 자리 */
export class Marks {
  readonly root = new THREE.Group();
  private readonly pad: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private glow = 0;

  constructor() {
    const disc = new THREE.CircleGeometry(PAD, 40),
      chalk = new THREE.MeshBasicMaterial({
        color: TONES.beat,
        opacity: 0.35,
        transparent: true,
        depthWrite: false,
      });
    this.pad = new THREE.Mesh(disc, chalk);
    this.pad.rotation.x = -Math.PI / 2;
    this.pad.position.y = 0.008;
    this.root.add(this.pad);
  }

  /** 줄이 바닥을 쳤다. 딱 맞게 넘었으면 라임빛이다 */
  flash(tone: keyof typeof TONES) {
    this.glow = 1;
    this.pad.material.color.set(TONES[tone]);
  }

  /** x: 서 있는 자리 */
  update(dt: number, x: number) {
    this.root.position.x = x;
    const faded = this.glow - dt * 5;
    this.glow = Math.max(0, faded);
    this.pad.material.opacity = 0.35 + this.glow * 0.6;
    const size = 1 + this.glow * 0.12;
    this.pad.scale.setScalar(size);
  }

  hide() {
    this.root.visible = false;
  }

  show() {
    this.root.visible = true;
    this.glow = 0;
  }
}
