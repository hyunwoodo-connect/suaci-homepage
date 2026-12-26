// 깬 뒤의 차례: 벌떡 앉고 → 일력의 어제 장이 떨어지고 → 도로 눕고 → 끝 화면 → 랜덤박스.
// 이 기기에서 깬 적이 있는 사람은 화면을 눌러 끝 화면으로 건너뛸 수 있다. 무엇을 할 때인지만 알려 주고, 하는 것은 Game 이다

/** 깬 뒤(초)의 때 */
export const ENDING = { sit: 0.55, tear: 1.15, lie: 2.85, show: 3.7, finish: 6 } as const;
/** 마지막 알람을 끈 손이 한 번 더 닿아도 건너뛰지 않게, 이만큼(초)은 지나야 건너뛴다 */
const SKIP_AFTER = 0.5;
/** 건너뛴 뒤 끝 화면을 보여 주는 시간(초) */
const SKIPPED_SHOW = 1;

/** 이번 걸음에 할 일 */
export interface FinaleCues {
  /** 일력의 어제 장을 뜯는다(소리와 함께) */
  tear: boolean;
  /** 끝 화면을 편다 */
  show: boolean;
  /** 다 보여 줬다 — 랜덤박스로 */
  finish: boolean;
}

/** 깬 뒤의 차례 */
export class Finale {
  private hasTorn = false;
  private hasShown = false;
  private hasFinished = false;
  private finishAt: number = ENDING.finish;

  /** 끝 화면이 펴졌나 */
  get isShown(): boolean {
    return this.hasShown;
  }

  /** 새 판 */
  reset() {
    this.hasTorn = false;
    this.hasShown = false;
    this.hasFinished = false;
    this.finishAt = ENDING.finish;
  }

  /** 깬 뒤 time 초: 지금 할 일(저마다 한 번씩만 참이다) */
  step(time: number): FinaleCues {
    const cues = {
      tear: !this.hasTorn && time > ENDING.tear,
      show: !this.hasShown && time > ENDING.show,
      finish: !this.hasFinished && time >= this.finishAt,
    };
    this.hasTorn ||= cues.tear;
    this.hasShown ||= cues.show;
    this.hasFinished ||= cues.finish;
    return cues;
  }

  /** 건너뛰기: 깬 뒤 time 초에 화면을 눌렀다. 건너뛰면 옮겨 갈 때(초)를, 아니면 null 을 돌려준다 */
  skip(time: number): number | null {
    if (this.hasShown || time < SKIP_AFTER) return null;
    this.finishAt = ENDING.show + SKIPPED_SHOW;
    return ENDING.show;
  }
}
