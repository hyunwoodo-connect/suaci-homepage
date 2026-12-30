import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Block } from "./rope";
import type { SockKind } from "./kinds";
import {
  CHEST_INSIDE,
  CUSHION,
  CUSHION_BUTTON,
  DUST,
  LAMP,
  LEAF,
  POT,
  QUILT,
  QUILT_DOT,
  REMOTE,
  REMOTE_KEY,
  RUG,
  SNACK,
  SOCK_TRIM,
  TRIM,
} from "./palette";
import { BASKET_AT } from "./room";
import type { Nook, Toe } from "./round";
import { NOOKS } from "./round";
import type { Socks } from "./socks";
import { FOOT_LINE, SOCK_LENGTH, TOE_REACH } from "./socks";
import { Solid, toyMaterial } from "./solid";

// 숨을 곳 일곱과 거기서 삐져나온 발끝. 숨은 양말은 통째로 보이지 않는다 — 입구에서 자르는 면으로 잘라 발끝만 그리고, 그 발끝이 꼼지락거린다.
// 발끝을 톡 누르면 살짝 늘었다 돌아오고(끌어야 한다), 잡아 당기는 동안에는 그곳이 양말을 붙들고 버틴다: 힘을 줄 때 수건·쿠션·바구니·화분이 바르르 떤다.
// 뽑히면 그곳이 몸으로 답한다: 수건이 뒤집히고, 소파 쿠션이 튀고, 바구니가 뛰고, 러그가 들썩이고, 화분이 기운다.
// 다른 무늬를 뽑으면 엉뚱한 것(먼지 뭉치·리모컨·과자 봉지)이 딸려 나와 러그에 떨어진다

/** 숨을 곳 하나의 자리 */
interface Spec {
  /** 발끝이 나오는 입구(세계)와 나오는 쪽, 양말의 넓은 면이 보는 쪽 */
  mouth: readonly [number, number, number];
  out: readonly [number, number, number];
  face: readonly [number, number, number];
  /** 내가 서서 당기는 자리(x, z) — 옆에서 당겨 얼굴과 젖혀진 몸이 보인다 */
  stand: readonly [number, number];
  /** 발끝의 크기(화면 앞쪽의 것은 가까워서 작게 그린다). 없으면 1 */
  size?: number;
  /** 두께의 비(바닥에 깔린 것은 눌려서 납작하다)와 길이의 비. 없으면 1 */
  thin?: number;
  long?: number;
  /** 늘어난 양말이 물리는 자리(세계). 없으면 입구 */
  grip?: readonly [number, number, number];
  /** 물린 끝이 덮개 뒤에 있을 때, 늘어난 양말이 거쳐 나오는 자리(덮개의 가장자리 뒤, 세계) */
  via?: readonly [number, number, number];
  /** 늘어난 양말이 가구 위·가구의 테두리를 넘어 나오면 그 높이(m): 물린 쪽 3분의 1 과 내 쪽 3분의 1 — 처져도 그 아래로는 안 내려간다. 없으면 바닥 */
  shelf?: readonly [number, number];
  /** 늘어난 양말이 넘어가는 네모난 가구 — 그 위에서는 윗면에 얹히고 앞 모서리에서 꺾여 내려온다 */
  block?: Block;
}

const ON_FLOOR = [0, 0] as const;
/** 양말의 넓은 면이 보는 쪽: 화면(카메라는 앞 위에 있다) */
const FACE = [0, 0.45, 0.9] as const;
/** 바닥에 깔린 양말의 넓은 면이 보는 쪽: 위(무늬가 읽히게 화면 쪽으로 조금 기운다) */
const FLOOR_FACE = [0, 1, 0.3] as const;
/** 건조대·소파·소파의 튀는 쿠션·바구니·러그의 들뜬 귀·화분이 놓인 자리 */
const RACK_AT = new THREE.Vector3(-0.98, 0, -0.42),
  TOWEL_AT = new THREE.Vector3(-1.14, 1.04, -0.27),
  SOFA_AT = new THREE.Vector3(-0.76, 0, -2.1),
  SEAT_AT = new THREE.Vector3(-0.43, 0.5, -2.02),
  RUG_FLAP_AT = new THREE.Vector3(-0.66, 0.03, 1.8),
  POT_AT = new THREE.Vector3(1.04, 0, -0.42);
