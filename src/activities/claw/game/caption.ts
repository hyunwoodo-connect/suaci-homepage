import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 게임 위에 뜨는 말은 늘 하나다: 판정·점수·단계 이름이 알약 하나를 나눠 쓴다.
// 점수는 이어 들어오는 만큼 숫자만 바뀌고, 단계 이름은 앞의 말이 사라진 뒤에 뜬다

/** 판정 · 점수 · 단계 이름이 떠 있는 시간(ms) */
const LINGER = { note: 640, score: 950, stage: 1100 } as const;

type Rank = keyof typeof LINGER;

interface Line {
  text: string;
  x: number;
  y: number;
  rank: Rank;
  isLoud: boolean;
}

/** 말 하나 */
export class Caption {
  private readonly pill: HTMLElement;
  private now: Line | null = null;
  private until = 0;
  private next: Line | null = null;
  private sum = 0;
  private fade: Animation | null = null;

  constructor(private readonly root: HTMLElement) {
    this.pill = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "4px 13px",
      borderRadius: "999px",
      fontWeight: "800",
      whiteSpace: "nowrap",
      opacity: "0",
    });
  }

  reset() {
    this.now = null;
    this.next = null;
    this.until = 0;
    this.fade?.cancel();
  }

  /** 판정(MISS·GOOD …). 점수나 단계 이름이 떠 있으면 띄우지 않는다. isLoud 는 무엇이든 밀어낸다 */
  note(text: string, x: number, y: number, isLoud = false) {
    const rank = this.live?.rank;
    if (!isLoud && rank && rank !== "note") return;
    this.show({ text, x, y, rank: "note", isLoud });
  }

  /** 통에 든 값. 이어 들어오면 더한 수로 바뀐다 */
  score(worth: number, combo: number, x: number, y: number) {
    this.sum = this.live?.rank === "score" ? this.sum + worth : worth;
    const text = combo > 2 ? `+${this.sum} COMBO ×${combo}` : `+${this.sum}`;
    this.show({ text, x, y, rank: "score", isLoud: true });
  }

  /** 단계 이름: 지금 뜬 말이 사라지기를 기다린다 */
  stage(text: string, x: number, y: number) {
    this.next = { text, x, y, rank: "stage", isLoud: true };
  }

  /** 장마다: 기다리던 단계 이름을 띄운다 */
  tick() {
    if (!this.next || this.live) return;
    const line = this.next;
    this.next = null;
    this.show(line);
  }

  /* ─── 내부 ─────────────────────────── */

  private get live(): Line | null {
    return performance.now() < this.until ? this.now : null;
  }

  private show(line: Line) {
    const { text, x, y, rank, isLoud } = line,
      { pill } = this,
      isSame = this.live?.rank === rank,
      duration = LINGER[rank],
      size = rank === "stage" ? 28 : isLoud ? 22 : 18;
    this.now = line;
    this.until = performance.now() + duration;
    pill.textContent = text;
    style(pill, {
      fontSize: `${size * (isPcScreen(this.root) ? 1.35 : 1)}px`,
      background: isLoud ? LIME : INK,
      color: isLoud ? INK : LIME,
    });
    const half = pill.offsetWidth / 2,
      room = this.root.clientWidth - half - 10,
      capped = Math.min(room, x),
      least = half + 10,
      left = Math.max(least, capped) - half,
      top = Math.max(70, y),
      at = `translate(${left}px, ${top}px)`,
      from = isSame || REDUCED_MOTION ? 1.12 : 0.5;
    this.fade?.cancel();
    this.fade = pill.animate(
      [
        { transform: `${at} scale(${from})`, opacity: 1 },
        { transform: `${at} scale(1)`, opacity: 1, offset: 0.16 },
        { transform: `${at} scale(1)`, opacity: 1, offset: 0.8 },
        { transform: `${at} scale(.9)`, opacity: 0 },
      ],
      { duration, easing: "ease-out" },
    );
  }
}
