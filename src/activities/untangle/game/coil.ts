import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { swing } from "./maths";
import { HINT, LOOKS } from "./palette";
import { WIND_INTRO, WIND_TURNS } from "./rules";

// 마지막의 이어폰: 탁자에 길게 늘어져 있다가, 손이 돌리는 만큼 가운데로 돌돌 감긴다. 다 감기면 주머니로 가고 — 꼬여서 나온다

/** 줄을 그리는 토막 수 · 감긴 고리가 도는 바퀴 수(보이는 것) */
const PIECES = 260,
  LOOPS = 4.2;
/** 감긴 고리의 안쪽·바깥쪽 반지름 · 늘어진 줄의 길이(m) */
const INNER = 0.09,
  OUTER = 0.23,
  TAIL = 1.9;
/** 감기는 가운데(판 위) */
const HUB_Y = -0.12;
const THICK = 0.014;
/** 한 바퀴와 반의반 바퀴(라디안) · 감은 정도를 보이는 띠의 칸 수 */
const FULL_TURN = Math.PI * 2,
  QUARTER_TURN = Math.PI / 2,
  GAUGE_STEPS = 60;
/** 이어폰이 탁자에 떨어져 펼쳐지는 시간 · 꼬인 것이 주머니에서 날아오는 시간(초) */
const ARRIVE_SECONDS = WIND_INTRO * 0.7,
  FLY_SECONDS = 0.55;
/** 주머니(탁자 뒤 사람의 허리께)와, 꼬인 것이 튀어나와 떨어지는 자리 */
const POCKET = new THREE.Vector3(0.22, 0.12, -0.86),
  LANDING = new THREE.Vector3(0.02, 0.17, -0.05);

/** 감기는 이어폰 */
export class Coil {
  readonly root = new THREE.Group();
  private readonly reel = new THREE.Group();
  private readonly cord: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly buds: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly gauge: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly mess: THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial>;
  private shownTurns = 0;
  private time = 0;
  /** 주머니로 간 정도 · 꼬인 것이 나온 뒤 흐른 시간(음수면 아직) */
  private tucked = 0;
  private isTucking = false;
  private popped = -1;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly here = new THREE.Vector3();
  private readonly next = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly middle = new THREE.Vector3();

  constructor() {
    const white = new THREE.MeshStandardMaterial({
      color: LOOKS.buds.cord,
      roughness: 0.45,
      envMapIntensity: 0.4,
    });
    const tube = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
    this.cord = new THREE.InstancedMesh(tube, white, PIECES);
    this.cord.castShadow = true;
    this.cord.frustumCulled = false;
    const ball = new THREE.SphereGeometry(0.04, 18, 14);
    for (let i = 0; i < 2; i += 1) {
      const bud = new THREE.Mesh(ball, white);
      bud.castShadow = true;
      this.buds.push(bud);
    }
    const lime = new THREE.MeshBasicMaterial({
      color: HINT,
      transparent: true,
      opacity: 0.85,
      // 시계 방향으로 차는 띠는 면이 뒤집혀 있다
      side: THREE.DoubleSide,
    });
    // 띠는 열두 시에서 시작해 시계 방향으로 찬다
    const band = new THREE.RingGeometry(0.29, 0.315, GAUGE_STEPS, 1, QUARTER_TURN, -FULL_TURN);
    band.setDrawRange(0, 0);
    this.gauge = new THREE.Mesh(band, lime);
    this.gauge.rotation.x = -Math.PI / 2;
    this.gauge.position.set(0, 0.004, HUB_Y);
    const tangle = scribble();
    this.mess = new THREE.Mesh(tangle, white);
    this.mess.castShadow = true;
    this.mess.visible = false;
    this.reel.add(this.cord, ...this.buds);
    this.root.add(this.reel, this.gauge, this.mess);
    this.root.visible = false;
  }

  /** 감는 손짓의 가운데(세계의 자리) */
  get hub(): { x: number; y: number; z: number } {
    return { x: 0, y: 0.02, z: HUB_Y };
  }

  /** 처음으로 */
  reset() {
    this.shownTurns = 0;
    this.tucked = 0;
    this.isTucking = false;
    this.popped = -1;
    this.mess.visible = false;
    this.root.visible = false;
  }

  /** 다 감은 것을 주머니에 넣는다 */
  tuck() {
    this.isTucking = true;
  }

  /** 주머니에서 꼬인 것이 튀어나온다 */
  pop() {
    this.popped = 0;
    this.mess.visible = true;
  }

