import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { GENTLE_SPEED } from "./gentle";
import { pointAt } from "./path";
import type { Round } from "./round";
import {
  backTo,
  drag,
  HOLD,
  isShortOfSticker,
  lift,
  PAW_SECONDS,
  pawStop,
  press,
  reachOf,
  shoo,
  startRound,
} from "./round";
import { CAT_BOX, GOAL, LAND, LAST } from "./tapes";

/** 아홉째 상자(0부터 센 차례) — 곧은 한 줄이 통째로 살살 구간이다 */
const NINTH = 8;
import { scribble, STEADY, traceBox } from "./testing/player";

const SEEDS = [1, 7, 42, 1234, 99991];

// index 번째 상자까지 깔끔하게 뜯어 놓은 판
function roundAt(index: number, seed = 7): Round {
  const round = startRound(seed);
  while (round.opened < index) traceBox(round, STEADY);
  return round;
}

// 지금 상자의 처음에서 along 까지 선을 따라 긋는다(손은 누른 채)
function traceTo(round: Round, along: number, finger = 1) {
  for (let guard = 0; guard < 5000 && round.knife && round.cut < along - 0.01; guard += 1) {
    const next = Math.min(along, round.cut + 4),
      aim = pointAt(round.tape.line, next);
    drag(round, finger, aim.x - round.knife.x, aim.y - round.knife.y);
  }
}

// 지금 긋던 줄에서 직각으로 벗어난다(삐끗을 낸다)
function veer(round: Round, finger = 1) {
  const { line } = round.tape,
    a = pointAt(line, round.cut),
    b = pointAt(line, round.cut + 1);
  const out = drag(round, finger, -(b.y - a.y) * 100, (b.x - a.x) * 100);
  // 모서리 바로 뒤에서는 한쪽 옆이 앞줄의 굵기 안이다 — 그러면 반대쪽으로 벗어난다
  if (out === "slip" || out === "astray" || out === "bump") return out;
  return drag(round, finger, (b.y - a.y) * 300, -(b.x - a.x) * 300);
}

describe("round — 긋기", () => {
  it("테이프를 따라 그으면 열 개가 다 뜯기고, 열 번째에 깬다", () => {
    for (const seed of SEEDS) {
      const round = startRound(seed),
        outs = Array.from({ length: GOAL }, () => traceBox(round, STEADY));
      expect(outs.slice(0, LAST).every((out) => out === "open")).toBe(true);
      expect(outs[LAST]).toBe("clear");
      expect(round.opened).toBe(GOAL);
      expect(round.slips).toBe(0);
    }
  });

  it("첫 손짓은 무조건 된다: 첫 상자는 비뚤게 그어도 삐끗하지 않고 뜯긴다", () => {
    const round = startRound(3);
    press(round, 1);
    const outs = [drag(round, 1, 90, 70), drag(round, 1, 90, -120), drag(round, 1, 200, 40)];
    expect(outs).not.toContain("slip");
    expect(round.opened).toBe(1);
    expect(round.slips).toBe(0);
  });

  it("누른 자리는 상관없다 — 손가락이 움직인 만큼만 칼이 간다(누르기만 해서는 아무 일도 없다)", () => {
    const round = startRound(3);
    expect(press(round, 1)).toBe(true);
    expect(round.knife).toEqual(pointAt(round.tape.line, 0));
    expect(drag(round, 1, 0, 0)).toBe("none");
    expect(round.cut).toBe(0);
  });

  it("빨리 긋든 천천히 긋든 판정이 같다: 한 번에 멀리 움직여도 잘게 나눠 움직인 것과 같은 데까지 뜯긴다", () => {
    const slow = roundAt(2),
      fast = roundAt(2),
      aim = pointAt(slow.tape.line, 150),
      from = pointAt(slow.tape.line, 0);
    press(slow, 1);
    for (let k = 0; k < 50; k += 1) drag(slow, 1, (aim.x - from.x) / 50, (aim.y - from.y) / 50);
    press(fast, 1);
    drag(fast, 1, aim.x - from.x, aim.y - from.y);
    expect(fast.cut).toBeCloseTo(slow.cut, 6);
    expect(fast.cut).toBeCloseTo(150, 6);
  });

  it("손을 떼면 뜯은 데는 남되 끝이 조금 다시 붙고, 다시 누르면 거기서부터 긋는다", () => {
    const round = roundAt(2);
    press(round, 1);
    traceTo(round, 100);
    lift(round, 1);
    expect(round.cut).toBeCloseTo(80, 6);
    press(round, 2);
    expect(round.knife).toEqual(pointAt(round.tape.line, round.cut));
  });

  it("테이프 굵기의 가장자리로 가면 아슬아슬(close), 가운데면 그냥 뜯는 중(cut)", () => {
    const round = roundAt(2),
      { line, reach } = round.tape,
      a = pointAt(line, 0),
      b = pointAt(line, 10),
      // 선에 직각인 쪽
      nx = -(b.y - a.y) / 10,
      ny = (b.x - a.x) / 10;
    press(round, 1);
    expect(drag(round, 1, b.x - a.x, b.y - a.y)).toBe("cut");
    const edge = reach * 0.9,
      out = drag(round, 1, b.x - a.x + nx * edge, b.y - a.y + ny * edge);
    expect(out).toBe("close");
  });
});

