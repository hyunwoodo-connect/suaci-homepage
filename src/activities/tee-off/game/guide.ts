import { style } from "@/lib/game-kit/dom";
import { clamp, smooth } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Lens } from "./camera";
import type { Pull, Shot } from "./pull";
import type { Links } from "./rules";

// 하는 법을 보여 주는 손 그림: 처음에 한 번 당겼다 놓아 보이고(시연), 그 뒤로는 안 치고 있을 때 되풀이해 당긴다

/** 시연: 기다림 · 당기는 시간 · 멈춤(초) · 세기 */
const LESSON = { wait: 0.45, pull: 0.75, hold: 0.3, power: 0.5 } as const;
/** 손 그림이 다시 나오는 때(초): 아직 한 번도 안 쳤을 때 · 쳐 본 뒤 오래 쉴 때 · 톡 누르고 떼었을 때. rest: 되풀이 사이 */
const HINT = { first: 1.4, later: 7, tapped: 0.45, rest: 0.6 } as const;
/** 손이 시작하는 자리(공에서, px) — 얼굴을 안 가린다 */
const BESIDE = { x: 44, y: 30 } as const;
/** 손 그림의 키와 안내 글 사이의 틈(px) */
const TALL = 66;

/** 손 그림 */
export class Guide {
  /** 시연의 시간(초). 시연이 아니면 -1 */
  private lesson = -1;
  private hasTaught = false;
  /** 손이 쉰 시간 · 손 그림이 나오는 때(초) */
  private idle = 0;
  private hintAt: number = HINT.first;

  constructor(
    private readonly hand: HTMLElement,
    private readonly tip: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly lens: Lens,
    private readonly pull: Pull,
  ) {}

  get isTeaching(): boolean {
    return this.lesson >= 0;
  }

  /** 새 판: 처음 온 손님에게는 시연부터 */
  reset() {
    this.idle = 0;
    this.hintAt = REDUCED_MOTION && !this.hasTaught ? 0.2 : HINT.first;
    this.lesson = this.hasTaught || REDUCED_MOTION ? -1 : 0;
    this.hide();
  }

  /** 시연을 끝낸다. 시연 중이었으면 true */
  finish(): boolean {
    this.hide();
    if (!this.isTeaching) return false;
    this.lesson = -1;
    this.hasTaught = true;
    return true;
  }

  /** 시연 한 장: 겨눈 샷을 돌려준다. isFired 면 지금 놓는다 */
  teach(dt: number, links: Links): { shot: Shot | null; isFired: boolean } {
    const { wait, pull, hold, power } = LESSON;
    this.lesson += dt;
    if (links.strokes > 0 || links.hole > 0) return { shot: null, isFired: false };
    const angle = cupAngle(links),
      t = this.lesson - wait,
      pulling = t / pull,
      isDown = t > 0;
    if (t >= pull + hold) {
      this.hide();
      return { shot: { angle, power }, isFired: true };
    }
    const shot = { angle, power: power * smooth(pulling) };
    if (t > -0.2) this.point(shot, isDown, links);
    return { shot: isDown ? shot : null, isFired: false };
  }

  /** 쳤다: 한동안 안 나온다 */
  onShot() {
    this.idle = 0;
    this.hintAt = HINT.later;
  }

  /** 톡 누르고 말았다: 당기는 손을 곧 다시 보여 준다. 거푸 두드려도 기다림을 되돌리지 않는다 */
  onTap() {
    if (this.hintAt === HINT.tapped) return;
    this.idle = 0;
    this.hintAt = HINT.tapped;
  }

  /** 안 치고 있으면 손 그림이 되풀이해 당겨 보인다. 시계가 흐르는 중이므로 공은 굴리지 않는다 */
  hint(dt: number, links: Links, isResting: boolean): Shot | null {
    if (!isResting) {
      // 거푸 두드리는 손은 누르는 동안만 멈춘다: 처음부터 다시 기다리지 않는다
      if (this.hintAt !== HINT.tapped) this.idle = 0;
      this.hide();
      return null;
    }
    this.idle += dt;
    const { pull, hold, power } = LESSON,
      t = this.idle - this.hintAt,
      // 멈춘 그림으로 넘길 때는 쉬지 않고 늘 한 장을 보인다
      turn = pull + hold + (REDUCED_MOTION ? 0 : HINT.rest),
      at = t % turn;
    if (t < 0 || at > pull + hold) {
      this.hide();
      return null;
    }
    const along = at / pull,
      // 움직임을 줄인 화면에서는 세 장의 멈춘 그림으로 넘긴다
      still = along < 0.3 ? 0.35 : along < 0.65 ? 0.7 : 1,
      drawn = REDUCED_MOTION ? still : smooth(along),
      shot = { angle: cupAngle(links), power: power * drawn };
    this.point(shot, true, links);
    return shot;
  }

  /* ─── 내부 ─────────────────────────── */

  private hide() {
    style(this.hand, { display: "none" });
  }

  // 손 그림을 공 옆에서 당긴 만큼 옮긴다
  private point(shot: Shot, isDown: boolean, links: Links) {
    const { ball } = links,
      { clientWidth, clientHeight } = this.canvas,
      here = this.lens.onPage(ball.x, ball.y),
      drag = isDown ? this.pull.dragFor(shot, links) : { x: 0, y: 0 },
      // 다 당긴 손도 안내 글 위에 있게, 모자라면 시작하는 자리를 올린다
      full = this.pull.dragFor({ ...shot, power: LESSON.power }, links),
      lowest = this.tip.offsetTop - TALL - Math.max(0, full.y),
      beside = here.y + BESIDE.y,
      startY = Math.min(beside, lowest),
      x = here.x + BESIDE.x + drag.x,
      y = startY + drag.y,
      right = clientWidth - 30,
      bottom = clientHeight - 64,
      left = clamp(x, 30, right),
      top = clamp(y, 30, bottom);
    style(this.hand, {
      display: "block",
      left: `${left}px`,
      top: `${top}px`,
      bottom: "auto",
      transform: isDown ? "scale(1)" : "scale(1.2)",
    });
  }
}

/* ─── 내부 ─────────────────────────── */

// 공에서 구멍을 보는 각
function cupAngle({ ball, course }: Links): number {
  const dx = course.cup[0] - ball.x,
    dy = course.cup[1] - ball.y;
  return Math.atan2(dx, dy);
}
