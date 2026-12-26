import { describe, expect, it } from "vitest";

import { farewell } from "./note";

describe("note", () => {
  it("고양이를 세 번 넘게 건드렸으면 그 얘기를 한다", () => {
    const note = farewell({ seconds: 70, scolds: 3, flows: 1 });
    expect(note).toBe("고양이한테 3번 혼났다. 뭐 샀더라?");
  });

  it("안 혼나고 50초 안에 깼으면 손가락 얘기", () => {
    expect(farewell({ seconds: 49.9, scolds: 0, flows: 1 })).toBe("손가락에 불이 났다. 뭐 샀더라?");
  });

  it("85초를 넘겼으면 아껴 터뜨린 것", () => {
    const note = farewell({ seconds: 85, scolds: 1, flows: 1 });
    expect(note).toBe("하나하나 아껴 터뜨렸다. 뭐 샀더라?");
  });

  it("세 판 넘게 한 번도 안 끊고 넘겼으면 그 수를 말한다", () => {
    const note = farewell({ seconds: 60, scolds: 1, flows: 4 });
    expect(note).toBe("4판을 한 번도 안 끊었다. 뭐 샀더라?");
  });

  it("그 밖에: 한 번도 안 혼났으면 고양이 얘기, 혼났으면 담담하게", () => {
    const calm = farewell({ seconds: 70, scolds: 0, flows: 1 }),
      plain = farewell({ seconds: 60, scolds: 2, flows: 0 });
    expect(calm).toBe("고양이도 안 깨웠다. 뭐 샀더라?");
    expect(plain).toBe("뽁뽁이는 다 터졌다. 뭐 샀더라?");
  });

  it("어느 문장이든 끝은 택배 얘기다", () => {
    expect(farewell({ seconds: 200, scolds: 9, flows: 0 })).toMatch(/뭐 샀더라\?$/);
  });
});