describe("round — 끝", () => {
  it("끝 고리에 닿으면 뜯긴다: 끝점에서 조금 비켜 멈춰도 된다(그 바로 앞에서 멈추면 아직이다)", () => {
    const near = roundAt(2),
      short = roundAt(2),
      { total } = near.tape.line;
    press(near, 1);
    traceTo(near, total - 5);
    expect(near.opened).toBe(3);
    press(short, 1);
    traceTo(short, total - 9);
    expect(short.opened).toBe(2);
  });
});

describe("round — 삐끗", () => {
  it("모서리를 돌기 전에 테이프 밖으로 나가면 처음부터: 뜯은 데가 사라지고 칼을 놓친다", () => {
    const round = roundAt(2),
      { line, reach } = round.tape,
      a = pointAt(line, 0),
      b = pointAt(line, 10),
      nx = -(b.y - a.y) / 10,
      ny = (b.x - a.x) / 10;
    press(round, 1);
    traceTo(round, 120);
    const out = drag(round, 1, nx * (reach + 2), ny * (reach + 2));
    expect(out).toBe("slip");
    expect(round.cut).toBe(0);
    expect(round.knife).toBeNull();
    expect(round.slips).toBe(1);
    expect(round.opened).toBe(2);
  });

  it("모서리를 제대로 돌았으면 삐끗해도 그 모서리까지만 다시 붙는다", () => {
    const round = roundAt(3),
      { line } = round.tape,
      [, first, second] = line.marks;
    press(round, 1);
    traceTo(round, second + HOLD + 5);
    expect(veer(round)).toBe("slip");
    expect(round.cut).toBe(second);
    lift(round, 1);
    press(round, 2);
    traceTo(round, second + HOLD - 5, 2);
    veer(round, 2);
    // 둘째 모서리를 돌자마자 삐끗했다: 그 모서리는 아직 못 잡았다 — 첫 모서리로
    expect(round.cut).toBe(first);
    expect(round.slips).toBe(2);
  });

  it("모서리를 지나쳐 버린 손은 그 모서리를 못 잡는다(꺾을 데서 안 꺾으면 앞 모서리로 돌아간다)", () => {
    const round = roundAt(2),
      { line } = round.tape,
      corner = line.marks[1],
      a = pointAt(line, 0),
      b = pointAt(line, corner);
    press(round, 1);
    // 첫 줄의 쪽 그대로 모서리를 60 넘겨 긋는다
    const ux = (b.x - a.x) / corner,
      uy = (b.y - a.y) / corner;
    expect(drag(round, 1, ux * (corner + 60), uy * (corner + 60))).toBe("slip");
    expect(round.cut).toBe(0);
  });

  it("삐끗한 손가락은 뗐다가 다시 눌러야 한다 — 누른 채 비벼서는 이어지지 않는다", () => {
    const round = roundAt(2);
    press(round, 1);
    traceTo(round, 30);
    veer(round);
    drag(round, 1, 0, 200);
    expect(round.slips).toBe(1);
    const aim = pointAt(round.tape.line, 30),
      from = pointAt(round.tape.line, 0);
    expect(drag(round, 1, aim.x - from.x, aim.y - from.y)).toBe("none");
    expect(press(round, 1)).toBe(false);
    lift(round, 1);
    expect(press(round, 1)).toBe(true);
    expect(drag(round, 1, aim.x - from.x, aim.y - from.y)).toBe("cut");
  });

  it("흔들리는 손: 굵기의 절반쯤 흔들리면 안 삐끗하고, 굵기보다 크게 흔들리면 삐끗한다", () => {
    for (const index of [2, 5, LAST]) {
      const calm = roundAt(index),
        wild = roundAt(index),
        { reach } = calm.tape,
        gentle = { step: 5, wobble: reach * 0.3, random: seeded(11) },
        shaky = { step: 5, wobble: reach * 1.6, random: seeded(11) };
      expect(traceBox(calm, gentle)).not.toBe("slip");
      expect(traceBox(wild, shaky)).toBe("slip");
    }
  });
});

