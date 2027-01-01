import type { AvatarLook, BodyId, OwnClothes } from "./outfit";
import { ownClothes, readLook } from "./outfit";
import { BODIES, PARTS } from "./parts";

// 한 사람의 아바타 기록: 차림(look)과, 아바타를 한 번 꾸몄는지(dressed).
// 아바타는 사이트의 것이라 놀이마다 따로 두지 않는다 — 어느 놀이에서 꾸며도 다른 놀이가 같은 아바타를 쓴다.
// 판(v)이 있어 모양이 바뀌면 옮겨 읽는다(칸을 더하기만 한 것은 판을 올리지 않는다 — 없던 칸은 빈 값으로 읽고, 모르는 칸은 버린다).
// 두는 곳(창구)은 이 기기(localStorage)다. 놀이는 이 창구만 안다 — 두는 곳을 계정으로 바꿔도 놀이는 그대로다.
// 읽기·쓰기는 Promise 다(이 기기에서는 곧바로 끝난다)

/** 저장 모양의 판 */
const RECORD_VERSION = 1;

/** 한 사람의 아바타 기록 */
export interface AvatarRecord {
  v: typeof RECORD_VERSION;
  /** 차림(한 번도 고르지 않았으면 null) */
  look: AvatarLook | null;
  /** 아바타를 한 번 꾸몄나(꾸미기 전에는 놀이보다 꾸미기가 먼저 뜬다) */
  dressed: boolean;
  /** 몸마다 마지막에 입었던 제 것 — 다른 몸으로 바꿀 때 적어 두고, 돌아오면 꺼내 입는다. 이 기기에만 둔다(서버는 차림의 칸 수를 세고 잠긴 옷을 거절한다) */
  worn?: Partial<Record<BodyId, OwnClothes>>;
  /** 옷장에서 이미 본, 한 몸만 입는 옷들 — 여기 없는 것을 받으면 다른 몸에 새 옷이 있다고 알린다. 이 기기에만 둔다 */
  seen?: readonly string[];
  /** 이 차림의 주인(회원 번호). 손님이 꾸민 것이면 없다. 맞추는 규칙은 lib/avatar-sync */
  owner?: string;
  /** 주인의 계정에 있는 차림과 같다(내려받았거나 올렸다). 갈아입으면 지워진다 */
  synced?: true;
}

/** 아바타 기록을 두는 곳 */
export interface AvatarStore {
  /** 기록을 읽는다(없거나 깨졌으면 빈 기록) */
  load(): Promise<AvatarRecord>;
  /** 기록을 쓴다(실패해도 놀이는 그대로 간다) */
  save(record: AvatarRecord): Promise<void>;
}

/** 이 기기의 저장 칸 */
export const AVATAR_KEY = "suaci.avatar";

/** 빈 기록 */
export function emptyAvatarRecord(): AvatarRecord {
  return { v: RECORD_VERSION, look: null, dressed: false };
}

/** 저장해 둔 값을 읽는다: 판이 다르거나 깨진 칸은 빈 값으로(받은 값을 믿지 않는다) */
export function readAvatarRecord(raw: unknown): AvatarRecord {
  const out = emptyAvatarRecord();
  if (!isRecord(raw) || raw.v !== RECORD_VERSION) return out;
  if (isRecord(raw.look)) out.look = readLook(raw.look);
  out.dressed = raw.dressed === true;
  const worn = readWorn(raw.worn);
  if (worn) out.worn = worn;
  if (Array.isArray(raw.seen)) out.seen = raw.seen.filter(isPartKey);
  if (typeof raw.owner === "string") out.owner = raw.owner;
  if (raw.synced === true) out.synced = true;
  return out;
}

/** 아직 아무것도 없는 기록인가(차림도 꾸민 적도 주인도 없다). 주인이 있으면 빈 차림도 그 사람의 것이다 */
export function isBlankRecord(record: AvatarRecord): boolean {
  return record.look === null && !record.dressed && record.owner === undefined;
}

/** 이 기기에 둔다(사생활 모드·꽉 참으로 못 쓰면 이번만 기억한다) */
export class LocalAvatarStore implements AvatarStore {
  async load(): Promise<AvatarRecord> {
    try {
      const text = localStorage.getItem(AVATAR_KEY);
      if (!text) return emptyAvatarRecord();
      const raw: unknown = JSON.parse(text);
      return readAvatarRecord(raw);
    } catch {
      return emptyAvatarRecord();
    }
  }

  async save(record: AvatarRecord): Promise<void> {
    try {
      const text = JSON.stringify(record);
      localStorage.setItem(AVATAR_KEY, text);
    } catch {}
  }
}

/** 기억에만 둔다(시험·저장을 끈 때) */
export class MemoryAvatarStore implements AvatarStore {
  private record: AvatarRecord;

  constructor(initial?: AvatarRecord) {
    const start = initial ?? emptyAvatarRecord();
    this.record = structuredClone(start);
  }

  async load(): Promise<AvatarRecord> {
    return structuredClone(this.record);
  }

  async save(record: AvatarRecord): Promise<void> {
    this.record = structuredClone(record);
  }
}

/* ─── 내부 ─────────────────────────── */

// 몸마다 그 몸의 차림을 읽듯이 읽는다 — 모르는 값과 다른 몸의 것은 처음 것이 된다
function readWorn(raw: unknown): AvatarRecord["worn"] {
  if (!isRecord(raw)) return undefined;
  const worn: Partial<Record<BodyId, OwnClothes>> = {};
  for (const body of BODIES) {
    const saved = raw[body];
    if (!isRecord(saved)) continue;
    const look = readLook({ ...saved, body });
    worn[body] = ownClothes(look);
  }
  return Object.keys(worn).length > 0 ? worn : undefined;
}

function isPartKey(v: unknown): v is string {
  return typeof v === "string" && Object.hasOwn(PARTS, v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
