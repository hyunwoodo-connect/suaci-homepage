import type { Sounds } from "@/lib/game-kit/sound";
import { say } from "@/lib/game-words";

import type { Bits } from "./bits";
import type { Pest } from "./course";
import * as FX from "./effects";
import type { Hud } from "./hud";
import type { Island } from "./island";
import type { Approach, Descent } from "./landing";
import { GLIDE_SECONDS, LAND_Y, SKID_SECONDS, descentAt, planApproach } from "./landing";
import { smooth } from "./motion";
import type { Pests } from "./pests";
import type { Stage } from "./stage";

// 끝 장면: 섬에 내려 비행기에서 내려서면, 뒤늦게 따라온 말풍선 하나가 묻는다 — say({ ko: "잠깐 통화 돼요?", en: "Got a minute?", ja: "ちょっと電話いい？" })
// 대답은 say({ ko: "비행기 모드예요", en: "I'm in airplane mode", ja: "機内モードです" }). 말풍선은 바다에 퐁당 빠지고 끝 화면이 뜬다. 깬 적 있는 사람은 눌러서 넘긴다

/** 내려선 뒤의 차례(초, 다 선 때부터): 내려서기 · 말풍선 도착 · 대답 · 퐁당 · 끝 화면 · 랜덤박스 */
const HOP_AT = 0.15,
  VISIT_AT = 0.7,
  ASK_AT = 1.2,
  REPLY_AT = 2,
  DROP_AT = 3.9,
  ENDING_AT = 4.6,
  ENDING_SECONDS = 2.6;
/** 끝 화면을 눌러 닫을 수 있게 되는 때(초, 뜬 뒤) */
const CLOSE_FROM = 0.5;

/** 끝 화면에 적을 것 */
export interface Ending {
  note: string;
  title: string;
  extra: string;
}

/** 끝 장면을 여는 값 */
export interface FinaleStart {
  x: number;
  y: number;
  speed: number;
  /** 깬 적 있는 사람 — 눌러서 넘길 수 있다 */
  canSkip: boolean;
  ending: Ending;
}

/** 끝 장면이 쓰는 것들 */
export interface FinaleParts {
  stage: Stage;
  hud: Hud;
  pests: Pests;
  bits: Bits;
  island: Island;
  sounds: Sounds<"land" | "plop" | "ping" | "boing">;
  onFinished(): void;
}

/** 끝 장면 */
export class Finale {
  /** 모래에 닿았다 · 비행기에서 내려섰다 · 대답하는 중이다 */
  isDown = false;
  isOff = false;
  isReplying = false;
  private approach: Approach | null = null;
  private ending: Ending | null = null;
  private canSkip = false;
  private time = 0;
  /** 끝 화면이 뜬 때(초, 아직이면 -1) */
  private shownAt = -1;
  private isFinished = false;
  private isAsked = false;
  private isReplied = false;
  private isDropped = false;
  /** 뒤늦게 따라온 말풍선 */
  // 번호가 3의 배수라 첫 말(say({ ko: "잠깐 통화 돼요?", en: "Got a minute?", ja: "ちょっと電話いい？" }))이 적힌다
  private readonly visitor: Pest = { id: 900_000, x: 0, y: 0, kind: "chat" };
  private readonly visitors: Pest[] = [];

  constructor(private readonly parts: FinaleParts) {}

  /** 새 판 */
  reset() {
    this.approach = null;
    this.ending = null;
    this.isDown = false;
    this.isOff = false;
    this.isReplying = false;
    this.visitors.length = 0;
  }

  /** 내리기 시작한다 */
  start(start: FinaleStart) {
    this.approach = planApproach(start.x, start.y, start.speed);
    this.ending = start.ending;
    this.canSkip = start.canSkip;
    this.time = 0;
    this.shownAt = -1;
    this.isFinished = false;
    this.isAsked = false;
    this.isReplied = false;
    this.isDropped = false;
    this.isDown = false;
    this.isOff = false;
    this.visitors.length = 0;
    this.parts.island.place(this.approach.stopAt);
  }

