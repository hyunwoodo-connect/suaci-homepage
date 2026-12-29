import type { Demo } from "./demo";
import type { Dir } from "./room";
import type { Run, RunEvent } from "./run";

// 게임(Game)이 화면(3D 무대)에 시키는 것. 판정과 틀의 약속은 Game 이, 그리기와 소리는 이쪽이 한다 —
// 테스트는 아무것도 그리지 않는 화면을 끼워 약속만 본다

/** 이번 프레임 */
export interface ViewFrame {
  dt: number;
  run: Run;
  /** 그려지는 청소기의 자리(칸 단위, 소수) */
  robotX: number;
  robotY: number;
  /** 첫 손짓을 기다리는 동안의 시연(아니면 null) */
  demo: Demo | null;
  /** 배우는 동안 서서 기다릴 때 귀띔할 쪽(방의 쪽) */
  hint: Dir | null;
  /** 충전대에 닿아 잠든 정도(0..1)와 화면이 다가간 정도(0..1) */
  sleep: number;
  zoom: number;
}

/** 화면 */
export interface View {
  /** 방을 옆에서 보는가(눕힌 화면) */
  readonly isTurned: boolean;
  setMuted(isMuted: boolean): void;
  resize(): void;
  /** 새 판이 깔렸다 */
  deal(run: Run): void;
  /** 방의 dir 쪽으로 밀었다(isHeld: 예약돼 꺾이기를 기다린다) */
  pushed(dir: Dir, isHeld: boolean): void;
  /** 판정에서 일어난 일 */
  react(event: RunEvent, run: Run): void;
  draw(frame: ViewFrame): void;
  /** 칸의 자리(소수) → 캔버스의 자리(px) */
  screenOf(x: number, y: number): { x: number; y: number };
  dispose(): void;
}