describe("round — 꼼수는 안 통한다", () => {
  it("가만히 두기: 손을 안 대거나 누르고만 있으면 아무것도 안 뜯긴다", () => {
    const round = startRound(5);
    press(round, 1);
    for (let k = 0; k < 1000; k += 1) drag(round, 1, 0, 0);
    expect(round.cut).toBe(0);
    expect(round.opened).toBe(0);
  });

  it("끝점만 누르기: 처음에서 끝으로 한 번에 건너뛰면 꺾인 테이프는 삐끗한다", () => {
    for (let index = 2; index < GOAL; index += 1) {
      const round = roundAt(index),
        { line } = round.tape,
        from = pointAt(line, 0),
        to = pointAt(line, line.total);
      press(round, 1);
      // 첫 줄을 조금 타다 벗어나면 삐끗, 처음부터 엉뚱한 쪽이면 칼만 놓친다 — 어느 쪽이든 뜯기지 않는다
      expect(["slip", "astray"]).toContain(drag(round, 1, to.x - from.x, to.y - from.y));
      expect(round.cut).toBe(0);
      expect(round.opened).toBe(index);
    }
  });

  it("가로지르기: 꺾인 데를 돌지 않고 옆줄로 건너가면 삐끗한다(옆줄이 가까워도 아직 갈 수 없는 데다)", () => {
    const round = roundAt(LAST),
      { line } = round.tape;
    press(round, 1);
    traceTo(round, 60);
    // 첫 줄에서 바로 옆줄(되돌아오는 줄)의 가운데로
    const here = pointAt(line, 60),
      there = pointAt(line, line.marks[2] + 120),
      out = drag(round, 1, there.x - here.x, there.y - here.y);
    expect(out).toBe("slip");
  });

  it("모서리는 조금만 질러갈 수 있다: 꺾인 데를 크게 깎아 돌면 삐끗한다", () => {
    const round = roundAt(2),
      { line } = round.tape,
      corner = line.marks[1];
    press(round, 1);
    traceTo(round, corner - 60);
    const here = pointAt(line, corner - 60),
      there = pointAt(line, corner + 60);
    expect(drag(round, 1, there.x - here.x, there.y - here.y)).toBe("slip");
  });

  // 한 판에 4만 번 — 초당 60번 움직여도 11분을 휘젓는 셈이다. 크게 휘두르면 한 번 꺾인 셋째 상자가 어쩌다 뜯기지만 거기까지다
  it("마구 휘젓기: 아무렇게나 긋는 손은 배우는 두 상자 언저리에서 끝난다(열 개는커녕 넷째도 못 뜯는다)", () => {
    for (const seed of SEEDS)
      for (const reach of [4, 8, 16, 30, 60, 200])
        for (const liftRate of [0, 0.02, 0.08, 0.3]) {
          const round = startRound(seed),
            opened = scribble(round, seeded(seed + reach), 40000, reach, liftRate);
          expect(opened).toBeLessThanOrEqual(3);
          if (reach <= 60) expect(opened).toBeLessThanOrEqual(2);
        }
    // 수백만 번을 휘젓는 무거운 테스트다 — 기계가 바쁘면 기본 5초를 넘긴다
  }, 30_000);

  it("톡톡 끊어 누르기: 누르고 조금 비비고 떼기를 되풀이해도 테이프가 다시 붙어 나아가지 못한다", () => {
    const round = roundAt(2),
      random = seeded(5);
    for (let finger = 1; finger < 20000; finger += 1) {
      press(round, finger);
      for (let k = 0; k < 4; k += 1)
        drag(round, finger, (random() - 0.5) * 12, (random() - 0.5) * 12);
      lift(round, finger);
    }
    expect(round.opened).toBe(2);
  });

  it("제자리 비비기: 테이프 위에서 왔다 갔다 하거나 작게 돌려도 손이 간 데보다 더 뜯기지 않는다", () => {
    const round = roundAt(2),
      { line } = round.tape,
      a = pointAt(line, 0),
      b = pointAt(line, 10),
      ux = (b.x - a.x) / 10,
      uy = (b.y - a.y) / 10;
    press(round, 1);
    for (let k = 0; k < 500; k += 1) {
      drag(round, 1, ux * 10, uy * 10);
      drag(round, 1, -ux * 10, -uy * 10);
    }
    expect(round.cut).toBeCloseTo(10, 6);
    for (let k = 0; k < 500; k += 1) {
      const turn = (k / 8) * Math.PI * 2,
        next = ((k + 1) / 8) * Math.PI * 2;
      drag(round, 1, (Math.cos(next) - Math.cos(turn)) * 8, (Math.sin(next) - Math.sin(turn)) * 8);
    }
    expect(round.cut).toBeLessThanOrEqual(10 + 16);
  });

  it("두 손가락: 둘째 손가락은 칼을 못 잡고, 움직여도 떼도 첫 손가락의 칼에 닿지 않는다", () => {
    const round = roundAt(2),
      { line } = round.tape,
      end = pointAt(line, line.total),
      from = pointAt(line, 0);
    expect(press(round, 1)).toBe(true);
    traceTo(round, 50);
    expect(press(round, 2)).toBe(false);
    expect(drag(round, 2, end.x - from.x, end.y - from.y)).toBe("none");
    expect(drag(round, 2, 0, 500)).toBe("none");
    lift(round, 2);
    expect(round.finger).toBe(1);
    expect(round.cut).toBeCloseTo(50, 6);
    expect(round.knife).not.toBeNull();
    expect(round.slips).toBe(0);
  });

  it("두 손가락을 번갈아 눌러도 칼은 뜯은 데에서만 다시 잡힌다(다른 데서 시작하지 못한다)", () => {
    const round = roundAt(2);
    for (let finger = 1; finger <= 20; finger += 1) {
      press(round, finger);
      expect(round.knife).toEqual(pointAt(round.tape.line, round.cut));
      lift(round, finger);
    }
    expect(round.cut).toBe(0);
  });
});