  /** dt(초)만큼 흐른다. 비행기의 자리를 돌려준다 */
  step(dt: number): Descent {
    const { approach } = this;
    if (!approach) return { x: 0, y: LAND_Y, slope: 0, isDown: true, isStopped: true };
    this.time += dt;
    const descent = descentAt(approach, this.time);
    if (descent.isDown && !this.isDown) this.touchDown(descent);
    this.isDown = descent.isDown;
    const since = this.time - GLIDE_SECONDS - SKID_SECONDS;
    this.isOff = since > HOP_AT;
    this.visit(since, descent);
    this.isReplying = this.isReplied && !this.isDropped && this.shownAt < 0;
    if (this.shownAt < 0 && since > ENDING_AT) this.showEnding();
    if (this.shownAt >= 0 && this.time - this.shownAt > ENDING_SECONDS) this.finish();
    return descent;
  }

  /** 눌렀다: 깬 적 있는 사람은 끝 화면으로, 끝 화면에서는 랜덤박스로 넘긴다 */
  skip() {
    if (!this.canSkip || !this.approach) return;
    if (this.shownAt < 0) {
      // 섬에 내려선 그림까지는 건너뛰어 보여 준다
      const landed = GLIDE_SECONDS + SKID_SECONDS + HOP_AT + 0.05;
      this.time = Math.max(this.time, landed);
      this.showEnding();
    } else if (this.time - this.shownAt > CLOSE_FROM) this.finish();
  }

  /** 뒤늦게 온 말풍선을 그린다 */
  paint(time: number, dt: number) {
    if (this.visitors.length > 0)
      this.parts.pests.update(this.visitors, this.visitor.x, 0, time, dt);
  }

  /* ─── 내부 ─────────────────────────── */

  private touchDown(descent: Descent) {
    const { sounds, bits, stage } = this.parts;
    sounds.play("land");
    const sand = { ...FX.SANDY, along: 2 },
      ground = LAND_Y - 0.4;
    bits.burst(descent.x, ground, 0, sand);
    stage.bump(0.5);
  }

  // 말풍선이 날아와 묻고, 대답을 듣고, 바다에 빠진다
  private visit(since: number, descent: Descent) {
    const { hud, stage, pests, sounds, bits } = this.parts,
      { visitor } = this;
    if (since < VISIT_AT || this.isDropped || this.shownAt >= 0) return;
    if (this.visitors.length === 0) {
      this.visitors.push(visitor);
      sounds.play("ping");
    }
    const flown = (since - VISIT_AT) / 0.6,
      arrived = smooth(flown);
    visitor.x = descent.x + 6.5 - arrived * 6.1;
    visitor.y = 5.4 - arrived * 2.2;
    const above = visitor.y + 0.75,
      askAt = stage.project(visitor.x, above);
    if (since > ASK_AT && !this.isAsked) {
      this.isAsked = true;
      // 3D 글씨는 넓은 화면에서 작다 — 묻는 말도 화면 글씨로 같이 띄운다
      hud.talk(
        "ask",
        say({ ko: "잠깐 통화 돼요?", en: "Got a minute?", ja: "ちょっと電話いい？" }),
        askAt.x,
        askAt.y,
      );
    }
    if (since > REPLY_AT && !this.isReplied) {
      this.isReplied = true;
      const headX = descent.x - 0.2,
        headY = LAND_Y + 1.55,
        at = stage.project(headX, headY, 1.15);
      hud.talk(
        "reply",
        say({ ko: "비행기 모드예요", en: "I'm in airplane mode", ja: "機内モードです" }),
        at.x,
        at.y,
      );
      hud.wilt();
      sounds.play("boing", 1.2);
    }
    // 대답을 들은 말풍선은 풀이 죽어 천천히 가라앉는다
    if (this.isReplied) visitor.y -= (since - REPLY_AT) * 0.35;
    if (since < DROP_AT) return;
    this.isDropped = true;
    this.visitors.length = 0;
    hud.hush();
    pests.fling(visitor, 0, 2.2, 1.5);
    sounds.play("plop");
    const splashAt = visitor.x + 1.6;
    bits.burst(splashAt, -0.7, 0.5, FX.SPLASH);
  }

  private showEnding() {
    if (!this.ending) return;
    this.shownAt = this.time;
    this.visitors.length = 0;
    this.parts.hud.hush();
    const { note, title, extra } = this.ending;
    this.parts.hud.frame.showEnding(note, title, 46, extra);
  }

  private finish() {
    if (this.isFinished) return;
    this.isFinished = true;
    this.parts.onFinished();
  }
}
