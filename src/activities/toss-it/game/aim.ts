import * as THREE from "three";

import type { Throw } from "./flick";
import { launch } from "./flick";
import type { FlightEvent } from "./flight";
import { stepBall } from "./flight";

// 겨누는 동안 그리는 점선: 바람이 없다면 날아갈 길. 끝에는 테두리 높이에서 떨어질 자리의 고리가 있다 —
// 바람이 불면 종이는 이 길에서 밀려나므로, 리본이 날리는 만큼 거슬러 겨눠야 한다

const DOTS = 14;
/** 점 사이의 걸음 수(판정의 걸음) */
const STRIDE = 9;
const noEvents: FlightEvent[] = [];

/** 점선 */
export class AimLine {
  readonly root = new THREE.Group();
  private readonly dots: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly mark: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly dummy = new THREE.Object3D();
  private shown = 0;

  constructor() {
    const ball = new THREE.SphereGeometry(1, 10, 8),
      white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    this.dots = new THREE.InstancedMesh(ball, white, DOTS);
    this.dots.frustumCulled = false;
    const ring = new THREE.TorusGeometry(0.17, 0.022, 8, 28),
      paint = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    this.mark = new THREE.Mesh(ring, paint);
    this.mark.rotation.x = Math.PI / 2;
    this.root.add(this.dots, this.mark);
    this.root.visible = false;
  }

  /** 그 던지기의 길을 그린다. input 이 null 이면 거둔다. rim: 테두리의 높이(m) */
  show(input: Throw | null, rim: number, dt: number) {
    const target = input ? 1 : 0;
    const rate = dt * 18,
      step = Math.min(1, rate);
    this.shown += (target - this.shown) * step;
    this.root.visible = this.shown > 0.03;
    this.dots.material.opacity = this.shown;
    this.mark.material.opacity = this.shown;
    if (!input) return;
    const ball = launch(input);
    const { dummy, dots } = this;
    let placed = 0;
    for (let step = 0; step < 900; step += 1) {
      stepBall(ball, null, 0, noEvents);
      const isLanding = ball.vy < 0 && ball.y <= rim;
      if (isLanding) break;
      if (step % STRIDE !== STRIDE - 1) continue;
      // 통에 가까울수록 듬성듬성: 끝은 고리가 말한다
      const size = placed < DOTS ? 0.04 - placed * 0.0012 : 0;
      dummy.position.set(ball.x, ball.y, ball.z);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      if (placed < DOTS) dots.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = placed; i < DOTS; i += 1) dots.setMatrixAt(i, dummy.matrix);
    dots.instanceMatrix.needsUpdate = true;
    this.mark.position.set(ball.x, rim, ball.z);
  }

  dispose() {
    this.dots.geometry.dispose();
    this.dots.material.dispose();
    this.dots.dispose();
    this.mark.geometry.dispose();
    this.mark.material.dispose();
  }
}