describe("round — 파손주의 스티커", () => {
  // 마지막 상자를 스티커 앞 건너뛰는 자리의 한가운데까지 그어 놓는다(손은 누른 채)
  function atSticker(seed = 7) {
    const round = roundAt(LAST, seed),
      sticker = round.tape.stickers[0];
    press(round, 1);
    traceTo(round, sticker.from - LAND / 2);
    return { round, sticker };
  }

  it("스티커 바로 앞에서 손을 떼면 건너뛴다: 다시 누르면 칼이 스티커 너머에 있다", () => {
    for (const seed of SEEDS) {
      const { round, sticker } = atSticker(seed);
      expect(lift(round, 1)).toBe(true);
      expect(round.cut).toBe(sticker.to);
      press(round, 2);
      expect(round.knife).toEqual(pointAt(round.tape.line, sticker.to));
    }
  });

  it("스티커 위를 그대로 그으면 삐끗한다 — 잡아 둔 모서리로 돌아가고, 까닭은 스티커다", () => {
    const { round, sticker } = atSticker(),
      { line } = round.tape,
      held = backTo(round.tape, round.cut),
      a = pointAt(line, sticker.from),
      b = pointAt(line, sticker.from + 1);
    traceTo(round, sticker.from - 1);
    expect(drag(round, 1, (b.x - a.x) * 12, (b.y - a.y) * 12)).toBe("slip");
    expect(round.slipCause).toBe("sticker");
    expect(round.cut).toBe(held);
    expect(round.knife).toBeNull();
  });

  it("건너뛰는 자리에 못 미쳐 떼면 건너뛰지 않는다(여느 때처럼 끝이 조금 다시 붙는다)", () => {
    const round = roundAt(LAST),
      short = round.tape.stickers[0].from - LAND - 10;
    press(round, 1);
    traceTo(round, short);
    expect(lift(round, 1)).toBe(false);
    expect(round.cut).toBeLessThan(short);
  });

  it("건너뛴 데는 다시 붙지 않는다: 그 뒤에 삐끗하거나 손을 떼도 스티커 너머에서 다시 긋는다", () => {
    const { round, sticker } = atSticker();
    lift(round, 1);
    press(round, 2);
    traceTo(round, sticker.to + 10, 2);
    lift(round, 2);
    expect(round.cut).toBe(sticker.to);
    press(round, 3);
    traceTo(round, sticker.to + 10, 3);
    expect(veer(round, 3)).toBe("slip");
    expect(round.slipCause).toBe("edge");
    expect(round.cut).toBe(sticker.to);
  });

  it("꼼수: 스티커 앞까지 긋지 않고 눌렀다 떼기만 해서는 못 넘어가고, 다른 손가락이 떼도 안 넘어간다", () => {
    const fresh = roundAt(LAST);
    for (let finger = 1; finger <= 30; finger += 1) {
      press(fresh, finger);
      expect(lift(fresh, finger)).toBe(false);
    }
    expect(fresh.cut).toBe(0);
    const { round, sticker } = atSticker();
    expect(lift(round, 2)).toBe(false);
    expect(round.cut).toBeLessThan(sticker.from);
  });

  it("건너뛰고 끝까지 그으면 열 번째 상자가 뜯긴다", () => {
    const { round, sticker } = atSticker();
    lift(round, 1);
    expect(round.cut).toBe(sticker.to);
    expect(traceBox(round, STEADY, 2)).toBe("clear");
    expect(round.opened).toBe(GOAL);
  });
});

