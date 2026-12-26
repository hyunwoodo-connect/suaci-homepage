import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { Random } from "../core/random";
import type { GameEventMap } from "../events";
import { GameEvents } from "../events";
import { Hud } from "../hud";
import { FLOOD_ALL, FLOOD_OFF } from "../keyColor";
import { Mats } from "../look";
import type { GameMap, WaterBalloonSpot } from "../maps/map";
import type { Holder } from "../player/player";
import { Player } from "../player/player";
import type { Services } from "../services";
import { S } from "../settings";
import { from } from "../world/sphere";
import { Terrain } from "../world/terrain";
import type { WaterBalloons } from "./waterBalloons";
import { createWaterBalloons, firstBalloonFrom } from "./waterBalloons";

// 그리지 않는 작은 세계(평평한 땅 · 진짜 몸과 알림판 · 가짜 빛 방울) 위에 물풍선 놀이를 얹는다.
// 장면에 올린 것과 화면(DOM)에 붙인 것을 그대로 본다 — WebGL 은 쓰지 않는다

const DT = 1 / 60;
const STILL = { fx: 0, fy: 0, m: 0, dragFx: 0 },
  FORWARD = { fx: 0, fy: 1, m: 1, dragFx: 0 };
/** 서로 멀리 떨어진 세 자리(땅 가까이 · 하늘 높이 · 땅 가까이) */
const SPOTS: readonly WaterBalloonSpot[] = [
  { dist: 20, bear: 0, alt: 2 },
  { dist: 40, bear: 90, alt: 60 },
  { dist: 60, bear: 200, alt: 3 },
];

function world(spots: readonly WaterBalloonSpot[] | undefined, goal?: number) {
  const terrain = new Terrain(7, { flowers: 0, mounds: 0, clouds: 0 }, []);
  const events = new GameEvents();
  const player = new Player(terrain, events);
  player.goHome();
  const parent = document.createElement("div");
  const hud = new Hud(parent);
  const scene = new THREE.Scene();
  const mats = new Mats();
  const sceneBefore = scene.children.length,
    domBefore = parent.childElementCount;
  const s = {
    scene,
    map: { waterBalloons: spots, waterBalloonGoal: goal } as GameMap,
    events,
    terrain,
    player,
    camera: { camera: new THREE.PerspectiveCamera(58, 390 / 844, 0.1, 900) },
    fx: { burst: () => {} },
    hud,
    rng: new Random(7),
    mats,
  } as unknown as Services;
  const popped: GameEventMap["waterBalloonPopped"][] = [],
    cleared: GameEventMap["waterBalloonsCleared"][] = [];
  events.on("waterBalloonPopped", (e) => popped.push(e));
  events.on("waterBalloonsCleared", (e) => cleared.push(e));
  const game = createWaterBalloons(s, parent, new THREE.Texture());
  let time = 0;
  /** 한 프레임: 입력 → 몸 → 물풍선 */
  const frame = (intent = STILL) => {
    time += DT;
    player.begin(DT, intent);
    player.move();
    player.updateAlt();
    player.place(time);
    game?.update({ dt: DT, time });
  };
  /** 몸을 i 번째 물풍선 가운데로 옮긴다(순간 이동) */
  const jumpTo = (wb: WaterBalloons, i: number) => {
    const b = wb.list[i];
    player.teleport(b.v, null, b.alt - S.hover);
  };
  /** 판이 끝났다고 알린 것(터지는 것까지 다 보여 준 뒤) */
  const finished: { goal: number; seconds: number }[] = [];
  s.events.on("waterBalloonsFinished", (e) => finished.push(e));
  const counter = () => parent.querySelector('[role="status"]')?.textContent;
  return {
    s,
    scene,
    parent,
    hud,
    player,
    game,
    popped,
    cleared,
    frame,
    jumpTo,
    finished,
    counter,
    sceneBefore,
    domBefore,
  };
}

