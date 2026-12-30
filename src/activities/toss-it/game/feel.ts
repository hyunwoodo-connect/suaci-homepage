import type * as THREE from "three";

import type { Sounds } from "@/lib/game-kit/sound";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import type { SOUNDS } from "./assets";
import type { Bin } from "./bin";
import type { Cat } from "./cat";
import type { Hero, HeroAct } from "./hero";
import type { Hud } from "./hud";
import { CONFETTI, PAPER } from "./palette";
import type { Papers } from "./paper";
import type { Round, RoundEvent } from "./round";
import type { Sparks } from "./sparks";
import type { Stage } from "./stage";
import { goalWord, missWord } from "./words";

// 화면에 나가는 말
const MEOW_TEXT = say({ ko: "야옹!", en: "Meow!", ja: "ニャー！" });

// 손맛: 판정에서 일어난 일 하나하나에 소리·조각·흔들림·몸짓·한마디로 답한다.
// 들어가면 통이 꿀꺽 삼키고 색종이가 솟고, 테두리에 맞으면 통이 비틀거리고, 빗나가면 축 늘어진다

/** 골이 들어간 순간 잠깐 멈추는 시간(초) */
const HIT_STOP = 0.045;
/** 기뻐하고 아쉬워하는 몸짓의 길이(초) */
const CHEER_SECONDS = 0.6,
  GROAN_SECONDS = 0.3;

type SoundKey = keyof (typeof SOUNDS)["volumes"];

/** 답하는 데 쓰는 것들 */
export interface FeelParts {
  sounds: Sounds<SoundKey>;
  stage: Stage;
  bin: Bin;
  papers: Papers;
  sparks: Sparks;
  hud: Hud;
  /** 고양이는 늦게 온다(모델을 받아야) */
  cat: () => Cat | null;
}

/** 손맛 */
export class Feel {
  /** 기뻐하거나 아쉬워하는 중이면 그 몸짓과 남은 시간(초) */
  mood: { act: HeroAct; left: number } = { act: "hold", left: 0 };
  /** 골의 순간에 멈춰 있을 남은 시간(초) */
  freeze = 0;

  constructor(private readonly parts: FeelParts) {}

  /** 처음부터(한 번 더) */
  rest() {
    this.mood.left = 0;
    this.freeze = 0;
  }

  /** 던졌다 */
  toss(hero: Hero) {
    this.mood.left = 0;
    hero.toss();
    const rate = 0.92 + Math.random() * 0.2;
    this.parts.sounds.play("whoosh", rate);
  }

  /** 새 종이를 구긴다 */
  crumple() {
    const rate = 0.9 + Math.random() * 0.25;
    this.parts.sounds.play("crumple", rate);
  }

  /** 날다가 부딪혔다. at: 부딪힌 자리, (dx, dz): 통 한가운데에서 벗어난 쪽 */
  bump(what: "rim" | "side" | "wall" | "cat", at: THREE.Vector3, dx: number, dz: number) {
    const { sounds, bin, sparks, stage } = this.parts;
    const rate = 0.9 + Math.random() * 0.25;
    if (what === "rim" || what === "side") {
      const pitch = what === "rim" ? rate : rate * 0.7;
      sounds.play("rim", pitch);
      bin.clank(dx, dz);
      sparks.burst(at, { count: 9, colors: [PAPER], spread: 1.2, rise: 1.6, size: 0.04 });
      stage.bump(0.18);
    }
    if (what === "wall") sounds.play("floor", 0.75);
    if (what !== "cat") return;
    const cat = this.parts.cat();
    sounds.play("meow", rate);
    cat?.bonk();
    stage.bump(0.3);
    sparks.burst(at, { count: 8, colors: [PAPER], spread: 1.4, rise: 2, size: 0.04 });
    if (cat) this.sayAt(MEOW_TEXT, cat.head, false);
  }

  /** 고양이의 예고가 시작됐다: 벌떡 일어나고 짧게 운다 */
  alarm() {
    const cat = this.parts.cat();
    if (!cat) return;
    cat.perk();
    this.parts.sounds.play("meow", 1.7);
  }

  /** 고양이 머리 위의 "!": 뛰어들 참인 동안 내내 보인다. 종이가 나는 중에는 미룬다 — 골의 한마디와 겹치지 않게
   *  (나는 동안에는 어차피 던질 수 없고, 내려앉는 대로 다시 뜬다) */
  warn(isOn: boolean) {
    const cat = this.parts.cat();
    const at = isOn && cat ? this.parts.stage.project(cat.head) : null;
    this.parts.hud.showAlert(at);
  }

  /** 골 */
  score(round: Round, { combo, style, ball }: Extract<RoundEvent, { type: "goal" }>, hero: Hero) {
    const { sounds, bin, papers, sparks, stage, hud } = this.parts;
    // 연속일수록 '쏙' 소리가 한 음씩 올라간다
    const streak = combo - 1,
      step = Math.min(streak, 8),
      rate = Math.pow(1.06, step),
      heat = combo / 5,
      power = Math.min(1, heat);
    sounds.play("in", rate);
    if (combo >= 3) sounds.play("combo", rate);
    bin.gulp(power);
    papers.swallow(ball, round.target);
    const bits = 20 + combo * 5,
      count = Math.min(48, bits),
      shake = 0.22 + 0.2 * power;
    sparks.burst(bin.mouth, { count, colors: CONFETTI, spread: 1.7, rise: 3.6, size: 0.085 });
    stage.bump(shake);
    if (!REDUCED_MOTION) this.freeze = HIT_STOP;
    this.mood = { act: "cheer", left: CHEER_SECONDS };
    if (combo >= 3) hero.twirl(1);
    hud.setCount(round.made, true);
    hud.setStreak(combo);
    const word = goalWord(style, combo);
    this.sayAt(word, bin.mouth, true);
    if (typeof navigator.vibrate === "function") navigator.vibrate(12);
  }

  /** 빗나갔다. at: 한마디가 뜰 자리 */
  miss(round: Round, { ball, isNear }: Extract<RoundEvent, { type: "miss" }>, at: THREE.Vector3) {
    const { sounds, papers, hud } = this.parts;
    papers.drop(ball);
    const rate = 0.85 + Math.random() * 0.3;
    sounds.play("floor", rate);
    if (isNear) sounds.play("oops", rate);
    this.mood = { act: "groan", left: isNear ? GROAN_SECONDS * 1.4 : GROAN_SECONDS };
    hud.setStreak(0);
    const word = missWord(isNear);
    this.sayAt(word, at, false);
  }

  /** 다 넣었다: 크게 터뜨린다 */
  win(hero: Hero) {
    const { sounds, sparks, bin } = this.parts;
    this.freeze = 0;
    this.mood = { act: "cheer", left: 9 };
    hero.twirl(2);
    sounds.play("win");
    sparks.burst(bin.mouth, { count: 70, colors: CONFETTI, spread: 2.6, rise: 5, size: 0.085 });
  }

  /* ─── 내부 ─────────────────────────── */

  private sayAt(text: string, at: THREE.Vector3, isGood: boolean) {
    const spot = this.parts.stage.project(at);
    this.parts.hud.say(text, spot, isGood);
  }
}