/** 고양이가 식빵처럼 앉는 자리(러그의 오른쪽 앞) */
export const CAT_SEAT = new THREE.Vector3(0.84, 0, 1.36);

/** 숨을 곳들. 고양이 밑은 고양이를 따라다닌다(입구와 설 자리는 고양이 자리에서 잰 것) */
const SPECS: Record<Nook, Spec> = {
  // 건조대 앞으로 나와 당긴다 — 늘어난 양말이 가로대와 걸린 티셔츠를 지나가지 않는다
  // 수건 것은 수건 뒤에 걸려 있다(잘린 끝을 수건이 가린다). 당길 때도 물린 끝은 수건 천 뒤 안쪽에 있고, 수건 아래 가장자리 뒤를 거쳐 나온다
  towel: {
    mouth: [-1.14, 0.5, -0.46],
    out: [0.1, -1, 0],
    face: FACE,
    stand: [-0.45, 0.4],
    thin: 0.5,
    grip: [-1.14, 0.64, -0.44],
    via: [-1.12, 0.33, -0.4],
  },
  // 끝까지 당겨 뒤로 젖혀도 뒷발이 빠져나온 서랍과 화분에 닿지 않는 데 선다
  sofa: { mouth: [-0.76, 0.52, -1.7], out: [0.25, 1, 0.3], face: FACE, stand: [-0.2, -1] },
  basket: {
    mouth: [-0.82, 0.52, 1.22],
    out: [0.55, 0.8, 0],
    face: FACE,
    stand: [0, 0.9],
    size: 0.85,
    // 바구니의 테두리를 넘어 나온다 — 처져도 바구니 옆면을 뚫지 않는다
    shelf: [0.42, 0],
  },
  // 바닥의 둘(러그·고양이)은 양말이 눌려 깔려 있다: 입구가 덮은 것의 속에 있어 잘린 끝이 보이지 않는다
  rug: {
    mouth: [-0.6, 0.012, 1.8],
    out: [1, 0, 0.08],
    face: FLOOR_FACE,
    stand: [0.25, 1.5],
    size: 0.72,
    thin: 0.6,
    long: 1.3,
  },
  // 서랍장 것은 서랍장 뒤 틈에 끼어 있다: 당길 때 물린 끝은 뒤판 아래 틈 속에 있고, 윗면의 뒤 가장자리를 넘어 윗면 위로 나온다
  chest: {
    mouth: [1.4, 0.94, -2.26],
    out: [0, 1, 0],
    face: [0, 0, 1],
    // 빠져나온 서랍의 앞 끝보다 한 발 넘게 앞, 왼쪽 바깥에 선다 — 내디딘 발도, 엉덩방아로 들린 다리도 서랍과 화분에 닿지 않는다
    stand: [-0.2, -0.85],
    grip: [1.4, 0.84, -2.385],
    via: [1.4, 0.985, -2.34],
    shelf: [0.94, 0.8],
    block: { left: 0.63, right: 1.85, back: -2.36, front: -1.77, top: 0.95 },
  },
  // 화분 것은 흙에 묻혀 테두리 밖으로 늘어져 있다: 당길 때 물린 끝은 테두리 안쪽(잎 밑)에 있고, 테두리를 넘어 나온다 — 화분의 옆면을 지나지 않는다
  plant: {
    mouth: [0.85, 0.44, -0.33],
    out: [-0.68, -0.6, 0.32],
    face: [-0.45, 0.8, 0.22],
    // 엉덩방아로 들린 두 발이 화분에 닿지 않을 만큼 떨어져 선다
    stand: [-0.3, 0.3],
    size: 0.7,
    thin: 0.6,
    long: 1.3,
    grip: [0.92, 0.4, -0.365],
    via: [0.8, 0.465, -0.305],
    shelf: [0.43, 0],
  },
  // 고양이 것은 턱 밑이 아니라 몸 옆으로 삐져나와 있다(턱 밑에 있으면 턱받이로 보인다)
  cat: {
    mouth: [-0.1, 0.012, -0.06],
    out: [-1, 0, 0.22],
    face: FLOOR_FACE,
    // 뒤로 젖힌 몸이 빨래 바구니에 닿지 않게 바구니보다 앞쪽에 선다
    stand: [-0.95, 0.45],
    size: 0.6,
    thin: 0.6,
    long: 1.5,
  },
};

