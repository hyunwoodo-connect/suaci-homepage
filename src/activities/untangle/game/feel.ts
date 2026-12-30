import type { Sounds } from "@/lib/game-kit/sound";
import { say } from "@/lib/game-words";

import type { SoundKey } from "./assets";
import type { Coil } from "./coil";
import type { Point } from "./geometry";
import type { HeroMood } from "./hero";
import type { Hud } from "./hud";
import { KNOTS } from "./knots";
import { LOOKS, SPARK } from "./palette";
import type { Paw } from "./paw";
import type { Round, RoundEvent } from "./round";
import { CAT_X, CAT_Y, WIND_TURNS } from "./rules";
import type { Sparkles } from "./sparkles";
import type { Stage } from "./stage";
import type { Strings } from "./strings";

// 화면에 나가는 말
const TAP_THE_PAW_TEXT = say({ ko: "발을 톡!", en: "Tap the paw!", ja: "前足をタップ！" }),
  MEOW_TEXT = say({ ko: "야옹", en: "Meow", ja: "ニャー" });

// 손맛: 판정에서 일어난 일 하나하나에 소리·빛·흔들림·몸짓으로 답한다

/** 몸짓이 이어지는 시간(초): 번쩍 · 화들짝 · 갸웃 */
const CHEER_SECONDS = 1.25,
  STARTLE_SECONDS = 1.1,
  PUZZLE_SECONDS = 1;
/** 이만큼 나아지지 않으면 갸웃한다(초) */
const PUZZLED_AFTER = 5;
/** 줄이 풀릴 때마다 오르는 음(반음) — 펜타토닉이라 어디서 멈춰도 어울린다 */
const SCALE: readonly number[] = [0, 2, 4, 7, 9, 12, 14, 16];
/** 겹침이 느는 소리는 이보다 자주 내지 않는다(초) */
const SNAG_GAP = 0.28;

/** 손에 오는 짧은 떨림(되는 기기에서만) */
export function buzz(ms: number) {
  if (typeof navigator.vibrate === "function") navigator.vibrate(ms);
}

/** 답하는 데 쓰는 것들 */
export interface FeelParts {
  sounds: Sounds<SoundKey>;
  strings: Strings;
  stage: Stage;
  hud: Hud;
  paw: Paw;
  coil: Coil;
  sparkles: Sparkles;
}

/** 손맛 */
export class Feel {
  /** 한 줄이라도 풀어 봤나(그 뒤로는 안내 글을 보이지 않는다) */
  isLearned = false;
  private cheerLeft = 0;
  private startleLeft = 0;
  private puzzleLeft = 0;
  private snagQuiet = 0;

  constructor(private readonly parts: FeelParts) {}

  /** 새 판 */
  reset() {
    this.cheerLeft = 0;
    this.startleLeft = 0;
    this.puzzleLeft = 0;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.cheerLeft -= dt;
    this.startleLeft -= dt;
    this.puzzleLeft -= dt;
    this.snagQuiet -= dt;
  }

  /** 지금의 몸짓 */
  mood(round: Round): HeroMood {
    if (this.startleLeft > 0) return "startled";
    if (this.cheerLeft > 0) return "cheer";
    if (round.phase === "wind") return "wind";
    const isStuck = round.phase === "play" && round.stall > PUZZLED_AFTER;
    return this.puzzleLeft > 0 || isStuck ? "puzzled" : "watch";
  }

  /** 빛 조각을 판 위의 한 자리에서 터뜨린다 */
  sparkle(x: number, y: number, count: number, color: string, speed: number) {
    this.parts.sparkles.burst({ x, y: 0.06, z: y, count, color, speed, life: 0.7 });
  }

