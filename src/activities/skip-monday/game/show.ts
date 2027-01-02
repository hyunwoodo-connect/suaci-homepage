import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { mondayOf } from "./calendar";
import type { Spot } from "./course";
import { WEEKEND, centreOf, stepOf } from "./course";
import type { Demo } from "./demo";
import { AimLine, Bits, CONFETTI, Rip, TornPages } from "./fx";
import type { Hero, HeroAct } from "./hero";
import { aimJump, reachOf } from "./jump";
import { BLOCK_HEIGHT, Kit } from "./kit";
import { Road } from "./road";
import type { Round } from "./round";
import { BACK_SECONDS, aimOf, currentWeek } from "./round";
import type { Stage } from "./stage";

// 판정의 결과를 화면으로: 뛰는 사람·칸·효과·카메라를 판의 상태에 맞춘다. 무엇이 일어났는지는 Game 이 알려 준다

/** 화면을 보는 쪽 */
const FACING_US = Math.PI / 4;
/** 이만큼 모으면(초) 다 눌린 것으로 보인다 */
const FULL_LOAD = 1.7;
/** 누른 그 프레임에 몸과 칸이 톡 눌리는 세기와, 누르자마자 먼저 실리는 눌림 — 톡 눌린 몸이 도로 펴졌다 다시 눌리지 않게 */
const PRESS_KICK = { hero: -2.8, block: -1.9 },
  PRESS_LOAD = 0.14;
/** 떨어지는 처음 빠르기와 당기는 힘 */
const FALL_SPEED = 0.8,
  FALL_PULL = 26;
/** 마지막에 의자로 뛰어드는 때와 걸리는 시간(초), 눕는 높이(m) */
const FLOP_AT = 1.0,
  FLOP_SECONDS = 0.6,
  SEAT_HEIGHT = 0.34;

/** 주말 섬에서 쉬는 동안 카메라가 다음 화요일 쪽으로 기우는 몫 */
const REST_LEAN = 0.3;

/** 시연이 꺼질 때 몸이 제자리로 미끄러져 돌아오는 시간(초) — 뛰어가 있던 몸이 한 프레임에 튀지 않게 */
const SLIP_SECONDS = 0.1;

/** 화면의 일 */
export class Show {
  readonly kit = new Kit();
  readonly road: Road;
  private readonly bits = new Bits();
  private readonly pages = new TornPages();
  private readonly rip = new Rip();
  private readonly aim = new AimLine();
  /** 이번 뜀이나 떨어짐이 시작된 높이 */
  private startTop = 0;
  private hasRipped = false;
  /** 시연의 뜀이 어디까지 갔나(0..1, 뛰지 않으면 null) */
  private demoFlight: number | null = null;
  /** 시연이 꺼진 순간 몸이 제자리에서 벗어나 있던 만큼과, 그것을 거두기까지 남은 시간(초) */
  private readonly slip = new THREE.Vector3();
  private slipLeft = 0;
  private readonly heroAt = new THREE.Vector3();
  private readonly above = new THREE.Vector3();
  private readonly look: Spot = { x: 0, z: 0 };
  private readonly nextCentre: Spot = { x: 0, z: 0 };

  constructor(
    private readonly stage: Stage,
    private readonly hero: Hero,
  ) {
    const now = new Date(),
      monday = mondayOf(now);
    this.road = new Road(this.kit, monday);
    const things = [this.road.root, this.bits.mesh, this.pages.root, this.rip.root, this.aim.mesh];
    stage.scene.add(hero.root, ...things);
  }

  /** 새 판을 깐다 */
  lay(round: Round) {
    const now = new Date(),
      monday = mondayOf(now);
    this.pages.clear();
    this.road.reset(monday);
    this.road.show(round.days, 0);
    this.road.update({ time: 0, dt: 0, at: 0, load: 0, sunk: 0 });
    this.lookAhead(round);
    this.stage.jumpTo(this.look);
  }

  /** 뛰는 사람의 머리 위(px) — 한마디가 뜰 자리 */
  overhead(): { x: number; y: number } {
    this.above.copy(this.heroAt);
    this.above.y = Math.max(BLOCK_HEIGHT, this.heroAt.y) + 1.95;
    return this.stage.project(this.above);
  }

  /** 누르기 시작했다: 차오르는 웅크림을 기다리지 않고 바로 눌린다 */
  pressDown(round: Round) {
    this.hero.kick(PRESS_KICK.hero);
    const stood = this.road.block(round.at) ?? this.road.island(round.at);
    stood?.kick(PRESS_KICK.block);
  }

