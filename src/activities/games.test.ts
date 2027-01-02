import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ITEMS } from "@/lib/avatar/items";

import { getGame, listGames } from "./games";
import { getActivity } from "./index";

describe("games", () => {
  it("게임마다 → 놀이 목록에 같은 id 의 입구가 생긴다", () => {
    for (const game of listGames()) {
      expect(getActivity(game.id)?.id).toBe(game.id);
    }
  });

  it("게임의 id 는 놀거리 기록이 받는 모양(영어 소문자·숫자·하이픈 2~32자)이고 서로 겹치지 않는다", () => {
    const ids = listGames().map((game) => game.id);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9][a-z0-9-]{1,31}$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("목표의 수는 1 이상이다(시작 화면이 '몇 개를 모으면'이라고 적는다)", () => {
    for (const game of listGames()) expect(game.goal.count).toBeGreaterThan(0);
  });

  it("게임마다 → 목록 그림과 목표 그림의 주소가 있고 파일이 정말 있다", () => {
    const missing = listGames().flatMap(({ id, thumbnail, goal }) =>
      [thumbnail, goal.picture]
        .filter((address) => !address || !existsSync(path.join("public", address)))
        .map((address) => `${id}: ${address}`),
    );
    expect(missing).toEqual([]);
  });

  it("아이템이 나오는 게임으로 적은 것 → 정말 있는 게임의 id 다", () => {
    const unknown = Object.entries(ITEMS)
      .filter(([, { game }]) => game !== undefined && !getGame(game))
      .map(([id, { game }]) => `${id}: ${game}`);
    expect(unknown).toEqual([]);
  });
});
