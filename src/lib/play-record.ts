// 놀이 결과: 놀이(이벤트)를 깬 일을 이 기기에 남긴다. 놀이는 깼다고 알리기만 하고(놀이 모듈의 입구가 여기에 적는다),
// 이벤트 페이지가 그 이벤트의 카드에 표시한다. 화면은 깼는지만 보지만 언제·몇 번·얼마나 빨리도 같이 남긴다 —
// 보상을 붙일 때 쓸 값이고, 기록에는 UTC 와 한국 시각을 함께 둔다. 깨면 받는 랜덤박스는 lib/prize-box 가 따로 남긴다 — 기기의 것이라 지워지거나 고쳐질 수 있으니,
// 돈이 닿는 보상을 붙일 때는 서버가 다시 확인해야 한다

/** 이벤트 하나를 깬 기록 */
interface ClearRecord {
  /** 어떤 놀이였나(놀이 모듈 id) */
  activityId: string;
  /** 깬 횟수 */
  count: number;
  /** 처음 깬 때: UTC 밀리초와 한국 시각(ISO, +09:00) */
  firstAt: number;
  firstDtm: string;
  /** 마지막으로 깬 때 */
  lastAt: number;
  lastDtm: string;
  /** 가장 빨리 깬 시간(초). 시간을 재지 않는 놀이에는 없다 */
  bestSeconds?: number;
  /** 가장 높았던 점수. 점수를 알리지 않는 놀이에는 없다 */
  bestScore?: number;
}

/** 깬 일 하나(놀이가 알린 것) */
interface Clear {
  eventId: string;
  activityId: string;
  /** 깬 때(UTC 밀리초) */
  at: number;
  /** 걸린 시간(초) — 시간을 재는 놀이만 */
  seconds?: number;
  /** 점수 — 점수로 겨루는 놀이만 */
  score?: number;
}

/** 이 기기의 놀이 결과를 두는 자리 */
export const PLAY_KEY = "suaci.plays";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 그 이벤트를 깬 기록(없거나 읽지 못하면 null) */
export function readClear(eventId: string): ClearRecord | null {
  const clears = readClears();
  return Object.hasOwn(clears, eventId) ? clears[eventId] : null;
}

/** 이 기기에서 깬 게임이 하나라도 있나 */
export function hasAnyClear(): boolean {
  const clears = readClears();
  return Object.keys(clears).length > 0;
}

/**
 * 이벤트를 깼다고 적는다. 돌려주는 것: 이번이 이 기기에서 처음 깬 것이고 그 기록이 남았나.
 * 적지 못하는 기기(저장을 막아 둔 브라우저)에서는 조용히 지나가고 false 다(놀이는 계속된다. 받았다고 알리면 옷장은 잠긴 채라 어긋난다)
 */
export function recordClear(clear: Clear): boolean {
  const clears = readClears();
  const before = Object.hasOwn(clears, clear.eventId) ? clears[clear.eventId] : null;
  const dtm = kstDtm(clear.at);
  const record: ClearRecord = {
    activityId: clear.activityId,
    count: (before?.count ?? 0) + 1,
    firstAt: before?.firstAt ?? clear.at,
    firstDtm: before?.firstDtm ?? dtm,
    lastAt: clear.at,
    lastDtm: dtm,
  };
  // 셀 수 없는 값(NaN·무한)은 JSON 에 null 로 남아 다음에 기록 전체를 못 읽게 한다 — 시간으로 치지 않는다
  const seconds = Number.isFinite(clear.seconds) ? clear.seconds : undefined;
  const best = fastest(before?.bestSeconds, seconds);
  if (best !== undefined) record.bestSeconds = best;
  const score = Number.isFinite(clear.score) ? clear.score : undefined;
  const top = highest(before?.bestScore, score);
  if (top !== undefined) record.bestScore = top;
  clears[clear.eventId] = record;
  try {
    const text = JSON.stringify({ v: 1, clears });
    localStorage.setItem(PLAY_KEY, text);
  } catch {
    // 저장을 막아 둔 브라우저 — 표시도 보상도 남지 않는다
    return false;
  }
  return before === null;
}

/* ─── 내부 ─────────────────────────── */

// 이 기기의 깬 기록 모두(이벤트 id → 기록). 없거나 깨졌으면 빈 것, 모양이 다른 칸은 버린다
function readClears(): Record<string, ClearRecord> {
  const out: Record<string, ClearRecord> = {};
  try {
    const text = localStorage.getItem(PLAY_KEY);
    if (!text) return out;
    const raw: unknown = JSON.parse(text);
    if (!isRecord(raw) || raw.v !== 1 || !isRecord(raw.clears)) return out;
    for (const [eventId, value] of Object.entries(raw.clears)) {
      if (isClearRecord(value)) out[eventId] = value;
    }
  } catch {
    // 깨진 기록·저장을 막아 둔 브라우저 — 깬 적 없는 것으로 본다
  }
  return out;
}

function isClearRecord(v: unknown): v is ClearRecord {
  return (
    isRecord(v) &&
    typeof v.activityId === "string" &&
    typeof v.count === "number" &&
    v.count >= 1 &&
    typeof v.firstAt === "number" &&
    typeof v.firstDtm === "string" &&
    typeof v.lastAt === "number" &&
    typeof v.lastDtm === "string" &&
    (v.bestSeconds === undefined || typeof v.bestSeconds === "number") &&
    (v.bestScore === undefined || typeof v.bestScore === "number")
  );
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// 둘 가운데 더 빠른 쪽(없는 쪽은 뺀다)
function fastest(a: number | undefined, b: number | undefined): number | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Math.min(a, b);
}

// 둘 가운데 더 높은 쪽(없는 쪽은 뺀다)
function highest(a: number | undefined, b: number | undefined): number | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Math.max(a, b);
}

// UTC 밀리초 → 한국 시각 ISO(+09:00) — 서버 기록의 Dtm 과 같은 모양
function kstDtm(at: number): string {
  const kstMs = at + KST_OFFSET_MS;
  const shifted = new Date(kstMs);
  return shifted.toISOString().replace("Z", "+09:00");
}
