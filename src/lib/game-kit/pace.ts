// 폰이 화면을 제때 그리고 있나. 그림을 모른다(three 를 부르지 않는다)

/** 이만큼(장) 모아서 한 번 잰다 · 이보다 오래(ms) 걸리면 느리다 · 이보다 길면 탭을 가린 것이라 세지 않는다 */
const FRAMES = 90,
  SLOW_MS = 24,
  AWAY_MS = 250;
/** 낮출 수 있는 배율의 차례 */
const RATIOS = [1.5, 1.2, 1] as const;

/** 그린 때를 모아 느린지 알려 준다 */
export class Pace {
  private last = 0;
  private gaps: number[] = [];

  /** 지금(ms) 한 장 그린다. 모은 장의 가운데 값이 느리면 true — 그 뒤 새로 모은다 */
  isSlow(now: number): boolean {
    const gap = now - this.last;
    // 한 장을 여러 번에 나눠 그리는 게임이 있다 — 같은 장의 두 번째 그리기는 세지 않는다
    if (gap < 3) return false;
    this.last = now;
    if (gap > AWAY_MS) return false;
    this.gaps.push(gap);
    if (this.gaps.length < FRAMES) return false;
    const ordered = this.gaps.sort((a, b) => a - b),
      middle = ordered[FRAMES / 2];
    this.gaps = [];
    return middle > SLOW_MS;
  }
}

/** 한 단계 낮은 화면 배율. 더 낮출 데가 없으면 그대로 */
export function lowerRatio(ratio: number): number {
  return RATIOS.find((each) => each < ratio) ?? ratio;
}
