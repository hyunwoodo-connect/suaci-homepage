import { describe, expect, it } from "vitest";

import { Homing } from "./homing";
import { buildRoom, xOf, yOf } from "./room";

const room = buildRoom(0, false);

function beatsOver(homing: Homing, seconds: number): string[] {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) seen.push(...homing.step(0.05));
  return seen;
}

describe("끝 장면", () => {
  it("충전대에 닿고 → 끝 화면 → 박스, 이 차례로 한 번씩이고 다 해서 8초 안이다", () => {
    const homing = new Homing(room, 0 + 3);
    expect(beatsOver(homing, 8)).toEqual(["docked", "ending", "finished"]);
  });

  it("어디서 깨든 청소기는 충전대 칸에서 멈춘다", () => {
    for (const from of [room.start, room.door, 3, 8 * 9 + 8]) {
      const homing = new Homing(room, from);
      homing.step(3);
      expect(homing.spot()).toEqual({ x: xOf(room.dock), y: yOf(room.dock) });
      expect(homing.sleep()).toBe(1);
    }
  });

  it("깬 직후(0.6초 안)의 손짓으로는 넘어가지 않는다 — 이어서 밀던 손이다", () => {
    const homing = new Homing(room, room.start);
    homing.step(0.3);
    homing.skip();
    expect(homing.step(0.01)).toEqual([]);
  });

  it("넘기면 끝 화면으로, 한 번 더 넘기면 박스로", () => {
    const homing = new Homing(room, room.start);
    expect(homing.step(0.65)).toEqual([]);
    homing.skip();
    expect(homing.step(0.01)).toEqual(["docked", "ending"]);
    homing.skip();
    expect(homing.step(0.01)).toEqual(["finished"]);
  });
});
