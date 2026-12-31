import * as THREE from "three";

import { buzz } from "@/lib/game-kit/haptic";
import { say } from "@/lib/game-words";

import type { Frame, Thing } from "../core/frame";
import type { WaterBalloonSpot } from "../maps/map";
import type { Services } from "../services";
import { S } from "../settings";
import { from, rad, UP } from "../world/sphere";
import { BALLOON_TINT, createBalloonGeometry, createBalloonMaterial } from "./balloonLook";
import { BalloonFinale } from "./finale";
import type { BalloonPin } from "./hud";
import { WaterBalloonHud } from "./hud";
import { BalloonRound } from "./round";
import {
  climbHint,
  edgeHint,
  isAboveInColumn,
  isOverHorizon,
  nearestRemaining,
  pinFade,
  screenPin,
  touchedBalloons,
} from "./rules";
import { Splash } from "./splash";

// 물풍선 놀이: 지도에 놓인 물풍선(GameMap.waterBalloons)을 다 먹으면 성공. 숨기지 않는다 — 놀이기구를 타다 보면 지나는 자리에
// 떠 있고, 멀리서는 그 위에 얹은 물방울 핀으로 찾는다. 닿으면 터지고, 다 먹으면 걸린 시간과 함께 성공 판이 뜬다.
// 떠다니는 맛이 먼저라 몸은 건드리지 않는다(튕기지도 멈추지도 않는다). 지도에 물풍선이 없으면 이 놀이는 만들어지지 않는다.
// 다 먹은 뒤의 끝 장면(라임 물결·축하·성공 판이 뜨는 때)은 finale.ts 가 맡는다

/** 물풍선 하나 */
export interface WaterBalloon {
  /** 행성 위 자리(단위 벡터) */
  readonly v: THREE.Vector3;
  /** 그 자리 땅 위 높이(m, 지도 값) */
  readonly alt: number;
  /** 그 자리 땅 높이(m) */
  readonly ground: number;
  /** 지금 가운데(둥실거림까지) — 닿았는지를 이 점으로 잰다 */
  readonly centre: THREE.Vector3;
  /** 흔들림 위상 */
  readonly phase: number;
  /** 나타난 뒤 흐른 시간(초). 0 이하면 아직 나오지 않았다 */
  age: number;
  /** 터지는 중 남은 시간(초) */
  pop: number;
}

/** 물풍선 몸의 반지름(m) */
const BALLOON_RADIUS = 2.2;
/**
 * 몸이 물풍선 가운데에서 이 거리(m) 안을 지나면 먹는다 — 빠르게, 어느 쪽에서든, 하늘 높이에서도 오므로 넉넉하게.
 * 땅 위 거리가 아니라 세 방향 거리다
 */
const EAT_REACH = 3.8;
/**
 * 놀이기구 위에 뜬 물풍선(땅 위 RIDE_FROM m 보다 높은 것)은 이 거리(m) 안이면 먹는다 — 방석에 튕기고 기류에 떠오르는 몸은
 * 끌기를 쥔 채라 방향마다 몇 m 씩 흘러간다. 자리는 5m 로도 닿게 잡았고(maps/isle.ts), 이 값은 흔들리는 손을 위한 여유다
 */
const RIDE_REACH = 6,
  RIDE_FROM = 6;
/** 다시 놓일 물풍선은 내가 이만큼(m) 벗어난 뒤에 나온다 — '한 번 더'를 누른 자리에서 나오자마자 먹히지 않게 */
const REAPPEAR_CLEAR = EAT_REACH + 3;

/** 둥실거림: 오르내리는 폭(m)·빠르기, 출렁임(옆으로 불면 위아래로 준다): 폭·빠르기, 기우뚱: 각·빠르기 */
const BOB = 0.4,
  BOB_RATE = 1.2,
  WOBBLE = 0.05,
  WOBBLE_RATE = 2.6,
  TILT = 0.07,
  TILT_RATE = 0.9;
/** 낮은 물풍선은 제자리에 있지 않고 둥글게 떠돈다: 반지름(m)·빠르기(라디안/초) · 이 높이(m)와 RIDE_FROM 사이의 것만 — 출발 자리 앞의 첫 물풍선은 제자리다 */
const ROAM = 4.5,
  ROAM_RATE = 0.8,
  ROAM_FROM = 3;
