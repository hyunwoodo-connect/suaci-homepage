import { add } from "@/lib/game-kit/dom";
import { INK, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 손짓 시연: 손 그림이 그 제품을 바르는 길을 따라 움직여 보인다. 글로 설명하지 않고 보여 준다. 손님이 바르기 시작하면 사라진다

/** 화면 위의 점(px) */
export interface Spot {
  x: number;
  y: number;
  /** 여기서 새 획이 시작된다(앞 점과 잇지 않는다) */
  isStart?: boolean;
}

/** 손 그림의 크기(px)와, 그림 안에서 손끝이 있는 자리 */
const HAND = 40,
  TIP_X = 15,
  TIP_Y = 3;
/** 한 획을 보여 주는 데 드는 시간(ms) */
const STROKE_MS = 2200;
/** 길에서 이보다 멀리(px) 건너뛰는 곳은 손을 뗀 것으로 보고 자국을 잇지 않는다 */
const JUMP = 90;
const HAND_PATH =
  "M15 3c2 0 3.5 1.5 3.5 3.5V19l2-.4c1.7-.3 3.2.6 3.7 2l.3-.1c1.8-.5 3.5.5 4 2.1l.4-.1c2-.4 3.8 1 3.8 3v4.5c0 5-4 9-9 9h-3.5c-3 0-5.7-1.5-7.3-4L7.3 27c-1-1.6-.5-3.7 1.2-4.6 1.3-.7 2.8-.4 3.8.6V6.5C11.5 4.5 13 3 15 3z";

/** 손 뒤로 남는 칠 자국 */
export interface Trail {
  /** 자국의 색(css)과 굵기(px) */
  color: string;
  width: number;
  /** 길을 얼마나 지났는지(0~1) 알린다 — 밑그림이 따라 찬다 */
  onProgress(share: number): void;
  /** 한 번 다 보여 줬다(체크가 튄다) */
  onDone(): void;
}

/** 손이 path 를 따라 움직여 보인다 — 치울 때까지 되풀이한다(손을 대기 전에 사라지면 못 본 사람은 길을 모른다).
 * trail 이 있으면 손 뒤로 색이 남는다(진짜 층에는 칠하지 않는다). 돌려주는 함수를 부르면 치운다 */
export function showDemo(parent: HTMLElement, path: readonly Spot[], trail?: Trail): () => void {
  const paper = add(parent, "canvas", {
    position: "absolute",
    left: "0",
    top: "0",
    zIndex: "1",
    pointerEvents: "none",
  });
  const hand = add(parent, "div", {
    position: "absolute",
    left: `${-TIP_X}px`,
    top: `${-TIP_Y}px`,
    zIndex: "1",
    width: `${HAND}px`,
    height: `${HAND}px`,
    filter: "drop-shadow(0 3px 5px rgba(0,0,0,.35))",
    pointerEvents: "none",
  });
  hand.innerHTML = `<svg viewBox="0 0 40 40" width="${HAND}" height="${HAND}" aria-hidden="true"><path d="${HAND_PATH}" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  const at = (spot: Spot) => `translate(${spot.x}px, ${spot.y}px)`;
  const first = path[0];
  let frame = 0;
  const remove = () => {
    cancelAnimationFrame(frame);
    hand.remove();
    paper.remove();
    trail?.onProgress(0);
  };
  hand.style.transform = at(first);
  if (REDUCED_MOTION || path.length < 2) return remove;
  const frames = path.map((spot) => ({ transform: at(spot) }));
  // 양쪽을 다 보여 줄 때는 그만큼 길게 — 손이 두 배로 빨라지면 못 따라간다
  const lifts = path.filter((spot, index) => index > 0 && isApart(path[index - 1], spot)),
    lapMs = STROKE_MS * (1 + Math.min(1, lifts.length) * 0.6);
  const move = hand.animate(frames, { duration: lapMs, iterations: Infinity, easing: "linear" });
  if (!trail) return remove;
  paper.width = parent.clientWidth;
  paper.height = parent.clientHeight;
  const ctx = paper.getContext("2d");
  let lap = 0;
  const draw = () => {
    frame = requestAnimationFrame(draw);
    const time = Number(move.currentTime ?? 0),
      laps = time / lapMs,
      nowLap = Math.floor(laps),
      share = (time % lapMs) / lapMs;
    if (nowLap !== lap) {
      lap = nowLap;
      trail.onDone();
    }
    if (!ctx) return;
    paint(ctx, path, share, trail);
    trail.onProgress(share);
  };
  frame = requestAnimationFrame(draw);
  return remove;
}

/** 시연 꼬리선의 굵기(px) */
const TAIL_WIDE = 5;
/** 꼬리선의 색과 테 */
const TAIL_COLOR = "#ffffff",
  TAIL_EDGE = "rgba(11, 92, 53, 0.7)";

/* ─── 내부 ─────────────────────────── */

// 길의 처음부터 share 까지를 칠 자국으로 그린다
function paint(ctx: CanvasRenderingContext2D, path: readonly Spot[], share: number, trail: Trail) {
  const { canvas } = ctx,
    last = (path.length - 1) * share,
    whole = Math.floor(last),
    part = last - whole;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // 살색 줄은 얼굴의 금처럼 보였다 — 흰 줄에 어두운 테를 둘러 안내선으로 읽히게 한다
  ctx.strokeStyle = TAIL_COLOR;
  ctx.shadowColor = TAIL_EDGE;
  ctx.shadowBlur = 3;
  // 면으로 칠하지 않는다 — 가는 꼬리선만 남긴다(쿠션처럼 넓은 붓은 얼굴 밖까지 덮었다)
  ctx.lineWidth = Math.min(trail.width, TAIL_WIDE);
  ctx.globalAlpha = 0.85;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for (let i = 1; i <= whole; i += 1) {
    const from = path[i - 1],
      to = path[i];
    if (isApart(from, to)) ctx.moveTo(to.x, to.y);
    else ctx.lineTo(to.x, to.y);
  }
  const from = path[whole],
    to = path[whole + 1];
  if (to && !isApart(from, to)) {
    const x = from.x + (to.x - from.x) * part,
      y = from.y + (to.y - from.y) * part;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

// 손을 떼고 건너뛰는 곳인가(가까이 붙은 두 획도 잇지 않는다 — 미간을 가로지르는 줄이 생긴다)
function isApart(from: Spot, to: Spot): boolean {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  return to.isStart === true || Math.hypot(dx, dy) > JUMP;
}