describe("round — 스티커 둘", () => {
  it("마지막 상자는 스티커를 둘 다 건너뛰어야 한다: 첫째를 넘은 손이 둘째를 그으면 삐끗하고 첫째 너머로 돌아간다", () => {
    const round = roundAt(LAST),
      [first, second] = round.tape.stickers;
    press(round, 1);
    traceTo(round, first.from - LAND / 2);
    lift(round, 1);
    press(round, 2);
    traceTo(round, second.to, 2);
    expect(round.slipCause).toBe("sticker");
    expect(round.cut).toBe(backTo(round.tape, second.from));
    expect(round.cut).toBeGreaterThanOrEqual(first.to);
  });

  it("고리에 조금 못 미친 데는 '거의 다 온 데'다 — 고리 안이나 한참 앞은 아니다", () => {
    const { tape } = roundAt(LAST),
      land = tape.stickers[0].from - LAND;
    expect(isShortOfSticker(tape, land - 10)).toBe(true);
    expect(isShortOfSticker(tape, land + 5)).toBe(false);
    expect(isShortOfSticker(tape, tape.stickers[0].to + 10)).toBe(false);
    expect(isShortOfSticker(roundAt(2).tape, 50)).toBe(false);
  });
});

describe("round — 톡 건드리기", () => {
  it("누르고 움직이지 않은 채 떼면 테이프가 다시 붙지 않는다", () => {
    const round = roundAt(2);
    press(round, 1);
    traceTo(round, 100);
    lift(round, 1);
    const kept = round.cut;
    press(round, 2);
    lift(round, 2);
    press(round, 3);
    drag(round, 3, 1, 1);
    lift(round, 3);
    expect(round.cut).toBe(kept);
  });

  it("톡톡 조금씩 밀기: 조금 움직이고 떼기를 되풀이해도 한 칸도 얻지 못한다", () => {
    const round = roundAt(2),
      { line } = round.tape,
      a = pointAt(line, 0),
      b = pointAt(line, 1);
    for (let finger = 1; finger < 500; finger += 1) {
      press(round, finger);
      drag(round, finger, (b.x - a.x) * 2.5, (b.y - a.y) * 2.5);
      lift(round, finger);
    }
    expect(round.cut).toBe(0);
  });
});

describe("round — 한 모서리에 갇히지 않는다", () => {
  // 처음부터 40 까지 긋고 벗어난다(잡은 모서리가 없어 늘 처음으로 돌아간다)
  function slipOnce(round: Round, finger: number) {
    press(round, finger);
    traceTo(round, 40, finger);
    veer(round, finger);
    lift(round, finger);
  }

  it("같은 데로 두 번 연달아 돌아가면 그 상자의 테이프가 3 굵어지고, 네 번이면 6(거기까지)", () => {
    const round = roundAt(5),
      { reach } = round.tape;
    slipOnce(round, 1);
    expect(reachOf(round)).toBe(reach);
    slipOnce(round, 2);
    expect(reachOf(round)).toBe(reach + 3);
    slipOnce(round, 3);
    slipOnce(round, 4);
    slipOnce(round, 5);
    slipOnce(round, 6);
    expect(reachOf(round)).toBe(reach + 6);
  });

  it("굵어진 것은 그 상자뿐이다: 뜯으면 다음 상자는 제 굵기다", () => {
    const round = roundAt(5);
    slipOnce(round, 1);
    slipOnce(round, 2);
    traceBox(round, STEADY, 3);
    expect(round.opened).toBe(6);
    expect(reachOf(round)).toBe(round.tape.reach);
  });

  it("삐끗한 수는 상자마다 따로 센다", () => {
    const round = roundAt(5);
    slipOnce(round, 1);
    slipOnce(round, 2);
    expect(round.slipsBy[5]).toBe(2);
    expect(round.slips).toBe(2);
  });
});

