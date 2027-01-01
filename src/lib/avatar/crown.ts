import * as THREE from "three";

// 1등의 왕관. 모자와 머리 모양이 저마다라 씌우지 않고 머리 위에 띄운다

const GOLD = 0xffc933,
  GEM = 0xff5f7e;
/** 왕관의 반지름(m) · 뿔의 수 */
const RADIUS = 0.17,
  PEAKS = 5;
/** 몸을 담은 틀에서 왕관까지의 높이(m) — 높은 모자도 뚫지 않는다 */
const ABOVE = 0.94;

/** 머리 위에 뜬 왕관 하나 */
export class Crown {
  readonly root = new THREE.Group();
  private readonly gold = new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 0.35,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  private readonly gem = new THREE.MeshStandardMaterial({ color: GEM, roughness: 0.2 });

  constructor() {
    const foot = RADIUS * 0.9,
      band = new THREE.CylinderGeometry(RADIUS, foot, 0.1, 30, 1, true);
    this.add(band, this.gold, 0, 0, 0);
    for (let i = 0; i < PEAKS; i += 1) {
      const angle = (i / PEAKS) * Math.PI * 2 + Math.PI / 2,
        x = Math.cos(angle) * RADIUS * 0.96,
        z = Math.sin(angle) * RADIUS * 0.96;
      const peak = new THREE.ConeGeometry(0.072, 0.15, 12),
        bead = new THREE.SphereGeometry(0.032, 12, 10);
      this.add(peak, this.gold, x, 0.11, z);
      this.add(bead, this.gem, x, 0.2, z);
    }
    this.root.position.y = ABOVE;
  }

  /** 천천히 돌며 오르내린다 */
  step(time: number) {
    const sway = time * 2.2;
    this.root.position.y = ABOVE + Math.sin(sway) * 0.02;
    this.root.rotation.y = time * 0.7;
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((part) => {
      if (part instanceof THREE.Mesh) part.geometry.dispose();
    });
    this.gold.dispose();
    this.gem.dispose();
  }

  private add(shape: THREE.BufferGeometry, paint: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(shape, paint);
    mesh.position.set(x, y, z);
    this.root.add(mesh);
  }
}
