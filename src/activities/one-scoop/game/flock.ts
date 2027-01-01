import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";
import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";

import { ROOF } from "./roof";

// 비둘기: 빨랫줄에 둘이 앉아 구경하고, 한 마리는 탑 꼭대기에 날아와 앉아 한쪽으로 기울인다. 다음 스쿱이 떨어지면 푸드덕 달아난다

/** 비둘기의 키(m) */
const TALL = 0.46;
/** 빨랫줄의 자리(m) */
const PERCHES: readonly (readonly [number, number, number])[] = [
  [-0.93, ROOF + 1.55, 0.5],
  [1.62, ROOF + 1.6, -0.5],
];
/** 날아오는·달아나는 데 걸리는 시간(초) */
const FLY_IN = 0.75,
  FLY_OUT = 1.3;

type Flight = "away" | "coming" | "sitting" | "leaving";

/** 비둘기들 */
export class Flock {
  readonly root = new THREE.Group();
  private readonly perched: THREE.Object3D[] = [];
  private readonly visitor = new THREE.Group();
  private readonly wings: THREE.Group[] = [];
  private readonly wingShape = new THREE.SphereGeometry(1, 16, 8);
  private readonly wingPaint = new THREE.MeshStandardMaterial({ color: "#8fa9ba", roughness: 0.5 });
  private readonly from = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private flight: Flight = "away";
  private flightTime = 0;
  private side = 1;
  private time = 0;

  /** 받은 비둘기 모델을 재서 세 마리를 만든다 */
  hatch(model: THREE.Group) {
    const box = new THREE.Box3().setFromObject(model),
      size = new THREE.Vector3(),
      center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    model.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const material = c.material as THREE.MeshStandardMaterial;
      dropUnusedMaps(material);
      material.metalness = 0;
      material.roughness = 0.42;
      material.envMapIntensity = 0.5;
      c.castShadow = true;
    });
    const scale = TALL / size.y;
    model.position.set(-center.x, -box.min.y, -center.z);
    const bird = new THREE.Group();
    bird.add(model);
    bird.scale.setScalar(scale);
    for (const [x, y, turn] of PERCHES) {
      const copy = bird.clone();
      copy.position.set(x, y, -1.35);
      copy.rotation.y = turn;
      this.perched.push(copy);
      this.root.add(copy);
    }
    this.visitor.add(bird);
    this.addWings();
    this.visitor.visible = false;
    this.root.add(this.visitor);
  }

  /** side 쪽에서 날아와 꼭대기에 앉는다 */
  land(side: number) {
    this.side = side;
    this.go("coming");
    this.visitor.visible = true;
  }

  /** 푸드덕 달아난다 */
  shoo() {
    if (this.flight === "away") return;
    this.from.copy(this.visitor.position);
    this.go("leaving");
  }

  /** 처음으로 */
  reset() {
    this.go("away");
    this.visitor.visible = false;
  }

  /** 한 프레임. top: 꼭대기 스쿱의 맨 위 */
  update(top: THREE.Vector3, dt: number) {
    this.time += dt;
    this.flightTime += dt;
    this.perched.forEach((bird, i) => {
      // 두리번: 가끔 홱 고개를 돌린다
      const shift = i * 2.1;
      const look = swing(this.time, 0.9, shift);
      const wanted = PERCHES[i][2] + (look > 0.4 ? 0.5 : look < -0.5 ? -0.4 : 0);
      bird.rotation.y += (wanted - bird.rotation.y) * ease(14, dt);
    });
    if (this.flight === "away") return;
    const aside = top.x + this.side * 0.16,
      sunk = top.y - 0.03;
    this.spot.set(aside, sunk, 0.05);
    if (this.flight === "coming") this.come();
    else if (this.flight === "leaving") this.leave();
    else {
      this.visitor.position.copy(this.spot);
      const peck = swing(this.time, 7);
      const bow = peck > 0.7 ? 0.35 : 0,
        facing = -this.side * 0.5;
      this.visitor.rotation.set(bow, facing, 0);
    }
    const isFlying = this.flight !== "sitting";
    const flap = swing(this.time, 34) * 0.9;
    this.wings.forEach((wing, i) => {
      const side = i === 0 ? -1 : 1;
      wing.visible = isFlying;
      wing.rotation.z = side * flap;
    });
  }

  dispose() {
    this.root.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      c.geometry.dispose();
      const material = c.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    });
    this.wingShape.dispose();
    this.wingPaint.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private go(flight: Flight) {
    this.flight = flight;
    this.flightTime = 0;
  }

  private come() {
    const share = this.flightTime / FLY_IN;
    const t = Math.min(1, share),
      left = (1 - t) * (1 - t);
    this.visitor.position.set(
      this.spot.x + this.side * 2.8 * left,
      this.spot.y + 1.3 * left + swing(t, Math.PI) * 0.15,
      0.05,
    );
    const rear = -0.35 * left,
      facing = -this.side * 1.1;
    this.visitor.rotation.set(rear, facing, 0);
    if (t >= 1) this.go("sitting");
  }

  private leave() {
    const t = this.flightTime / FLY_OUT;
    this.visitor.position.set(
      this.from.x + this.side * 3.6 * t * t,
      this.from.y + 1.9 * t,
      0.3 + t * 0.6,
    );
    const facing = this.side * 1.1;
    this.visitor.rotation.set(-0.3, facing, 0);
    if (t < 1) return;
    this.reset();
  }

  private addWings() {
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(this.wingShape, this.wingPaint);
      const holder = new THREE.Group();
      wing.scale.set(0.2, 0.025, 0.1);
      wing.position.x = side * 0.24;
      holder.position.y = TALL * 0.55;
      holder.position.z = -0.02;
      holder.add(wing);
      // 어깨를 축으로 퍼덕인다
      this.wings.push(holder);
      this.visitor.add(holder);
    }
  }
}
