import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, drawTexture, toyMaterial } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import {
  BLUSH,
  CLOUD,
  CLOUD_SHADE,
  COMET,
  EYE,
  LINE,
  PLANE_BODY,
  PLANE_LIGHT,
  PLANE_LIGHT_OFF,
  PLANE_WING,
  RUBBER,
  SPARK,
  STAR_IDLE,
  STAR_LIT,
  STAR_NEXT,
} from "./palette";
import type { Round } from "./round";
import { glow, isStunned, litStars, previewStar, targetStar, tipStar } from "./round";
import type { Passer, Sky } from "./sky";
import { WARN_MS, passerAt, passerDue, starAt } from "./sky";
import { disposeModel, fitModel, glowModel } from "./models";
import { buildToy } from "./toys";
import type { Fit, Point } from "./view";
import { gap, toScreen } from "./view";

// 하늘에 뜬 것들: 눈 달린 통통한 별, 이은 선, 지팡이 끝에서 손가락 자리로 가는 빛줄기, 손끝 별에서 늘어나는 선,
// 지나가는 것들(구름고래·비행기·구름·풍선·별똥별), 다 그린 별자리의 장난감.
// 모두 카메라에 매단 겹(stage.sky)에 화면의 px 자리로 놓는다. 판정(round)이 말한 자리와 상태를 그대로 그릴 뿐 스스로 정하지 않는다

/** 한 프레임에 그릴 것 */
export interface HeavensFrame {
  round: Round;
  now: number;
  dt: number;
  fit: Fit;
  /** 긋는 손가락(화면 px). 누르고 있지 않으면 null — 시연 중에는 손 그림의 자리 */
  finger: Point | null;
  /** finger 가 시연하는 손 그림의 것이면 그 손이 선을 끌기 시작한 자리(지팡이의 빛줄기는 그리지 않고, 선은 여기서부터 자란다) */
  ghostFrom: Point | null;
  /** 지팡이 끝의 별(화면 px). 빛줄기가 여기서 나간다 */
  wand: Point | null;
  /** 끝 장면: 다 그린 별자리들이 하늘 가운데로 내려와 커진다 */
  isEnding: boolean;
  /** 고양이가 뛰어올라 치려는 별(없으면 null) — 그 별은 번짐을 거둬 고양이를 안 덮는다 */
  shy: number | null;
}

/** 크기(별자리 단위 1 에 대한 비율): 별의 반지름 · 선의 굵기 · 늘어나는 선 · 비행기 · 별똥별 */
const STAR_SIZE = 0.082,
  LINE_THICK = 0.017,
  RUBBER_THICK = 0.009,
  BEAM_THICK = 0.013,
  BEAM_SPOT = 0.06,
  PLANE_SIZE = 0.075,
  COMET_SIZE = 0.055,
  WARN_THICK = 0.012;
/** 지나가는 것의 크기(끊는 반지름의 배): 구름고래의 길이 · 구름 · 풍선 */
const WHALE_SPAN = 3,
  CLOUD_SPAN = 1.05,
  BALLOON_SPAN = 0.95;
/** 구름고래를 옆을 보게 돌린 각 */
const WHALE_TURN = Math.PI / 2;
/** 한 번에 뜨는 별·선·지나가는 것(종류마다)의 최대 수 */
const STARS = 9,
  LINES = 12,
  FLEET = 6;
/** 세로 화면의 윗줄이 차지하는 폭(화면 폭의 비율) */
const ROW_SPAN = 0.78;
/** 누운 화면의 윗줄: 왼쪽 단추를 비킨 자리 · 가운데 알림을 비킬 폭 · 높이(px). PC 는 단추와 알림이 크다 */
const WIDE_ROW = { left: 68, right: 96, y: 36 },
  PC_ROW = { left: 92, right: 190, y: 43 };
/** 가루의 수와 사는 시간(초) */
const SPARKS = 72,
  SPARK_TRIPLES = SPARKS * 3,
  SPARK_PAIRS = SPARKS * 2,
  SPARK_SECONDS = 0.6;
/** 다 그린 별자리: 장난감이 떠오르는 시간 · 제자리에 머무는 시간 · 윗줄로 날아가는 빠르기 */
const TOY_POP = 0.26,
  TOY_SWELL = 0.55,
  TOY_SWELL_SECONDS = 0.5,
  BADGE_HOLD = 0.72,
  BADGE_RATE = 5;
/** 윗줄에 놓이는 수(여덟을 넘으면 처음 자리부터 갈아 끼운다) */
const SLOTS = 8;
/** 겹 안에서 앞뒤로 놓는 순서(px, 카메라 쪽이 +) */
const DEPTH = { line: -6, star: 0, toy: 12, plane: 20, cloud: 30, comet: 36, beam: 38, spark: 40 };
/** 이을 별은 지나가는 것보다 앞에 뜬다(가려서 못 보면 억울하다) */
const DEPTH_NEXT = 34;
/** 지나가는 것은 화면 위쪽의 이 띠(px, HUD 가 있는 곳) 안에서는 그리지 않는다 */
const HUD_BAND = 64;