  /** 뛰어오른다: 떠나는 날짜가 뜯겨 날아간다 */
  takeOff(round: Round) {
    const { at, jump } = round;
    this.startTop = this.road.topOf(at);
    this.hero.kick(3.4);
    const block = this.road.block(at);
    if (!block) {
      this.road.island(at)?.kick(1.6);
      return;
    }
    block.kick(2.6);
    if (!jump || jump.landsOn === at || block.isTorn) return;
    const side = round.days[at + 1].way === "right" ? -1 : 1;
    const size = block.day.half * 2;
    this.pages.fly(block.picture, block.root.position, size, side);
    block.tear();
  }

  /** 닿았다. combo: 이어진 한가운데의 수 */
  touchDown(round: Round, combo: number) {
    this.hero.kick(-5.2);
    const block = this.road.block(round.at);
    block?.kick(-3.4);
    this.heroAt.y = BLOCK_HEIGHT;
    if (combo === 0) {
      this.scatter(CONFETTI.plain, 7, { size: 0.1, out: 1.7, up: 1.3 });
      return;
    }
    block?.circle();
    const power = 0.35 + combo * 0.2,
      count = 10 + combo * 5;
    this.stage.zoom(power);
    this.scatter(CONFETTI.perfect, count, { size: 0.13, out: 2.3, up: 2.6 });
  }

  /** 주말에 닿았다: 색이 번지고, 다음 주를 미리 짓는다 */
  arrive(round: Round) {
    this.road.island(round.at)?.reach(round.pos);
    this.stage.zoom(0.8);
    this.scatter(CONFETTI.weekend, 44, { size: 0.17, out: 3, up: 5 });
    const nextWeek = currentWeek(round) + 1;
    this.road.show(round.days, nextWeek);
  }

  /** 월요일을 건너뛰었다 */
  cheerSkip() {
    this.stage.zoom(1);
    this.scatter(CONFETTI.weekend, 26, { size: 0.15, out: 2.8, up: 3.8 });
  }

  /** 떨어진다 */
  drop() {
    this.startTop = this.heroAt.y;
    this.hasRipped = false;
  }

  /** 떠나온 칸에서 도로 솟는다. 뜯겨 날아간 그 날짜도 도로 붙는다 */
  comeBack(round: Round) {
    const block = this.road.block(round.at);
    block?.restore();
    const { x, z } = round.pos;
    this.heroAt.set(x, BLOCK_HEIGHT, z);
    block?.kick(3);
    this.scatter(CONFETTI.plain, 12, { size: 0.12, out: 1.8, up: 2.6 });
  }

  /** 한 프레임 */
  update(round: Round, dt: number, { isAimShown, endingTime, isWaiting, demo }: ShowState) {
    const load = demo ? demoLoad(demo) : loadOf(round);
    const { time, at, sunk } = round;
    this.road.update({ time, dt, at, load, sunk });
    this.placeHero(round, endingTime);
    this.playDemo(round, demo, dt);
    const isDemoAir = this.demoFlight !== null && this.demoFlight < 1;
    const act = isDemoAir ? "flip" : actOf(round, endingTime);
    const flight = isDemoAir ? (this.demoFlight ?? 0) : this.flightOf(round, endingTime);
    const heading = this.headingOf(round);
    const reach = round.jump ? round.jump.rise : 0,
      isLong = reach > 1.7;
    const isHop = round.jump !== null && round.jump.landsOn === at;
    const turns = isHop ? 0 : isLong ? 2 : 1;
    const isAiming = demo !== null && demo.after === null;
    this.hero.update({ dt, act, load, flight, turns, heading });
    const held = demo ? demo.hold : round.charge;
    const isAimOn = demo ? isAiming : isAimShown;
    this.showAim(round, held, isAimOn, demo !== null);
    this.bits.update(dt);
    this.pages.update(dt);
    this.rip.update(dt);
    this.moveCamera(round, dt, isWaiting);
  }