/** 터질 때: 이 시간(초) 동안 이만큼 더 부풀었다 사라진다 · 튀는 물방울 수와 빠르기(m/s) */
const POP_SECONDS = 0.2,
  POP_SWELL = 0.5,
  POP_DROPS = 32,
  POP_SPEED = 11;
/** 터지는 순간 손에 주는 떨림(ms) */
const POP_BUZZ_MS = 15;
/** 목표를 채울 때 함께 터지는 남은 물풍선 하나의 물방울 수 — 멀리 있어 조금만(물방울 묶음이 방금 먹은 것의 물방울을 덮어쓰지 않게) */
const REST_DROPS = 8;
/** 남은 물풍선 가운데 이 거리(m) 안의 것만 물방울을 튀긴다(터져 사라지는 것은 모두 같다) */
const REST_SPLASH_NEAR = 250;
/** 다시 놓일 때: 차례마다 이만큼(초) 늦게, 이 시간(초) 동안 통 하고 자란다 */
const RETURN_STAGGER = 0.07,
  GROW_SECONDS = 0.45;
/** 핀: 물풍선 가운데에서 이만큼(m) 위를 가리킨다 · 내가 이 거리(m) 안이면 안 보이고 → 이 거리부터 다 보인다 */
const PIN_ABOVE = BALLOON_RADIUS * 1.5,
  PIN_NEAR: readonly [number, number] = [30, 70];
/** 물풍선이 머리 위에 있을 때 오르는 법, 들어와서 알리는 횟수, 그 사이(초) */
const CLIMB_HOW = say({
    ko: "놀이기구를 타고 올라가요",
    en: "Take a ride up to reach it",
    ja: "乗り物に乗って上へ",
  }),
  CLIMB_TELLS = 2,
  CLIMB_REST = 14;
/** 놀이를 알리는 첫 안내(세상이 보이자마자 — 첫 글이 목표다): 떠 있는 시간(초) · 그 가운데 다른 안내가 덮지 못하는 시간(초) */
const GREET_SECONDS = 6,
  GREET_FIRST = 3.5;

/** 출발 자리에서 이 거리(m) 안에 물풍선이 있으면 그쪽을 보고 선다 */
const START_SIGHT = 40;

const size = new THREE.Vector3(),
  stand = new THREE.Quaternion(),
  tilt = new THREE.Quaternion(),
  matrix = new THREE.Matrix4(),
  view = new THREE.Vector3(),
  east = new THREE.Vector3(),
  north = new THREE.Vector3(),
  spotUp = new THREE.Vector3();
const TILT_AXIS = new THREE.Vector3(1, 0, 0);
const TINT = new THREE.Color(BALLOON_TINT),
  TINT_CSS = `#${TINT.getHexString()}`;

/**
 * 지도에 물풍선이 있으면 놀이를 만든다. 없으면 null — 장면에도 화면에도 아무것도 얹지 않는다.
 * wordmark: 물풍선에 두를 suaci 워드마크(글자 모양만 남긴 그림 — brand/logo.ts)
 */
export function createWaterBalloons(
  s: Services,
  parent: HTMLElement,
  wordmark: THREE.Texture,
): WaterBalloons | null {
  const spots = s.map.waterBalloons;
  if (!spots || spots.length === 0) return null;
  return new WaterBalloons(s, spots, parent, wordmark);
}

/**
 * 출발 자리(home)에서 바라볼 첫 물풍선의 자리: 땅 위 거리로 가장 가까운 것. START_SIGHT 안에 없으면 null(마을 중심을 본다)
 */
export function firstBalloonFrom(
  home: THREE.Vector3,
  spots: readonly WaterBalloonSpot[],
): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null,
    bestAway = START_SIGHT;
  for (const spot of spots) {
    const v = from(spot.dist, spot.bear),
      away = home.angleTo(v) * S.R;
    if (away >= bestAway) continue;
    best = v;
    bestAway = away;
  }
  return best;
}

/**
 * 이번 판에 뜨지 않을 물풍선: 출발 자리 앞의 것(ROAM_FROM 아래)이 저마다 마을 하나를 이루고, 나머지는 가장 가까운 마을에 든다.
 * 마을마다 perTown 개(앞의 것까지)만 남긴다
 */
