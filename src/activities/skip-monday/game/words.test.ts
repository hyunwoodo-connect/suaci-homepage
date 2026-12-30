import { describe, expect, it } from "vitest";

import { dateOn, daysOn, mondayOf } from "./calendar";

describe("달력", () => {
  it("일요일도 그 주의 월요일에서 시작한다", () => {
    const monday = mondayOf(new Date(2026, 11, 27));
    expect([monday.getMonth(), monday.getDate()]).toEqual([11, 21]);
  });

  it("해를 넘겨도 날짜가 이어진다", () => {
    const monday = mondayOf(new Date(2026, 11, 28));
    expect(dateOn(monday, 0, 4)).toEqual({ month: 1, date: 1 });
  });

  it("주말 섬만 이틀이다", () => {
    expect([daysOn(0), daysOn(5)]).toEqual([1, 2]);
  });
});
