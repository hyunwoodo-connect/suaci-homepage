import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameHost } from "@/activities/game";

import { Game } from "./Game";
import type { OpenView } from "./Game";
import type { Dir } from "./room";
import { stride } from "./room";
import type { Run } from "./run";
import { skilled } from "./testing/player";

// 게임과 틀 사이의 약속을 진짜 손짓(포인터 이벤트)과 프레임으로 지킨다. 무대 자리에는 아무것도 그리지 않는 화면을 끼운다

const FRAME = 1000 / 60;

let now = 0;
let frames: FrameRequestCallback[] = [];
let parent: HTMLElement;
let canvas: HTMLCanvasElement;
let game: Game;

const host = {
  onProgress: vi.fn(),
  onFail: vi.fn(),
  locks: vi.fn(),
  best: vi.fn((): number | undefined => undefined),
  onRound: vi.fn(),
  onClear: vi.fn(),
  onFinished: vi.fn(),
  onLeave: vi.fn(),
};

function frame(ms = FRAME) {
  now += ms;
  const due = frames;
  frames = [];
  for (const run of due) run(now);
}

function pointer(type: string, x: number, y: number) {
  const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
  canvas.dispatchEvent(event);
}

function swipe(dir: Dir) {
  const [dx, dy] = stride(dir);
  pointer("pointerdown", 200, 700);
  pointer("pointermove", 200 + dx * 30, 700 + dy * 30);
  pointer("pointerup", 200 + dx * 30, 700 + dy * 30);
}

// 아무것도 그리지 않는 화면
const openBlank: OpenView = () =>
  Promise.resolve({
    isTurned: false,
    setMuted: () => {},
    resize: () => {},
    deal: () => {},
    pushed: () => {},
    react: () => {},
    draw: () => {},
    screenOf: () => ({ x: 0, y: 0 }),
    dispose: () => {},
  });

const runOf = () => (game as unknown as { run: Run }).run;

// 잘하는 손으로 깰 때까지 민다
function playToClear() {
  const hand = skilled();
  for (let k = 0; k < 60 * 120 && host.onClear.mock.calls.length === 0; k += 1) {
    const dir = hand(runOf(), now);
    if (dir) swipe(dir);
    frame();
  }
}

beforeEach(async () => {
  now = 1000;
  frames = [];
  vi.clearAllMocks();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  // jsdom 에는 움직임(animate)이 없다
  Object.defineProperty(Element.prototype, "animate", { value: () => ({}), configurable: true });
  parent = document.createElement("div");
  canvas = document.createElement("canvas");
  parent.append(canvas);
  document.body.append(parent);
  game = new Game(canvas, host as unknown as GameHost);
  await game.open(openBlank);
});

