import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { mondayOf } from "./calendar";
import type { Spot } from "./course";
import { WEEKEND, centreOf, stepOf } from "./course";
import { AimLine, Bits, CONFETTI, Rip, TornPages } from "./fx";
import type { Hero, HeroAct } from "./hero";
import { aimJump, reachOf } from "./jump";
import { BLOCK_HEIGHT, Kit } from "./kit";
import { Road } from "./road";
import type { Round } from "./round";
import { BACK_SECONDS, currentWeek } from "./round";
import type { Stage } from "./stage";

// 판정의 결과를 화면으로: 뛰는 사람·칸·효과·카메라를 판의 상태에 맞춘다. 무엇이 일어났는지는 Game 이 알려 준다

/** 화면을 보는 쪽 */
const FACING_US = Math.PI / 4;
/** 이만큼 모으면(초) 다 눌린 것으로 보인다 */
const FULL_LOAD = 1.35;
/** 떨어지는 처음 빠르기와 당기는 힘 */
const FALL_SPEED = 0.8,
  FALL_PULL = 26;
/** 마지막에 의자로 뛰어드는 때와 걸리는 시간(초), 눕는 높이(m) */
const FLOP_AT = 1.0,
  FLOP_SECONDS = 0.6,
  SEAT_HEIGHT = 0.34;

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

  /** 월요일에서 도로 솟는다 */
  comeBack(round: Round) {
    const week = currentWeek(round);
    this.road.mend(week);
    const { x, z } = round.pos;
    this.heroAt.set(x, BLOCK_HEIGHT, z);
    this.road.block(round.at)?.kick(3);
    this.scatter(CONFETTI.plain, 12, { size: 0.12, out: 1.8, up: 2.6 });
  }

  /** 한 프레임. isAimShown: 닿을 자리를 점선으로 보인다 · endingTime: 깬 뒤로 지난 시간(초, 아니면 null) · isWaiting: 첫 손길 전 */
  update(round: Round, dt: number, { isAimShown, endingTime, isWaiting }: ShowState) {
    const load = loadOf(round);
    const { time, at, sunk } = round;
    this.road.update({ time, dt, at, load, sunk });
    this.placeHero(round, endingTime);
    const act = actOf(round, endingTime);
    const flight = this.flightOf(round, endingTime);
    const heading = this.headingOf(round, isWaiting);
    const reach = round.jump ? round.jump.rise : 0,
      isLong = reach > 1.7;
    const isHop = round.jump !== null && round.jump.landsOn === at;
    const turns = isHop ? 0 : isLong ? 2 : 1;
    this.hero.update({ dt, act, load, flight, turns, heading });
    this.showAim(round, isAimShown);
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

  private headingOf(round: Round, isWaiting: boolean): number {
    const { mode, at, days } = round;
    if (isWaiting || mode === "rest" || mode === "done") return FACING_US;
    const { way } = days[at + 1],
      step = stepOf(way);
    return Math.atan2(step.x, step.z);
  }

  private showAim(round: Round, isShown: boolean) {
    const { charge } = round;
    if (!isShown || charge === null || reachOf(charge) === 0) {
      this.aim.hide();
      return;
    }
    const { to } = aimJump(round, charge),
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
    const share = isResting ? 0 : 0.5;
    this.look.x = pos.x + (next.x - pos.x) * share;
    this.look.z = pos.z + (next.z - pos.z) * share;
    if (!isResting) return;
    this.look.x = days[at].x;
    this.look.z = days[at].z;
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
    const isWide = isWeekend && mode !== "done";
    const rate = mode === "back" ? 6 : isWaiting ? 20 : 4.2;
    this.stage.follow(this.look, isWide, rate, dt);
  }
}

/** 판정 말고 화면이 알아야 할 것 */
export interface ShowState {
  isAimShown: boolean;
  endingTime: number | null;
  isWaiting: boolean;
}

/** 지금 실린 힘(0..1) — 칸과 몸이 눌리는 만큼 */
export function loadOf(round: Round): number {
  if (round.mode === "spring") return 0.7;
  if (round.charge === null) return 0;
  const share = (round.charge - 0.05) / FULL_LOAD;
  return THREE.MathUtils.clamp(share, 0, 1);
}

/* ─── 내부 ─────────────────────────── */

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