/** 발끝의 크기(양말 모델에 대한 배율)와 나와 있는 길이(m) — 뒤꿈치까지 나와 양말로 읽히되, 양말의 목은 입구를 넘지 않는다 */
const TOE_SCALE = 1.3,
  PEEK = 0.24,
  PEEK_WAVE = 0.03,
  WAGGLE = 0.16;
/** 손가락에 잡혀 더 끌려 나오는 길이(m)와, 톡 눌렸을 때 늘었다 돌아오는 시간(초) */
const TUG_REACH = 0.14,
  POKE_SECONDS = 0.32;
/** 뽑힌 뒤 소품이 움직이는 시간(초) */
const RUMMAGE_SECONDS = 0.6;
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
  grip: THREE.Vector3;
  via: THREE.Vector3 | null;
  out: THREE.Vector3;
  base: THREE.Quaternion;
  /** 보이려는 무늬와 지금 무늬, 나온 정도(0..1) */
  want: SockKind | null;
  kind: SockKind | null;
  shown: number;
  phase: number;
  /** 손가락에 잡혀 끌려 나온 정도(0..1)와 톡 눌린 뒤 남은 떨림(0..1) */
  tug: number;
  poke: number;
}

type Built = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

/** 숨을 곳들 */
export class Nooks {
  readonly root = new THREE.Group();
  private readonly statics: Built[];
  private readonly towel: Built;
  private readonly seat: Built;
  private readonly flap: Built;
  private readonly pot: Built;
  private readonly junks: Built[];
  private readonly peekers = new Map<Nook, Peeker>();
  /** 뽑혀서 움직이는 중인 곳과 흐른 정도(0..1) */
  private digging: { nook: Nook; t: number } | null = null;
  /** 양말을 붙들고 버티는 곳과 그 힘(0..1) */
  private gripping: { nook: Nook; tension: number } | null = null;
  /** 줄다리기 중이라 발끝을 따로 그리는 곳(밧줄처럼 늘어난 양말이 대신 보인다) */
  private roped: Nook | null = null;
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

  /** basket: 방의 빨래 바구니(뽑히면 들썩인다) */
  constructor(
    private readonly socks: Socks,
    private readonly basket: THREE.Group,
  ) {
    const rack = buildRack(),
      sofa = buildSofa();
    rack.position.copy(RACK_AT);
    sofa.position.copy(SOFA_AT);
    this.statics = [rack, sofa];
    this.towel = buildTowel();
    this.seat = buildSeat();
    this.flap = buildFlap();
    this.pot = buildPot();
    this.junks = [buildDust(), buildRemote(), buildSnack()];
    for (const junk of this.junks) junk.visible = false;
    this.root.add(rack, sofa, this.towel, this.seat, this.flap, this.pot, ...this.junks);
    NOOKS.forEach((nook, order) => this.peekers.set(nook, this.makePeeker(SPECS[nook], order)));
    this.reset();
  }

  /** 그곳의 양말을 당길 때 내가 설 자리(x, z). 고양이 밑은 고양이 자리(catAt)에서 잰다 */
  standOf(nook: Nook, catAt: THREE.Vector3): { x: number; z: number } {
    const [x, z] = SPECS[nook].stand;
    if (nook !== "cat") return { x, z };
    return { x: catAt.x + x, z: catAt.z + z };
  }

  /** 그곳의 입구(세계) — 늘어난 양말의 저쪽 끝 */
  mouthOf(nook: Nook): THREE.Vector3 {
    return this.peekers.get(nook)?.grip ?? POT_AT;
  }