describe("round — 살살 구간", () => {
  // 지금 자리에서 along 까지 초당 speed(상자 칸)로 긋는다. 마지막 결과와 흐른 시계를 돌려준다
  function glide(round: Round, along: number, speed: number, clock: number, every = 0.016) {
    let at = clock,
      out = "none";
    while (round.knife && round.cut < along - 0.01 && out !== "open" && out !== "clear") {
      const next = Math.min(along, round.cut + speed * every),
        aim = pointAt(round.tape.line, next);
      at += every;
      out = drag(round, 1, aim.x - round.knife.x, aim.y - round.knife.y, at);
    }
    return { out, at };
  }

  // 아홉째 상자를 살살 구간 바로 앞까지 빠르게 그어 놓는다(손은 누른 채)
  function atGentle(seed = 7) {
    const round = roundAt(NINTH, seed),
      [zone] = round.tape.gentles;
    press(round, 1, 0);
    const { at } = glide(round, zone.from, GENTLE_SPEED * 2, 0);
    return { round, zone, at };
  }

  // 손이 늘 같은 빠르기로, 조금 앞을 겨누며 긋는다 — 모서리를 안쪽으로 질러 돈다(뜯긴 데가 손보다 앞서 뛴다)
  function sweep(round: Round, speed: number, every = 0.016) {
    const box = round.opened;
    let at = 0;
    if (round.finger !== null) lift(round, round.finger);
    press(round, 1, at);
    for (let guard = 0; guard < 4000 && round.knife && round.opened === box; guard += 1) {
      const aim = pointAt(round.tape.line, round.cut + 20),
        dx = aim.x - round.knife.x,
        dy = aim.y - round.knife.y,
        far = Math.hypot(dx, dy) || 1,
        step = (speed * every) / far;
      at += every;
      drag(round, 1, dx * step, dy * step, at);
    }
  }

  it("억울한 삐끗이 없다: 손이 한계 바로 아래(95%)로 가면 모서리를 질러 돌아도 삐끗하지 않는다", () => {
    for (const seed of SEEDS)
      // 살살 구간 안에서 직각으로 꺾이는 상자들(일곱째·여덟째)
      for (const index of [6, 7]) {
        const round = roundAt(index, seed);
        sweep(round, GENTLE_SPEED * 0.95);
        expect(round.slips).toBe(0);
        expect(round.opened).toBe(index + 1);
      }
  });

  it("모서리를 질러 돌아도 한계보다 빠른 손(130%)은 삐끗한다", () => {
    for (const seed of SEEDS) {
      const round = roundAt(6, seed);
      sweep(round, GENTLE_SPEED * 1.3);
      expect(round.slipCause).toBe("rush");
    }
  });

  it("구간 밖에서는 아무리 빨라도 삐끗하지 않는다", () => {
    for (const seed of SEEDS) {
      const { round, zone } = atGentle(seed);
      expect(round.slips).toBe(0);
      expect(round.cut).toBeCloseTo(zone.from, 6);
    }
  });

  it("구간을 천천히 그으면 지나간다", () => {
    for (const seed of SEEDS) {
      const { round, zone, at } = atGentle(seed);
      glide(round, zone.to, GENTLE_SPEED * 0.7, at);
      const isPast = round.opened > NINTH || round.cut >= zone.to - 0.01;
      expect(round.slips).toBe(0);
      expect(isPast).toBe(true);
    }
  });

  it("구간을 빨리 그으면 삐끗한다 — 까닭은 '빨랐다'이고, 잡아 둔 모서리로 돌아간다", () => {
    for (const seed of SEEDS) {
      const { round, zone, at } = atGentle(seed),
        { tape } = round;
      const { out } = glide(round, zone.to, GENTLE_SPEED * 1.5, at);
      expect(out).toBe("slip");
      expect(round.slipCause).toBe("rush");
      expect(round.cut).toBeLessThanOrEqual(backTo(tape, zone.from + 60));
      expect(round.knife).toBeNull();
    }
  });

  it("한계에 가까우면 아슬아슬(close)이다", () => {
    const { round, zone, at } = atGentle(),
      { out } = glide(round, zone.from + 120, GENTLE_SPEED * 0.9, at + 1);
    expect(out).toBe("close");
  });

  it("화면이 끊겨 움직임이 몰려 와도(0.25초에 한 번) 천천히 그은 손은 삐끗하지 않는다", () => {
    const { round, zone, at } = atGentle();
    glide(round, zone.to, GENTLE_SPEED * 0.7, at, 0.25);
    expect(round.slips).toBe(0);
  });

  it("마지막 상자: 둘째 스티커를 넘은 뒤 끝까지 휙 그으면 뜯기지 않고 삐끗한다", () => {
    const round = roundAt(LAST),
      [first, second] = round.tape.stickers;
    press(round, 1, 0);
    const reached = glide(round, first.from - LAND / 2, 100, 0);
    lift(round, 1);
    press(round, 1, reached.at + 1);
    const next = glide(round, second.from - LAND / 2, 100, reached.at + 1);
    lift(round, 1);
    press(round, 1, next.at + 1);
    const { out } = glide(round, round.tape.line.total, 2000, next.at + 1);
    expect(out).toBe("slip");
    expect(round.opened).toBe(LAST);
    // 끝의 살살 구간 앞에서 잡아 둔 마지막 모서리로 돌아간다
    expect(round.cut).toBe(round.tape.line.marks[2]);
  });

  it("마지막 상자: 둘째 스티커 너머를 천천히 그으면 깬다", () => {
    const round = roundAt(LAST),
      [first, second] = round.tape.stickers;
    press(round, 1, 0);
    glide(round, first.from - LAND / 2, 100, 0);
    lift(round, 1);
    press(round, 1, 20);
    glide(round, second.from - LAND / 2, 100, 20);
    lift(round, 1);
    press(round, 1, 40);
    const { out } = glide(round, round.tape.line.total, GENTLE_SPEED * 0.8, 40);
    expect(out).toBe("clear");
  });
});

