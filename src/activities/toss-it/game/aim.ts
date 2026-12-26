import * as THREE from "three";

import type { Throw } from "./flick";
import { launch } from "./flick";
import type { FlightEvent } from "./flight";
import { FLIGHT_STEP, stepBall } from "./flight";
import { BIN } from "./palette";

// 겨누는 동안 그리는 점선: 지금 바람에서 종이가 날아갈 길 그대로다 — 점선대로 던지면 들어간다.
// 바람이 없으면 끝에 떨어질 자리의 고리까지 보여 주고, 바람이 불면 길의 앞쪽만 보여 준다(휘는 쪽은 보이고 끝은 스스로 읽는다).
// 통이 움직이면 종이가 닿을 때 통이 있을 자리에 노란 고리를 놓는다 — 흰 길을 그 고리에 맞추면 된다

const DOTS = 16;
/** 점 사이의 걸음 수(판정의 걸음) */
const STRIDE = 9;
/** 노란 고리가 통과 이만큼 겹치면 감춘다(m) — 통이 서 있을 때는 통이 곧 과녁이다 */
const GHOST_APART = 0.12;
/** 거리 금의 폭(m) */
const BAR_WIDTH = 0.7;
/** 바람이 불 때 보여 주는 길의 몫 */
const WINDY_SHARE = 0.68;
/** 길을 담아 둘 점의 수(가장 먼 던지기도 넘지 않는다) */
const PATH_ROOM = DOTS * 4;
const noEvents: FlightEvent[] = [];

/** 이번 프레임에 그릴 것 */
export interface AimView {
  /** 날아갈 던지기. null 이면 거둔다 */
  input: Throw | null;
  /** 옆바람(m/s²)과 테두리의 높이(m) */
  wind: number;
  rim: number;
  /** 통이 움직이나, 그리고 seconds 뒤에 통이 있을 옆자리(m)와 통의 앞뒤 자리 */
  isMoving: boolean;
  binAhead: (seconds: number) => number;
  binZ: number;
  dt: number;
}

/** 점선 */
export class AimLine {
  readonly root = new THREE.Group();
  private readonly dots: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly mark: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly ghost: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  /** 바람 부는 판의 거리 금: 종이가 얼마나 멀리 떨어지나(앞뒤)만 알려 준다 — 좌우는 휘는 점선을 읽는다 */
  private readonly depth = new THREE.Group();
  private readonly chalk = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
  private readonly strokes: THREE.PlaneGeometry[] = [];
  private readonly dummy = new THREE.Object3D();
  /** 길 위의 점들 */
  private readonly path: THREE.Vector3[] = [];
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
    const hoop = new THREE.TorusGeometry(0.3, 0.02, 8, 36),
      yellow = new THREE.MeshBasicMaterial({ color: BIN, transparent: true });
    this.ghost = new THREE.Mesh(hoop, yellow);
    this.ghost.rotation.x = Math.PI / 2;
    // 바람 줄무늬(가는 가로줄)와 헷갈리지 않게: 굵은 금의 양 끝에 턱을 단 자 모양(├─┤)
    this.chalk.side = THREE.DoubleSide;
    const bar = new THREE.PlaneGeometry(BAR_WIDTH, 0.075),
      cap = new THREE.PlaneGeometry(0.075, 0.26);
    this.strokes.push(bar, cap);
    for (const side of [0, -1, 1]) {
      const shape = side === 0 ? bar : cap,
        stroke = new THREE.Mesh(shape, this.chalk);
      stroke.position.x = (side * BAR_WIDTH) / 2;
      this.depth.add(stroke);
    }
    this.depth.rotation.x = -Math.PI / 2;
    this.root.add(this.dots, this.mark, this.ghost, this.depth);
    this.root.visible = false;
    for (let i = 0; i < PATH_ROOM; i += 1) {
      const point = new THREE.Vector3();
      this.path.push(point);
    }
  }

  /** 그 던지기의 길을 그린다 */
  show({ input, wind, rim, isMoving, binAhead, binZ, dt }: AimView) {
    const target = input ? 1 : 0,
      rate = dt * 18,
      step = Math.min(1, rate);
    this.shown += (target - this.shown) * step;
    this.root.visible = this.shown > 0.03;
    this.dots.material.opacity = this.shown;
    this.mark.material.opacity = this.shown;
    this.ghost.material.opacity = this.shown * 0.9;
    this.chalk.opacity = this.shown;
    if (!input) return;
    const ball = launch(input);
    const { path } = this;
    let count = 0,
      steps = 0;
    for (; steps < 900; steps += 1) {
      stepBall(ball, null, wind, noEvents);
      const isLanding = ball.vy < 0 && ball.y <= rim;
      if (isLanding) break;
      if (steps % STRIDE !== STRIDE - 1 || count >= PATH_ROOM) continue;
      path[count].set(ball.x, ball.y, ball.z);
      count += 1;
    }
    const isWindy = wind !== 0,
      share = isWindy ? WINDY_SHARE : 1,
      part = count * share,
      shownCount = Math.ceil(part);
    this.place(count, shownCount);
    this.mark.visible = !isWindy;
    this.mark.position.set(ball.x, rim, ball.z);
    // 종이가 닿을 때 통이 있을 자리
    const flight = steps * FLIGHT_STEP,
      ahead = binAhead(flight),
      now = binAhead(0),
      gap = ahead - now,
      apart = Math.abs(gap);
    this.ghost.visible = isMoving && apart > GHOST_APART;
    this.ghost.position.set(ahead, rim, binZ);
    this.depth.visible = isWindy;
    this.depth.position.set(ahead, rim, ball.z);
  }

  dispose() {
    this.dots.geometry.dispose();
    this.dots.material.dispose();
    this.dots.dispose();
    this.chalk.dispose();
    for (const stroke of this.strokes) stroke.dispose();
    for (const ring of [this.mark, this.ghost]) {
      ring.geometry.dispose();
      ring.material.dispose();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 길의 점 count 개 가운데 앞의 shownCount 개를, 가진 점(DOTS)에 고르게 나눠 놓는다
  private place(count: number, shownCount: number) {
    const { dummy, dots, path } = this;
    const spacing = count / DOTS,
      every = Math.max(1, spacing);
    for (let i = 0; i < DOTS; i += 1) {
      const along = i * every,
        at = Math.floor(along),
        isShown = at < shownCount;
      // 통에 가까울수록 작게
      const size = isShown ? 0.042 - i * 0.0012 : 0;
      dummy.position.copy(path[at]);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      dots.setMatrixAt(i, dummy.matrix);
    }
    dots.instanceMatrix.needsUpdate = true;
  }
}
