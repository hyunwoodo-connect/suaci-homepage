import type { GameHost } from "@/activities/game";
import type { Sounds } from "@/lib/game-kit/sound";

import type { Hud } from "./hud";
import type { Cut, Stage } from "./stage";

// 끝 장면의 차례(깬 뒤 ms): 마지막 뭉치가 서랍에 들어간다 → 서랍을 가까이서 보고 탁 닫힌다 → 소파로 뛰어가 벌렁 눕는다
// → 고양이가 등받이 위로 올라온다 → 끝 화면 → 틀에 넘긴다(랜덤박스). 손이 급한 사람은 눌러서 넘긴다

/** 끝 장면의 때(깬 뒤 ms) */
const WIN_AT_MS = 800,
  CHEST_CUT_AT_MS = 900,
  SHUT_AT_MS = 1900,
  REST_AT_MS = 2500,
  CUDDLE_AT_MS = 3800,
  ENDING_AT_MS = 5000,
  FINISH_AFTER_MS = 2300;
/** 끝 장면을 눌러 넘길 수 있게 되는 때(깬 뒤 ms) — 마지막 양말을 누르던 손이 그대로 넘기지 않게 */
const SKIP_FROM_MS = 1600,
  FINISH_AFTER_SKIP_MS = 1200;
/** 목표 없이 놀 때: 서랍이 닫히고 새 판까지(ms) */
const AGAIN_AFTER_MS = 900;

/** 끝 화면에 띄울 기록 */
export interface FinaleResult {
  title: string;
  extra: string;
  tally: string;
}

/** 끝 장면에서 게임이 할 일 */
export interface FinaleScript {
  /** 서랍을 닫는다 */
  onShut(): void;
  /** 소파에 눕는다 */
  onRest(): void;
  /** 고양이가 곁으로 온다 */
  onCuddle(): void;
  /** 목표 없이 놀던 판이 끝났다: 새 판을 연다 */
  onAgain(): void;
}

/** 끝 장면 */
export class Finale {
  /** 깬 때(ms). 노는 중이면 null */
  private clearedAt: number | null = null;
  private result: FinaleResult | null = null;
  private isEndingShown = false;
  /** 소파에 누웠나(두 발에 짝 맞는 양말을 신는다) */
  isResting = false;

  constructor(
    private readonly host: GameHost,
    private readonly hud: Hud,
    private readonly stage: Stage,
    private readonly sounds: Sounds<"win" | "shut" | "mew">,
  ) {}

  /** 끝 장면 중인가(깼다) */
  get isOn(): boolean {
    return this.clearedAt !== null;
  }

  /** 새 판: 끝 장면을 거둔다(기다리던 일은 hud.clear 가 거둔다) */
  reset() {
    this.clearedAt = null;
    this.result = null;
    this.isEndingShown = false;
    this.isResting = false;
    removeEventListener("pointerdown", this.onSkip);
  }

  /** 깼다. result 가 null 이면 목표 없이 놀던 판이다(서랍만 닫고 새 판으로) */
  start(now: number, result: FinaleResult | null, script: FinaleScript) {
    const { frame } = this.hud;
    this.clearedAt = now;
    this.result = result;
    frame.after(SHUT_AT_MS, () => {
      script.onShut();
      this.sounds.play("shut");
      this.stage.bump(0.8);
    });
    if (!result) {
      frame.after(SHUT_AT_MS + AGAIN_AFTER_MS, () => script.onAgain());
      return;
    }
    frame.after(WIN_AT_MS, () => this.sounds.play("win"));
    frame.after(REST_AT_MS, () => {
      this.isResting = true;
      script.onRest();
    });
    frame.after(CUDDLE_AT_MS, () => {
      script.onCuddle();
      this.sounds.play("mew", 0.9);
    });
    frame.after(ENDING_AT_MS, () => this.showEnding(FINISH_AFTER_MS));
    // 끝 화면이 뜨면 손길이 캔버스가 아니라 그 위에 떨어진다 — 넘기기는 창에서 듣는다
    addEventListener("pointerdown", this.onSkip);
  }

  /** 끝 장면의 카메라: 서랍이 닫히는 것을 가까이서 보고, 소파로 간다(목표 없이 놀 때는 방을 그대로 본다) */
  cutAt(now: number): Cut | null {
    if (this.clearedAt === null || !this.result) return null;
    const since = now - this.clearedAt;
    if (since < CHEST_CUT_AT_MS) return null;
    return since < REST_AT_MS ? "chest" : "sofa";
  }

  dispose() {
    removeEventListener("pointerdown", this.onSkip);
  }

  /* ─── 내부 ─────────────────────────── */

  private showEnding(finishAfter: number) {
    const { result } = this;
    if (!result || this.isEndingShown) return;
    this.isEndingShown = true;
    this.hud.frame.showEnding(result.tally, result.title, 30, result.extra);
    this.hud.frame.after(finishAfter, () => this.host.onFinished());
  }

  // 손이 급한 사람은 끝 장면을 눌러 넘긴다 — 깬 직후의 누름은 마지막 양말을 누르던 손이라 받지 않는다
  private readonly onSkip = (event: PointerEvent) => {
    const isButton = event.target instanceof Element && event.target.closest("button") !== null;
    if (this.clearedAt === null || isButton) return;
    const sinceClear = performance.now() - this.clearedAt;
    if (sinceClear >= SKIP_FROM_MS) {
      // 넘겨도 누운 모습으로 끝난다
      this.showEnding(FINISH_AFTER_SKIP_MS);
    }
  };
}
