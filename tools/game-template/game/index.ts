import type { GameHost, RunningGame } from "@/activities/game";
import { recordSeconds } from "@/lib/game-kit/frame";

// 가장 작은 게임: 화면에 뜬 점을 다섯 번 누르면 깬다. 이 파일을 게임으로 갈아 끼운다.
// 지킬 것은 셋 — ① 받을 것을 다 받으면 onProgress(1), 받지 못하면 onFail() ② 시계를 켜는 순간 onRound, 깬 순간 onClear, 연출이 끝나면 onFinished ③ stop 에서 만든 것을 모두 치운다

/** 깨려면 눌러야 하는 수(index.ts 의 goal.count 와 같아야 시작 화면의 말이 맞는다) */
const GOAL = 5;
/** 점의 반지름(px) */
const DOT = 36;
/** 깬 뒤 박스가 뜨기까지(ms) — 깬 것을 눈으로 볼 틈 */
const CELEBRATE_MS = 600;

/** 게임 틀이 부른다: 캔버스에서 게임을 돌리고, 틀이 시킬 것(한 번 더·계속 놀기·멈추기)을 돌려준다 */
export function start(canvas: HTMLCanvasElement, host: GameHost): RunningGame {
  const ctx = canvas.getContext("2d");
  let hits = 0;
  let isGoalOn = true;
  // 시계는 첫 점을 누른 때부터 — 그때 틀에 판이 시작됐다고 알린다
  let startedAt: number | null = null;
  let dot = { x: 0, y: 0 };
  let celebrate: ReturnType<typeof setTimeout> | null = null;

  const resize = () => {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    moveDot();
    draw();
  };
  const moveDot = () => {
    dot = {
      x: DOT + Math.random() * Math.max(1, canvas.width - DOT * 2),
      y: DOT + Math.random() * Math.max(1, canvas.height - DOT * 2),
    };
  };
  const draw = () => {
    if (!ctx) return;
    ctx.fillStyle = "#d2f074";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0b5c35";
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, DOT, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "500 20px sans-serif";
    ctx.fillText(isGoalOn ? `${hits} / ${GOAL}` : "", 20, 40);
  };
  const onPointerDown = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const isHit = Math.hypot(e.clientX - box.left - dot.x, e.clientY - box.top - dot.y) <= DOT;
    if (!isHit) return;
    moveDot();
    if (isGoalOn && startedAt === null) {
      startedAt = performance.now();
      host.onRound();
    }
    if (isGoalOn) hits += 1;
    draw();
    if (isGoalOn && hits === GOAL) {
      isGoalOn = false;
      const started = startedAt ?? performance.now(),
        elapsed = performance.now() - started,
        seconds = recordSeconds(elapsed);
      host.onClear({ seconds });
      celebrate = setTimeout(() => host.onFinished(), CELEBRATE_MS);
    }
  };

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerdown", onPointerDown);
  resize();
  // 받을 에셋이 없으니 바로 다 받은 것이다. 받을 것이 있으면 받는 만큼 0..1 로 알린다
  host.onProgress(1);

  return {
    playAgain() {
      hits = 0;
      isGoalOn = true;
      startedAt = null;
      draw();
    },
    keepPlaying() {
      draw();
    },
    stop() {
      if (celebrate) clearTimeout(celebrate);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onPointerDown);
    },
  };
}