  dispose() {
    for (const thing of [this.road, this.bits, this.pages, this.rip, this.aim, this.kit])
      thing.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private scatter(
    colors: readonly string[],
    count: number,
    look: { size: number; out: number; up: number },
  ) {
    this.above.copy(this.heroAt);
    this.above.y += 0.1;
    this.bits.burst(this.above, count, { colors, ...look });
  }

  private placeHero(round: Round, endingTime: number | null) {
    const { heroAt, road } = this;
    const { pos, at, jump, mode, modeTime } = round;
    const top = road.topOf(at);
    heroAt.set(pos.x, top, pos.z);
    if (mode === "air" && jump) {
      const u = shareOf(modeTime, jump.seconds);
      const end = jump.landsOn === null ? BLOCK_HEIGHT : road.topOf(jump.landsOn);
      heroAt.x = THREE.MathUtils.lerp(jump.from.x, jump.to.x, u);
      heroAt.z = THREE.MathUtils.lerp(jump.from.z, jump.to.z, u);
      heroAt.y = THREE.MathUtils.lerp(this.startTop, end, u) + 4 * jump.rise * u * (1 - u);
    }
    if (mode === "fall") {
      heroAt.y = this.startTop - FALL_SPEED * modeTime - (FALL_PULL / 2) * modeTime * modeTime;
      if (!this.hasRipped && heroAt.y < 0.35) {
        this.hasRipped = true;
        this.rip.open(pos);
        this.above.set(pos.x, 0.1, pos.z);
        this.bits.burst(this.above, 16, { colors: CONFETTI.plain, size: 0.16, out: 2, up: 3.4 });
        this.stage.bump(0.5);
      }
    }
    if (mode === "back") {
      const u = shareOf(modeTime, BACK_SECONDS);
      heroAt.y = top - 1.7 * (1 - u) + 4.4 * u * (1 - u);
    }
    if (endingTime !== null) this.flop(round, endingTime);
    // 바닥 종이 아래로 다 내려갔으면 그리지 않는다
    this.hero.root.visible = heroAt.y > -1.8;
    this.hero.root.position.copy(heroAt);
  }

  // 깬 뒤: 만세를 부르다 의자로 뛰어들어 눕는다
  private flop(round: Round, endingTime: number) {
    const chair = this.road.island(round.at)?.chairSpot;
    if (!chair) return;
    const passed = (endingTime - FLOP_AT) / FLOP_SECONDS,
      u = THREE.MathUtils.clamp(passed, 0, 1);
    const { heroAt } = this;
    heroAt.x = THREE.MathUtils.lerp(heroAt.x, chair.x, u);
    heroAt.z = THREE.MathUtils.lerp(heroAt.z, chair.z, u);
    heroAt.y += SEAT_HEIGHT * u + 4 * 1.1 * u * (1 - u);
  }

  private flightOf(round: Round, endingTime: number | null): number {
    if (endingTime !== null) return 0;
    const { jump, modeTime } = round;
    return round.mode === "air" && jump ? shareOf(modeTime, jump.seconds) : 0;
  }

  private headingOf(round: Round): number {
    const { mode, at, days } = round;
    if (mode === "rest" || mode === "done") return FACING_US;
    const { way } = days[at + 1],
      step = stepOf(way);
    return Math.atan2(step.x, step.z);
  }

  // 시연의 손가락이 떼면 몸이 다음 칸으로 뛰어가 닿아 보인다 — 떼면 저기로 간다는 것까지가 시연이다. 판의 자리는 그대로라 끝나면 제자리다
  private playDemo(round: Round, demo: Demo | null, dt: number) {
    const before = this.demoFlight;
    this.demoFlight = null;
    const { heroAt } = this;
    if (!demo || demo.after === null || round.mode !== "stand") {
      this.slipBack(before !== null, dt);
      return;
    }
    // 시연은 봐주기 없는 진짜 뜀이다 — 다음 칸 한가운데까지 모으므로 닿는 자리는 같다
    const jump = aimJump(round, demo.hold),
      u = shareOf(demo.after, jump.seconds);
    this.demoFlight = u;
    this.slip.copy(heroAt);
    heroAt.x = THREE.MathUtils.lerp(jump.from.x, jump.to.x, u);
    heroAt.z = THREE.MathUtils.lerp(jump.from.z, jump.to.z, u);
    heroAt.y = BLOCK_HEIGHT + 4 * jump.rise * u * (1 - u);
    this.slip.subVectors(heroAt, this.slip);
    this.hero.root.position.copy(heroAt);
    if (before === null) this.hero.kick(3.4);
    if (u < 1 || before === null || before >= 1) return;
    this.hero.kick(-5.2);
    const next = round.at + 1;
    this.road.block(next)?.kick(-3.4);
  }

  // 시연의 뜀이 막 꺼졌으면(hasJustEnded) 그때 벗어나 있던 만큼을 잠깐에 걸쳐 거둔다
  private slipBack(hasJustEnded: boolean, dt: number) {
    if (hasJustEnded) this.slipLeft = SLIP_SECONDS;
    if (this.slipLeft <= 0) return;
    this.slipLeft -= dt;
    const left = Math.max(0, this.slipLeft) / SLIP_SECONDS;
    this.heroAt.addScaledVector(this.slip, left);
    this.hero.root.position.copy(this.heroAt);
  }

  // isDemo: 시연의 점선은 봐주기 없이 발밑에서부터 자란다 — 모을수록 멀리 간다는 것을 첫 칸에서 보여 준다
  private showAim(round: Round, charge: number | null, isShown: boolean, isDemo: boolean) {
    if (!isShown || charge === null || round.mode !== "stand" || reachOf(charge) === 0) {
      this.aim.hide();
      return;
    }
    const { to } = isDemo ? aimJump(round, charge) : aimOf(round, charge),
      height = BLOCK_HEIGHT + 0.06;
    this.aim.show(round.pos, to, height);
  }

  // 지금 자리와 다음 칸의 사이를 본다. 주말에서는 월요일 너머 화요일까지 보이게
  private lookAhead(round: Round) {
    const { at, days, pos, time } = round;
    const isWeekend = days[at].weekday === WEEKEND;
    const isResting = round.mode === "rest" || round.mode === "done";
    const ahead = days[at + (isWeekend ? 2 : 1)],
      next = centreOf(ahead, time, this.nextCentre);
    // 쉬는 동안에는 섬을 가운데 두되, 다음에 뛸 화요일이 잘리지 않을 만큼은 그쪽으로 기운다(다 깬 뒤에는 섬만 본다)
    const from = isResting ? days[at] : pos;
    const share = round.mode === "done" ? 0 : isResting ? REST_LEAN : 0.5;
    this.look.x = from.x + (next.x - from.x) * share;
    this.look.z = from.z + (next.z - from.z) * share;
  }

  private moveCamera(round: Round, dt: number, isWaiting: boolean) {
    const { mode, at, days, jump } = round;
    const isMoving = mode === "air" || mode === "fall" || mode === "spring";
    // 뛰는 동안에는 닿을 자리로 미리 흘러간다. 떨어지면 그 자리에 머문다
    if (!isMoving) this.lookAhead(round);
    else if (mode === "air" && jump && jump.landsOn !== at) {
      const step = ease(4, dt);
      this.look.x += (jump.to.x - this.look.x) * step;
      this.look.z += (jump.to.z - this.look.z) * step;
    }
    const isWeekend = days[at].weekday === WEEKEND;
    const isOver = mode === "done",
      isWide = isWeekend && !isOver;
    const rate = mode === "back" ? 6 : isWaiting ? 20 : 4.2;
    this.stage.follow(this.look, { isWide, isOver, rate }, dt);
  }
}

/** 판정 말고 화면이 알아야 할 것 */
export interface ShowState {
  /** 닿을 자리를 점선으로 보인다 */
  isAimShown: boolean;
  /** 깬 뒤로 지난 시간(초). 아니면 null */
  endingTime: number | null;
  /** 첫 손길 전 */
  isWaiting: boolean;
  /** 조작을 흉내 내 보이는 중이면 그 모습 */
  demo: Demo | null;
}

/** 지금 실린 힘(0..1) — 칸과 몸이 눌리는 만큼 */
export function loadOf(round: Round): number {
  if (round.mode === "spring") return 0.7;
  return round.charge === null ? 0 : loadFor(round.charge);
}

/* ─── 내부 ─────────────────────────── */

// 모은 시간(초)이 눌림(0..1)으로: 처음이 빠르고 갈수록 느리다 — 누르자마자 보이고, 끝까지 조금씩은 더 눌린다
function loadFor(hold: number): number {
  const share = hold / FULL_LOAD,
    left = 1 - THREE.MathUtils.clamp(share, 0, 1);
  return PRESS_LOAD + (1 - PRESS_LOAD) * (1 - left ** 1.7);
}

function demoLoad(demo: Demo): number {
  return demo.isDown ? loadFor(demo.hold) : 0;
}

// 지난 만큼(0..1)
function shareOf(passed: number, whole: number): number {
  const share = passed / whole;
  return Math.min(1, share);
}

function actOf(round: Round, endingTime: number | null): HeroAct {
  if (endingTime !== null) return endingTime > FLOP_AT + FLOP_SECONDS * 0.4 ? "lie" : "cheer";
  if (round.mode === "air") return "flip";
  if (round.mode === "fall") return "fall";
  return round.mode === "rest" || round.mode === "back" ? "cheer" : "stand";
}
