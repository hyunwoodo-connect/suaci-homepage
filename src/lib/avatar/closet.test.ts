import { describe, expect, it } from "vitest";

import { Closet } from "./closet";
import { closetLabels } from "./closet-labels";
import { DEFAULT_LOOK, optionsFor } from "./outfit";

const IDLE = { trying: null, canUndo: false, home: "", hasNewsOnOther: false };

// 옷장 하나와, 눌린 것을 적는 칸
function mount(locks: Map<string, string>) {
  const parent = document.createElement("div");
  const calls: string[] = [];
  const closet = new Closet(
    parent,
    () => null,
    {
      onSet: () => {},
      onPick: (tab, value) => calls.push(`pick ${tab}:${value}`),
      onTry: (tab, value) => calls.push(`try ${tab}:${value}`),
      onUndo: () => calls.push("undo"),
      onBody: () => calls.push("body"),
      onShuffle: () => calls.push("shuffle"),
      onDone: () => calls.push("done"),
      onTurn() {},
      onTap() {},
    },
    { labels: closetLabels("ko"), locks: () => locks },
  );
  closet.show(true);
  const buttons = () => [...parent.querySelectorAll("button")];
  const named = (name: string) =>
    buttons().find((b) => b.getAttribute("aria-label")?.split(":")[0] === name)!;
  const cell = (value: string) => buttons().find((b) => b.dataset.value === value)!;
  const tip = () => parent.querySelector('[aria-live="polite"]')!.textContent;
  return { parent, closet, calls, named, cell, tip };
}

