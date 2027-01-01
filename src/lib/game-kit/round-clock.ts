import type { GameHost } from "@/activities/game";
import { recordLine, recordText } from "@/lib/game-labels";

import type { GameFrame } from "./frame";
import { recordSeconds } from "./frame";

/** 깬 판의 기록과, 끝 화면에 적을 글 */
export interface RoundRecord {
  seconds: number;
  /** 이번 판 전까지의 내 최고(초). 깬 적이 없으면 undefined */
  before: number | undefined;
  title: string;
  extra: string;
}

/** 아직 깬 적이 없을 때의 기록 */
export const NO_RECORD: RoundRecord = { seconds: 0, before: undefined, title: "", extra: "" };

/** 한 판의 시계. 벽시계로 잰다 — 화면을 떠난 시간도 흐른다(서버도 그렇게 잰다) */
export class RoundClock {
  private startedAt: number | null = null;

  constructor(
    private readonly host: Pick<GameHost, "best" | "onRound">,
    private readonly frame: Pick<GameFrame, "setClock">,
  ) {}

  get isRunning(): boolean {
    return this.startedAt !== null;
  }

  /** 지금까지 걸린 시간(초). 꺼져 있으면 null */
  get seconds(): number | null {
    return this.startedAt === null ? null : (performance.now() - this.startedAt) / 1000;
  }

  /** 켜고, 틀에 판이 시작됐다고 알린다. 목표 없이 노는 판은 알리지 않는다 */
  start(isCounted = true) {
    this.startedAt = performance.now();
    if (isCounted) this.host.onRound();
  }

  /** 끈다(새 판을 차릴 때) */
  reset() {
    this.startedAt = null;
  }

  /** 벌로 시간을 더한다 */
  fine(ms: number) {
    if (this.startedAt !== null) this.startedAt -= ms;
  }

  /** 도는 중이면 지금 시간을 화면에 적는다 */
  show() {
    const { seconds } = this;
    if (seconds !== null) this.frame.setClock(seconds);
  }

  /** 멈추고 기록을 준다. 틀에 깼다고 알리기(onClear) 전에 부른다 — 알리고 나면 이번 기록이 곧 최고다 */
  stop(): RoundRecord {
    const now = performance.now(),
      elapsed = now - (this.startedAt ?? now),
      seconds = recordSeconds(elapsed),
      before = this.host.best();
    this.startedAt = null;
    this.frame.setClock(seconds);
    return {
      seconds,
      before,
      title: recordText(seconds),
      extra: recordLine(seconds, before) ?? "",
    };
  }
}