  /** 한 프레임. turns 는 감은 바퀴, intro 는 감기 전에 펼쳐진 시간(초) — 보이지 않을 때는 음수 */
  update(dt: number, turns: number, intro: number) {
    this.time += dt;
    this.root.visible = intro >= 0;
    if (intro < 0) return;
    this.shownTurns += (turns - this.shownTurns) * ease(18, dt);
    this.tucked += (Number(this.isTucking) - this.tucked) * ease(7, dt);
    const done = this.shownTurns / WIND_TURNS,
      arriving = intro / ARRIVE_SECONDS,
      arrive = Math.min(1, arriving),
      drop = (1 - arrive) * (1 - arrive);
    this.drawCord(done);
    this.drawGauge(done);
    // 처음에는 위에서 툭 떨어지고, 다 감으면 고리째 들려 작아지며 주머니로 날아간다
    const { reel, tucked } = this,
      flight = tucked * Math.PI,
      x = POCKET.x * tucked,
      y = drop * 0.7 + Math.sin(flight) * 0.5,
      z = (POCKET.z - HUB_Y) * tucked,
      shrunk = 1 - tucked * 0.9;
    reel.position.set(x, y, z);
    reel.scale.setScalar(shrunk);
    reel.visible = tucked < 0.97;
    this.gauge.visible = !this.isTucking;
    this.dropMess(dt);
  }

  dispose() {
    this.cord.geometry.dispose();
    this.cord.material.dispose();
    this.cord.dispose();
    this.buds[0].geometry.dispose();
    this.gauge.geometry.dispose();
    this.gauge.material.dispose();
    this.mess.geometry.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 줄 위의 한 점(0..1). 감긴 쪽은 소용돌이 위에, 남은 쪽은 탁자에 구불구불 늘어져 있다
  private spotAt(s: number, done: number, out: THREE.Vector3) {
    if (s <= done) {
      const angle = -Math.PI / 2 - (done - s) * LOOPS * FULL_TURN,
        r = INNER + (OUTER - INNER) * s,
        x = Math.cos(angle) * r,
        y = 0.02 + s * 0.012,
        z = HUB_Y - Math.sin(angle) * r;
      out.set(x, y, z);
      return;
    }
    // 고리의 아래쪽 끝에서 풀려나와 내 쪽으로 늘어진다. 감길수록 끌려오며 꿈틀댄다
    const spin = this.shownTurns * FULL_TURN,
      r = INNER + (OUTER - INNER) * done,
      along = (s - done) * TAIL,
      phase = -spin * 0.8,
      rooted = along * 4,
      wag = swing(along, 5.5, phase) * 0.11 * Math.min(1, rooted),
      x = wag + along * 0.12,
      z = HUB_Y + r + along * 0.36;
    out.set(x, 0.02, z);
  }

  private drawCord(done: number) {
    const { matrix, turn, size, here, next, way, middle } = this;
    this.spotAt(0, done, here);
    for (let i = 0; i < PIECES; i += 1) {
      const s = (i + 1) / PIECES;
      this.spotAt(s, done, next);
      way.subVectors(next, here);
      const long = way.length(),
        tall = long * 1.6;
      way.divideScalar(long || 1);
      turn.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, way);
      size.set(THICK, tall, THICK);
      middle.addVectors(here, next).multiplyScalar(0.5);
      matrix.compose(middle, turn, size);
      this.cord.setMatrixAt(i, matrix);
      here.copy(next);
    }
    this.cord.instanceMatrix.needsUpdate = true;
    // 줄의 끝에 이어폰 두 알
    this.buds.forEach((bud, i) => {
      const side = i === 0 ? -1 : 1,
        x = here.x + side * 0.045,
        z = here.z + 0.03;
      bud.position.set(x, 0.04, z);
    });
  }

  // 얼마나 감았나: 고리 둘레의 라임 띠가 한 바퀴를 채워 간다
  private drawGauge(done: number) {
    const filled = done * GAUGE_STEPS,
      steps = Math.round(filled),
      corners = steps * 6;
    this.gauge.geometry.setDrawRange(0, corners);
  }

  // 꼬인 것이 주머니에서 튀어나와 탁자 위로 떨어진다
  private dropMess(dt: number) {
    if (this.popped < 0) return;
    this.popped += dt;
    const flying = this.popped / FLY_SECONDS,
      t = Math.min(1, flying),
      since = this.popped - FLY_SECONDS,
      landed = Math.max(0, since),
      half = t * Math.PI,
      arc = Math.sin(half) * 0.55,
      hop = swing(landed, 11),
      calm = -landed * 4,
      bounce = Math.abs(hop) * 0.05 * Math.exp(calm),
      tumble = this.popped * (1 - t),
      rollX = tumble * 5,
      rollY = tumble * 3,
      grown = 0.6 + 0.8 * t;
    this.mess.position.lerpVectors(POCKET, LANDING, t);
    this.mess.position.y += arc + bounce;
    this.mess.rotation.set(rollX, rollY, 0.3);
    this.mess.scale.setScalar(grown);
  }
}

/* ─── 내부 ─────────────────────────── */

// 엉망으로 꼬인 줄 한 뭉치(늘 같은 모양)
function scribble(): THREE.TubeGeometry {
  const knots: THREE.Vector3[] = [];
  for (let i = 0; i < 26; i += 1) {
    const a = i * 2.4,
      r = 0.07 + 0.04 * swing(i, 3.1),
      x = Math.cos(a) * r,
      y = swing(i, 1.7, 0.6) * 0.07,
      z = Math.sin(a) * r,
      knot = new THREE.Vector3(x, y, z);
    knots.push(knot);
  }
  const path = new THREE.CatmullRomCurve3(knots, false, "catmullrom", 0.6);
  return new THREE.TubeGeometry(path, 220, THICK, 8, false);
}
