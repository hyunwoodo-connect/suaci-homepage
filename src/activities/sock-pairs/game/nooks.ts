import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { SockKind } from "./kinds";
import {
  CUSHION,
  CUSHION_BUTTON,
  DUST,
  LEAF,
  POT,
  QUILT,
  QUILT_DOT,
  REMOTE,
  REMOTE_KEY,
  SNACK,
  TRIM,
} from "./palette";
import { BASKET_AT } from "./room";
import type { Nook, Toe } from "./round";
import { NOOKS } from "./round";
import type { Socks } from "./socks";
import { FOOT_LINE, SOCK_LENGTH, TOE_REACH } from "./socks";
import { Solid, toyMaterial } from "./solid";

// 숨을 곳 일곱과 거기서 삐져나온 발끝. 숨은 양말은 통째로 보이지 않는다 — 입구에서 자르는 면으로 잘라 발끝만 그리고, 그 발끝이 꼼지락거린다.
// 발끝을 손가락으로 잡아 끌면 그만큼 늘어나고, 다 끌면 내가 달려가 뒤진다. 뒤지면 그곳이 몸으로 답한다: 이불이 걷히고, 쿠션이 날고, 화분이 기울고, 바구니는 내 머리에 뒤집어씌워진다.
// 다른 무늬를 뒤지면 엉뚱한 것(먼지 뭉치·리모컨·과자 봉지)이 딸려 나와 러그에 떨어진다

/** 뒤지는 몸짓 */
export type Dig = "fling" | "crawl" | "wear" | "jump" | "peek" | "lift";

/** 숨을 곳 하나의 자리 */
interface Spec {
  /** 발끝이 나오는 입구(세계)와 나오는 쪽, 양말의 넓은 면이 보는 쪽 */
  mouth: readonly [number, number, number];
  out: readonly [number, number, number];
  face: readonly [number, number, number];
  /** 내가 서서 뒤지는 자리(x, z)와 보는 쪽(라디안, 0 이면 화면 쪽) */
  stand: readonly [number, number];
  yaw: number;
  dig: Dig;
}

const UP = [0, 1, 0] as const,
  FRONT = [0, 0, 1] as const;
/** 이불·쿠션·화분이 놓인 자리와 고양이가 식빵처럼 앉는 자리 */
const QUILT_AT = new THREE.Vector3(-1.2, 0.64, -2.02),
  CUSHION_AT = new THREE.Vector3(-0.84, 0.15, 1.32),
  POT_AT = new THREE.Vector3(1.04, 0, -0.42);
/** 고양이가 식빵처럼 앉는 자리(러그의 오른쪽 앞) */
export const CAT_SEAT = new THREE.Vector3(0.84, 0, 1.36);

/** 숨을 곳들. 고양이 밑은 고양이를 따라다닌다(입구는 고양이 자리에서 잰 것) */
const SPECS: Record<Nook, Spec> = {
  quilt: {
    mouth: [-1.36, 0.42, -1.44],
    out: [0, -1, 0],
    face: FRONT,
    stand: [-0.98, -0.95],
    yaw: Math.PI,
    dig: "fling",
  },
  underbed: {
    mouth: [-0.72, 0.04, -1.5],
    out: FRONT,
    face: UP,
    stand: [-0.72, -0.55],
    yaw: Math.PI,
    dig: "crawl",
  },
  basket: {
    mouth: [-0.98, 0.5, -0.16],
    out: [0.3, 0.8, 0.52],
    face: FRONT,
    stand: [-0.62, -0.1],
    yaw: 0,
    dig: "wear",
  },
  cushion: {
    mouth: [-0.66, 0.04, 1.58],
    out: [0.45, 0, 0.89],
    face: UP,
    stand: [-0.4, 1.12],
    yaw: -0.7,
    dig: "fling",
  },
  chest: {
    mouth: [1.4, 0.94, -2.26],
    out: UP,
    face: FRONT,
    stand: [0.98, -0.95],
    yaw: Math.PI,
    dig: "jump",
  },
  plant: {
    mouth: [0.84, 0.04, -0.34],
    out: [-0.9, 0, 0.44],
    face: UP,
    stand: [0.55, -0.1],
    yaw: 2.1,
    dig: "peek",
  },
  cat: {
    mouth: [-0.2, 0.04, 0.2],
    out: [-0.55, 0, 0.83],
    face: UP,
    stand: [-0.5, -0.05],
    yaw: 0,
    dig: "lift",
  },
};

