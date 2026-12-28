import { add } from "@/lib/game-kit/dom";
import { INK, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 손짓 시연: 손 그림이 그 제품을 바르는 길을 따라 움직여 보인다. 글로 설명하지 않고 보여 준다. 손님이 바르기 시작하면 사라진다

/** 화면 위의 점(px) */
export interface Spot {
  x: number;
  y: number;
}

/** 손 그림의 크기(px)와, 그림 안에서 손끝이 있는 자리 */
const HAND = 40,
  TIP_X = 15,
  TIP_Y = 3;
/** 몇 번 보여 주고 사라지나 */
const TIMES = 2;
const HAND_PATH =
  "M15 3c2 0 3.5 1.5 3.5 3.5V19l2-.4c1.7-.3 3.2.6 3.7 2l.3-.1c1.8-.5 3.5.5 4 2.1l.4-.1c2-.4 3.8 1 3.8 3v4.5c0 5-4 9-9 9h-3.5c-3 0-5.7-1.5-7.3-4L7.3 27c-1-1.6-.5-3.7 1.2-4.6 1.3-.7 2.8-.4 3.8.6V6.5C11.5 4.5 13 3 15 3z";

/** 손이 path 를 따라 두 번 움직여 보이고 사라진다. 돌려주는 함수를 부르면 바로 치운다 */
export function showDemo(parent: HTMLElement, path: readonly Spot[]): () => void {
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
  hand.style.transform = at(first);
  if (REDUCED_MOTION || path.length < 2) return () => hand.remove();
  const frames = path.map((spot) => ({ transform: at(spot) }));
  const move = hand.animate(frames, { duration: 2200, iterations: TIMES, easing: "ease-in-out" });
  move.onfinish = () => hand.remove();
  return () => hand.remove();
}

/** 가운데 center 를 좌우로 두 번 쓰는 길(폭 reach) */
export function rub(center: Spot, reach: number): Spot[] {
  const left = { x: center.x - reach, y: center.y },
    right = { x: center.x + reach, y: center.y + reach * 0.3 };
  return [left, right, left, right];
}
