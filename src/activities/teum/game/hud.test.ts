import { describe, expect, it } from "vitest";

import { Hud } from "./hud";

describe("Hud 소리 끄기 단추", () => {
  it("달기 전 → 단추가 없다(낼 소리가 없으면 보이지 않는다)", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    expect(parent.querySelector("button")).toBeNull();
    hud.dispose();
  });

  it("누르면 → 끄기·켜기를 알리고 읽는 이름이 바뀐다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    const got: boolean[] = [];
    hud.showMuteToggle(false, (muted) => got.push(muted));
    const button = parent.querySelector("button")!;
    const before = button.getAttribute("aria-label");
    button.click();
    expect([before, button.getAttribute("aria-label"), got]).toEqual([
      "소리 끄기",
      "소리 켜기",
      [true],
    ]);
    hud.dispose();
  });

  it("두 번 달아도 → 단추는 하나, dispose 하면 지운다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.showMuteToggle(true, () => {});
    hud.showMuteToggle(true, () => {});
    const count = parent.querySelectorAll("button").length;
    hud.dispose();
    expect([count, parent.querySelectorAll("button").length]).toEqual([1, 0]);
  });
});

describe("Hud 나가기 단추", () => {
  it("누르면 → 나가겠다고 알린다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    let left = 0;
    hud.showLeave(() => left++);
    const button = parent.querySelector<HTMLButtonElement>('button[aria-label="나가기"]')!;
    button.click();
    expect([left, parseInt(button.style.width), parseInt(button.style.height)]).toEqual([
      1, 44, 44,
    ]);
    hud.dispose();
  });

  it("꾸미기 씬 동안 → 그대로 보이고 씬 위로 올라온다(꾸미다가도 나갈 수 있다), 닫으면 → 돌아온다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.showLeave(() => {});
    const button = parent.querySelector<HTMLButtonElement>('button[aria-label="나가기"]')!;
    hud.setStudio(true);
    const during = [button.style.display, button.style.zIndex];
    hud.setStudio(false);
    expect([during, button.style.zIndex]).toEqual([["", "4"], ""]);
    hud.dispose();
  });

  it("두 번 달아도 → 단추는 하나, dispose 하면 지운다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.showLeave(() => {});
    hud.showLeave(() => {});
    const count = parent.querySelectorAll("button").length;
    hud.dispose();
    expect([count, parent.querySelectorAll("button").length]).toEqual([1, 0]);
  });
});

describe("Hud 꾸미기 씬", () => {
  it("열면 → 안내 줄·말풍선은 숨고 소리 단추는 남아 무대 위로, 닫으면 → 제자리", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.showMuteToggle(false, () => {});
    const mute = parent.querySelector("button")!;
    const before = mute.style.right;
    hud.setStudio(true);
    const open = [
      hud.hint.style.display,
      hud.talk.style.display,
      mute.style.display,
      mute.style.zIndex,
    ];
    hud.setStudio(false);
    expect(open).toEqual(["none", "none", "", "4"]);
    expect([hud.hint.style.display, mute.style.right, mute.style.zIndex]).toEqual(["", before, ""]);
    hud.dispose();
  });

  it("열려 있는 동안 → isInStudio 가 true(따로 얹은 놀이 화면이 이것을 보고 같이 숨는다)", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    const before = hud.isInStudio;
    hud.setStudio(true);
    const open = hud.isInStudio;
    hud.setStudio(false);
    expect([before, open, hud.isInStudio]).toEqual([false, true, false]);
    hud.dispose();
  });
});

describe("Hud 끌기 시연", () => {
  // 시연(손가락이 동그라미를 위로 미는 그림)이 보이나
  const coachShown = (hud: Hud) => hud.coach.style.display !== "none";

  it("처음 → 엄지 자리에 보이고, 프레임마다 손가락이 위로 민다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.update({ dt: 0.3, time: 0.3 });
    const early = hud.coachLift;
    hud.update({ dt: 0.5, time: 0.8 });
    expect([coachShown(hud), early < hud.coachLift]).toEqual([true, true]);
    hud.dispose();
  });

  it("처음 끌면(endCoach) → 사라지고 다시 나오지 않는다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.endCoach();
    hud.setStudio(true);
    hud.setStudio(false);
    expect(coachShown(hud)).toBe(false);
    hud.dispose();
  });

  it("꾸미기 씬 동안 → 숨고, 닫으면 → 돌아온다(아직 끌어 보지 않았다)", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.setStudio(true);
    const during = coachShown(hud);
    hud.setStudio(false);
    expect([during, coachShown(hud)]).toEqual([false, true]);
    hud.dispose();
  });

  it("손가락을 받지 않는다(그 위에서 끌어도 캔버스가 받는다)", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    expect(hud.coach.style.pointerEvents).toBe("none");
    hud.dispose();
  });
});

describe("Hud 끌기 동그라미", () => {
  it("놀이기구에 붙잡힌 동안(dimStick) → 흐려지고, 풀리면 → 제 진하기", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.dimStick(true);
    const dim = Number(hud.stick.style.opacity);
    hud.dimStick(false);
    expect([dim < 0.5, hud.stick.style.opacity]).toEqual([true, "1"]);
    hud.dispose();
  });
});

describe("Hud 먼저 읽혀야 하는 안내", () => {
  it("지키는 동안 → 다른 안내가 덮지 못하고, 지나면 → 덮는다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.sayFirst("목표", 6, 3);
    hud.say("고래가 지나갑니다");
    const during = hud.hint.textContent;
    hud.update({ dt: 3.1, time: 3.1 });
    hud.say("고래가 지나갑니다");
    expect([during, hud.hint.textContent]).toEqual(["목표", "고래가 지나갑니다"]);
    hud.dispose();
  });

  it("지키는 동안 지나간 '한 번만' 안내 → 나중에 다시 만나면 그때 뜬다", () => {
    const parent = document.createElement("div");
    const hud = new Hud(parent);
    hud.sayFirst("목표", 6, 3);
    hud.sayOnce("grow", "굴릴수록 커집니다");
    hud.update({ dt: 3.1, time: 3.1 });
    hud.sayOnce("grow", "굴릴수록 커집니다");
    expect(hud.hint.textContent).toBe("굴릴수록 커집니다");
    hud.dispose();
  });
});