describe("round — 깬 뒤", () => {
  it("깼다는 열 번째에 한 번만: 계속 뜯어도 다시 깨지지 않는다", () => {
    const round = roundAt(GOAL),
      outs = Array.from({ length: 12 }, () => traceBox(round, STEADY));
    expect(outs.every((out) => out === "open")).toBe(true);
    expect(round.opened).toBe(GOAL + 12);
  });

  it("계속 놀기로 시작한 판은 열 개를 뜯은 뒤의 상자부터다(배우는 상자가 아니다)", () => {
    const round = startRound(3, GOAL);
    expect(round.opened).toBe(GOAL);
    expect(round.tape.isGuided).toBe(false);
    expect(traceBox(round, STEADY)).toBe("open");
  });

  it("상자를 뜯으면 칼을 놓는다 — 누른 채 그대로 다음 상자가 뜯기지 않는다", () => {
    const round = startRound(3);
    press(round, 1);
    expect(drag(round, 1, 400, 0)).toBe("open");
    expect(round.knife).toBeNull();
    expect(drag(round, 1, 400, 400)).toBe("none");
    expect(round.cut).toBe(0);
  });
});

describe("round — 어느 끝에서 그어도(배우는 두 상자)", () => {
  it("끝 쪽에 손을 대면 그 끝이 처음이 된다: 거기서 반대쪽으로 그으면 뜯긴다", () => {
    for (const index of [0, 1]) {
      const round = roundAt(index),
        { line } = round.tape,
        tail = pointAt(line, line.total),
        head = pointAt(line, 0);
      press(round, 1, 0, tail);
      expect(round.knife).toEqual(tail);
      expect(drag(round, 1, head.x - tail.x, head.y - tail.y)).toBe("open");
    }
  });

  it("어디에 댔든 거꾸로 그으면 반대쪽 끝에서부터 뜯긴다", () => {
    const round = startRound(5),
      { line } = round.tape,
      tail = pointAt(line, line.total),
      head = pointAt(line, 0);
    press(round, 1);
    expect(drag(round, 1, (head.x - tail.x) / 2, (head.y - tail.y) / 2)).toBe("cut");
    expect(round.cut).toBeCloseTo(line.total / 2);
    expect(round.knife?.x).toBeCloseTo((head.x + tail.x) / 2);
  });

  it("조금이라도 뜯은 뒤에는 뒤집히지 않는다 — 왔다 갔다 비벼서 양쪽에서 뜯지 못한다", () => {
    const round = startRound(5),
      { line } = round.tape;
    press(round, 1);
    drag(round, 1, 60, 0);
    drag(round, 1, -200, 0);
    expect(round.tape.line).toBe(line);
    expect(round.cut).toBeCloseTo(60);
  });

  it("셋째 상자부터는 정해진 끝에서만 긋는다: 끝 쪽에 대도 뒤집히지 않는다", () => {
    const round = roundAt(2),
      { line } = round.tape;
    press(round, 1, 0, pointAt(line, line.total));
    expect(round.tape.line).toBe(line);
    expect(round.knife).toEqual(pointAt(line, 0));
  });
});

describe("round — 엉뚱한 데서 그었다", () => {
  it("상자를 하나도 못 뜯은 채 테이프 밖으로 나가면 삐끗이 아니다: 칼만 놓치고, 뗐다가 다시 눌러야 한다", () => {
    const round = roundAt(3);
    press(round, 1);
    expect(veer(round)).toBe("astray");
    expect(round.slips).toBe(0);
    expect(round.cut).toBe(0);
    expect(round.knife).toBeNull();
    expect(drag(round, 1, 5, 0)).toBe("none");
  });

  it("뜯다 만 데서는 봐주지 않는다(톡톡 끊어 긋는 손이 삐끗을 피하지 못한다)", () => {
    const round = roundAt(3);
    press(round, 1);
    traceTo(round, 100);
    lift(round, 1);
    press(round, 1);
    expect(veer(round)).toBe("slip");
    expect(round.slips).toBe(1);
  });

  it("조금이라도 뜯고 나가면 삐끗이다", () => {
    const round = roundAt(3);
    press(round, 1);
    traceTo(round, 40);
    expect(veer(round)).toBe("slip");
    expect(round.slips).toBe(1);
  });
});