/** 지금 그려지는 물풍선 수(물풍선 묶음에 채운 칸) */
function afloat(scene: THREE.Scene): number {
  const bodies = scene.children.find(
    (c): c is THREE.InstancedMesh =>
      c instanceof THREE.InstancedMesh && c.geometry instanceof THREE.LatheGeometry,
  );
  return bodies?.count ?? 0;
}

/** 물풍선이 있는 세계(놀이가 꼭 만들어진다). goal: 먹으면 성공인 수(없으면 전부) */
function playing(goal?: number) {
  const w = world(SPOTS, goal);
  return { ...w, game: w.game! };
}

describe("물풍선이 없는 지도", () => {
  it("waterBalloons 가 없다 → 놀이를 만들지 않고 장면·화면에 아무것도 얹지 않는다", () => {
    const w = world(undefined);
    w.frame(FORWARD);
    expect([w.game, w.scene.children.length, w.parent.childElementCount]).toEqual([
      null,
      w.sceneBefore,
      w.domBefore,
    ]);
  });

  it("빈 목록 → 없는 것과 같다", () => {
    const w = world([]);
    expect([w.game, w.scene.children.length, w.parent.childElementCount]).toEqual([
      null,
      w.sceneBefore,
      w.domBefore,
    ]);
  });
});

describe("물풍선 먹기", () => {
  it("만들면 → 자리마다 하나씩, 땅 위 높이는 지도 값 그대로, 개수는 0 / 3", () => {
    const w = playing();
    expect([w.game.list.map((b) => b.alt), w.counter()]).toEqual([[2, 60, 3], "0 / 3"]);
  });

  it("멀리 있으면 → 먹지 않는다", () => {
    const w = playing();
    for (let i = 0; i < 30; i++) w.frame(FORWARD);
    expect([w.game.round.count, w.popped]).toEqual([0, []]);
  });

  it("몸이 닿으면 → 먹은 수가 오르고 몇 개째인지 알린다", () => {
    const w = playing();
    w.jumpTo(w.game, 0);
    w.frame();
    expect([w.game.round.eaten, w.popped, w.counter()]).toEqual([
      [true, false, false],
      [{ count: 1, goal: 3 }],
      "1 / 3",
    ]);
  });

  it("하늘 높이 뜬 물풍선 → 그 높이로 가면 먹는다", () => {
    const w = playing();
    w.jumpTo(w.game, 1);
    w.frame();
    expect(w.game.round.eaten).toEqual([false, true, false]);
  });

  it("하늘 높이 뜬 물풍선 바로 아래 땅 → 먹지 않는다", () => {
    const w = playing();
    w.player.teleport(w.game.list[1].v, null, 0);
    w.frame();
    expect(w.game.round.count).toBe(0);
  });

  it("놀이기구에 붙잡혀 있어도 → 먹는다", () => {
    const w = playing();
    const cannon: Holder = { rideName: "cannon" };
    w.player.grab(cannon);
    w.jumpTo(w.game, 0);
    w.frame();
    expect([w.player.isHeld, w.game.round.count]).toEqual([true, 1]);
  });

  it("순간 이동으로 건너뛴 길 위의 물풍선 → 먹지 않는다(지나온 길로 치지 않는다)", () => {
    const w = playing();
    const b = w.game.list[0];
    // 물풍선을 사이에 둔 양쪽 20m 밖: 이쪽에 섰다가 저쪽으로 순간 이동
    const here = b.v.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), 20 / S.R),
      there = b.v.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), -20 / S.R);
    w.player.teleport(here, null, b.alt - S.hover);
    w.frame();
    w.player.teleport(there, null, b.alt - S.hover);
    w.frame();
    expect(w.game.round.count).toBe(0);
  });
});

