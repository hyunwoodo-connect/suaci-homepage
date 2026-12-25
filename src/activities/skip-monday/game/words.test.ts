import { describe, expect, it } from "vitest";

import { dateOn, daysOn, mondayOf } from "./calendar";
import { endingNote, fallLine, perfectLine } from "./quips";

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

describe("한마디", () => {
  it("끝 화면은 오늘 요일을 말한다", () => {
    const some = { skipped: 1, goal: 4 };
    expect(endingNote(new Date(2026, 11, 28), some)).toBe("오늘 월요일인 건 비밀");
    expect(endingNote(new Date(2026, 11, 26), some)).toBe("오늘은 진짜로 주말");
  });

  it("월요일을 모두 건너뛰었으면 요일보다 그걸 말한다", () => {
    const note = endingNote(new Date(2026, 11, 28), { skipped: 3, goal: 4 });
    expect(note).toContain("못 본 척");
  });

  it("떨어지면 닿으려던 요일마다 다르다", () => {
    expect(fallLine(4)).toContain("금요일");
    expect(fallLine(5)).toContain("주말");
  });

  it("이을수록 말이 길어진다", () => {
    expect([1, 2, 3].map(perfectLine)).toEqual(["딱!", "딱딱!", "딱딱딱!"]);
  });
});