/** 발끝이 나와 있는 길이(m)와 꼼지락거리는 폭 */
const PEEK = 0.19,
  PEEK_WAVE = 0.035,
  WAGGLE = 0.2;
/** 손가락에 잡혀 더 끌려 나오는 길이(m) */
const TUG_REACH = 0.16;
/** 뒤지는 동안 소품이 움직이는 시간(초) */
const RUMMAGE_SECONDS = 0.85;
/** 딸려 나온 것이 날아가 떨어지는 시간과 러그에 남아 있는 시간(초) */
const JUNK_FLY = 0.5,
  JUNK_STAY = 1.5;

/** 발끝 하나 */
interface Peeker {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  plane: THREE.Plane;
  mouth: THREE.Vector3;
  out: THREE.Vector3;
  base: THREE.Quaternion;
  /** 보이려는 무늬와 지금 무늬, 나온 정도(0..1) */
  want: SockKind | null;
  kind: SockKind | null;
  shown: number;
  phase: number;
  /** 손가락에 잡혀 끌려 나온 정도(0..1) */
  tug: number;
}

/** 숨을 곳들 */
export class Nooks {
  readonly root = new THREE.Group();
  private readonly quilt: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly cushion: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly pot: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly junks: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[];
  private readonly peekers = new Map<Nook, Peeker>();
  /** 뒤지는 중인 곳과 흐른 정도(0..1) */
  private digging: { nook: Nook; t: number } | null = null;
  /** 딸려 나와 날아가는 것 */
  private flying: {
    mesh: THREE.Object3D;
    from: THREE.Vector3;
    to: THREE.Vector3;
    t: number;
  } | null = null;
  private junkTurn = 0;
  private time = 0;
  private readonly spin = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3(0, 1, 0);
  private readonly spot = new THREE.Vector3();

  /** basket: 방의 빨래 바구니(뒤질 때 들어 올린다) */
  constructor(
    private readonly socks: Socks,
    private readonly basket: THREE.Group,
  ) {
    this.quilt = buildQuilt();
    this.cushion = buildCushion();
    this.pot = buildPot();
    this.junks = [buildDust(), buildRemote(), buildSnack()];
    for (const junk of this.junks) junk.visible = false;
    this.root.add(this.quilt, this.cushion, this.pot, ...this.junks);
    NOOKS.forEach((nook, order) => this.peekers.set(nook, this.makePeeker(SPECS[nook], order)));
    this.reset();
  }

  /** 그곳을 뒤질 때 내가 설 자리(x, z)·볼 쪽·몸짓. 고양이 밑은 고양이 자리(catAt)에서 잰다 */
  standOf(nook: Nook, catAt: THREE.Vector3): { x: number; z: number; yaw: number; dig: Dig } {
    const { stand, yaw, dig } = SPECS[nook],
      [x, z] = stand;
    if (nook !== "cat") return { x, z, yaw, dig };
    return { x: catAt.x + x, z: catAt.z + z, yaw, dig };
  }

  /** 그곳을 누를 자리(세계)를 out 에 담는다 — 발끝이 나오는 입구 */
  pointOf(nook: Nook, out: THREE.Vector3): THREE.Vector3 {
    const peeker = this.peekers.get(nook);
    if (!peeker) return out;
    return out.copy(peeker.mouth).addScaledVector(peeker.out, 0.08);
  }

  /** 이 발끝들만 내민다(나머지는 쏙 들어간다) */
  show(toes: readonly Toe[]) {
    for (const [nook, peeker] of this.peekers) {
      const toe = toes.find((each) => each.nook === nook);
      peeker.want = toe?.kind ?? null;
      peeker.tug = 0;
    }
  }