  /** 판정에서 일어난 일 하나에 답한다. pressed 는 마지막으로 누른 자리, isGoalOn 은 목표가 있는 판인가 */
  react(event: RoundEvent, round: Round, pressed: Point, isGoalOn: boolean) {
    const { sounds, strings, paw, hud } = this.parts;
    switch (event.type) {
      case "deal":
        strings.deal(round, false);
        this.play("deal", 0.95, 0.1);
        paw.leave();
        break;
      case "grab":
        strings.hop(event.bead, 0.6);
        this.play("grab", 0.94, 0.14);
        buzz(8);
        break;
      case "stuck":
        // 못 박힌 구슬: 꿈쩍 않고 바르르 떤다
        strings.hop(event.bead, 0.5);
        this.play("pin", 0.95, 0.1);
        buzz(16);
        break;
      case "miss":
        // 빈 곳을 눌러도 답이 보인다
        this.sparkle(pressed.x, pressed.y, 5, "#8fa0e8", 0.5);
        break;
      case "drop":
        strings.hop(event.bead, 0.25);
        this.play("drop", 0.92, 0.16);
        break;
      case "tidy":
        this.tidy(round, event.left);
        break;
      case "snag":
        this.snag();
        break;
      case "solved":
        this.solved(round, event.isNeat, event.streak, isGoalOn);
        break;
      case "hint":
        sounds.play("tidy", 2);
        break;
      case "spot":
        sounds.play("tidy", 1.5);
        break;
      case "tell":
        this.told();
        break;
      case "swat":
        this.swatted(event.beads);
        break;
      case "shoo":
        paw.leave();
        if (event.isChased) this.chased();
        break;
      case "wind":
        hud.setDone(KNOTS.length);
        break;
      case "click":
        this.clicked(event.turns);
        break;
      default:
        break;
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 같은 소리도 칠 때마다 높이가 조금씩 다르다(low..low+range)
  private play(key: SoundKey, low: number, range: number) {
    const rate = low + Math.random() * range;
    this.parts.sounds.play(key, rate);
  }

  // 겹친 데가 줄었다: 남은 것이 적을수록 높은 음
  private tidy(round: Round, left: number) {
    const most = SCALE.length - 1,
      short = most - 1 - left,
      step = Math.max(0, short),
      note = SCALE[Math.min(most, step)];
    const rate = 2 ** (note / 12);
    this.parts.sounds.play("tidy", rate);
    const { held, beads } = round;
    if (held >= 0) this.sparkle(beads[held].x, beads[held].y, 6, SPARK, 0.9);
  }

  private snag() {
    this.puzzleLeft = PUZZLE_SECONDS;
    if (this.snagQuiet > 0) return;
    this.snagQuiet = SNAG_GAP;
    this.play("snag", 0.9, 0.25);
  }

  // 한 줄이 풀렸다: 줄을 퉁기고, 구슬마다 빛이 튀고, 사람이 번쩍 든다
  private solved(round: Round, isNeat: boolean, streak: number, isGoalOn: boolean) {
    const { sounds, hud, strings, stage } = this.parts;
    strings.pluck();
    const rise = round.stageAt % SCALE.length;
    const rate = 2 ** (SCALE[rise] / 12);
    sounds.play("ting", rate);
    const { beads } = LOOKS[round.knot.look];
    round.beads.forEach((bead, i) => {
      const color = beads[i % beads.length];
      this.sparkle(bead.x, bead.y, 9, color, 1.5);
    });
    stage.bump(0, 0.02);
    buzz(24);
    this.cheerLeft = CHEER_SECONDS;
    this.puzzleLeft = 0;
    this.isLearned = true;
    hud.frame.showTip(false);
    const done = round.stageAt + 1;
    if (isGoalOn) hud.setDone(done);
    else hud.setTally(done);
    if (!isNeat) return;
    const at = stage.project(0, 0.2, 0),
      text = streak >= 2 ? `PERFECT ×${streak}` : "PERFECT!";
    hud.pop(text, at);
  }

  // 고양이가 발을 내밀었다: 무엇을 하면 되는지 발 옆에 써 준다
  private told() {
    const { paw, sounds, stage, hud } = this.parts;
    paw.tell();
    sounds.play("meow");
    const at = stage.project(CAT_X, 0.3, CAT_Y);
    hud.pop(TAP_THE_PAW_TEXT, at, 1900);
  }

  // 발을 눌러 고양이를 쫓았다
  private chased() {
    const { sounds, stage, hud } = this.parts;
    sounds.play("meow", 1.5);
    sounds.play("pin", 1.3);
    this.sparkle(CAT_X, CAT_Y, 10, SPARK, 1.4);
    buzz(14);
    this.cheerLeft = CHEER_SECONDS * 0.6;
    const at = stage.project(CAT_X, 0.3, CAT_Y);
    hud.pop("NICE!", at);
  }

  private swatted(beads: readonly number[]) {
    const { paw, sounds, strings, stage, hud } = this.parts;
    paw.swipe();
    sounds.play("swat");
    for (const bead of beads) strings.hop(bead, 1);
    stage.bump(-0.03, 0);
    buzz(40);
    this.startleLeft = STARTLE_SECONDS;
    const at = stage.project(0.3, 0.25, 0.1);
    hud.pop(MEOW_TEXT, at);
  }

  private clicked(turns: number) {
    const done = turns / WIND_TURNS,
      rate = 0.8 + done * 0.9;
    this.parts.sounds.play("click", rate);
    const { hub } = this.parts.coil;
    this.sparkle(hub.x, hub.z, 3, SPARK, 0.8);
    buzz(6);
  }
}
