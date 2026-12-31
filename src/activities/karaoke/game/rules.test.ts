import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import type { Way } from "./rules";
import { Song } from "./rules";

const DT = 1 / 120;
const WAYS: readonly Way[] = ["left", "right", "up", "down"];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 보고 추는 손: jitter 만큼 박자가 흔들리고, wrong 비율로 틀린 쪽을 민다 */
function dance(seed: number, jitter: number, wrong: number, limit = 200): number {
  const song = new Song(seeded(seed)),
    rand = seeded(seed + 999),
    plan = new Map<number, number>();
  while (song.time < limit) {
    song.advance(DT);
    const note = song.notes.find((one) => !one.verdict);
    if (note) {
      if (!plan.has(note.id)) plan.set(note.id, note.at + (rand() + rand() - 1) * jitter);
      if (song.time >= (plan.get(note.id) ?? 0)) {
        const isWrong = rand() < wrong;
        song.swipe(isWrong ? WAYS[Math.floor(rand() * 4)] : note.way);
        plan.set(note.id, Infinity);
      }
    }
    if (song.isClear) return song.time;
  }
  return Infinity;
}

/** 보지 않는 손: every 초마다 pick 이 고른 쪽을 민다 */
function blind(seed: number, every: number, pick: (i: number) => Way, limit = 180): number {
  const song = new Song(seeded(seed));
  let next = 0,
    count = 0;
  while (song.time < limit) {
    song.advance(DT);
    if (song.time >= next) {
      song.swipe(pick(count));
      count += 1;
      next += every;
    }
    if (song.isClear) return song.time;
  }
  return Infinity;
}

describe("Song", () => {
  it("잘하는 손과 서툰 손 → 기록이 갈리고, 서툰 손도 2분 안에 깬다", () => {
    const good = range(20).map((i) => dance(i, 0.09, 0.01)),
      poor = range(20).map((i) => dance(i, 0.2, 0.1));
    console.info(
      "good",
      good.map((t) => t.toFixed(0)).join(" "),
      "poor",
      poor.map((t) => t.toFixed(0)).join(" "),
    );
    expect(Math.max(...good)).toBeLessThan(70);
    const sorted = [...poor].sort((a, b) => a - b);
    expect(sorted[10]).toBeLessThan(120);
    expect(sorted[0]).toBeGreaterThan(Math.max(...good));
  });

  it("보지 않고 미는 손 → 어떻게 밀어도 못 깬다", () => {
    const rand = seeded(5);
    const any = () => WAYS[Math.floor(rand() * 4)];
    for (const every of [0.08, 0.15, 0.31, 0.6, 0.74])
      for (const pick of [any, (i: number) => WAYS[i % 4], () => "left" as const])
        for (const seed of range(6)) expect(blind(seed, every, pick)).toBe(Infinity);
  });

  it("가만히 있는 손 → 못 깨고 하트가 0 이다", () => {
    const song = new Song(seeded(1));
    for (let t = 0; t < 60; t += DT) song.advance(DT);
    expect([song.isClear, song.hearts]).toEqual([false, 0]);
  });

  it("거꾸로 음표 → 그려진 쪽의 반대가 맞다", () => {
    const song = new Song(seeded(2));
    song.stage = 2;
    song.hearts = 62;
    let flipped;
    while (!flipped) {
      song.advance(DT);
      const note = song.notes.find((one) => !one.verdict);
      if (note && song.time >= note.at) {
        song.swipe(note.way);
        if (note.isFlipped) flipped = note;
      }
    }
    expect(flipped.verdict).toBe("perfect");
    expect(flipped.way).not.toBe(flipped.shown);
  });
});