describe("물풍선 시계", () => {
  it("움직이기 전 → 시계가 가지 않는다", () => {
    const w = playing();
    for (let i = 0; i < 60; i++) w.frame();
    expect([w.game.round.stage, w.game.round.seconds]).toEqual(["waiting", 0]);
  });

  it("처음 움직인 프레임부터 → 프레임 시계로 간다", () => {
    const w = playing();
    for (let i = 0; i < 30; i++) w.frame();
    for (let i = 0; i < 60; i++) w.frame(FORWARD);
    expect(w.game.round.seconds).toBeCloseTo(1, 5);
  });

  it("처음 움직인 프레임 → 판이 시작됐다고 한 번 알린다(가만히 있는 동안은 알리지 않는다)", () => {
    const w = playing();
    let started = 0;
    w.s.events.on("waterBalloonsStarted", () => started++);
    for (let i = 0; i < 30; i++) w.frame();
    expect(started).toBe(0);
    for (let i = 0; i < 30; i++) w.frame(FORWARD);
    expect(started).toBe(1);
  });

  it("다 먹으면 → 걸린 시간과 함께 알리고 시계가 멈춘다", () => {
    const w = playing();
    for (let i = 0; i < 60; i++) w.frame(FORWARD);
    for (const i of [0, 1, 2]) {
      w.jumpTo(w.game, i);
      w.frame();
    }
    const seconds = w.game.round.seconds;
    for (let i = 0; i < 30; i++) w.frame(FORWARD);
    expect(w.cleared).toEqual([{ seconds }]);
    expect([w.game.round.stage, w.game.round.seconds]).toEqual(["cleared", seconds]);
    expect(seconds).toBeCloseTo(63 / 60, 5);
  });
});

describe("물풍선 성공 뒤", () => {
  /** 셋을 다 먹고 판이 끝났다고 알릴 때까지 */
  function cleared() {
    const w = playing();
    for (const i of [0, 1, 2]) {
      w.jumpTo(w.game, i);
      w.frame();
    }
    for (let i = 0; i < 120; i++) w.frame();
    return w;
  }

  it("마지막을 먹은 바로 그 프레임 → 끝났다고는 아직 알리지 않는다(터지는 것을 보고 나서)", () => {
    const w = playing();
    for (const i of [0, 1, 2]) {
      w.jumpTo(w.game, i);
      w.frame();
    }
    expect(w.finished).toEqual([]);
  });

  it("조금 뒤 → 판이 끝났다고 한 번 알린다(먹은 수·걸린 시간)", () => {
    const w = cleared();
    expect(w.finished).toEqual([{ goal: 3, seconds: w.game.round.seconds }]);
  });

  it("한 번 더 → 수·시계가 0 으로, 몸은 그 자리 그대로", () => {
    const w = cleared();
    const stood = w.player.p.clone();
    w.game.playAgain();
    w.frame();
    expect([w.counter(), w.game.round.seconds]).toEqual(["0 / 3", 0]);
    expect(w.player.p.distanceTo(stood)).toBe(0);
  });

  it("한 번 더 → 내가 서 있는 자리의 물풍선은 나오자마자 먹히지 않는다", () => {
    const w = cleared();
    w.game.playAgain();
    for (let i = 0; i < 120; i++) w.frame();
    expect([w.game.round.count, w.game.round.stage]).toEqual([0, "waiting"]);
  });

  it("한 번 더 → 그 자리를 벗어났다 돌아오면 다시 먹힌다", () => {
    const w = cleared();
    w.game.playAgain();
    w.jumpTo(w.game, 0);
    for (let i = 0; i < 120; i++) w.frame();
    w.jumpTo(w.game, 2);
    w.frame();
    expect([w.game.round.eaten, w.popped.at(-1)]).toEqual([
      [false, false, true],
      { count: 1, goal: 3 },
    ]);
  });

  it("한 번 더 → 다른 물풍선은 모두 돌아와 다시 먹을 수 있다", () => {
    const w = cleared();
    w.game.playAgain();
    for (let i = 0; i < 120; i++) w.frame();
    for (const i of [0, 1]) {
      w.jumpTo(w.game, i);
      w.frame();
    }
    expect(w.game.round.eaten).toEqual([true, true, false]);
  });

  it("계속 놀기 → 놀이 화면이 사라지고 물풍선은 더 먹히지 않는다", () => {
    const w = cleared();
    w.game.keepPlaying();
    w.jumpTo(w.game, 0);
    w.frame();
    expect([w.parent.childElementCount, w.game.round.stage, w.popped.length]).toEqual([
      w.domBefore,
      "over",
      3,
    ]);
  });
});