export function drawAbsent(
  list: readonly Pick<WaterBalloon, "v" | "alt">[],
  perTown: number,
  random: () => number,
): boolean[] {
  const gates = list.filter((b) => b.alt < ROAM_FROM),
    absent = list.map(() => false);
  for (const gate of gates) {
    const mine = list.flatMap((b, i) => {
      if (b.alt < ROAM_FROM) return [];
      const away = b.v.angleTo(gate.v),
        isNearest = gates.every((other) => b.v.angleTo(other.v) >= away);
      return isNearest ? [{ i, roll: random() }] : [];
    });
    mine.sort((a, b) => a.roll - b.roll);
    // 앞의 것이 이미 한 자리를 쓴다
    const kept = perTown - 1,
      spare = mine.slice(kept);
    for (const { i } of spare) absent[i] = true;
  }
  return absent;
}

/** 물풍선 놀이 */
export class WaterBalloons implements Thing {
  readonly list: WaterBalloon[];
  /** 이번 판(먹은 수·걸린 시간·단계) */
  readonly round: BalloonRound;
  private readonly hud: WaterBalloonHud;
  private readonly bodies: THREE.InstancedMesh<THREE.LatheGeometry, THREE.MeshStandardMaterial>;
  private readonly pins: BalloonPin[] = [];
  private readonly splash: Splash;
  private readonly finale: BalloonFinale;
  private readonly centres: THREE.Vector3[];
  /** 물풍선마다 닿는 거리(m) */
  private readonly reaches: number[];
  /** 물풍선마다 그것이 뜬 기류 기둥의 반경(m). 기둥 속이 아니면 0 */
  private readonly columns: number[];
  /** 지금 먹을 수 없는 것(먹었거나 아직 나오지 않았다) */
  private readonly away: boolean[];
  /** 이번 판에는 뜨지 않는 것 */
  private absent: readonly boolean[];
  /** 지난 프레임의 몸 자리와 그때까지 순간 이동한 횟수(순간 이동한 길은 지나온 길로 치지 않는다) */
  private readonly before = new THREE.Vector3();
  private jumps = -1;
  private hasGreeted = false;
  /** 오르는 법을 알린 횟수 · 다시 알리기까지 남은 초 */
  private climbTold = 0;
  private climbRest = 0;