  /** 그곳의 발끝이 손가락에 잡혀 끌려 나온다(0..1). 놓으면 0 */
  tug(nook: Nook, pull: number) {
    const peeker = this.peekers.get(nook);
    if (peeker) peeker.tug = pull;
  }

  /** 그곳을 뒤진다(소품이 움직인다) */
  rummage(nook: Nook) {
    this.digging = { nook, t: 0 };
  }

  /** 엉뚱한 것 하나가 그곳에서 튀어나와 러그에 떨어진다 */
  fling(nook: Nook) {
    const peeker = this.peekers.get(nook);
    if (!peeker) return;
    const mesh = this.junks[this.junkTurn % this.junks.length];
    this.junkTurn += 1;
    for (const junk of this.junks) junk.visible = false;
    const from = peeker.mouth.clone(),
      landX = from.x * 0.35,
      to = new THREE.Vector3(landX, 0.06, 1.75);
    this.flying = { mesh, from, to, t: 0 };
  }

  /** 한 프레임. catAt: 고양이 자리, crown: 내 머리 위(바구니가 여기 씌워진다) */
  update(dt: number, catAt: THREE.Vector3, crown: THREE.Vector3) {
    this.time += dt;
    this.followCat(catAt);
    for (const peeker of this.peekers.values()) this.wiggle(peeker, dt);
    this.moveProps(dt, crown);
    this.flyJunk(dt);
  }

  /** 처음 모습으로(새 판) */
  reset() {
    this.digging = null;
    this.flying = null;
    for (const junk of this.junks) junk.visible = false;
    for (const peeker of this.peekers.values()) {
      peeker.want = null;
      peeker.kind = null;
      peeker.shown = 0;
      peeker.tug = 0;
      peeker.mesh.visible = false;
    }
    this.moveProps(0, this.spot);
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [this.quilt, this.cushion, this.pot, ...this.junks]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const peeker of this.peekers.values()) peeker.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private makePeeker(spec: Spec, order: number): Peeker {
    const mouth = new THREE.Vector3(...spec.mouth),
      out = new THREE.Vector3(...spec.out).normalize(),
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(out, mouth),
      material = new THREE.MeshStandardMaterial({
        roughness: 0.82,
        side: THREE.DoubleSide,
        clippingPlanes: [plane],
        clipShadows: true,
      });
    material.envMapIntensity = 0.35;
    // 양말의 발끝(+x)이 나오는 쪽을, 넓은 면(+y)이 face 쪽을 보게 세운다
    const face = new THREE.Vector3(...spec.face),
      lean = face.dot(out),
      top = face.addScaledVector(out, -lean).normalize(),
      side = new THREE.Vector3().crossVectors(out, top),
      frame = new THREE.Matrix4().makeBasis(out, top, side),
      base = new THREE.Quaternion().setFromRotationMatrix(frame);
    const mesh = this.socks.sock(material),
      pivot = new THREE.Group();
    mesh.visible = false;
    pivot.add(mesh);
    this.root.add(pivot);
    const phase = order * 1.7;
    return {
      pivot,
      mesh,
      material,
      plane,
      mouth,
      out,
      base,
      want: null,
      kind: null,
      shown: 0,
      phase,
      tug: 0,
    };
  }

  // 고양이 밑의 발끝은 고양이를 따라다닌다
  private followCat(catAt: THREE.Vector3) {
    const peeker = this.peekers.get("cat");
    if (!peeker) return;
    const [x, y, z] = SPECS.cat.mouth;
    peeker.mouth.set(x, y, z).add(catAt);
    peeker.mouth.y = y;
    peeker.plane.setFromNormalAndCoplanarPoint(peeker.out, peeker.mouth);
  }