/** 하늘에 뜬 것들 */
export class Heavens {
  readonly root = new THREE.Group();
  private readonly starShape = buildStarShape();
  private readonly faceShape = buildStarFace();
  private readonly rodShape = new THREE.CylinderGeometry(1, 1, 1, 8);
  private readonly haloShape = new THREE.CircleGeometry(1, 24);
  private readonly haloMap = drawTexture(64, 64, paintHalo);
  private readonly faceLook = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly lineLook = new THREE.MeshBasicMaterial({ color: LINE });
  private readonly rubberLook = new THREE.MeshBasicMaterial({
    color: RUBBER,
    transparent: true,
    opacity: 0.85,
  });
  private readonly dotLook = new THREE.MeshBasicMaterial({ color: STAR_LIT });
  private readonly beamLook = new THREE.MeshBasicMaterial({
    color: STAR_NEXT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private readonly spotLook = new THREE.MeshBasicMaterial({
    color: STAR_NEXT,
    map: this.haloMap,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  /** 지팡이 끝에서 손가락 자리로 가는 빛줄기와, 그 끝에 맺힌 빛 */
  private readonly beam = new THREE.Mesh(this.rodShape, this.beamLook);
  private readonly spot = new THREE.Mesh(this.haloShape, this.spotLook);
  private readonly stars: StarToy[] = [];
  private readonly lines: THREE.Mesh[] = [];
  /** 선마다 자라난 정도(0..1) */
  private readonly grown: number[] = [];
  private readonly rubber: THREE.Mesh;
  private readonly planes: PlaneToy[] = [];
  private readonly whales: THREE.Group[] = [];
  private readonly puffs: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly balloons: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly meteors: THREE.Group[] = [];
  /** 별똥별이 곧 지나갈 길을 미리 비추는 줄 */
  private readonly warns: THREE.Mesh[] = [];
  private readonly warnLook = new THREE.MeshBasicMaterial({
    color: COMET,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private readonly cometLook: THREE.Material[] = [];
  private readonly sparks: Sparks;
  private badges: Badge[] = [];
  private time = 0;
  /** 새 별자리가 뜨고 지난 시간(초) — 별이 하나씩 통통 나타난다 */
  private sinceSky = 0;
  /** 손을 놓쳐 별들이 움찔하는 정도(0..1) */
  private flinch = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();

  constructor() {
    for (let i = 0; i < STARS; i += 1) {
      const star = new StarToy(
        this.starShape,
        this.faceShape,
        this.faceLook,
        this.haloShape,
        this.haloMap,
      );
      this.stars.push(star);
      this.root.add(star.root);
    }
    for (let i = 0; i < LINES; i += 1) {
      const line = new THREE.Mesh(this.rodShape, this.lineLook);
      this.lines.push(line);
      this.grown.push(0);
      this.root.add(line);
    }
    this.rubber = new THREE.Mesh(this.rodShape, this.rubberLook);
    // 빛줄기는 빛이다 — 난간이나 사람 뒤로 숨지 않는다
    for (const light of [this.beam, this.spot]) {
      light.material.depthTest = false;
      light.renderOrder = 5;
    }
    this.root.add(this.rubber, this.beam, this.spot);
    for (let i = 0; i < FLEET; i += 1) {
      const plane = new PlaneToy(),
        puff = buildPuff(),
        balloon = buildBalloon(),
        meteor = this.buildComet(),
        warn = new THREE.Mesh(this.rodShape, this.warnLook);
      this.planes.push(plane);
      this.puffs.push(puff);
      this.balloons.push(balloon);
      this.meteors.push(meteor);
      this.warns.push(warn);
      this.root.add(plane.root, puff, balloon, meteor, warn);
    }
    this.sparks = new Sparks();
    this.root.add(this.sparks.points);
  }

  /** 받은 구름고래 모델을 하늘에 띄울 수 있게 둔다(같은 모델을 나눠 쓴다) */
  useCloud(scene: THREE.Object3D) {
    const first = fitModel(scene, 1, "center");
    glowModel(first, 0.35);
    for (let i = 0; i < FLEET; i += 1) {
      const whale = i === 0 ? first : first.clone();
      whale.visible = false;
      this.whales.push(whale);
      this.root.add(whale);
    }
  }

  /** 새 별자리가 떴다 */
  rise() {
    this.sinceSky = 0;
    this.grown.fill(0);
  }

  /** 별 하나가 이어졌다: 통 튀고 가루가 난다 */
  pop(star: number, at: Point, power: number) {
    this.stars[star]?.pop();
    const count = 6 + power * 2;
    this.sparks.burst(at, count, this.width, this.height);
  }

  /** 손을 놓쳤다: 별들이 움찔한다 */
  wince() {
    this.flinch = 1;
  }

  /** 엉뚱한 별을 건드렸다: 그 별이 찡그리며 흔들린다 */
  frown(star: number) {
    this.stars[star]?.frown();
  }

  /** 유성이 나갔다 · 선이 끊겼다: 그 자리에서 가루가 크게 난다 */
  flash(at: Point) {
    this.sparks.burst(at, 22, this.width, this.height);
  }

  /** 별자리를 다 그렸다: 그 자리에 선과 장난감이 한 덩이로 남아, 잠깐 떠 있다가 윗줄로 올라간다 */
  name(sky: Sky, now: number, fit: Fit, index: number) {
    const slot = index % SLOTS,
      old = this.badges.find((badge) => badge.slot === slot);
    if (old) {
      old.dispose();
      this.badges = this.badges.filter((badge) => badge !== old);
    }
    const points = sky.stars.map((_, i) => toScreen(fit, starAt(sky, i, now)));
    const badge = new Badge(sky, points, fit.unit, slot, {
      rod: this.rodShape,
      line: this.lineLook,
      dot: this.starShape,
      dotLook: this.dotLook,
    });
    this.badges.push(badge);
    this.root.add(badge.root);
    const middle = badge.center;
    this.sparks.burst(middle, 56, this.width, this.height);
  }

  /** 다 그린 별자리를 모두 치운다(한 번 더) */
  clear() {
    for (const badge of this.badges) badge.dispose();
    this.badges = [];
    this.sparks.clear();
  }

  /** 화면 크기 */
  resize(width: number, height: number, isPc: boolean) {
    this.row = isPc ? PC_ROW : WIDE_ROW;
    this.width = width;
    this.height = height;
  }

  /** 한 프레임 */
  update(frame: HeavensFrame) {
    const { round, now, dt, fit, isEnding } = frame;
    this.time += dt;
    this.sinceSky += dt;
    this.flinch *= 1 - ease(6, dt);
    const isLive = round.phase === "draw";
    this.showStars(frame, isLive);
    this.showLines(frame, isLive);
    this.showTraffic(round, now, fit, isLive);
    for (const badge of this.badges)
      badge.update(dt, this.width, this.height, fit, this.row, isEnding);
    this.sparks.update(dt);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.clear();
    for (const star of this.stars) star.dispose();
    for (const plane of this.planes) plane.dispose();
    for (const whale of this.whales) disposeModel(whale);
    for (const toy of [...this.puffs, ...this.balloons]) {
      toy.geometry.dispose();
      toy.material.dispose();
    }
    this.sparks.dispose();
    const shapes = [this.starShape, this.faceShape, this.rodShape, this.haloShape];
    for (const shape of shapes) shape.dispose();
    this.haloMap.dispose();
    const looks = [this.faceLook, this.lineLook, this.rubberLook, this.dotLook, this.beamLook];
    looks.push(this.spotLook, this.warnLook);
    for (const look of [...looks, ...this.cometLook]) look.dispose();
  }

  /* ---- 안쪽 ---- */

  private width = 1;
  private height = 1;
  private row = WIDE_ROW;

  private place(at: Point, depth: number, out: THREE.Vector3): THREE.Vector3 {
    const right = at.x - this.width / 2,
      up = this.height / 2 - at.y;
    return out.set(right, up, depth);
  }

  private showStars({ round, now, fit, shy }: HeavensFrame, isLive: boolean) {
    const { sky } = round,
      lit = litStars(round),
      next = targetStar(round),
      soon = previewStar(round),
      tip = tipStar(round),
      heat = glow(round, now),
      isHurt = isStunned(round, now),
      size = fit.unit * STAR_SIZE;
    this.stars.forEach((star, i) => {
      const isShown = isLive && i < sky.stars.length;
      star.root.visible = isShown;
      if (!isShown) return;
      const spot = starAt(sky, i, now),
        at = toScreen(fit, spot);
      const isNext = i === next,
        depth = isNext ? DEPTH_NEXT : DEPTH.star;
      this.place(at, depth, star.root.position);
      // 이을 별이 이미 이은 별이면(되돌아가는 길) 그 별이 다시 숨 쉰다
      const born = (this.sinceSky - i * 0.04) / 0.24,
        mood: StarMood = isNext ? "next" : lit[i] ? "lit" : i === soon ? "soon" : "idle";
      star.show({
        mood,
        size,
        time: this.time + i * 0.7,
        born: REDUCED_MOTION ? 1 : THREE.MathUtils.clamp(born, 0, 1),
        isTip: i === tip,
        isShy: i === shy,
        heat: isNext ? heat : 0,
        isHurt,
        flinch: this.flinch,
      });
    });
  }

  private showLines(frame: HeavensFrame, isLive: boolean) {
    const { round, now, fit, finger, dt, ghostFrom, wand } = frame,
      isGhost = ghostFrom !== null;
    const { sky } = round,
      thick = fit.unit * LINE_THICK;
    this.lines.forEach((line, i) => {
      const isDrawn = isLive && i < round.reached - 1;
      const goal = Number(isDrawn);
      this.grown[i] = isDrawn ? this.grown[i] + (goal - this.grown[i]) * ease(22, dt) : 0;
      line.visible = isDrawn;
      if (!isDrawn) return;
      const next = i + 1,
        start = starAt(sky, sky.path[i], now),
        far = starAt(sky, sky.path[next], now),
        a = toScreen(fit, start),
        b = toScreen(fit, far),
        t = this.grown[i],
        end = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      this.stretch(line, a, end, thick, DEPTH.line);
    });
    const tip = tipStar(round),
      isAiming = isLive && finger !== null && (round.isHeld || isGhost),
      isPulling = isAiming && (tip !== null || isGhost),
      // 시연하는 손 그림에는 지팡이의 빛줄기를 붙이지 않는다 — 누르고 끄는 것만 보인다
      isLit = isAiming && wand !== null && !isGhost;
    this.rubber.visible = isPulling;
    this.beam.visible = isLit;
    this.spot.visible = isLit;
    if (!finger) return;
    if (isPulling) {
      const start = tip === null ? null : starAt(sky, tip, now),
        from = ghostFrom ?? (start ? toScreen(fit, start) : finger),
        pull = fit.unit * RUBBER_THICK;
      this.stretch(this.rubber, from, finger, pull, DEPTH.line);
    }
    if (!isLit || !wand) return;
    // 빛줄기: 지팡이 끝에서 손가락 자리까지, 끝에는 빛이 맺혀 일렁인다
    const flicker = this.time * 19,
      shine = 0.8 + 0.2 * Math.sin(flicker),
      wide = fit.unit * BEAM_THICK * shine,
      glow = fit.unit * BEAM_SPOT * (1 + 0.15 * Math.sin(flicker));
    this.stretch(this.beam, wand, finger, wide, DEPTH.beam);
    this.place(finger, DEPTH.beam, this.spot.position);
    this.spot.scale.setScalar(glow);
  }

  // 막대 하나를 두 점 사이에 놓는다
  private stretch(rod: THREE.Object3D, a: Point, b: Point, thick: number, depth: number) {
    this.place(a, depth, this.from);
    this.place(b, depth, this.to);
    const length = this.from.distanceTo(this.to),
      dy = this.to.y - this.from.y,
      dx = this.to.x - this.from.x,
      angle = Math.atan2(dy, dx),
      tall = Math.max(length, 0.001);
    rod.position.lerpVectors(this.from, this.to, 0.5);
    rod.rotation.z = angle - Math.PI / 2;
    rod.scale.set(thick, tall, thick);
  }

  // 지나가는 것들: 종류마다 만들어 둔 것을 차례로 꺼내 쓴다
  private showTraffic(round: Round, now: number, fit: Fit, isLive: boolean) {
    const used = { whale: 0, plane: 0, cloud: 0, balloon: 0, meteor: 0 };
    const all = [...this.whales, ...this.puffs, ...this.balloons, ...this.meteors, ...this.warns];
    for (const toy of all) toy.visible = false;
    for (const plane of this.planes) plane.root.visible = false;
    if (!isLive) return;
    for (const passer of round.sky.passers) {
      const slot = used[passer.kind];
      used[passer.kind] += 1;
      if (passer.kind === "meteor") this.warn(passer, slot, now, fit);
      const spot = passerAt(passer, now);
      if (!spot) continue;
      const at = toScreen(fit, spot);
      if (at.y < HUD_BAND) continue;
      this.showPasser(passer, slot, at, fit);
    }
  }

  private showPasser(passer: Passer, slot: number, at: Point, fit: Fit) {
    const heading = headingOf(passer.from, passer.to),
      reach = passer.r * fit.unit,
      phase = this.time * 1.3 + slot,
      bob = Math.sin(phase) * 0.08;
    if (passer.kind === "plane") {
      const plane = this.planes[slot];
      if (!plane) return;
      plane.root.visible = true;
      this.place(at, DEPTH.plane, plane.root.position);
      const size = fit.unit * PLANE_SIZE;
      plane.show(heading, size, this.time);
      return;
    }
    if (passer.kind === "whale") {
      const whale = this.whales[slot];
      if (!whale) return;
      whale.visible = true;
      this.place(at, DEPTH.cloud, whale.position);
      // 고래는 가는 쪽을 보고 헤엄친다
      const facing = Math.cos(heading) < 0 ? -WHALE_TURN : WHALE_TURN;
      whale.rotation.set(0.15, facing, bob);
      const long = reach * WHALE_SPAN;
      whale.scale.setScalar(long);
      return;
    }
    if (passer.kind === "meteor") {
      const meteor = this.meteors[slot];
      if (!meteor) return;
      meteor.visible = true;
      this.place(at, DEPTH.comet, meteor.position);
      meteor.rotation.z = heading;
      const size = fit.unit * COMET_SIZE;
      meteor.scale.setScalar(size);
      return;
    }
    const isCloud = passer.kind === "cloud",
      toy = isCloud ? this.puffs[slot] : this.balloons[slot],
      span = isCloud ? CLOUD_SPAN : BALLOON_SPAN,
      size = reach * span;
    if (!toy) return;
    toy.visible = true;
    this.place(at, DEPTH.cloud, toy.position);
    toy.rotation.set(0, 0, bob);
    toy.scale.setScalar(size);
  }

  // 별똥별이 곧 온다: 지나갈 길이 미리 희미하게 비친다(빠른 것은 예고가 있어야 피한다)
  private warn(passer: Passer, slot: number, now: number, fit: Fit) {
    const line = this.warns[slot],
      due = passerDue(passer, now);
    if (!line || due > WARN_MS) return;
    line.visible = true;
    const from = toScreen(fit, passer.from),
      to = toScreen(fit, passer.to),
      flicker = this.time * 24,
      blink = 0.75 + 0.25 * Math.sin(flicker),
      thick = fit.unit * WARN_THICK * blink;
    this.stretch(line, from, to, thick, DEPTH.line);
  }

  // 별똥별: 밝은 머리와 뒤로 길게 끌리는 굵은 꼬리(+x 로 난다)
  private buildComet(): THREE.Group {
    const group = new THREE.Group();
    const headLook = new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      tailLook = new THREE.MeshBasicMaterial({ color: COMET, transparent: true, opacity: 0.7 });
    const head = new THREE.Mesh(this.starShape, headLook),
      tail = new THREE.Mesh(this.rodShape, tailLook);
    tail.scale.set(0.62, 9, 0.2);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -4.6;
    group.visible = false;
    group.add(tail, head);
    this.cometLook.push(headLook, tailLook);
    return group;
  }
}

/* ─── 내부 ─────────────────────────── */

// 하늘에서 from → to 로 가는 방향(화면은 y 가 아래로 자라므로 뒤집는다)
function headingOf(from: Point, to: Point): number {
  const up = from.y - to.y,
    right = to.x - from.x;
  return Math.atan2(up, right);
}

/** 별의 기분: 아직 · 그다음에 이을 별(희미하게 미리) · 이을 별(숨 쉰다) · 이은 별 */
type StarMood = "idle" | "soon" | "next" | "lit";

interface StarLook {
  mood: StarMood;
  size: number;
  time: number;
  /** 나타난 정도(0..1) */
  born: number;
  isTip: boolean;
  /** 번짐을 거둔다(고양이가 치러 온 별) */
  isShy: boolean;
  /** 이을 별이 막 켜져 밝은 정도(1 → 0) */
  heat: number;
  isHurt: boolean;
  flinch: number;
}

const IDLE_COLOR = new THREE.Color(STAR_IDLE),
  NEXT_COLOR = new THREE.Color(STAR_NEXT),
  LIT_COLOR = new THREE.Color(STAR_LIT),
  SOUR_COLOR = new THREE.Color("#ff6b6b");

// 눈 달린 통통한 별 하나
class StarToy {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly face: THREE.Mesh;
  private readonly halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private bounce = 0;
  private glow = 0;
  /** 찡그린 정도(1 → 0) */
  private sour = 0;

  constructor(
    shape: THREE.BufferGeometry,
    faceShape: THREE.BufferGeometry,
    faceLook: THREE.Material,
    haloShape: THREE.BufferGeometry,
    haloMap: THREE.Texture,
  ) {
    const look = new THREE.MeshStandardMaterial({ color: STAR_IDLE, roughness: 0.35 });
    look.envMapIntensity = 0.4;
    this.body = new THREE.Mesh(shape, look);
    this.face = new THREE.Mesh(faceShape, faceLook);
    const haloLook = new THREE.MeshBasicMaterial({
      color: STAR_NEXT,
      map: haloMap,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.halo = new THREE.Mesh(haloShape, haloLook);
    this.halo.position.z = -0.4;
    this.root.add(this.halo, this.body, this.face);
  }

  pop() {
    this.bounce = 1;
  }

  frown() {
    this.sour = 1;
  }

  show(look: StarLook) {
    const { mood, size, time, born, isTip, isShy, heat, isHurt, flinch } = look;
    this.bounce *= 0.86;
    this.sour *= 0.97;
    const { sour } = this;
    const isLit = mood === "lit",
      isNext = mood === "next",
      isSoon = mood === "soon";
    const goal = isLit ? 1 : 0;
    this.glow += (goal - this.glow) * 0.25;
    // 숨 쉬는 별: 이을 별만 크게 부풀었다 준다
    const beat = time * 5.2,
      breath = isNext ? 0.16 * Math.sin(beat) + 0.12 : 0,
      shakePhase = time * 40,
      springPhase = this.bounce * Math.PI,
      swayPhase = time * 1.4,
      cock = isTip ? 0.1 : 0,
      base = isLit || isNext ? 1 : isSoon ? 0.86 : 0.74,
      // 막 켜진 별은 크게 부풀어 있다가 식으며 줄어든다
      bright = heat * 0.3,
      shiver = Math.sin(shakePhase) * (0.08 * flinch + 0.5 * sour),
      spring = Math.sin(springPhase) * 0.55,
      scale = size * (base + breath + bright + spring + sour * 0.35) * easeOutBack(born);
    const shown = Math.max(scale, 0.0001);
    this.root.scale.setScalar(shown);
    this.root.rotation.z = Math.sin(swayPhase) * 0.12 + shiver + cock;
    const { material } = this.body,
      tint = isNext ? NEXT_COLOR : isLit ? LIT_COLOR : IDLE_COLOR;
    const shade = sour > 0.15 ? SOUR_COLOR : tint;
    material.color.lerp(shade, 0.3);
    material.emissive.copy(material.color);
    const warm = 0.45 + 0.5 * heat,
      shine = isNext ? warm : isLit ? 0.75 : isSoon ? 0.38 : isHurt ? 0.08 : 0.2;
    material.emissiveIntensity = sour > 0.15 ? 0.3 : shine;
    // 이은 별은 눈을 가늘게 뜨고 웃는다. 잘못 건드린 별은 눈을 질끈 감고 찡그린다
    this.face.scale.y = (1 - 0.6 * this.glow) * (1 - 0.75 * sour);
    this.face.scale.x = 1 + 0.3 * sour;
    // 번짐은 옆 별에 닿지 않을 만큼만
    this.halo.visible = (isNext || isSoon) && !isShy;
    const pulse = isNext ? 1.6 + 0.25 * Math.sin(beat) + 0.5 * heat : 1.45;
    this.halo.scale.setScalar(pulse);
    this.halo.material.opacity = isNext ? 0.42 + 0.33 * heat : 0.18;
  }

  dispose() {
    this.body.material.dispose();
    this.halo.material.dispose();
  }
}

// 지나가는 비행기: 작은 몸과 깜빡이는 빨간 불(+x 로 난다)
class PlaneToy {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly light: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    // 옆에서 본 통통한 비행기(+x 로 난다): 몸·날개·꼬리, 앞에 눈
    const solid = new Solid();
    solid.ball(0.5, PLANE_BODY, { size: [2.2, 0.8, 0.7] });
    solid.ball(0.3, PLANE_WING, {
      at: [-0.05, -0.12, 0.3],
      size: [1.5, 0.35, 1.3],
      turn: [0.5, 0, 0],
    });
    solid.box([0.34, 0.6, 0.1], PLANE_WING, { at: [-0.92, 0.3, 0], turn: [0, 0, 0.5] }, 0.05);
    solid.ball(0.11, EYE, { at: [0.72, 0.1, 0.27], size: [1, 1.2, 0.5] });
    solid.ball(0.04, "#ffffff", { at: [0.75, 0.15, 0.31] });
    const gloss = toyMaterial(0.4);
    gloss.emissive = new THREE.Color("#30364a");
    this.body = solid.mesh(gloss);
    this.body.castShadow = false;
    const bulb = new THREE.SphereGeometry(0.3, 12, 8),
      glow = new THREE.MeshBasicMaterial({ color: PLANE_LIGHT });
    this.light = new THREE.Mesh(bulb, glow);
    this.light.position.set(-0.1, 0.5, 0.1);
    this.root.add(this.body, this.light);
  }

  show(heading: number, size: number, time: number) {
    // 왼쪽으로 날 때는 뒤집어 놓고, 길이 기운 만큼만 고개를 든다
    const isLeftward = Math.cos(heading) < 0,
      rise = Math.sin(heading),
      // 가파르게 나는 길이어도 고개는 조금만 든다
      climb = THREE.MathUtils.clamp(rise, -0.45, 0.45),
      facing = isLeftward ? -size : size,
      blink = time * 9;
    this.root.rotation.z = isLeftward ? -climb : climb;
    this.root.scale.set(facing, size, size);
    // 불빛이 깜빡인다 — 별은 숨을 쉬고 비행기는 깜빡인다
    const isOn = Math.sin(blink) > -0.2,
      glow = isOn ? 1.25 : 0.6,
      tint = isOn ? PLANE_LIGHT : PLANE_LIGHT_OFF;
    this.light.scale.setScalar(glow);
    this.light.material.color.set(tint);
  }

  dispose() {
    this.body.geometry.dispose();
    this.body.material.dispose();
    this.light.geometry.dispose();
    this.light.material.dispose();
  }
}

// 뭉게구름: 통통한 덩이 몇 개에 졸린 눈(가운데가 0, 반지름이 1 쯤)
function buildPuff(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  solid.ball(0.62, CLOUD, { at: [0, 0.1, 0] });
  solid.ball(0.5, CLOUD, { at: [-0.62, -0.08, 0] });
  solid.ball(0.46, CLOUD, { at: [0.64, -0.1, 0] });
  solid.ball(0.4, CLOUD_SHADE, { at: [0.1, -0.3, -0.2], size: [2.2, 0.7, 1] });
  solid.ball(0.07, EYE, { at: [-0.2, 0.12, 0.6], size: [1, 1.3, 0.5] });
  solid.ball(0.07, EYE, { at: [0.2, 0.12, 0.6], size: [1, 1.3, 0.5] });
  solid.ball(0.1, BLUSH, { at: [-0.4, -0.04, 0.55], size: [1, 0.6, 0.4] });
  solid.ball(0.1, BLUSH, { at: [0.4, -0.04, 0.55], size: [1, 0.6, 0.4] });
  return finish(solid);
}

// 풍선: 통통한 공에 매듭과 실
function buildBalloon(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  solid.ball(0.9, BLUSH, { at: [0, 0.2, 0], size: [1, 1.15, 1] });
  solid.ball(0.14, BLUSH, { at: [0, -0.88, 0] });
  solid.tube(0.025, 0.025, 1.1, "#ffffff", { at: [0, -1.5, 0] });
  solid.ball(0.16, "#ffffff", { at: [-0.3, 0.6, 0.62], size: [1, 1.6, 0.4] });
  return finish(solid);
}

// 하늘의 것은 스스로 조금 빛나고 그림자를 드리우지 않는다
function finish(solid: Solid): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const gloss = toyMaterial(0.45);
  gloss.emissive = new THREE.Color("#3a3f5c");
  const mesh = solid.mesh(gloss);
  mesh.castShadow = false;
  mesh.visible = false;
  return mesh;
}

/** 다 그린 별자리 한 덩이를 만드는 데 같이 쓰는 것 */
interface BadgeKit {
  rod: THREE.BufferGeometry;
  line: THREE.Material;
  dot: THREE.BufferGeometry;
  dotLook: THREE.Material;
}

// 다 그린 별자리: 선과 별, 가운데의 장난감. 잠깐 제자리에 떠 있다가 윗줄의 제 칸으로 올라간다
class Badge {
  readonly root = new THREE.Group();
  /** 떠오른 자리(화면 px) */
  readonly center: Point;
  private readonly toy: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** 별자리가 차지하던 크기(px) */
  private readonly span: number;
  private age = 0;
  private readonly at: Point;
  private scale = 1;

  constructor(
    sky: Sky,
    points: Point[],
    unit: number,
    readonly slot: number,
    kit: BadgeKit,
  ) {
    const xs = points.map((point) => point.x),
      ys = points.map((point) => point.y),
      left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys);
    this.center = { x: (left + right) / 2, y: (top + bottom) / 2 };
    this.at = { ...this.center };
    const wide = right - left,
      tall = bottom - top;
    this.span = Math.max(wide, tall);
    const local = points.map((point) => ({
      x: point.x - this.center.x,
      y: this.center.y - point.y,
    }));
    for (let i = 1; i < sky.path.length; i += 1) {
      const a = local[sky.path[i - 1]],
        b = local[sky.path[i]],
        rod = new THREE.Mesh(kit.rod, kit.line),
        length = gap(a, b),
        midX = (a.x + b.x) / 2,
        midY = (a.y + b.y) / 2,
        dy = b.y - a.y,
        dx = b.x - a.x,
        thick = unit * LINE_THICK;
      rod.position.set(midX, midY, DEPTH.line);
      rod.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      rod.scale.set(thick, length, thick);
      this.root.add(rod);
    }
    const dotSize = unit * STAR_SIZE * 0.62;
    for (const point of local) {
      const dot = new THREE.Mesh(kit.dot, kit.dotLook);
      dot.position.set(point.x, point.y, 0);
      dot.scale.setScalar(dotSize);
      this.root.add(dot);
    }
    this.toy = buildToy(sky.shape.id);
    this.toy.position.z = DEPTH.toy + this.span * 0.2;
    this.root.add(this.toy);
  }

  update(dt: number, width: number, height: number, fit: Fit, row: Row, isEnding: boolean) {
    this.age += dt;
    // 장난감이 차오르는 순간: 크게 부풀었다가 제 크기로 앉는다
    const grown = this.age / TOY_POP,
      popped = Math.min(1, grown),
      phase = this.age * 2.2 + this.slot,
      settle = 1 - this.age / TOY_SWELL_SECONDS,
      swell = 1 + TOY_SWELL * Math.max(0, settle),
      size = this.span * 0.56 * easeOutBack(popped) * swell,
      wobble = Math.sin(phase) * 0.12,
      yaw = wobble * 2.2,
      roll = wobble * 0.5;
    this.toy.scale.setScalar(size);
    this.toy.rotation.set(0.1, yaw, roll);
    const isHome = this.age > BADGE_HOLD || isEnding;
    const home = isEnding ? endSlot(this.slot, width, height) : rowSlot(this.slot, width, fit, row);
    const goal = isHome ? home : { ...this.center, size: this.span },
      rate = REDUCED_MOTION ? 1 : ease(BADGE_RATE, dt);
    this.at.x += (goal.x - this.at.x) * rate;
    this.at.y += (goal.y - this.at.y) * rate;
    this.scale += (goal.size / this.span - this.scale) * rate;
    const right = this.at.x - width / 2,
      up = height / 2 - this.at.y;
    this.root.position.set(right, up, DEPTH.toy);
    this.root.scale.setScalar(this.scale);
  }

  dispose() {
    this.root.removeFromParent();
    this.toy.geometry.dispose();
    this.toy.material.dispose();
  }
}

// 가루: 별을 이을 때 튀는 작은 빛
class Sparks {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly spots = new Float32Array(SPARK_TRIPLES);
  private readonly tints = new Float32Array(SPARK_TRIPLES);
  private readonly speeds = new Float32Array(SPARK_PAIRS);
  private readonly lives = new Float32Array(SPARKS);
  private next = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry(),
      position = new THREE.BufferAttribute(this.spots, 3),
      color = new THREE.BufferAttribute(this.tints, 3);
    geometry.setAttribute("position", position);
    geometry.setAttribute("color", color);
    const look = new THREE.PointsMaterial({
      size: 7,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, look);
    this.points.frustumCulled = false;
    this.clear();
  }

  burst(at: Point, count: number, width: number, height: number) {
    if (REDUCED_MOTION) return;
    const tint = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const slot = this.next;
      this.next = (this.next + 1) % SPARKS;
      const angle = Math.random() * Math.PI * 2,
        speed = 60 + Math.random() * 190;
      const right = at.x - width / 2,
        up = height / 2 - at.y,
        triple = slot * 3,
        pair = slot * 2,
        color = SPARK[i % SPARK.length];
      this.spots.set([right, up, DEPTH.spark], triple);
      const vx = Math.cos(angle) * speed,
        vy = Math.sin(angle) * speed;
      this.speeds.set([vx, vy], pair);
      this.lives[slot] = SPARK_SECONDS * (0.6 + Math.random() * 0.4);
      tint.set(color);
      this.tints.set([tint.r, tint.g, tint.b], triple);
    }
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  update(dt: number) {
    for (let i = 0; i < SPARKS; i += 1) {
      if (this.lives[i] <= 0) continue;
      this.lives[i] -= dt;
      this.spots[i * 3] += this.speeds[i * 2] * dt;
      this.spots[i * 3 + 1] += this.speeds[i * 2 + 1] * dt;
      this.speeds[i * 2 + 1] -= 260 * dt;
      // 다 산 가루는 화면 밖으로 치운다
      if (this.lives[i] <= 0) this.spots[i * 3 + 2] = 1e6;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  clear() {
    this.lives.fill(0);
    for (let i = 0; i < SPARKS; i += 1) this.spots[i * 3 + 2] = 1e6;
    this.points.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

/** 누운 화면의 윗줄이 놓이는 자리(px) */
type Row = typeof WIDE_ROW;

// 윗줄의 칸(HUD 아래 한 줄): 다 그린 별자리가 작게 모인다
function rowSlot(
  slot: number,
  width: number,
  fit: Fit,
  row: Row,
): { x: number; y: number; size: number } {
  // 누운 화면: 닫기 단추와 가운데 알림 사이의 좁은 틈에 한 줄로
  if (fit.arena.w > fit.arena.h) {
    const strip = width / 2 - row.left - row.right,
      step = strip / SLOTS;
    return { x: row.left + step * (slot + 0.5), y: row.y, size: step * 0.8 };
  }
  // 오른쪽 위 구석은 달의 자리다 — 그 앞에서 줄을 끝낸다
  const inner = (width - 36) * ROW_SPAN,
    room = Math.min(inner, 400),
    pitch = room / SLOTS,
    start = 18,
    above = fit.top - 30,
    y = Math.max(88, above);
  return { x: start + pitch * (slot + 0.5), y, size: pitch * 0.72 };
}

// 끝 장면의 칸: 하늘 가운데에 넷씩 두 줄로 크게
function endSlot(
  slot: number,
  width: number,
  height: number,
): { x: number; y: number; size: number } {
  // 눕힌 화면은 한 줄로(아래에 누운 사람이 있다)
  if (width > height) {
    const strip = width * 0.84,
      step = strip / SLOTS,
      left = (width - strip) / 2;
    return { x: left + step * (slot + 0.5), y: height * 0.3 + 10 * (slot % 2), size: step * 0.7 };
  }
  const column = slot % 4,
    row = slot < 4 ? 0 : 1,
    room = width * 0.9,
    pitch = room / 4,
    start = (width - room) / 2;
  return {
    x: start + pitch * (column + 0.5),
    y: height * 0.25 + row * pitch * 1.05 + pitch * 0.2 * (column % 2),
    size: pitch * 0.66,
  };
}

// 통통한 별: 끝이 둥근 다섯 꼭지를 두껍게 부풀린다(반지름 1)
function buildStarShape(): THREE.BufferGeometry {
  const outline = new THREE.Shape(),
    points: Point[] = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5,
      radius = i % 2 === 0 ? 1 : 0.56;
    const x = Math.cos(angle) * radius,
      y = Math.sin(angle) * radius;
    points.push({ x, y });
  }
  // 꼭짓점을 지나지 않고 변의 가운데에서 가운데로 굽혀 잇는다 — 끝이 뾰족하지 않다
  const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const first = middle(points[9], points[0]);
  outline.moveTo(first.x, first.y);
  for (let i = 0; i < 10; i += 1) {
    const corner = points[i],
      after = points[(i + 1) % 10],
      next = middle(corner, after);
    outline.quadraticCurveTo(corner.x, corner.y, next.x, next.y);
  }
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.2,
    bevelSegments: 4,
    curveSegments: 5,
  });
  geometry.translate(0, 0, -0.1);
  return geometry;
}

// 별의 얼굴: 까만 눈 둘과 볼(별의 앞면에 붙는다)
function buildStarFace(): THREE.BufferGeometry {
  const solid = new Solid();
  for (const side of [-1, 1]) {
    const eyeX = side * 0.27,
      glintX = eyeX + 0.04,
      cheekX = side * 0.5;
    solid.ball(0.13, EYE, { at: [eyeX, 0.02, 0.33], size: [1, 1.25, 0.5] });
    solid.ball(0.045, "#ffffff", { at: [glintX, 0.08, 0.39] });
    solid.ball(0.1, BLUSH, { at: [cheekX, -0.16, 0.3], size: [1, 0.6, 0.3] });
  }
  const plain = new THREE.MeshBasicMaterial(),
    mesh = solid.mesh(plain),
    { geometry } = mesh;
  mesh.material.dispose();
  return geometry;
}

// 별의 둘레에 번지는 빛: 가운데가 밝고 가장자리로 사라진다
function paintHalo(pen: CanvasRenderingContext2D) {
  const fade = pen.createRadialGradient(32, 32, 6, 32, 32, 32);
  fade.addColorStop(0, "rgba(255,255,255,1)");
  fade.addColorStop(0.5, "rgba(255,255,255,0.45)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
}

function easeOutBack(t: number): number {
  const overshoot = 1.9,
    back = t - 1;
  return 1 + (overshoot + 1) * back * back * back + overshoot * back * back;
}
