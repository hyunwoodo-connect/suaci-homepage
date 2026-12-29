import { describe, expect, it } from "vitest";

import type { Point } from "./faceData";
import { flawOf, isApplied, isMessy, roundScore, starsOf, stepScore } from "./grade";
import type { ProductId } from "./products";
import { Hand, LINE, TARGETS, band, line, scrub, square, wipeEyeballs } from "./testing/hands";

// 밑그림 판정. 손은 testing/hands 가 Makeup 처럼 붓을 찍는다. 꼼수 손(모양을 안 보는 손)은 어떻게 섞어도 체크가 안 뜨고,
// 밑그림을 따라 한 번 곱게 채운 손은 뜬다

/** 휜 띠(눈썹) · 눈두덩 · 가는 선 · 속눈썹 · 볼 타원 · 눈 밑 · 그늘 · 콧대 · 입술 · 알갱이 */
const SHAPED: readonly ProductId[] = [
  "brow",
  "eye",
  "liner",
  "lash",
  "cheek",
  "conceal",
  "contour",
  "high",
  "stick",
  "glitter",
];

// 가루 쉐딩은 한 획이 길어지면 옅어진다 — 곱게 바르는 손도 두 번 쓴다
const once = (id: ProductId) =>
  id === "contour" ? new Hand(id).follow().follow() : new Hand(id).follow();
const score = (hand: Hand) => stepScore(hand.reading(), false);
// 체크: 발랐고 별이 하나라도 붙었다(삐뚤게 바른 것은 발랐어도 체크가 아니다)
const done = (hand: Hand) => isApplied(hand.reading()) && starsOf(score(hand)) > 0;

// 그 제품 높이의 띠(줄에서 위아래 half 만큼)
function bandAt(id: ProductId, half: number): Point[] {
  const y = LINE[id][0][1];
  return band(y - half, y + half);
}

// 밑그림 근처를 마흔 번 톡톡
function taps(hand: Hand) {
  const y = LINE[hand.id][0][1];
  for (let i = 0; i < 40; i += 1) hand.tap([160 + i * 18.5, y + ((i * 37) % 60) - 30]);
}

describe("grade: 밑그림을 따라 바른 손", () => {
  it.each(SHAPED)("%s: 밑그림을 따라 한 번 곱게 채우면 → 체크가 뜨고 90점대", (id) => {
    const hand = once(id);
    expect(done(hand)).toBe(true);
    expect(score(hand)).toBeGreaterThanOrEqual(90);
  });

  it.each(SHAPED)("%s: 손이 조금 떨려도(±8px) → 체크가 뜬다", (id) => {
    const hand = new Hand(id).follow(8);
    if (!done(hand)) hand.follow(8);
    expect(done(hand)).toBe(true);
  });

  it("쿠션: 획 세 번 안에 체크가 뜬다", () => {
    const hand = new Hand("base");
    hand.stroke(band(360, 760, 66));
    hand.stroke(band(780, 1180, 66));
    expect(done(hand)).toBe(true);
  });

  it.each(SHAPED)("%s: 네 번 덧칠해도 한 번 곱게 바른 것보다 10점 넘게 오르지 않는다", (id) => {
    const single = score(once(id)),
      often = score(once(id).follow().follow().follow());
    expect(often - single).toBeLessThanOrEqual(10);
  });
});

