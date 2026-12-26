// 깬 뒤의 차례: 만세 → 새 택배가 떨어진다 → 쿵, 아바타가 굳었다가 상자를 내려다본다 → 끝 화면 → 박스로.
// 시간만 센다 — 무엇을 보여 줄지는 Game 이 한다

/** 끝 장면에서 차례로 일어나는 일: 택배가 떨어지기 시작 · 바닥에 닿음 · 끝 화면 · 박스로 넘어감 */
export type Beat = "drop" | "thud" | "ending" | "finished";

/** 깬 뒤 그 일이 일어나는 때(초). 닿은 뒤 끝 화면까지 2초 넘게 상자를 보여 준다 */
const BEATS: readonly (readonly [Beat, number])[] = [
  ["drop", 1.5],
  ["thud", 1.83],
  ["ending", 4.1],
  ["finished", 6.5],
];
/** 쿵 한 뒤 이만큼은 놀라 굳어 있다(초) */
const SHOCK_SECONDS = 0.45;

/** 깬 직후의 손짓은 넘기기가 아니다 — 이어서 밀던 손이다(초) */
const SKIP_FROM = 0.6;

/** 끝 장면의 시계 */
export class Finale {
  private time = 0;
  /** 지나간 일의 수 */
  private passed = 0;

  /** 처음부터 */
  start() {
    this.time = 0;
    this.passed = 0;
  }

  /** dt 초가 흘렀다 → 이번에 일어난 일들 */
  step(dt: number): Beat[] {
    this.time += dt;
    const reached: Beat[] = [];
    while (this.passed < BEATS.length && this.time >= BEATS[this.passed][1]) {
      reached.push(BEATS[this.passed][0]);
      this.passed += 1;
    }
    return reached;
  }

  /** 넘긴다: 끝 화면이 아직이면 끝 화면으로, 떠 있으면 박스로(다음 step 이 알린다) */
  skip() {
    if (this.time < SKIP_FROM) return;
    const isEndingShown = this.passed >= 3,
      next = isEndingShown ? BEATS[3] : BEATS[2];
    this.time = Math.max(this.time, next[1]);
  }

  /** 아바타가 지금 하는 것: 만세 · 놀라 굳음 · 상자를 내려다봄 */
  get mood(): "cheer" | "frozen" | "stare" {
    const sinceThud = this.time - BEATS[1][1];
    if (sinceThud < 0) return "cheer";
    return sinceThud < SHOCK_SECONDS ? "frozen" : "stare";
  }
}
