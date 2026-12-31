import { shuffled } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";

import type { Watcher, WatcherKind } from "./gaze";
import { reachOf } from "./gaze";

// 층: 복도의 길이와 놓인 눈들. 5층부터 1층까지는 손으로 짠 설계를 판마다 섞은 것이고(층마다 새 눈이 하나씩 나온다), 다 깬 뒤 계속 놀면 지하가 끝없이 이어진다

/** 한 층 */
export interface Floor {
  /** 화면에 적는 층 이름("5", 지하는 "B1") */
  label: string;
  /** 엘리베이터 문까지의 길이(m) */
  length: number;
  /** 박자의 빠르기(1 = 보통) */
  tempo: number;
  watchers: readonly Watcher[];
  /** 배우는 층(5층): 눈이 보거나 보려는 토막에는 발이 들어가지 않고 멈춰 선다 — 손을 떼 봐야 다시 걷는다 */
  isLesson: boolean;
}

/** 보는 토막 밖에 남기는 틈(m) — 여기에는 어떤 눈도 닿지 않는다(숨 돌리는 자리, 들키면 돌아가는 자리) */
export const REST_GAP = 1;
/** 층 입구에서 첫 눈까지 비워 두는 길이(m) */
const ENTRY = 2.4;
/** 판마다 눈의 박자를 밀어 시작하는 폭(초) */
const MOST_OFFSET = 8;

/** 눈 하나를 놓는 법: 종류 · 벽 · 박자를 밀어 시작하는 시간(초) */
type Placed = readonly [WatcherKind, -1 | 1, number];

/** 5층 → 1층의 설계(층마다 새 눈이 하나씩 나온다) */
const PLANS: readonly { layout: Layout; list: readonly Placed[] }[] = [
  // 첫 책상은 누르고만 걸어오는 사람 앞에서 막 돌아보려 한다(박자 1.2초 밀기) — 숨기를 여기서 한 번 해 보게
  {
    layout: { label: "5", tempo: 1, isLesson: true },
    list: [
      ["desk", -1, 1.2],
      ["desk", 1, 1],
    ],
  },
  {
    layout: { label: "4", tempo: 1.1, isUneven: true },
    list: [
      ["desk", 1, 0.4],
      ["door", -1, 1.5],
      ["desk", 1, 2.1],
    ],
  },
  {
    layout: { label: "3", tempo: 1.18, isUneven: true },
    list: [
      ["door", 1, 0.6],
      ["camera", -1, 0],
      ["desk", -1, 1.9],
    ],
  },
  {
    layout: { label: "2", tempo: 1.24, isUneven: true },
    list: [
      ["camera", 1, 2.2],
      ["patrol", 1, 0],
      ["door", -1, 0.9],
    ],
  },
  {
    layout: { label: "1", tempo: 1.32, isUneven: true },
    list: [
      ["desk", -1, 1],
      ["camera", 1, 1.1],
      ["patrol", -1, 4.2],
      ["desk", 1, 2.6],
    ],
  },
];

/** 5층 → 1층(설계 그대로) */
export const FLOORS: readonly Floor[] = PLANS.map(({ layout, list }) => lay(layout, list));

/** 이번 판의 다섯 층: 눈의 차례와 박자, 서 있는 벽이 판마다 다르다. 배우는 5층은 그대로다 */
export function drawFloors(rng: Rng): Floor[] {
  return PLANS.map(({ layout, list }) => {
    if (layout.isLesson) return lay(layout, list);
    const mixed = shuffled(list, rng).map(([kind]): Placed => {
      const side = rng() < 0.5 ? -1 : 1;
      return [kind, side, rng() * MOST_OFFSET];
    });
    return lay(layout, mixed);
  });
}

/** 지하 층(depth: 1 부터). 내려갈수록 눈이 늘고 빨라진다 */
export function basement(depth: number): Floor {
  const more = depth / 2,
    crowd = 3 + Math.floor(more),
    count = Math.min(6, crowd);
  const hurry = 1.1 + depth * 0.04,
    tempo = Math.min(1.5, hurry);
  const list: [WatcherKind, -1 | 1, number][] = [];
  const kinds: readonly WatcherKind[] = ["desk", "camera", "door", "patrol", "desk"];
  for (let i = 0; i < count; i += 1) {
    // 층 번호로 정해지는 섞기 — 같은 지하 층은 늘 같다
    const pick = depth * 7 + i * 3;
    const side = (depth + i) % 2 === 0 ? 1 : -1;
    const kind = kinds[pick % kinds.length],
      offset = (pick * 0.83) % 4;
    list.push([kind, side, offset]);
  }
  return lay({ label: `B${depth}`, tempo, isUneven: true }, list);
}

/** 몇 번째 층의 모양(0 = 5층, 1층 다음은 지하 1층) */
export function floorOf(at: number, floors: readonly Floor[] = FLOORS): Floor {
  const depth = at - FLOORS.length + 1;
  return floors[at] ?? basement(depth);
}

/* ─── 내부 ─────────────────────────── */

/** 층의 성격: 이름·박자의 빠르기·배우는 층인가·눈의 박자가 번번이 달라지나 */
interface Layout {
  label: string;
  tempo: number;
  isLesson?: boolean;
  isUneven?: boolean;
}

// 눈들을 앞에서부터 늘어놓는다: 보는 토막끼리 REST_GAP 만큼 떨어지게 자리를 잡고, 그 끝이 층의 길이다
function lay(
  { label, tempo, isLesson = false, isUneven = false }: Layout,
  list: readonly Placed[],
): Floor {
  let edge = ENTRY;
  const watchers: Watcher[] = [];
  for (const [kind, side, offset] of list) {
    const draft: Watcher = { kind, side, offset, isUneven, at: 0 };
    const reach = reachOf(draft);
    const at = edge - reach.from;
    watchers.push({ ...draft, at });
    edge = at + reach.to + REST_GAP;
  }
  return { label, tempo, watchers, isLesson, length: edge + 0.8 };
}