  /** 늘어난 양말이 덮개 뒤에서 거쳐 나오는 자리(세계). 없으면 null */
  viaOf(nook: Nook): THREE.Vector3 | null {
    return this.peekers.get(nook)?.via ?? null;
  }

  /** 늘어난 양말이 얹히는 높이(m) 둘: 물린 쪽과 내 쪽. 가구 위를 지나면 그 윗면, 아니면 바닥(0) */
  shelfOf(nook: Nook): readonly [number, number] {
    return SPECS[nook].shelf ?? ON_FLOOR;
  }

  /** 늘어난 양말이 넘어가는 네모난 가구. 없으면 null */
  blockOf(nook: Nook): Block | null {
    return SPECS[nook].block ?? null;
  }

  /** 그곳을 누를 자리(세계)를 out 에 담는다 — 나와 있는 발끝의 가운데 */
  pointOf(nook: Nook, out: THREE.Vector3): THREE.Vector3 {
    const peeker = this.peekers.get(nook);
    if (!peeker) return out;
    const middle = PEEK * TOE_SCALE * 0.5;
    return out.copy(peeker.mouth).addScaledVector(peeker.out, middle);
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

  /** 톡 눌렸다: 살짝 늘었다 돌아온다 */
  poke(nook: Nook) {
    const peeker = this.peekers.get(nook);
    if (peeker) peeker.poke = 1;
  }

  /** 그곳이 양말을 붙들고 버틴다(tension 0..1). 줄다리기 동안에는 그 발끝을 그리지 않는다. null 이면 놓았다 */
  grip(nook: Nook | null, tension = 0) {
    this.roped = nook;
    this.gripping = nook ? { nook, tension } : null;
  }

  /** 그곳에서 뽑혔다(소품이 움직인다) */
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
      to = new THREE.Vector3(landX, 0.06, 0.4);
    this.flying = { mesh, from, to, t: 0 };
  }

  /** 서랍이 닫히는 것을 가까이서 볼 때 그 앞의 화분을 치운다 */
  clearAway(isAway: boolean) {
    this.pot.visible = !isAway;
  }

  /** 한 프레임. catAt: 고양이 자리 */
  update(dt: number, catAt: THREE.Vector3) {
    this.time += dt;
    this.followCat(catAt);
    for (const [nook, peeker] of this.peekers) this.wiggle(peeker, dt, nook === this.roped);
    this.moveProps(dt);
    this.flyJunk(dt);
  }

  /** 처음 모습으로(새 판) */
  reset() {
    this.digging = null;
    this.gripping = null;
    this.roped = null;
    this.flying = null;
    this.pot.visible = true;
    for (const junk of this.junks) junk.visible = false;
    for (const peeker of this.peekers.values()) {
      peeker.want = null;
      peeker.kind = null;
      peeker.shown = 0;
      peeker.tug = 0;
      peeker.poke = 0;
      peeker.mesh.visible = false;
    }
    this.moveProps(0);
  }