  // 발끝 하나: 무늬가 바뀌면 쏙 들어갔다가 새 무늬로 나오고, 나와 있는 동안 꼼지락거린다
  private wiggle(peeker: Peeker, dt: number) {
    const isRight = peeker.kind === peeker.want,
      goal = isRight && peeker.want ? 1 : 0,
      rate = goal > peeker.shown ? 9 : 16,
      drawn = ease(rate, dt);
    peeker.shown += (goal - peeker.shown) * (REDUCED_MOTION ? 1 : drawn);
    if (!isRight && peeker.shown < 0.04) {
      peeker.kind = peeker.want;
      peeker.shown = 0;
      if (peeker.kind) peeker.material.map = this.socks.materialOf(peeker.kind).map;
      peeker.material.needsUpdate = true;
    }
    peeker.mesh.visible = peeker.kind !== null && peeker.shown > 0.02;
    if (!peeker.mesh.visible) return;
    const still = REDUCED_MOTION ? 0 : 1,
      wavePhase = this.time * 5.2 + peeker.phase,
      wave = Math.sin(wavePhase) * PEEK_WAVE * still,
      wagPhase = this.time * 8.6 + peeker.phase * 2,
      // 잡혀 끌려 나오면 길게 늘어나며 바르르 떤다
      shiverPhase = this.time * 38,
      shiver = Math.sin(shiverPhase) * 0.1 * peeker.tug * still,
      wag = Math.sin(wagPhase) * WAGGLE * still * (1 - peeker.tug) + shiver,
      peek = (PEEK + wave + peeker.tug * TUG_REACH) * peeker.shown,
      tip = TOE_REACH * SOCK_LENGTH,
      line = FOOT_LINE * SOCK_LENGTH;
    this.spin.setFromAxisAngle(this.axis, wag);
    peeker.pivot.position.copy(peeker.mouth);
    peeker.pivot.quaternion.copy(peeker.base).multiply(this.spin);
    peeker.mesh.position.x = peek - tip;
    peeker.mesh.position.z = -line;
  }

  // 뒤지는 동안의 소품: 이불은 걷히고, 쿠션은 날고, 화분은 기울고, 바구니는 내 머리에 씌워진다
  private moveProps(dt: number, crown: THREE.Vector3) {
    const { digging } = this;
    if (digging) digging.t += REDUCED_MOTION ? 1 : dt / RUMMAGE_SECONDS;
    if (digging && digging.t >= 1) this.digging = null;
    const active = this.digging,
      swing = (active?.t ?? 0) * Math.PI,
      bump = Math.sin(swing),
      of = (nook: Nook) => (active?.nook === nook ? bump : 0);
    const quilt = of("quilt"),
      cushion = of("cushion"),
      plant = of("plant"),
      worn = of("basket"),
      snug = worn * 1.6,
      onHead = Math.min(1, snug);
    this.quilt.position.copy(QUILT_AT);
    this.quilt.position.y += quilt * 0.75;
    this.quilt.rotation.x = -quilt * 0.9;
    this.quilt.rotation.z = quilt * 0.25;
    this.cushion.position.copy(CUSHION_AT);
    this.cushion.position.y += cushion * 1.25;
    this.cushion.rotation.x = cushion * 2.4;
    this.cushion.rotation.z = cushion * 0.8;
    this.pot.position.copy(POT_AT);
    this.pot.rotation.z = -plant * 0.75;
    this.basket.position.lerpVectors(BASKET_AT, crown, onHead);
    this.basket.position.y += onHead * 0.3 + worn * 0.1;
    this.basket.rotation.z = onHead * Math.PI;
  }

  private flyJunk(dt: number) {
    const { flying } = this;
    if (!flying) return;
    flying.t += dt;
    const { mesh, from, to } = flying,
      pace = flying.t / JUNK_FLY,
      along = Math.min(1, pace),
      swing = along * Math.PI,
      arc = Math.sin(swing) * 0.9,
      left = JUNK_FLY + JUNK_STAY - flying.t,
      thin = left * 4,
      fade = Math.min(1, thin);
    mesh.visible = true;
    mesh.position.lerpVectors(from, to, along);
    mesh.position.y += arc;
    mesh.rotation.x = along * 7;
    mesh.rotation.y = along * 3;
    if (left > 0) mesh.scale.setScalar(fade);
    if (left > 0) return;
    mesh.visible = false;
    this.flying = null;
  }
}