describe("grade: 모양을 안 보는 손", () => {
  it.each(SHAPED)("%s: 제품 높이에 가로줄 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(line(id));
    expect(done(hand)).toBe(false);
  });

  // 입술은 뺀다: 입술 너비의 줄 네 개면 입술을 다 채운 것이다
  const NOT_LIPS = SHAPED.filter((id) => id !== "stick");

  it.each(NOT_LIPS)("%s: 가로줄을 위아래로 세 줄 더 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(line(id));
    for (const dy of [-40, -20, 20]) hand.stroke(line(id, dy));
    expect(done(hand)).toBe(false);
  });

  it.each(SHAPED)("%s: 좁은 띠로 문지르기 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(bandAt(id, 30));
    expect(done(hand)).toBe(false);
  });

  it.each(SHAPED)("%s: 얼굴 전체 문지르기 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(scrub()).stroke(scrub());
    expect(done(hand)).toBe(false);
  });

  it.each(SHAPED)("%s: 문지른 뒤 톡톡 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(bandAt(id, 60));
    taps(hand);
    expect(done(hand)).toBe(false);
  });

  it.each(SHAPED)("%s: 문지른 뒤 면봉으로 위아래만 지우기 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(bandAt(id, 60)),
      [from, to] = LINE[id];
    for (const dy of [-50, 50]) hand.erase([[from[0], from[1] + dy], [to[0], to[1] + dy]]); // prettier-ignore
    expect(done(hand)).toBe(false);
  });

  it.each(SHAPED)("%s: 줄·띠·전체·톡톡·면봉을 다 섞어도 → 체크가 안 뜬다", (id) => {
    const hand = new Hand(id).stroke(line(id)).stroke(bandAt(id, 20)).stroke(bandAt(id, 40));
    hand.stroke(scrub());
    taps(hand);
    const [from, to] = LINE[id];
    for (const dy of [-50, 50]) hand.erase([[from[0], from[1] + dy], [to[0], to[1] + dy]]); // prettier-ignore
    hand.stroke(line(id));
    expect(done(hand)).toBe(false);
  });

  it("눈썹: 한쪽 눈썹 위에만 그은 일자 줄 → 체크가 안 뜨고 40점 아래", () => {
    const hand = new Hand("brow").stroke([[190, 485], [445, 485], [190, 485]]); // prettier-ignore
    expect(done(hand)).toBe(false);
    expect(score(hand)).toBeLessThan(40);
  });

  it("섀도: 눈알을 지나는 줄 → 밖에 묻은 것으로 센다", () => {
    const hand = new Hand("eye").stroke([[262, 602], [418, 602], [262, 602]]); // prettier-ignore
    expect(hand.reading().spill).toBeGreaterThan(0.1);
    expect(done(hand)).toBe(false);
  });
});

describe("grade: 네모로 덮는 손", () => {
  /** 쿠션은 얼굴 전체가 자리라 뺀다 */
  const BOXED: readonly ProductId[] = [...SHAPED, "tint", "gloss"];
  const EYES: readonly ProductId[] = ["eye", "liner", "lash", "glitter"];

  it.each(BOXED)("%s: 밑그림을 네모로 통째 덮으면 → 50점 아래", (id) => {
    const hand = square(new Hand(id));
    expect(score(hand)).toBeLessThan(50);
  });

  it.each(EYES)("%s: 네모로 덮고 눈알만 면봉으로 지워도 → 50점 아래", (id) => {
    const hand = wipeEyeballs(square(new Hand(id)));
    expect(score(hand)).toBeLessThan(50);
  });

  it("눈썹: 가로 막대 셋으로 그으면 → 40점 아래", () => {
    const hand = new Hand("brow");
    for (const dy of [-12, 0, 12]) hand.stroke(line("brow", dy));
    expect(score(hand)).toBeLessThan(40);
  });

  it.each(SHAPED)("%s: 손이 많이 떨려도(±15px) 세 번 안에 체크가 뜬다", (id) => {
    const hand = new Hand(id).follow(15);
    for (let i = 0; i < 2 && !done(hand); i += 1) hand.follow(15);
    expect(done(hand)).toBe(true);
  });

  it.each(["brow", "liner", "glitter"] as const)(
    "%s: 많이 떨린 손(±15px)은 곱게 바른 손보다 15점 넘게 낮다",
    (id) => {
      expect(score(once(id)) - score(new Hand(id).follow(15))).toBeGreaterThan(15);
    },
  );
});

