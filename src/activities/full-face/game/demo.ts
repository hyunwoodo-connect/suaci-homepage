import { add } from "@/lib/game-kit/dom";
import { INK, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 첫 손짓 시연: 손끝 하나가 양 볼을 번갈아 쓸어 보인다. 글로 설명하지 않고 보여 준다. 손님이 화면을 만지면 사라진다

/** 화면 위의 점(px) */
export interface Spot {
  x: number;
  y: number;
}

/** 손끝의 지름(px) */
const FINGER = 44;

/** 손끝을 path 를 따라 되풀이해 움직인다. 돌려주는 함수를 부르면 치운다 */
export function showDemo(parent: HTMLElement, path: readonly Spot[]): () => void {
  const finger = add(parent, "div", {
    position: "absolute",
    left: `${-FINGER / 2}px`,
    top: `${-FINGER / 2}px`,
    zIndex: "1",
    width: `${FINGER}px`,
    height: `${FINGER}px`,
    borderRadius: "50%",
    background: "rgba(255,255,255,.55)",
    border: `3px solid ${INK}`,
    boxShadow: "0 4px 12px rgba(0,0,0,.25)",
    pointerEvents: "none",
  });
  const at = (spot: Spot) => `translate(${spot.x}px, ${spot.y}px)`;
  const first = path[0];
  finger.style.transform = at(first);
  if (REDUCED_MOTION || path.length < 2) return () => finger.remove();
  const frames = path.map((spot) => ({ transform: at(spot) }));
  finger.animate(frames, { duration: 2600, iterations: Infinity, easing: "ease-in-out" });
  return () => finger.remove();
}

/** 볼 하나를 좌우로 두 번 쓰는 길(가운데 center, 폭 reach) */
export function rub(center: Spot, reach: number): Spot[] {
  const left = { x: center.x - reach, y: center.y },
    right = { x: center.x + reach, y: center.y + reach * 0.3 };
  return [left, right, left, right];
}
