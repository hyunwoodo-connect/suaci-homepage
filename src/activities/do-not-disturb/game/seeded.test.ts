import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { roundSeed } from "./seeded";

describe("seeded", () => {
  it("씨앗이 같으면 같은 차례가 나온다", () => {
    const a = seeded(7),
      b = seeded(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("판 번호가 다르면 씨앗이 다르다 — 다시 하면 다른 알림이 나온다", () => {
    const now = new Date("2026-12-26T03:00:00Z");
    expect(roundSeed(now, 1)).not.toBe(roundSeed(now, 2));
  });

  it("날짜는 한국 시간으로 센다", () => {
    const lateNight = new Date("2026-12-26T15:30:00Z");
    expect(roundSeed(lateNight, 0)).toBe(2026122700);
  });
});