describe("Closet", () => {
  it("뒤로 → 옷장을 닫으라고 알린다", () => {
    const { closet, calls, named } = mount(new Map());
    closet.draw(DEFAULT_LOOK, IDLE);
    named("뒤로").click();
    expect(calls).toEqual(["done"]);
  });

  it("되돌리기 → 되돌릴 것이 있을 때만 보인다", () => {
    const { closet, named } = mount(new Map());
    closet.draw(DEFAULT_LOOK, IDLE);
    const before = named("되돌리기").style.visibility;
    closet.draw(DEFAULT_LOOK, { ...IDLE, canUndo: true });
    expect([before, named("되돌리기").style.visibility]).toEqual(["hidden", "visible"]);
  });

  it("장비 칸을 누르면 → 서랍이 그 칸의 옷으로 바뀐다", () => {
    const { closet, calls, named, cell } = mount(new Map());
    closet.draw(DEFAULT_LOOK, IDLE);
    named("보드").click();
    cell("board").click();
    expect(calls).toEqual(["pick board:board"]);
  });

  it("잠긴 칸 → 읽는 이름에 받는 곳이 붙고, 누르면 입어 보라고 알린다(고르지 않는다)", () => {
    const { closet, calls, named, cell } = mount(new Map([["board", "틈"]]));
    closet.draw(DEFAULT_LOOK, IDLE);
    named("보드").click();
    cell("board").click();
    expect([cell("board").getAttribute("aria-label"), calls]).toEqual([
      "스케이트보드 — DROP · 틈",
      ["try board:board"],
    ]);
  });

  it("입어 보는 중 → 어디서 받는지 적고, 그만두면 지운다", () => {
    const { closet, tip } = mount(new Map([["board", "틈"]]));
    closet.draw({ ...DEFAULT_LOOK, board: "board" }, { ...IDLE, trying: "board", canUndo: true });
    const during = tip();
    closet.draw(DEFAULT_LOOK, IDLE);
    expect([during, tip()]).toEqual(["DROP · 틈", ""]);
  });

  it("잠금이 풀리면 → 고를 수 있다", () => {
    const locks = new Map([["board", "틈"]]);
    const { closet, calls, named, cell } = mount(locks);
    closet.draw(DEFAULT_LOOK, IDLE);
    locks.delete("board");
    named("보드").click();
    cell("board").click();
    expect(calls).toEqual(["pick board:board"]);
  });

  it("이미 제 옷으로 입고 있는 것 → 잠겨 있어도 잠긴 칸으로 보이지 않는다", () => {
    const { closet, named, cell } = mount(new Map([["board", "틈"]]));
    closet.draw({ ...DEFAULT_LOOK, board: "board" }, IDLE);
    named("보드").click();
    expect(cell("board").getAttribute("aria-label")).toBe("스케이트보드");
  });

  it("보기를 바꾸는 단추를 누르면 → 초점이 새로 그린 같은 단추에 남는다", () => {
    const { parent, closet, cell } = mount(new Map());
    document.body.append(parent);
    closet.draw(DEFAULT_LOOK, IDLE);
    cell("view:slot").focus();
    cell("view:slot").click();
    const focused = document.activeElement as HTMLElement;
    parent.remove();
    expect(focused.dataset.value).toBe("view:slot");
  });

  it("소품의 모은 수 → '없음' 칸은 세지 않는다", () => {
    const { closet, named, cell } = mount(new Map([["board", "틈"]]));
    closet.draw(DEFAULT_LOOK, IDLE);
    named("등").click();
    const [owned, total] = cell("view:slot").textContent!.split(" ")[1].split("/");
    expect([owned, total]).toEqual(["5", "5"]);
  });

  it("사는 섬의 한 벌을 벗었으면 → 다시 입는 단추가 켜져 있다", () => {
    const { closet, cell } = mount(new Map());
    closet.draw({ ...DEFAULT_LOOK, isle: "candy" }, { ...IDLE, home: "candy" });
    const go = cell("isle:candy");
    expect([go.textContent, go.getAttribute("aria-disabled")]).toEqual(["WEAR", null]);
  });

  it("셋을 모은 섬 → MOVE IN, 그 아래 → TRY", () => {
    const locks = new Map([
      ["ray_board", "x"],
      ["moon_jelly", "x"],
    ]);
    const { closet, cell } = mount(locks);
    closet.draw(DEFAULT_LOOK, IDLE);
    expect(cell("isle:orbit").textContent).toBe("MOVE IN");
    locks.set("jetpack", "x");
    closet.draw(DEFAULT_LOOK, IDLE);
    expect(cell("isle:orbit").textContent).toBe("TRY");
  });

  it("머리 서랍 → 지금 몸이 입을 수 있는 것만", () => {
    const { parent, closet, named } = mount(new Map());
    const look = { ...DEFAULT_LOOK, body: "b", hair: "hair_crop" };
    closet.draw(look, IDLE);
    named("머리").click();
    const cells = [...parent.querySelectorAll<HTMLElement>("[data-value]")].map(
      (node) => node.dataset.value,
    );
    expect(cells).toEqual(["view:sets", "view:slot", ...optionsFor("hair", "b")]);
  });

  it("한 벌 판 → 다른 몸의 조각은 빼고 센다", () => {
    const { closet, cell } = mount(new Map());
    closet.draw({ ...DEFAULT_LOOK, body: "b", hair: "hair_crop" }, IDLE);
    const label = cell("isle:moonlight").getAttribute("aria-label");
    expect([cell("hair_holo"), label]).toEqual([undefined, "달밤 섬 4/4 MOVE IN"]);
  });

  it("다른 몸에 새 옷이 있으면 → 몸 바꾸기 단추에 점이 붙고, 없으면 떼어진다", () => {
    const { parent, closet } = mount(new Map());
    const dots = () => parent.querySelectorAll("[data-news]").length;
    closet.draw(DEFAULT_LOOK, { ...IDLE, hasNewsOnOther: true });
    const during = dots();
    closet.draw(DEFAULT_LOOK, IDLE);
    expect([during, dots()]).toEqual([1, 0]);
  });

  it("몸 바꾸기 → 알린다", () => {
    const { closet, calls, named } = mount(new Map());
    closet.draw(DEFAULT_LOOK, IDLE);
    named("몸 바꾸기").click();
    expect(calls).toEqual(["body"]);
  });
});