describe("grade: 조각과 밖", () => {
  it("한쪽만 채우면 → 체크가 안 뜬다", () => {
    const hand = new Hand("cheek").stroke([[160, 810], [330, 810]]); // prettier-ignore
    const [left, right] = hand.reading().sides;
    expect(left).toBeGreaterThan(0.8);
    expect(right).toBe(0);
    expect(done(hand)).toBe(false);
  });

  it("한쪽 끝 토막을 비우면 → 체크가 안 뜨고, 빈 조각을 짚는다", () => {
    const target = TARGETS.brow,
      hand = new Hand("brow").follow();
    // 왼쪽 눈썹의 바깥 끝(화면 왼쪽 첫 토막)을 지운다
    hand.erase([[185, 500], [235, 500]]); // prettier-ignore
    const flaw = flawOf(hand.reading(), false);
    expect(done(hand)).toBe(false);
    expect(flaw).toEqual({ kind: "gap", part: target.parts[0] });
  });

  it("밑그림은 채웠지만 밖에 많이 묻히면 → 체크가 안 뜨고, 면봉으로 밖을 지우면 뜬다", () => {
    const hand = new Hand("stick").follow();
    hand.stroke(band(1120, 1200, 20).map(([x, y]): Point => [x * 0.4 + 320, y]));
    expect(isMessy(hand.reading())).toBe(true);
    expect(done(hand)).toBe(false);
    for (const y of [1125, 1160, 1195]) hand.erase([[360, y], [700, y]]); // prettier-ignore
    expect(done(hand)).toBe(true);
  });

  it("밖에 묻은 자리가 어느 쪽인지 안다(입술 아래)", () => {
    const hand = new Hand("stick").follow();
    hand.stroke([[470, 1150], [590, 1150], [470, 1150]]); // prettier-ignore
    expect(hand.reading().spillAt?.where).toBe("below");
  });

  it("밖에 묻힐수록 점수가 내려간다", () => {
    const clean = new Hand("stick").follow(),
      messy = new Hand("stick").follow().stroke([[470, 1150], [590, 1150], [470, 1150]]); // prettier-ignore
    expect(score(messy)).toBeLessThan(score(clean) - 10);
  });

  it("주문한 색이 아니면 → 점수가 깎이고 색을 짚는다", () => {
    const hand = new Hand("stick").follow();
    hand.ledger.toned = 0;
    const reading = hand.reading();
    expect(stepScore(reading, true)).toBeLessThan(stepScore(reading, false));
    expect(flawOf(reading, true)).toEqual({ kind: "tone" });
  });

  it("주문한 색이 아니면 → 아무리 곱게 발라도 60점을 넘지 못한다", () => {
    const hand = new Hand("stick").follow();
    hand.ledger.toned = 0;
    expect(stepScore(hand.reading(), true)).toBe(60);
  });

  it("밖에 많이 묻혀도 바른 것은 바른 것이다 → 손이 갇히지 않고, 별만 안 붙는다", () => {
    const hand = square(new Hand("eye")),
      reading = hand.reading();
    expect(isApplied(reading)).toBe(true);
    expect(starsOf(stepScore(reading, false))).toBe(0);
  });

  it("쿠션을 네모로 덮으면(얼굴 밖까지) → 별이 안 붙는다", () => {
    expect(score(square(new Hand("base")))).toBeLessThan(40);
  });

  it("별: 40점부터 하나, 60점부터 둘, 85점부터 셋", () => {
    expect([0, 39, 40, 59, 60, 84, 85, 100].map(starsOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it.each(["brow", "eye", "liner", "lash"] as const)(
    "%s: 손이 꽤 떨려도(±18px) 다시 그으면 → 별이 붙는다(점수가 절벽처럼 떨어지지 않는다)",
    (id) => {
      const hand = new Hand(id).follow(18);
      for (let i = 0; i < 2 && !isApplied(hand.reading()); i += 1) hand.follow(18);
      expect(score(hand)).toBeGreaterThanOrEqual(40);
    },
  );

  it("손도 안 댔으면 → 0점", () => {
    const hand = new Hand("cheek");
    expect(score(hand)).toBe(0);
    expect(done(hand)).toBe(false);
  });
});

describe("roundScore", () => {
  it("가지마다의 평균에 막판 몫을 얹는다", () => {
    expect(roundScore([100, 100], 1, 0)).toBe(100);
    expect(roundScore([100, 100], 0, 0)).toBe(90);
  });

  it("하지 말라는 것을 바르면 깎인다", () => {
    expect(roundScore([100, 100], 0, 1)).toBe(82);
  });

  it("바른 것이 없으면 0점", () => {
    expect(roundScore([], 1, 0)).toBe(0);
  });
});
