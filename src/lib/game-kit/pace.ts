// 폰이 화면을 제때 그리나 보고 화면 배율을 정한다. 그림을 모른다(three 를 부르지 않는다)

/** 이만큼(장) 모아서 한 번 잰다 · 이보다 오래(ms) 걸리면 느리다 · 이보다 길면 탭을 가린 것이라 세지 않는다 */
const FRAMES = 90,
  SLOW_MS = 24,
  AWAY_MS = 250;
/** 낮춘 뒤의 시간이 앞의 이 몫보다 짧아야 나아진 것이다 */
const GAIN = 0.9;
/** 낮출 수 있는 배율의 차례 */
const RATIOS = [1.5, 1.2, 1] as const;

/**
 * 화면 배율. 줄곧 느리면 한 단계씩 낮춘다 — 조금 흐려지는 것이 끊기는 것보다 낫다.
 * 낮춰도 빨라지지 않으면(절전으로 30장에 묶인 폰) 처음 배율로 돌리고 다시는 건드리지 않는다
 */
export class Sharpness {
  ratio: number;
  private last = 0;
  private gaps: number[] = [];
  private before: number | null = null;
  private isSettled = false;

  /** top: 처음 배율 */
  constructor(private readonly top: number) {
    this.ratio = top;
  }

  /** 지금(ms) 한 장 그린다. 배율이 바뀌었으면 true */
  tick(now: number): boolean {
    const gap = now - this.last;
    this.last = now;
    if (this.isSettled || gap > AWAY_MS) return false;
    this.gaps.push(gap);
    if (this.gaps.length < FRAMES) return false;
    const ordered = this.gaps.sort((a, b) => a - b),
      middle = ordered[FRAMES / 2];
    this.gaps = [];
    return this.judge(middle);
  }

  /* ─── 내부 ─────────────────────────── */

  private judge(middle: number): boolean {
    if (middle <= SLOW_MS) return false;
    const was = this.ratio,
      isUseless = this.before !== null && middle > this.before * GAIN,
      lower = RATIOS.find((each) => each < was);
    // 한 단계도 나아지지 않았으면 배율 탓이 아니다
    if (isUseless && this.isFirstStep()) this.ratio = this.top;
    else if (!isUseless && lower) this.ratio = lower;
    this.isSettled = isUseless || !lower;
    this.before = middle;
    return this.ratio !== was;
  }

  private isFirstStep(): boolean {
    return this.ratio === RATIOS.find((each) => each < this.top);
  }
}
