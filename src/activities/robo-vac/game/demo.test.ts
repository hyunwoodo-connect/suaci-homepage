import { describe, expect, it } from "vitest";

import { demoAt } from "./demo";
import { buildRoom, stepFrom } from "./room";

const room = buildRoom(0, false);
const right = stepFrom(room.start, "right") ?? room.start;

describe("첫 화면의 시연", () => {
  it("손가락이 다 밀기 전에는 청소기가 가지 않는다", () => {
    const demo = demoAt(room, new Set(), 0.3);
    expect(demo.isMoving).toBe(false);
    expect(demo.pushed).toBe("right");
  });

  it("지나간 칸의 진짜 먼지를 먹는다 — 아직 안 간 칸의 먼지는 그대로다", () => {
    const far = stepFrom(right, "right") ?? right,
      demo = demoAt(room, new Set([right, far]), 0.5 + 1.2 / 3);
    expect(demo.eaten.has(right)).toBe(true);
    expect(demo.eaten.has(far)).toBe(false);
  });

  it("벽에 닿기 전에 미리 밀어 둔 쪽의 화살표가 뜨고, 모퉁이에서 그쪽으로 꺾는다", () => {
    const frames = Array.from({ length: 200 }, (_, k) => demoAt(room, new Set(), k * 0.02)),
      aimed = frames.find((demo) => demo.aim !== null),
      turned = frames.find((demo) => demo.heading !== "right");
    expect(aimed?.heading).toBe("right");
    expect(turned?.heading).toBe(aimed?.aim);
  });
});
