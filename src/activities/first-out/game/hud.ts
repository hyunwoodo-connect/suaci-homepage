import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK } from "@/lib/game-kit/theme";

import { FLOORS } from "./rules";

/** 조작 안내 한 줄 — 어떤 날의 어떤 순간인지부터 */
const TIP = "퇴근길, 내 차 앞에 이중주차 — 밀어서 빼요";

/** 게임 위에 얹는 표시: 같이 쓰는 틀 + 위 판의 층 이름과 차단기 수(점) */
export class Hud {
  readonly frame: GameFrame;
  private readonly floor: HTMLElement;
  private readonly dots: HTMLElement[] = [];

  constructor(parent: HTMLElement, on: FrameHandlers) {
    // 소리는 에셋 단계에서 붙인다 — 그때 Sounds 의 끄기 값을 넘긴다
    this.frame = new GameFrame(parent, TIP, false, on);
    const goal = document.createElement("span");
    Object.assign(goal.style, { display: "flex", alignItems: "center", gap: "6px" });
    this.floor = add(goal, "span", { fontSize: "15px", fontWeight: "700", marginRight: "2px" });
    for (let k = 0; k < FLOORS.length; k += 1) {
      const dot = add(goal, "span", {
        width: "10px",
        height: "10px",
        borderRadius: "50%",
        border: `2px solid ${INK}`,
        boxSizing: "border-box",
        transition: "background .2s",
      });
      this.dots.push(dot);
    }
    this.frame.pill.prepend(goal);
  }

  /** 지금 층과 지금까지 연 차단기의 수. floorAt 이 null 이면 층 표시를 감춘다(목표 없이 계속 놀 때) */
  setFloor(floorAt: number | null, opened: number) {
    this.floor.textContent = floorAt === null ? "" : FLOORS[floorAt].name;
    for (const [at, dot] of this.dots.entries()) {
      dot.style.display = floorAt === null ? "none" : "block";
      dot.style.background = at < opened ? INK : "transparent";
    }
  }
}