describe("끝 장면의 라임 물결", () => {
  /** 톤 값의 물결: 가운데(xyz)와 물결 끝의 코사인(w) */
  const floodOf = (w: ReturnType<typeof playing>) => w.s.mats.lookU.flood.value;
  /** 셋을 다 먹는다(마지막은 2 번) */
  function eatAll() {
    const w = playing();
    for (const i of [0, 1, 2]) {
      w.jumpTo(w.game, i);
      w.frame();
    }
    return w;
  }

  it("다 먹기 전 → 물결이 없다", () => {
    const w = playing();
    w.jumpTo(w.game, 0);
    w.frame();
    w.frame();
    expect(floodOf(w).w).toBe(FLOOD_OFF);
  });

  it("마지막을 먹으면 → 그 물풍선 자리에서 물결이 퍼지기 시작한다", () => {
    const w = eatAll();
    w.frame();
    const flood = floodOf(w),
      last = w.game.list[2].v;
    expect([flood.x, flood.y, flood.z]).toEqual([last.x, last.y, last.z]);
    expect(flood.w).toBeLessThan(1);
    expect(flood.w).toBeGreaterThan(0.99);
  });

  it("시간이 갈수록 → 물결이 넓어진다(코사인이 준다)", () => {
    const w = eatAll();
    w.frame();
    const early = floodOf(w).w;
    for (let i = 0; i < 60; i++) w.frame();
    expect(floodOf(w).w).toBeLessThan(early);
  });

  it("오래 뒤 → 온 행성이 물든다", () => {
    const w = eatAll();
    for (let i = 0; i < 60 * 6; i++) w.frame();
    expect(floodOf(w).w).toBe(FLOOD_ALL);
  });

  it("한 번 더 → 섬이 제 색으로 돌아온다", () => {
    const w = eatAll();
    for (let i = 0; i < 120; i++) w.frame();
    w.game.playAgain();
    w.frame();
    expect(floodOf(w).w).toBe(FLOOD_OFF);
  });

  it("계속 놀기 → 물든 채로 남고 끝까지 퍼진다", () => {
    const w = eatAll();
    for (let i = 0; i < 120; i++) w.frame();
    w.game.keepPlaying();
    for (let i = 0; i < 60 * 6; i++) w.frame();
    expect(floodOf(w).w).toBe(FLOOD_ALL);
  });

  it("치우면 → 물결도 걷힌다", () => {
    const w = eatAll();
    w.frame();
    w.game.dispose();
    expect(floodOf(w).w).toBe(FLOOD_OFF);
  });
});

describe("물풍선 화면 숨기기·치우기", () => {
  it("꾸미기 씬이 열리면 → 놀이 화면이 숨고, 닫히면 돌아온다", () => {
    const w = playing();
    const root = w.parent.lastElementChild as HTMLElement;
    w.hud.setStudio(true);
    w.frame();
    const hidden = root.style.display;
    w.hud.setStudio(false);
    w.frame();
    expect([hidden, root.style.display]).toEqual(["none", ""]);
  });

  it("세상이 보이고 조금 뒤 → 놀이를 알리는 한 줄(꾸미기 씬 동안은 미룬다)", () => {
    const w = playing();
    w.hud.setStudio(true);
    for (let i = 0; i < 120; i++) w.frame();
    const during = w.hud.hint.textContent;
    w.hud.setStudio(false);
    for (let i = 0; i < 60; i++) w.frame();
    expect([during, w.hud.hint.textContent]).toEqual([
      "정처 없이 떠다니세요",
      "끌어서 날아가 물풍선 3개를 먹어요",
    ]);
  });

  it("dispose → 장면과 화면에서 사라진다", () => {
    const w = playing();
    w.frame();
    w.game.dispose();
    expect([w.scene.children.length, w.parent.childElementCount]).toEqual([
      w.sceneBefore,
      w.domBefore,
    ]);
  });
});

