import * as THREE from "three";

import type { Actor } from "@/lib/game-kit/actor";
import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { FIVE_MORE_GOAL } from "../goal";
import type { Bump } from "./blanket";
import { Blanket } from "./blanket";
import { Calendar } from "./calendar";
import { swing } from "./curve";
import { blankDaylight, daylightAt } from "./daylight";
import { ENDING } from "./finale";
import { clockFace } from "./morning";
import { blankPlush } from "./plush";
import { poseAt } from "./poses";
import { Room } from "./room";
import type { Round } from "./round";
import { loudness } from "./round";
import { Sleeper } from "./sleeper";
import type { Burst } from "./sparks";
import { Sparks } from "./sparks";
import { Stage } from "./stage";
import { Tells } from "./tells";
import { ThingKit } from "./thingKit";
import { Things } from "./things";
import { WindowView } from "./window";

// 방 한 칸: 침대·이불·자는 사람·솟는 것들·창밖의 하늘을 한데 두고, 판정(round)의 지금을 그 모습으로 옮긴다.
// 무슨 일이 일어났는지(소리·점수)는 모른다 — Game 이 시키는 대로 보여 준다

/** 벌떡 앉아 있는 시간과, 이불을 뒤집어쓰기 시작하는 때(초) */
export const SIT_SECONDS = 1.2;
const HIDE_AFTER = 1.35;
/** 방의 반사가 더하는 밝기 */
const REFLECTION = 0.16;
/** 이만큼 시끄러우면(round 의 loudness) 두 손이 귀로 간다 */
const FULL_NOISE = 2.2;

/** 알람을 끌 때의 별 */
export const STARS: Burst = {
  colors: ["#ffd257", "#ffffff", "#ff8f70", "#8ff5ff"],
  count: 12,
  size: 0.062,
  rise: 3.1,
  gravity: 6.5,
};
/** 마지막 알람의 별: 세 군데에서 크게 */
export const FINALE_STARS: Burst = { ...STARS, count: 26, size: 0.085, rise: 4.2 };
/** 이불을 치면 날리는 깃털 */
export const FLUFF: Burst = {
  colors: ["#ffffff", "#e8e4ff"],
  count: 8,
  size: 0.045,
  rise: 1.5,
  gravity: 1.4,
};

/** 방이 알리는 것 */
export interface BedroomHandlers {
  /** 고양이가 얼굴을 밟을 때마다 */
  onStomp(): void;
  /** 앉았다가 도로 누웠다 */
  onFallBack(): void;
}

/** 방 한 칸 */
export class Bedroom {
  readonly stage: Stage;
  readonly kit = new ThingKit();
  readonly things: Things;
  readonly blanket: Blanket;
  readonly calendar = new Calendar();
  readonly sparks = new Sparks();
  sleeper: Sleeper | null = null;
  /** 하루가 간 정도(0 = 새벽, 1 = 아침) */
  day = 0;
  private readonly plush = blankPlush();
  private readonly light = blankDaylight();
  private readonly room = new Room(this.plush);
  private readonly pane = new WindowView(this.plush);
  private readonly tells = new Tells(this.kit.tell);
  private readonly bumps: Bump[] = [];
  private readonly spot = new THREE.Vector3();
  private isDown = true;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly on: BedroomHandlers,
  ) {
    this.stage = new Stage(canvas);
    this.blanket = new Blanket(this.plush);
    this.things = new Things(this.kit, () => on.onStomp());
    const { scene } = this.stage;
    scene.add(this.room.root, this.pane.root, this.calendar.root, this.blanket.mesh);
    scene.add(this.things.root, this.tells.root, this.sparks.mesh);
  }

  /** 받은 아바타를 침대에 눕힌다 */
  lay(actor: Actor) {
    this.sleeper = new Sleeper(actor);
    this.stage.scene.add(this.sleeper.root);
    Stage.dimReflection(this.stage.scene, REFLECTION);
  }

  /** 새 판: 솟은 것을 치우고 일력을 도로 붙인다 */
  reset(round: Round) {
    this.things.clear();
    this.calendar.reset();
    this.things.sync(round);
  }

  /** 판정의 지금을 방으로. time: 방의 시계(초), chosen: 키보드로 고른 것 */
  paint(round: Round, dt: number, time: number, chosen: number | null) {
    const { sleeper, stage, blanket, things } = this;
    if (!sleeper) return;
    const isFlopping = round.mode === "flop",
      isEnding = round.mode === "clear";
    const isSitting =
      (isFlopping && round.time < SIT_SECONDS) ||
      (isEnding && round.time > ENDING.sit && round.time < ENDING.lie);
    const isHiding =
      (isFlopping && round.time > HIDE_AFTER) || (isEnding && round.time > ENDING.lie + 0.12);
    this.shine(round, dt, time);
    const loud = loudness(round) / FULL_NOISE,
      noise = Math.min(1, loud);
    const pose = poseAt(round.count);
    const wasDown = this.isDown;
    this.isDown = !isSitting;
    if (this.isDown && !wasDown) this.fallBack();
    sleeper.update({ dt, pose, noise, sleep: round.sleep, isSitting, isHiding });
    this.bumps.length = 0;
    sleeper.addBumps(this.bumps);
    things.addBumps(this.bumps);
    this.tells.addBumps(round, time, this.bumps);
    this.tells.update(round, time, this.day);
    blanket.update({ dt, time, bumps: this.bumps, pull: sleeper.pull });
    const weight = isSitting ? 0 : 1,
      face = clockFace(round.count);
    this.room.pressPillow(weight);
    this.room.setClock(face);
    this.calendar.update(dt, time);
    things.update({ dt, time, blanket, face: sleeper.face, chosen, day: this.day });
    this.sparks.update(dt);
    const closeness = isEnding && round.time > ENDING.sit ? 1 : isFlopping ? 0.35 : 0;
    // 움직임을 줄인 기기에서는 카메라가 절반만 다가간다
    const near = REDUCED_MOTION ? closeness * 0.5 : closeness;
    stage.follow(near, dt);
  }

  /** 치운다 */
  dispose() {
    this.things.clear();
    this.tells.dispose();
    this.sleeper?.dispose();
    this.stage.dispose();
    this.kit.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private fallBack() {
    this.on.onFallBack();
    this.blanket.poke(0, -0.6, 0.09);
    this.blanket.poke(0, 0.3, -0.05);
    if (!REDUCED_MOTION) this.stage.bump(0.5);
  }

  private shine(round: Round, dt: number, time: number) {
    const { light, stage } = this;
    // 계속 놀 때는 해가 떴다 지기를 되풀이한다
    const laps = round.count / FIVE_MORE_GOAL.count,
      lap = laps % 2,
      wanted = lap > 1 ? 2 - lap : lap;
    this.day += (wanted - this.day) * ease(1.6, dt);
    daylightAt(this.day, light);
    stage.light(light);
    this.plush.uRim.value.copy(light.rim);
    this.plush.uThrough.value = 0.1 + light.beam * 0.7;
    this.room.setLamp(light.lamp);
    const pixels = stage.renderer.domElement.height * 0.045;
    this.pane.update(light, this.day, time, pixels);
    const loudest = round.things.find((thing) => thing.kind !== "cat" && thing.state === "ring");
    const at = loudest ? this.things.middleOf(loudest.id) : null;
    const pulse = 0.7 + swing(time, 19, 0.3),
      glow = at ? (1.9 - this.day) * pulse * 1.3 : 0;
    stage.alarmLight(at ?? this.spot, glow);
  }
}
