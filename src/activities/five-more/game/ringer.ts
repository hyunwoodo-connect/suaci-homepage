import type { Round } from "./round";

// 울리는 것들이 번갈아 운다: 여럿이 울릴수록 촘촘히, 알람마다 음높이가 다르다

/** 울리는 소리의 사이(초) */
const RING_GAP = 0.46;

/** 이번에 울 소리 */
export interface Ring {
  voice: "ring" | "buzz";
  rate: number;
}

/** 울림의 박자 */
export class Ringer {
  private waitLeft = 0;
  private turn = 0;

  /** 새로 솟거나 다시 울리면 바로 운다 */
  hurry() {
    this.waitLeft = 0;
  }

  /** 한 걸음(dt 초): 지금 울 소리가 있으면 돌려준다 */
  step(round: Round, dt: number): Ring | null {
    this.waitLeft -= dt;
    if (this.waitLeft > 0 || round.mode === "wait") return null;
    const ringing = round.things.filter((thing) => thing.kind !== "cat" && thing.state === "ring");
    if (ringing.length === 0) return null;
    this.turn += 1;
    const thing = ringing[this.turn % ringing.length];
    this.waitLeft = RING_GAP / Math.sqrt(ringing.length);
    return { voice: thing.kind === "phone" ? "buzz" : "ring", rate: 0.92 + (thing.id % 4) * 0.09 };
  }
}