describe("목표 수가 물풍선 수보다 적은 지도", () => {
  it("만들면 → 물풍선은 지도에 있는 대로 다 뜨고, 개수판은 목표 수를 센다", () => {
    const w = playing(2);
    expect([w.game.list.length, w.game.round.goal, w.counter()]).toEqual([3, 2, "0 / 2"]);
  });

  it("목표 수만큼 먹으면 → 성공을 알리고, 남은 물풍선도 함께 터져 사라진다", () => {
    const w = playing(2);
    w.jumpTo(w.game, 2);
    w.frame();
    w.jumpTo(w.game, 0);
    w.frame();
    const stage = w.game.round.stage;
    // 터지는 시간이 지나면 남은 것까지 묶음에서 빠진다
    for (let i = 0; i < 60; i++) w.frame();
    expect([stage, w.cleared.length, w.popped.at(-1), afloat(w.scene)]).toEqual([
      "cleared",
      1,
      { count: 2, goal: 2 },
      0,
    ]);
  });

  it("성공한 뒤 남았던 자리에 닿아도 → 더 먹지 않는다", () => {
    const w = playing(2);
    w.jumpTo(w.game, 0);
    w.frame();
    w.jumpTo(w.game, 1);
    w.frame();
    w.jumpTo(w.game, 2);
    w.frame();
    expect([w.game.round.count, w.popped.length]).toEqual([2, 2]);
  });

  it("목표 수가 물풍선 수보다 크거나 0 이하이거나 정수가 아니면 → 있는 만큼(전부)으로 본다", () => {
    const goals = [9, 0, 1.5].map((asked) => playing(asked).game.round.goal);
    expect(goals).toEqual([3, 3, 3]);
  });

  it("성공한 뒤 한 번 더 → 먹지 않고 남았던 것까지 모두 다시 뜬다", () => {
    const w = playing(2);
    w.jumpTo(w.game, 0);
    w.frame();
    w.jumpTo(w.game, 1);
    w.frame();
    for (let i = 0; i < 60; i++) w.frame();
    const afterClear = afloat(w.scene);
    w.game.playAgain();
    // 물풍선 자리에서 비켜난 뒤(그 자리에 있으면 벗어날 때까지 나오지 않는다) 차례로 돌아온다
    w.player.goHome();
    for (let i = 0; i < 60; i++) w.frame();
    expect([afterClear, afloat(w.scene)]).toEqual([0, 3]);
  });

  it("한 번 더 → 남았던 것까지 모두 돌아오고 개수판이 0 / 목표 수", () => {
    const w = playing(2);
    w.jumpTo(w.game, 0);
    w.frame();
    w.jumpTo(w.game, 1);
    w.frame();
    w.game.playAgain();
    expect([w.game.round.stage, w.game.round.eaten, w.counter()]).toEqual([
      "waiting",
      [false, false, false],
      "0 / 2",
    ]);
  });
});

describe("firstBalloonFrom — 출발 자리에서 바라볼 첫 물풍선", () => {
  const home = from(0, 0);

  it("가까운 것이 둘 → 땅 위 거리로 더 가까운 것의 자리", () => {
    const sight = firstBalloonFrom(home, [
      { dist: 12, bear: 90, alt: 4 },
      { dist: 6, bear: 200, alt: 40 },
    ]);
    const nearer = from(6, 200);
    expect(sight?.distanceTo(nearer)).toBeCloseTo(0, 6);
  });

  it("40m 안에 없으면 → null(마을 중심을 본다)", () => {
    const sight = firstBalloonFrom(home, [{ dist: 30, bear: 0, alt: 4 }]);
    expect(sight).toBeNull();
  });

  it("물풍선이 없는 지도 → null", () => {
    expect(firstBalloonFrom(home, [])).toBeNull();
  });
});
