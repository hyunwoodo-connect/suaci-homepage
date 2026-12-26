import { expect, it } from "vitest";

import { flightNote } from "./note";

it("어떻게 날았느냐에 따라 끝의 한 줄이 다르다", () => {
  expect(flightNote({ hits: 0, golds: 8, bestChain: 100 })).toContain("싹쓸이");
  expect(flightNote({ hits: 0, golds: 3, bestChain: 60 })).toContain("0통");
  expect(flightNote({ hits: 1, golds: 3, bestChain: 70 })).toContain("70개");
  expect(flightNote({ hits: 2, golds: 0, bestChain: 12 })).toContain("2통");
  expect(flightNote({ hits: 4, golds: 0, bestChain: 12 })).toContain("못 본 걸로");
  expect(flightNote({ hits: 9, golds: 0, bestChain: 80 })).toContain("연차 맞아요");
});
