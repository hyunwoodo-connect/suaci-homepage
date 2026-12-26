import { describe, expect, it } from "vitest";

import { Hud } from "../hud";
import { Input } from "./input";

// 캔버스 하나와 그 위의 화면. 손가락은 PointerEvent 대신 같은 이름의 이벤트에 값을 실어 보낸다(jsdom 에는 PointerEvent 가 없다)
function mount() {
  const parent = document.createElement("div"),
    canvas = document.createElement("canvas");
  parent.append(canvas);
  const hud = new Hud(parent);
  const taps: [number, number][] = [];
  const input = new Input(canvas, hud, (x, y) => taps.push([x, y]));
  const send = (type: string, x: number, y: number) => {
    const e = new Event(type);
    Object.assign(e, { pointerId: 1, clientX: x, clientY: y });
    canvas.dispatchEvent(e);
  };
  return { hud, input, taps, send };
}

describe("Input 끌기 동그라미", () => {
  it("손가락이 닿는 순간 → 움직이기 전에도 그 자리에 동그라미가 뜬다", () => {
    const { hud, send } = mount();
    send("pointerdown", 120, 600);
    expect([hud.stick.style.display, hud.stick.style.left, hud.knob.style.top]).toEqual([
      "block",
      "120px",
      "600px",
    ]);
  });

  it("움직이지 않고 떼면 → 동그라미가 사라지고 칙(톡)으로 친다", () => {
    const { hud, taps, send } = mount();
    send("pointerdown", 120, 600);
    send("pointerup", 120, 600);
    expect([hud.stick.style.display, taps]).toEqual(["none", [[120, 600]]]);
  });

  it("8px 넘게 끌면 → 끌기 시연이 사라지고 그 방향으로 간다", () => {
    const { hud, input, send } = mount();
    send("pointerdown", 120, 600);
    send("pointermove", 120, 540);
    const intent = input.read();
    expect([hud.coach.style.display, intent.fy, intent.m]).toEqual(["none", 1, 1]);
  });

  it("꾸미기 씬 동안(hold) → 닿아도 동그라미가 뜨지 않는다", () => {
    const { hud, input, send } = mount();
    input.hold(true);
    send("pointerdown", 120, 600);
    expect(hud.stick.style.display).toBe("none");
  });

  it("방향키로 움직여도 → 끌기 시연이 사라진다", () => {
    const { hud } = mount();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowUp" }));
    expect(hud.coach.style.display).toBe("none");
  });
});
