import { describe, expect, it } from "vitest";

import { eveningNote } from "./note";

const USUAL = { seconds: 70, oops: 3, missed: 20, bestCombo: 3 };

describe("eveningNote", () => {
  it("반가운 것을 여섯 번 넘게 그으면 → 그 수를 말한다", () => {
    expect(eveningNote({ ...USUAL, oops: 7 })).toBe("치킨·택배를 7번이나 꺼 버림");
  });

  it("하나도 안 건드리고 거의 안 놓치면 → 완벽한 퇴근", () => {
    expect(eveningNote({ ...USUAL, oops: 0, missed: 2 })).toBe("치킨도 택배도 무사. 이게 퇴근이지");
  });

  it("한 획에 여섯 넘게 끄면 → 그 수를 말한다", () => {
    expect(eveningNote({ ...USUAL, bestCombo: 7 })).toBe("한 획에 7개, 손이 칼이네");
  });

  it("45초 안에 깨면 → 답장은 내일", () => {
    expect(eveningNote({ ...USUAL, seconds: 41 })).toBe("답장은 내일의 내가 할게요");
  });

  it("안 건드렸지만 많이 놓쳤으면 → 안 건드린 것을 말한다", () => {
    expect(eveningNote({ ...USUAL, oops: 0 })).toBe("반가운 건 하나도 안 건드렸어");
  });

  it("마흔 개 넘게 놓쳤으면 → 흘려보냈다고 한다", () => {
    expect(eveningNote({ ...USUAL, missed: 44 })).toBe("반은 그냥 흘려보냄, 그것도 방법");
  });

  it("한 번만 그었으면 → 비밀", () => {
    expect(eveningNote({ ...USUAL, oops: 1 })).toBe("치킨 한 번 꺼 버린 건 비밀");
  });

  it("그 밖에는 → 급한 일이면 전화하겠지", () => {
    expect(eveningNote(USUAL)).toBe("급한 일이면 전화하겠지");
  });
});