  /** spots: 지도의 물풍선 자리(하나 이상), parent: 화면을 얹을 곳(캔버스의 부모), wordmark: 물풍선에 두를 워드마크 그림 */
  constructor(
    private readonly s: Services,
    spots: readonly WaterBalloonSpot[],
    parent: HTMLElement,
    wordmark: THREE.Texture,
  ) {
    // 놀이 난수는 제 갈래에서만 뽑는다(다른 것들의 흐름을 건드리지 않는다)
    const rng = s.rng.fork("waterBalloons");
    this.list = spots.map((spot) => {
      const v = from(spot.dist, spot.bear),
        ground = s.terrain.groundAt(v);
      const radius = S.R + ground + spot.alt;
      return {
        v,
        alt: spot.alt,
        ground,
        centre: v.clone().multiplyScalar(radius),
        phase: rng.next() * 6.283,
        age: GROW_SECONDS,
        pop: 0,
      };
    });
    // 먹으면 성공인 수: 지도가 정한다. 없거나 맞지 않는 값(0 이하·뜬 수보다 큼·정수 아님)이면 전부
    const total = this.list.length,
      asked = s.map.waterBalloonGoal ?? total,
      isUsable = Number.isInteger(asked) && asked >= 1 && asked <= total,
      goal = isUsable ? asked : total;
    this.round = new BalloonRound(total, goal);
    this.centres = this.list.map((b) => b.centre);
    this.reaches = this.list.map((b) => (b.alt > RIDE_FROM ? RIDE_REACH : EAT_REACH));
    this.columns = spots.map((spot) => spot.column ?? 0);
    this.away = this.list.map(() => false);
    this.absent = this.draw();
    const bodyGeo = createBalloonGeometry(),
      bodyMat = createBalloonMaterial(wordmark);
    this.bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, total);
    // 온 행성에 흩어져 있어 한 덩어리의 시야 검사가 맞지 않는다(스물 남짓이라 그냥 그린다)
    this.bodies.frustumCulled = false;
    this.list.forEach((_, i) => this.bodies.setColorAt(i, TINT));
    s.scene.add(this.bodies);
    this.splash = new Splash(s.scene, rng);
    this.hud = new WaterBalloonHud(parent);
    this.hud.setCount(0, goal);
    const round = this.round;
    // 터지는 것을 다 보여 준 뒤에 판이 끝났다고 알린다 — 그다음 화면(랜덤박스)은 놀이를 연 쪽이 얹는다
    this.finale = new BalloonFinale(s, this.splash, rng, () =>
      s.events.emit("waterBalloonsFinished", { goal: round.goal, seconds: round.seconds }),
    );
  }

  /** 한 번 더: 물풍선이 모두 돌아오고 수와 시계가 0 으로, 섬은 제 색으로. 나는 그 자리에 그대로 있다 */
  playAgain() {
    this.round.restart();
    this.absent = this.draw();
    this.finale.reset();
    this.list.forEach((b, i) => {
      b.age = -i * RETURN_STAGGER;
      b.pop = 0;
    });
    this.hud.setCount(0, this.round.goal);
  }

  /** 계속 놀기: 물풍선도 화면도 치우고 떠다니기만 한다(섬은 라임으로 물든 채다) */
  keepPlaying() {
    this.round.leave();
    this.finale.leave();
    this.bodies.count = 0;
    this.hud.close();
  }

  /** 둥실거리고, 닿으면 터지고, 목표 수를 채우면 남은 것까지 터뜨리고 축하한다 */
  update(f: Frame) {
    const { player } = this.s;
    this.hud.update(f);
    this.splash.update(f);
    this.finale.spread(f);
    const round = this.round;
    if (round.stage === "over") return;
    this.greet();
    // 시계는 내가 처음 움직일 때부터
    const hasStartedNow = round.stage === "waiting" && player.m0 > 0;
    if (hasStartedNow) this.startRound();
    // 기록은 벽시계다 — 서버가 재는 시간과 어긋나면 랭킹에 오르지 않는다
    round.tick(f.elapsed ?? f.dt);
    this.float(f);
    this.eatTouched();
    this.finale.celebrate(f);
    this.point();
  }

  /** 장면과 화면에서 치운다 */
  dispose() {
    const bodies = this.bodies;
    bodies.removeFromParent();
    bodies.geometry.dispose();
    bodies.material.dispose();
    bodies.dispose();
    this.splash.dispose();
    this.hud.dispose();
    this.finale.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 이번 판에 뜨지 않을 것을 고른다: 마을마다 정해진 수만 남긴다(지도가 정하지 않으면 모두 뜬다)
  private draw(): boolean[] {
    const perTown = this.s.map.waterBalloonsPerTown;
    if (perTown === undefined) return this.list.map(() => false);
    return drawAbsent(this.list, perTown, Math.random);
  }

  // 놀이를 알리는 한 줄을 한 번 띄운다.
  private greet() {
    const hud = this.s.hud;
    if (this.hasGreeted) return;
    this.hasGreeted = true;
    hud.sayFirst(
      say({
        ko: "끌어서 날며 물풍선을 모아요",
        en: "Drag to fly and grab the balloons",
        ja: "ドラッグで飛んで水風船を集める",
      }),
      GREET_SECONDS,
      GREET_FIRST,
    );
  }

  // 바로 위에 있는데 못 올라가고 있으면 오르는 법을 알린다(들어와서 두 번까지)
  private teachClimb() {
    if (this.climbTold >= CLIMB_TELLS || this.climbRest > 0) return;
    this.climbTold += 1;
    this.climbRest = CLIMB_REST;
    this.s.hud.say(CLIMB_HOW, 4);
  }

  // 물풍선마다 이번 프레임의 자리·크기를 정해 묶음의 앞 칸부터 채운다(먹힌 것·아직 안 나온 것은 칸을 쓰지 않는다).
  // 목표 수를 채운 뒤에는 남은 것도 먹힌 것처럼 터져 사라진다
  private float(f: Frame) {
    this.climbRest -= f.dt;
    const { dt, time } = f,
      round = this.round,
      eaten = round.eaten,
      isOpen = round.isOpen,
      P = this.s.player.P;
    let bodyN = 0;
    this.list.forEach((b, i) => {
      const isEaten = eaten[i] || !isOpen || this.absent[i];
      if (!isEaten) {
        // 나올 차례가 됐어도 내가 그 자리에 있으면 벗어날 때까지 기다린다
        const next = b.age + dt,
          isUnderMe = b.age <= 0 && next > 0 && P.distanceTo(b.centre) < REAPPEAR_CLEAR;
        b.age = isUnderMe ? 0 : next;
      }
      if (b.pop > 0) b.pop -= dt;
      const isOut = !isEaten && b.age > 0;
      this.away[i] = !isOut;
      const bobPhase = time * BOB_RATE + b.phase,
        radius = S.R + b.ground + b.alt + BOB * Math.sin(bobPhase);
      b.centre.copy(b.v).multiplyScalar(radius);
      if (b.alt > ROAM_FROM && b.alt <= RIDE_FROM) {
        roam(b, time);
        // 도는 자리의 땅이 더 높으면 그만큼 떠오른다 — 언덕에 파묻히지 않게
        spotUp.copy(b.centre).normalize();
        const rise = this.s.terrain.groundAt(spotUp) - b.ground;
        if (rise > 0) b.centre.addScaledVector(spotUp, rise);
      }
      stand.setFromUnitVectors(UP, b.v);
      const k = bodyScale(b, isEaten);
      if (k <= 0) return;
      // 물이 든 것처럼: 옆으로 불면 위아래로 줄고, 천천히 기우뚱한다
      const wobblePhase = time * WOBBLE_RATE + b.phase * 1.7,
        wobble = WOBBLE * Math.sin(wobblePhase),
        tiltPhase = time * TILT_RATE + b.phase,
        tiltAngle = TILT * Math.sin(tiltPhase),
        wide = BALLOON_RADIUS * k * (1 + wobble),
        tall = BALLOON_RADIUS * k * (1 - 2 * wobble);
      tilt.setFromAxisAngle(TILT_AXIS, tiltAngle).premultiply(stand);
      size.set(wide, tall, wide);
      matrix.compose(b.centre, tilt, size);
      this.bodies.setMatrixAt(bodyN, matrix);
      bodyN++;
    });
    this.fill(this.bodies, bodyN);
  }

  // 묶음에 이번 프레임 채운 칸 수를 알린다
  private fill(mesh: THREE.InstancedMesh, n: number) {
    mesh.count = n;
    if (n === 0) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // 지난 프레임 자리에서 지금 자리까지 지나온 길에 닿은 물풍선을 먹는다. 놀이기구에 붙잡혀 있어도 먹는다.
  // 기류 기둥 속 물풍선은 그 기둥 안에서 더 높이 떠 있어도 먹는다
  private eatTouched() {
    const player = this.s.player,
      P = player.P;
    if (player.jumps !== this.jumps) this.before.copy(P);
    this.jumps = player.jumps;
    const touched = touchedBalloons(this.before, P, this.centres, this.away, this.reaches);
    for (const i of touched) this.pop(i);
    this.columns.forEach((column, i) => {
      if (column <= 0 || this.away[i]) return;
      if (isAboveInColumn(P, this.centres[i], column)) this.pop(i);
    });
    this.before.copy(P);
  }

  // 시계를 켜고 판이 시작됐다고 알린다(여는 쪽이 이때 서버에 판을 연다)
  private startRound() {
    this.round.begin();
    this.s.events.emit("waterBalloonsStarted", {});
  }

  // 터진다: 물방울이 튀고, 수가 오르고, 목표 수를 채웠으면 남은 것도 함께 터지며 축하가 시작된다
  private pop(i: number) {
    const round = this.round;
    // 움직이지 않고(놀이기구에 실려) 첫 물풍선에 닿으면 이때가 판의 시작이다
    if (round.stage === "waiting" && round.isOpen) this.startRound();
    if (!round.eat(i)) return;
    const { events, fx } = this.s,
      b = this.list[i],
      count = round.count,
      goal = round.goal;
    b.pop = POP_SECONDS;
    this.away[i] = true;
    // 물풍선 소리를 빛 방울보다 먼저 알린다 — 빛 방울의 울림이 같은 소리를 먼저 잡으면 먹은 수만큼 높인 음이 묻힌다
    events.emit("waterBalloonPopped", { count, goal });
    buzz(POP_BUZZ_MS);
    this.splash.burst(b.centre, b.v, BALLOON_TINT, POP_DROPS, POP_SPEED);
    fx.burst(b.centre, 10, 9);
    this.hud.setCount(count, goal);
    if (round.stage !== "cleared") return;
    this.popRest();
    this.hud.showTime(round.seconds);
    events.emit("waterBalloonsCleared", { seconds: round.seconds });
    this.finale.start(b.v);
  }

  // 목표 수를 채운 순간 남은 물풍선도 물방울을 튀기며 터진다(수는 오르지 않는다) — 판이 끝났는데 떠 있으면 더 먹어야 하는 줄 안다
  private popRest() {
    const eaten = this.round.eaten,
      P = this.s.player.P;
    this.list.forEach((b, i) => {
      if (eaten[i] || this.absent[i]) return;
      b.pop = POP_SECONDS;
      this.away[i] = true;
      // 물방울은 보이는 거리의 것만 — 먼 것까지 튀기면 물방울 칸이 모자라 방금 먹은 것의 물방울이 지워진다
      if (P.distanceTo(b.centre) > REST_SPLASH_NEAR) return;
      this.splash.burst(b.centre, b.v, BALLOON_TINT, REST_DROPS, POP_SPEED);
    });
  }

  // 화면에 보이는 남은 물풍선마다 그 위에 핀을 얹고(행성 너머에 가려진 것은 빼고), 가장 가까운 것이 화면 밖이면 그쪽 가장자리에
  // 화살표를 둔다. 가장 가까운 것이 곁에 있는데 높이가 벌어졌으면 화살표 대신 위·아래 표시를 띄운다
  private point() {
    const P = this.s.player.P,
      camera = this.s.camera.camera,
      eye = camera.position,
      halfFov = rad(camera.fov) / 2,
      tanY = Math.tan(halfFov),
      tanX = tanY * camera.aspect;
    let pinN = 0;
    this.list.forEach((b, i) => {
      if (this.away[i]) return;
      const distance = P.distanceTo(b.centre),
        alpha = pinFade(distance, PIN_NEAR[0], PIN_NEAR[1]);
      if (alpha <= 0 || isOverHorizon(eye, b.centre, S.R)) return;
      view.copy(b.centre).addScaledVector(b.v, PIN_ABOVE).applyMatrix4(camera.matrixWorldInverse);
      const spot = screenPin(view, tanX, tanY, innerWidth, innerHeight);
      if (!spot) return;
      const pin = this.pins[pinN] ?? { x: 0, y: 0, tint: TINT_CSS, alpha: 0 };
      this.pins[pinN] = pin;
      pin.x = spot.x;
      pin.y = spot.y;
      pin.alpha = alpha;
      pinN++;
    });
    for (let k = pinN; k < this.pins.length; k++) this.pins[k].alpha = 0;
    this.hud.setPins(this.pins);
    const nearest = nearestRemaining(P, this.centres, this.away);
    if (nearest < 0) {
      this.hud.pointTo(null);
      this.hud.showClimb(null);
      return;
    }
    const target = this.list[nearest].centre,
      ground = P.angleTo(target) * S.R,
      height = target.length() - P.length(),
      climb = climbHint(ground, height);
    this.hud.showClimb(climb);
    if (climb === "up") this.teachClimb();
    if (climb) {
      this.hud.pointTo(null);
      return;
    }
    const box = this.hud.hintBox();
    view.copy(target).applyMatrix4(camera.matrixWorldInverse);
    const hint = edgeHint(view, tanX, tanY, box);
    this.hud.pointTo(hint, TINT_CSS);
  }
}

/* ─── 내부 ─────────────────────────── */

// 낮은 물풍선이 제자리 둘레를 돈다
function roam(b: WaterBalloon, time: number) {
  const angle = time * ROAM_RATE + b.phase,
    ahead = Math.cos(angle) * ROAM,
    aside = Math.sin(angle) * ROAM;
  east.crossVectors(UP, b.v).normalize();
  north.crossVectors(b.v, east);
  b.centre.addScaledVector(east, aside).addScaledVector(north, ahead);
}

// 몸 크기(0 없음 … 1 제 크기): 먹히면 잠깐 더 부풀었다 사라지고, 다시 놓이면 조금 넘쳤다가 제 크기로 자란다
function bodyScale(b: WaterBalloon, isEaten: boolean): number {
  if (isEaten) {
    if (b.pop <= 0) return 0;
    const swollen = 1 - b.pop / POP_SECONDS;
    return 1 + POP_SWELL * swollen;
  }
  if (b.age <= 0) return 0;
  const grown = b.age / GROW_SECONDS,
    t = Math.min(1, grown),
    rest = 1 - t;
  // 끝에서 살짝 넘쳤다 돌아오는 자람(back-out)
  return 1 - rest * rest * (1 - 2.4 * t);
}