  dispose() {
    this.root.removeFromParent();
    const built = [...this.statics, this.towel, this.seat, this.flap, this.pot, ...this.junks];
    for (const mesh of built) {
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
    const mesh = this.socks.sock(material, plane),
      pivot = new THREE.Group();
    mesh.visible = false;
    const size = TOE_SCALE * (spec.size ?? 1);
    const flat = size * (spec.thin ?? 1),
      long = size * (spec.long ?? 1);
    pivot.scale.set(long, flat, size);
    const grip = spec.grip ? new THREE.Vector3(...spec.grip) : mouth,
      via = spec.via ? new THREE.Vector3(...spec.via) : null;
    pivot.add(mesh);
    this.root.add(pivot);
    const phase = order * 1.7;
    return {
      pivot,
      mesh,
      material,
      plane,
      mouth,
      grip,
      via,
      out,
      base,
      want: null,
      kind: null,
      shown: 0,
      phase,
      tug: 0,
      poke: 0,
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
  private wiggle(peeker: Peeker, dt: number, isRoped: boolean) {
    const isRight = peeker.kind === peeker.want,
      goal = isRight && peeker.want ? 1 : 0,
      rate = goal > peeker.shown ? 9 : 16,
      drawn = ease(rate, dt);
    peeker.shown += (goal - peeker.shown) * (REDUCED_MOTION ? 1 : drawn);
    const fading = peeker.poke - dt / POKE_SECONDS;
    peeker.poke = Math.max(0, fading);
    if (!isRight && peeker.shown < 0.04) {
      peeker.kind = peeker.want;
      peeker.shown = 0;
      if (peeker.kind) peeker.material.map = this.socks.materialOf(peeker.kind).map;
      if (peeker.kind) this.socks.tint(peeker.mesh, peeker.kind);
      peeker.material.needsUpdate = true;
    }
    peeker.mesh.visible = peeker.kind !== null && peeker.shown > 0.02 && !isRoped;
    if (!peeker.mesh.visible) return;
    const still = REDUCED_MOTION ? 0 : 1,
      wavePhase = this.time * 5.2 + peeker.phase,
      wave = Math.sin(wavePhase) * PEEK_WAVE * still,
      wagPhase = this.time * 8.6 + peeker.phase * 2,
      // 톡 눌리면 늘었다가 출렁이며 돌아온다
      pokePhase = peeker.poke * Math.PI,
      poked = Math.sin(pokePhase) * 0.7,
      stretch = Math.max(peeker.tug, poked),
      shiverPhase = this.time * 38,
      shiver = Math.sin(shiverPhase) * 0.1 * stretch * still,
      wag = Math.sin(wagPhase) * WAGGLE * still * (1 - stretch) + shiver,
      // 꼼지락거려도 처음 길이보다 더 나오지 않는다 — 양말의 목이 입구 밖으로 보이지 않게
      peek = (PEEK - PEEK_WAVE + wave) * peeker.shown,
      // 끌리면 고무줄처럼 늘어난다(입구를 축으로) — 더 끌려 나와 잘린 목이 보이는 일이 없다
      long = 1 + (stretch * TUG_REACH) / PEEK,
      tip = TOE_REACH * SOCK_LENGTH,
      line = FOOT_LINE * SOCK_LENGTH;
    this.spin.setFromAxisAngle(this.axis, wag);
    peeker.pivot.position.copy(peeker.mouth);
    peeker.pivot.quaternion.copy(peeker.base).multiply(this.spin);
    peeker.mesh.scale.x = long;
    peeker.mesh.position.x = (peek - tip) * long;
    peeker.mesh.position.z = -line;
  }

  // 소품: 양말을 붙들고 힘을 줄 때는 바르르 떨고, 뽑히면 수건은 뒤집히고 쿠션은 튀고 바구니는 뛰고 러그는 들썩이고 화분은 기운다
  private moveProps(dt: number) {
    const { digging, gripping } = this;
    if (digging) digging.t += REDUCED_MOTION ? 1 : dt / RUMMAGE_SECONDS;
    if (digging && digging.t >= 1) this.digging = null;
    const active = this.digging,
      swing = (active?.t ?? 0) * Math.PI,
      bump = Math.sin(swing),
      shakePhase = this.time * 44,
      shake = REDUCED_MOTION ? 0 : Math.sin(shakePhase) * 0.05,
      popped = (nook: Nook) => (active?.nook === nook ? bump : 0),
      held = (nook: Nook) => (gripping?.nook === nook ? gripping.tension * shake : 0);
    this.towel.position.copy(TOWEL_AT);
    this.towel.rotation.x = -popped("towel") * 2.2;
    this.towel.rotation.z = held("towel") * 1.6;
    this.seat.position.copy(SEAT_AT);
    const seatShake = held("sofa"),
      rugShake = held("rug");
    this.seat.position.y += popped("sofa") * 0.7 + Math.abs(seatShake) * 0.6;
    this.seat.rotation.z = popped("sofa") * 0.9 + held("sofa");
    this.basket.position.copy(BASKET_AT);
    this.basket.position.y += popped("basket") * 0.45;
    this.basket.rotation.z = popped("basket") * 0.5 + held("basket") * 1.4;
    this.flap.position.copy(RUG_FLAP_AT);
    this.flap.scale.y = 1 + popped("rug") * 2.2 + Math.abs(rugShake) * 6;
    this.pot.position.copy(POT_AT);
    this.pot.rotation.z = -popped("plant") * 0.6 + held("plant") * 1.2;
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

function finish(solid: Solid, roughness: number): Built {
  const material = toyMaterial(roughness);
  return solid.mesh(material);
}

// 접이식 빨래 건조대: 가로대 둘과 엇갈린 다리, 걸어 둔 빨래 한 장
function buildRack(): Built {
  const solid = new Solid(),
    lie = [0, 0, Math.PI / 2] as const;
  for (const z of [0.13, -0.13])
    solid.tube(0.028, 0.028, 0.86, CHEST_INSIDE, { at: [0, 1.04, z], turn: lie });
  for (const x of [-0.4, 0.4]) {
    solid.tube(0.026, 0.026, 1.1, CHEST_INSIDE, { at: [x, 0.52, 0], turn: [0.26, 0, 0] });
    solid.tube(0.026, 0.026, 1.1, CHEST_INSIDE, { at: [x, 0.52, 0], turn: [-0.26, 0, 0] });
  }
  // 옆에 걸린 티셔츠 한 장(움직이지 않는다)
  solid.box([0.3, 0.5, 0.03], POT, { at: [0.2, 0.8, 0.15] }, 0.012);
  solid.box([0.3, 0.07, 0.035], TRIM, { at: [0.2, 0.62, 0.15] }, 0.012);
  return finish(solid, 0.6);
}

// 건조대에 걸린 수건: 위쪽 가로대를 축으로 뒤집힌다(원점이 위 가장자리)
function buildTowel(): Built {
  const solid = new Solid();
  solid.box([0.4, 0.62, 0.035], LAMP, { at: [0, -0.31, 0] }, 0.014);
  for (const y of [-0.12, -0.5]) solid.box([0.41, 0.06, 0.04], SOCK_TRIM, { at: [0, y, 0] }, 0.012);
  return finish(solid, 0.92);
}

// 연보라 소파: 몸·등받이·팔걸이·왼쪽 방석과 분홍 쿠션(오른쪽 방석은 따로 움직인다)
function buildSofa(): Built {
  const solid = new Solid();
  solid.box([1.5, 0.34, 0.9], QUILT, { at: [0, 0.23, 0] }, 0.06);
  solid.box([1.5, 0.8, 0.26], QUILT, { at: [0, 0.6, -0.36] }, 0.09);
  for (const x of [-0.8, 0.8]) solid.box([0.22, 0.58, 0.92], QUILT, { at: [x, 0.4, 0] }, 0.09);
  solid.box([0.64, 0.18, 0.66], QUILT_DOT, { at: [-0.33, 0.48, 0.08] }, 0.07);
  solid.ball(0.2, CUSHION, { at: [-0.45, 0.74, -0.1], size: [1, 0.9, 0.5] });
  solid.ball(0.035, CUSHION_BUTTON, { at: [-0.45, 0.74, 0.0] });
  for (const x of [-0.65, 0.65]) solid.tube(0.05, 0.04, 0.08, TRIM, { at: [x, 0.04, 0.3] });
  return finish(solid, 0.9);
}

// 소파의 오른쪽 방석: 양말이 뽑히면 튄다
function buildSeat(): Built {
  const solid = new Solid();
  solid.box([0.64, 0.18, 0.66], QUILT_DOT, { at: [0, -0.02, 0.08] }, 0.07);
  return finish(solid, 0.9);
}

// 러그의 들뜬 귀: 밑에 무언가 있어 불룩하다
function buildFlap(): Built {
  const solid = new Solid();
  solid.ball(0.3, RUG, { size: [1.1, 0.52, 0.95] });
  return finish(solid, 0.95);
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