/* ─── 내부 ─────────────────────────── */

type Built = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

function finish(solid: Solid, roughness: number): Built {
  const material = toyMaterial(roughness);
  return solid.mesh(material);
}

// 침대 발치에 덮인 이불: 윗면과 앞으로 늘어진 자락
function buildQuilt(): Built {
  const solid = new Solid();
  solid.box([0.84, 0.07, 1.04], QUILT, { at: [0, -0.01, 0] }, 0.033);
  solid.box([0.84, 0.32, 0.07], QUILT, { at: [0, -0.13, 0.52] }, 0.033);
  for (const [x, z] of [
    [-0.22, -0.25],
    [0.2, -0.05],
    [-0.1, 0.28],
    [0.26, 0.34],
  ])
    solid.tube(0.07, 0.07, 0.012, QUILT_DOT, { at: [x, 0.026, z] });
  return finish(solid, 0.9);
}

// 러그에 놓인 둥근 쿠션
function buildCushion(): Built {
  const solid = new Solid();
  solid.ball(0.36, CUSHION, { size: [1, 0.42, 1] });
  solid.ball(0.06, CUSHION_BUTTON, { at: [0, 0.14, 0], size: [1, 0.5, 1] });
  return finish(solid, 0.85);
}

// 화분: 뒤에 발끝이 숨을 만큼 통통하다
function buildPot(): Built {
  const solid = new Solid();
  solid.tube(0.25, 0.19, 0.38, POT, { at: [0, 0.19, 0] });
  solid.tube(0.27, 0.27, 0.06, TRIM, { at: [0, 0.38, 0] });
  solid.ball(0.21, LEAF, { at: [-0.1, 0.62, 0] });
  solid.ball(0.24, LEAF, { at: [0.12, 0.76, 0.03] });
  solid.ball(0.18, LEAF, { at: [-0.02, 0.98, -0.02] });
  return finish(solid, 0.55);
}

// 먼지 뭉치(눈이 달렸다)
function buildDust(): Built {
  const solid = new Solid();
  solid.ball(0.13, DUST);
  solid.ball(0.07, DUST, { at: [0.1, 0.04, 0.02] });
  solid.ball(0.06, DUST, { at: [-0.1, -0.02, 0.03] });
  solid.ball(0.03, TRIM, { at: [-0.04, 0.04, 0.11] });
  solid.ball(0.03, TRIM, { at: [0.05, 0.04, 0.11] });
  solid.ball(0.014, REMOTE, { at: [-0.04, 0.04, 0.137] });
  solid.ball(0.014, REMOTE, { at: [0.05, 0.04, 0.137] });
  return finish(solid, 0.95);
}

// 리모컨
function buildRemote(): Built {
  const solid = new Solid();
  solid.box([0.12, 0.04, 0.34], REMOTE, {}, 0.018);
  solid.tube(0.022, 0.022, 0.02, REMOTE_KEY, { at: [0, 0.024, -0.11] });
  for (const z of [-0.03, 0.04, 0.11]) {
    solid.tube(0.015, 0.015, 0.016, TRIM, { at: [-0.028, 0.024, z] });
    solid.tube(0.015, 0.015, 0.016, TRIM, { at: [0.028, 0.024, z] });
  }
  return finish(solid, 0.5);
}

// 지난주 과자 봉지
function buildSnack(): Built {
  const solid = new Solid();
  solid.box([0.22, 0.3, 0.07], SNACK, {}, 0.03);
  solid.box([0.23, 0.08, 0.075], TRIM, { at: [0, 0.02, 0] }, 0.02);
  solid.box([0.22, 0.03, 0.02], SNACK, { at: [0, 0.16, 0] }, 0.008);
  return finish(solid, 0.4);
}