describe("round — 고양이가 앉은 상자", () => {
  // 고양이 앞까지 긋고 더 민다(손은 누른 채)
  function upToCat(at: number) {
    const round = roundAt(CAT_BOX),
      wall = pawStop(round),
      { line } = round.tape,
      here = pointAt(line, wall - 10),
      there = pointAt(line, wall + 30);
    press(round, 1, at);
    traceTo(round, wall - 10);
    const out = drag(round, 1, there.x - here.x, there.y - here.y, at);
    return { round, wall, out };
  }

  it("칼이 고양이 앞에서 멈춘다 — 밀어도 옆으로 비껴도 삐끗이 아니다", () => {
    const { round, wall, out } = upToCat(1);
    expect(out).toBe("bump");
    expect(round.cut).toBeLessThanOrEqual(wall);
    expect(round.cut).toBeGreaterThan(wall - 3);
    expect(veer(round)).toBe("bump");
    expect(round.slips).toBe(0);
    expect(round.knife).not.toBeNull();
  });

  it("건드리고 0.9초 뒤에 비킨다: 그 전에는 못 지나가고, 그 뒤에는 끝까지 뜯긴다", () => {
    const { round, wall } = upToCat(0);
    expect(shoo(round, PAW_SECONDS - 0.1)).toBe(false);
    expect(pawStop(round)).toBe(wall);
    expect(shoo(round, PAW_SECONDS)).toBe(true);
    expect(shoo(round, 9)).toBe(false);
    expect(pawStop(round)).toBe(Infinity);
    traceTo(round, round.tape.line.total);
    expect(round.opened).toBe(CAT_BOX + 1);
  });

  it("건드리기 전에는 기다려도 안 비킨다", () => {
    const round = roundAt(CAT_BOX);
    expect(shoo(round, 100)).toBe(false);
    expect(pawStop(round)).toBeLessThan(Infinity);
  });

  it("다음 상자에는 고양이가 없다", () => {
    const round = roundAt(CAT_BOX + 1);
    expect(pawStop(round)).toBe(Infinity);
  });
});

describe("round — 깃발 쪽에서 거꾸로 그은 손", () => {
  // 넷째 상자: 깃발(끝) 쪽을 누르고 테이프를 거꾸로 따라 긋는다
  function fromFlag(round: Round) {
    const { line } = round.tape,
      tail = pointAt(line, line.total),
      outs: string[] = [];
    press(round, 1, 0, tail);
    for (let along = line.total - 4; along >= 0 && round.knife; along -= 4) {
      const here = pointAt(line, along + 4),
        there = pointAt(line, along);
      outs.push(drag(round, 1, there.x - here.x, there.y - here.y));
    }
    return outs;
  }

  it("셋째 상자 이후에도 삐끗으로 세지 않는다 — 칼만 놓치고 테이프는 처음 그대로(astray)", () => {
    for (const seed of SEEDS)
      for (const index of [2, 3, 4, 5, 6, 8]) {
        const round = roundAt(index, seed),
          outs = fromFlag(round);
        expect(outs).toContain("astray");
        expect(outs).not.toContain("slip");
        expect(round.slips).toBe(0);
        expect(round.cut).toBe(0);
        expect(round.knife).toBeNull();
      }
  });

  it("처음 쪽을 누른 손이 뜯다가 벗어나면 그대로 삐끗이다", () => {
    const round = roundAt(3),
      head = pointAt(round.tape.line, 0);
    press(round, 1, 0, head);
    traceTo(round, 60);
    expect(veer(round)).toBe("slip");
    expect(round.slips).toBe(1);
  });

  it("깃발 쪽을 눌렀어도 첫 모서리를 잡은 뒤에 벗어나면 삐끗이다 — 봐주는 것은 처음으로 돌아갈 때뿐이다", () => {
    const round = roundAt(3),
      { line } = round.tape,
      tail = pointAt(line, line.total);
    press(round, 1, 0, tail);
    traceTo(round, line.marks[1] + HOLD + 10);
    expect(veer(round)).toBe("slip");
    expect(round.cut).toBe(line.marks[1]);
  });

  it("깃발 쪽만 누르며 마구 휘저어도 나아가지 못한다", () => {
    const round = roundAt(3),
      random = seeded(9),
      { line } = round.tape,
      tail = pointAt(line, line.total);
    for (let finger = 1; finger < 4000; finger += 1) {
      press(round, finger, 0, tail);
      for (let k = 0; k < 6; k += 1)
        drag(round, finger, (random() - 0.5) * 80, (random() - 0.5) * 80);
      lift(round, finger);
    }
    expect(round.opened).toBe(3);
  });
});

describe("round — 뾰족하게 접힌 모서리", () => {
  it("모서리를 안쪽으로 질러 돈 손이 지나온 줄에 붙들리지 않는다: 일곱째(Z) 상자가 뜯긴다", () => {
    for (const seed of SEEDS) {
      const round = roundAt(6, seed);
      press(round, 1);
      for (let guard = 0; guard < 3000 && round.knife && round.opened === 6; guard += 1) {
        const aim = pointAt(round.tape.line, round.cut + 20),
          dx = aim.x - round.knife.x,
          dy = aim.y - round.knife.y,
          far = Math.hypot(dx, dy) || 1;
        drag(round, 1, (dx / far) * 2, (dy / far) * 2);
      }
      expect(round.slips).toBe(0);
      expect(round.opened).toBe(7);
    }
  });
});