afterEach(() => {
  game.stop();
  parent.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("게임과 틀의 약속", () => {
  it("무대가 서면 준비됐다고 알린다", () => {
    expect(host.onProgress).toHaveBeenCalledWith(1);
  });

  it("밀기 전에는 판이 시작되지 않는다 — 기다려도 시계가 가지 않는다", () => {
    for (let k = 0; k < 600; k += 1) frame();
    expect(host.onRound).not.toHaveBeenCalled();
    expect(parent.textContent).toContain("0:00.0");
  });

  it("첫 손짓에 판이 시작되고(한 번만), 화면을 누르기만 한 것은 손짓이 아니다", () => {
    pointer("pointerdown", 200, 700);
    pointer("pointerup", 200, 700);
    expect(host.onRound).not.toHaveBeenCalled();
    swipe("right");
    swipe("up");
    expect(host.onRound).toHaveBeenCalledTimes(1);
  });

  it("두 번째 손가락은 읽지 않는다", () => {
    swipe("right");
    frame();
    const second = new MouseEvent("pointermove", { clientX: 200, clientY: 600, bubbles: true });
    Object.defineProperty(second, "pointerId", { value: 9 });
    pointer("pointerdown", 200, 700);
    canvas.dispatchEvent(second);
    expect(runOf().queued).toBeNull();
    expect(runOf().dir).toBe("right");
  });

  it("깨면 기록을 한 번 알리고, 끝 장면 뒤에 한 번 끝났다고 알린다(8초 안)", () => {
    swipe("right");
    playToClear();
    expect(host.onClear).toHaveBeenCalledTimes(1);
    const [{ seconds }] = host.onClear.mock.calls[0] as [{ seconds: number }];
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(60);
    expect(host.onFinished).not.toHaveBeenCalled();
    for (let k = 0; k < 60 * 8; k += 1) frame();
    expect(host.onFinished).toHaveBeenCalledTimes(1);
    expect(parent.textContent).toContain("초");
  });

  it("화면을 덮었다 돌아와도 시계는 벽시계로 흐른다 — 30초 덮으면 기록이 30초 늦다", () => {
    swipe("right");
    frame();
    const before = { ...runOf() };
    frame(30_000);
    // 덮여 있던 동안 청소기는 한 프레임치만 갔다
    expect(runOf().eaten - before.eaten).toBeLessThanOrEqual(1);
    playToClear();
    const [{ seconds }] = host.onClear.mock.calls[0] as [{ seconds: number }];
    expect(seconds).toBeGreaterThan(70);
  });

  it("깬 적 없는 사람은 끝 장면을 넘길 수 없고, 깬 직후의 손짓에 화면이 날아가지 않는다", () => {
    swipe("right");
    playToClear();
    for (let k = 0; k < 20; k += 1) {
      swipe("left");
      frame();
    }
    expect(host.onFinished).not.toHaveBeenCalled();
  });

  it("끝 화면이 뜨면 이번 판의 숫자 한 줄이 같이 뜨고, 박스로 넘어가면 거둔다", () => {
    const recap = () => [...parent.querySelectorAll("p")].find((p) => p.style.zIndex === "3");
    swipe("right");
    playToClear();
    expect(recap()?.style.display).toBe("none");
    // 충전대까지 길어야 1.4초, 누워서 3.1초 뒤에 끝 화면이다
    for (let k = 0; k < 60 * 4.8; k += 1) frame();
    expect(recap()?.style.display).toBe("block");
    expect(recap()?.textContent).toMatch(/^박음 \d+번 · 양말 \d+짝/);
    for (let k = 0; k < 60 * 3; k += 1) frame();
    expect(host.onFinished).toHaveBeenCalledTimes(1);
    expect(recap()?.style.display).toBe("none");
  });

  it("남은 먼지가 다섯 개부터는 남은 수를 크게 센다 — 깨면 내린다", () => {
    const hand = skilled();
    const big = () => [...parent.querySelectorAll("p")].find((p) => p.style.fontSize === "76px");
    for (let k = 0; k < 60 * 120 && runOf().eaten < 46; k += 1) {
      const dir = hand(runOf(), now);
      if (dir) swipe(dir);
      frame();
    }
    expect(big()?.textContent).toBe("4");
    expect(big()?.style.opacity).toBe("1");
    playToClear();
    expect(big()?.style.opacity).toBe("0");
  });

  it("한 번 더 하면 처음으로 돌아가고, 다시 밀 때 판이 또 시작된다", () => {
    swipe("right");
    playToClear();
    game.playAgain();
    expect(parent.textContent).toContain("먼지 0/50");
    expect(parent.textContent).toContain("0:00.0");
    swipe("up");
    expect(host.onRound).toHaveBeenCalledTimes(2);
  });

  it("계속 놀기는 시계도 목표도 없다 — 깼다고 다시 알리지 않는다", { timeout: 30_000 }, () => {
    swipe("right");
    playToClear();
    game.keepPlaying();
    const hand = skilled();
    for (let k = 0; k < 60 * 70; k += 1) {
      const dir = hand(runOf(), now);
      if (dir) swipe(dir);
      frame();
    }
    expect(runOf().eaten).toBeGreaterThan(50);
    expect(host.onClear).toHaveBeenCalledTimes(1);
    expect(host.onRound).toHaveBeenCalledTimes(1);
  });

  it("멈추면 얹은 것을 모두 치운다", () => {
    game.stop();
    expect(parent.children).toHaveLength(1);
    const before = host.onRound.mock.calls.length;
    swipe("right");
    expect(host.onRound.mock.calls.length).toBe(before);
  });
});
