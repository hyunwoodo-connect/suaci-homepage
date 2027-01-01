/** 화면이 그려질 때마다 부른다. 멈춘 뒤에는 다시 부르지 않는다 */
export class Loop {
  private raf = 0;
  private last = 0;
  private hasStopped = false;

  /** elapsed: 지난 장부터 흐른 시간(초). 화면을 떠났다 오면 길다 — 얼마까지 셈할지는 게임이 정한다. now: 이 장의 시각(ms) */
  constructor(private readonly onFrame: (elapsed: number, now: number) => void) {}

  get isStopped(): boolean {
    return this.hasStopped;
  }

  start() {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.hasStopped = true;
    cancelAnimationFrame(this.raf);
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    // 첫 장의 시각은 기다리던 사이에 찍혀 last 보다 이를 수 있다
    const waited = now - this.last,
      elapsed = Math.max(0, waited) / 1000;
    this.last = now;
    this.onFrame(elapsed, now);
  };
}
