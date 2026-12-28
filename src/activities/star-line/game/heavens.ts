import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import {
  BLUSH,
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
import { COMET_MS, cometAt, isBright, isStunned, litStars, targetStar, tipStar } from "./round";
import type { Sky } from "./sky";
import { cloudAt, planeAt, starAt } from "./sky";
import { disposeModel, fitModel, glowModel } from "./models";
import { Solid, drawTexture, toyMaterial } from "./solid";
import { buildToy } from "./toys";
import type { Fit, Point } from "./view";
import { gap, toScreen } from "./view";

// 하늘에 뜬 것들: 눈 달린 통통한 별, 이은 선, 손끝에서 늘어나는 선, 비행기, 구름, 별똥별, 다 그린 별자리의 장난감.
// 모두 카메라에 매단 겹(stage.sky)에 화면의 px 자리로 놓는다. 판정(round)이 말한 자리와 상태를 그대로 그릴 뿐 스스로 정하지 않는다

/** 한 프레임에 그릴 것 */
export interface HeavensFrame {
  round: Round;
  now: number;
  dt: number;
  fit: Fit;
  /** 긋는 손가락(화면 px). 누르고 있지 않으면 null */
  finger: Point | null;
  /** 끝 장면: 다 그린 별자리들이 하늘 가운데로 내려와 커진다 */
  isEnding: boolean;
}

/** 크기(별자리 단위 1 에 대한 비율): 별의 반지름 · 선의 굵기 · 늘어나는 선 · 비행기 · 별똥별 */
const STAR_SIZE = 0.082,
  LINE_THICK = 0.017,
  RUBBER_THICK = 0.009,
  PLANE_SIZE = 0.075,
  COMET_SIZE = 0.05;
/** 구름고래: 가리는 폭(구름 반지름의 배)과 옆을 보게 돌린 각 */
const CLOUD_SPAN = 2,
  WHALE_TURN = Math.PI / 2;
/** 한 번에 뜨는 별·선·비행기·구름의 최대 수 */
const STARS = 9,
  LINES = 12,
  PLANES = 3,
  CLOUDS = 2;
/** 누운 화면의 윗줄: 왼쪽 단추를 비킨 자리 · 가운데 알림을 비킬 폭 · 높이(px) */
const WIDE_ROW = { left: 68, right: 96, y: 36 };
/** 가루의 수와 사는 시간(초) */
const SPARKS = 72,
  SPARK_TRIPLES = SPARKS * 3,
  SPARK_PAIRS = SPARKS * 2,
  SPARK_SECONDS = 0.6;
/** 다 그린 별자리: 장난감이 떠오르는 시간 · 제자리에 머무는 시간 · 윗줄로 날아가는 빠르기 */
const TOY_POP = 0.32,
  BADGE_HOLD = 0.95,
  BADGE_RATE = 5;
/** 윗줄에 놓이는 수(여덟을 넘으면 처음 자리부터 갈아 끼운다) */
const SLOTS = 8;
/** 겹 안에서 앞뒤로 놓는 순서(px, 카메라 쪽이 +) */
const DEPTH = { line: -6, star: 0, toy: 12, plane: 20, cloud: 30, comet: 36, spark: 40 };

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
  private readonly stars: StarToy[] = [];
  private readonly lines: THREE.Mesh[] = [];
  /** 선마다 자라난 정도(0..1) */
  private readonly grown: number[] = [];
  private readonly rubber: THREE.Mesh;
  private readonly planes: PlaneToy[] = [];
  private readonly clouds: THREE.Group[] = [];
  private readonly comet: THREE.Group;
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
    this.root.add(this.rubber);
    for (let i = 0; i < PLANES; i += 1) {
      const plane = new PlaneToy();
      this.planes.push(plane);
      this.root.add(plane.root);
    }
    this.comet = this.buildComet();
    this.sparks = new Sparks();
    this.root.add(this.comet, this.sparks.points);
  }

  /** 받은 구름고래 모델로 구름을 만든다(같은 모델을 나눠 쓴다) */
  useCloud(scene: THREE.Object3D) {
    const first = fitModel(scene, 1, "center");
    glowModel(first, 0.35);
    for (let i = 0; i < CLOUDS; i += 1) {
      const cloud = i === 0 ? first : first.clone();
      cloud.visible = false;
      this.clouds.push(cloud);
      this.root.add(cloud);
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

  /** 별똥별을 잡았다: 가루가 크게 난다 */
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
    this.sparks.burst(middle, 30, this.width, this.height);
  }

  /** 다 그린 별자리를 모두 치운다(한 번 더) */
  clear() {
    for (const badge of this.badges) badge.dispose();
    this.badges = [];
    this.sparks.clear();
  }

  /** 화면 크기 */
  resize(width: number, height: number) {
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
    for (const badge of this.badges) badge.update(dt, this.width, this.height, fit, isEnding);
    this.sparks.update(dt);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.clear();
    for (const star of this.stars) star.dispose();
    for (const plane of this.planes) plane.dispose();
    for (const cloud of this.clouds) disposeModel(cloud);
    this.sparks.dispose();
    const shapes = [this.starShape, this.faceShape, this.rodShape, this.haloShape];
    for (const shape of shapes) shape.dispose();
    this.haloMap.dispose();
    const looks = [this.faceLook, this.lineLook, this.rubberLook, this.dotLook];
    for (const look of [...looks, ...this.cometLook]) look.dispose();
  }

  /* ---- 안쪽 ---- */

  private width = 1;
  private height = 1;

  private place(at: Point, depth: number, out: THREE.Vector3): THREE.Vector3 {
    const right = at.x - this.width / 2,
      up = this.height / 2 - at.y;
    return out.set(right, up, depth);
  }

  private showStars({ round, now, fit }: HeavensFrame, isLive: boolean) {
    const { sky } = round,
      lit = litStars(round),
      target = targetStar(round),
      tip = tipStar(round),
      isHurt = isStunned(round, now),
      size = fit.unit * STAR_SIZE;
    this.stars.forEach((star, i) => {
      const isShown = isLive && i < sky.stars.length;
      star.root.visible = isShown;
      if (!isShown) return;
      const spot = starAt(sky, i, now),
        at = toScreen(fit, spot);
      this.place(at, DEPTH.star, star.root.position);
      const born = (this.sinceSky - i * 0.05) / 0.28,
        mood: StarMood = lit[i] ? "lit" : i === target ? "next" : "idle";
      star.show({
        mood,
        size,
        time: this.time + i * 0.7,
        born: REDUCED_MOTION ? 1 : THREE.MathUtils.clamp(born, 0, 1),
        isTip: i === tip,
        isBright: isBright(round),
        isHurt,
        flinch: this.flinch,
      });
    });
  }

  private showLines({ round, now, fit, finger, dt }: HeavensFrame, isLive: boolean) {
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
      isPulling = isLive && round.isHeld && finger !== null && tip !== null;
    this.rubber.visible = isPulling;
    if (!isPulling || !finger || tip === null) return;
    const spot = starAt(sky, tip, now),
      from = toScreen(fit, spot),
      pull = fit.unit * RUBBER_THICK;
    this.stretch(this.rubber, from, finger, pull, DEPTH.line);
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

  // 비행기·구름·별똥별
  private showTraffic(round: Round, now: number, fit: Fit, isLive: boolean) {
    const { sky } = round;
    this.planes.forEach((plane, i) => {
      const flight = sky.planes[i],
        isShown = isLive && flight !== undefined;
      plane.root.visible = isShown;
      if (!isShown) return;
      const spot = planeAt(flight, now),
        at = toScreen(fit, spot);
      this.place(at, DEPTH.plane, plane.root.position);
      const heading = headingOf(flight.from, flight.to),
        size = fit.unit * PLANE_SIZE;
      plane.show(heading, size, this.time);
    });
    this.clouds.forEach((cloud, i) => {
      const drift = sky.clouds[i],
        isShown = isLive && drift !== undefined;
      cloud.visible = isShown;
      if (!isShown) return;
      const spot = cloudAt(drift, sky.arena, now),
        at = toScreen(fit, spot),
        phase = this.time * 1.3 + i,
        facing = WHALE_TURN * drift.dir,
        size = drift.rx * fit.unit * CLOUD_SPAN,
        bob = Math.sin(phase) * 0.08;
      this.place(at, DEPTH.cloud, cloud.position);
      // 고래는 가는 쪽을 보고 헤엄친다
      cloud.rotation.set(0.15, facing, bob);
      cloud.scale.setScalar(size);
    });
    const flying = isLive ? cometAt(round, now) : null,
      comet = round.comet;
    this.comet.visible = flying !== null;
    if (!flying || !comet) return;
    const at = toScreen(fit, flying),
      heading = headingOf(comet.from, comet.to),
      age = (now - comet.bornAt) / COMET_MS,
      fadeIn = age * 6,
      fadeOut = (1 - age) * 6,
      fade = Math.min(1, fadeIn, fadeOut),
      size = fit.unit * COMET_SIZE * (0.6 + 0.4 * fade);
    this.place(at, DEPTH.comet, this.comet.position);
    this.comet.rotation.z = heading;
    this.comet.scale.setScalar(size);
  }

  // 별똥별: 밝은 머리와 뒤로 가늘어지는 꼬리(+x 로 난다)
  private buildComet(): THREE.Group {
    const group = new THREE.Group();
    const headLook = new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      tailLook = new THREE.MeshBasicMaterial({ color: COMET, transparent: true, opacity: 0.6 });
    const head = new THREE.Mesh(this.starShape, headLook),
      tail = new THREE.Mesh(this.rodShape, tailLook);
    tail.scale.set(0.42, 5, 0.2);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -3;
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

type StarMood = "idle" | "next" | "lit";

interface StarLook {
  mood: StarMood;
  size: number;
  time: number;
  /** 나타난 정도(0..1) */
  born: number;
  isTip: boolean;
  isBright: boolean;
  isHurt: boolean;
  flinch: number;
}

const IDLE_COLOR = new THREE.Color(STAR_IDLE),
  NEXT_COLOR = new THREE.Color(STAR_NEXT),
  LIT_COLOR = new THREE.Color(STAR_LIT);

// 눈 달린 통통한 별 하나
class StarToy {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly face: THREE.Mesh;
  private readonly halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private bounce = 0;
  private glow = 0;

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

  show(look: StarLook) {
    const { mood, size, time, born, isTip, isBright, isHurt, flinch } = look;
    this.bounce *= 0.86;
    const isLit = mood === "lit",
      isNext = mood === "next";
    const goal = isLit ? 1 : 0;
    this.glow += (goal - this.glow) * 0.25;
    // 숨 쉬는 별: 이을 별만 크게 부풀었다 준다
    const beat = time * 5.2,
      breath = isNext ? 0.16 * Math.sin(beat) + 0.12 : 0,
      shakePhase = time * 40,
      springPhase = this.bounce * Math.PI,
      swayPhase = time * 1.4,
      cock = isTip ? 0.1 : 0,
      base = isLit ? 1 : isNext ? 1 : 0.74,
      bright = isLit && isBright ? 0.16 : 0,
      shiver = Math.sin(shakePhase) * 0.08 * flinch,
      spring = Math.sin(springPhase) * 0.55,
      scale = size * (base + breath + bright + spring) * easeOutBack(born);
    const shown = Math.max(scale, 0.0001);
    this.root.scale.setScalar(shown);
    this.root.rotation.z = Math.sin(swayPhase) * 0.12 + shiver + cock;
    const { material } = this.body,
      tint = isLit ? LIT_COLOR : isNext ? NEXT_COLOR : IDLE_COLOR;
    material.color.lerp(tint, 0.3);
    material.emissive.copy(material.color);
    material.emissiveIntensity = isLit ? 0.75 : isNext ? 0.6 : isHurt ? 0.08 : 0.2;
    // 이은 별은 눈을 가늘게 뜨고 웃는다
    this.face.scale.y = 1 - 0.6 * this.glow;
    this.halo.visible = isNext || (isLit && isBright);
    const pulse = isNext ? 2.3 + 0.5 * Math.sin(beat) : 2;
    this.halo.scale.setScalar(pulse);
    this.halo.material.opacity = isNext ? 0.75 : 0.45;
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

  update(dt: number, width: number, height: number, fit: Fit, isEnding: boolean) {
    this.age += dt;
    const grown = this.age / TOY_POP,
      popped = Math.min(1, grown),
      phase = this.age * 2.2 + this.slot,
      size = this.span * 0.52 * easeOutBack(popped),
      wobble = Math.sin(phase) * 0.12,
      yaw = wobble * 2.2,
      roll = wobble * 0.5;
    this.toy.scale.setScalar(size);
    this.toy.rotation.set(0.1, yaw, roll);
    const isHome = this.age > BADGE_HOLD || isEnding;
    const home = isEnding ? endSlot(this.slot, width, height) : rowSlot(this.slot, width, fit);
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

// 윗줄의 칸(HUD 아래 한 줄): 다 그린 별자리가 작게 모인다
function rowSlot(slot: number, width: number, fit: Fit): { x: number; y: number; size: number } {
  // 누운 화면: 닫기 단추와 가운데 알림 사이의 좁은 틈에 한 줄로
  if (fit.arena.w > fit.arena.h) {
    const strip = width / 2 - WIDE_ROW.left - WIDE_ROW.right,
      step = strip / SLOTS;
    return { x: WIDE_ROW.left + step * (slot + 0.5), y: WIDE_ROW.y, size: step * 0.8 };
  }
  const inner = width - 36,
    room = Math.min(inner, 400),
    pitch = room / SLOTS,
    start = (width - room) / 2,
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
  const column = slot % 4,
    row = slot < 4 ? 0 : 1,
    shorter = Math.min(width, height),
    room = shorter * 0.9,
    pitch = room / 4,
    start = (width - room) / 2;
  return {
    x: start + pitch * (column + 0.5),
    y: height * 0.17 + row * pitch * 1.05 + pitch * 0.2 * (column % 2),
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
