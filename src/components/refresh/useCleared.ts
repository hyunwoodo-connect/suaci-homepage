import { readClear } from "@/lib/play-record";

import { useDeviceClears } from "./device-clears";
import type { LobbyGame } from "./GameLobby";
import { useRefresh } from "./useRefresh";

/** 게임들을 깬 것과 아직으로 가른 것 */
interface ClearedGames {
  /** 깬 게임의 id — 이 기기의 기록에, 다른 기기에서 오늘 깬 것(서버가 안다)을 더한다 */
  cleared: ReadonlySet<string>;
  /** 지금 열린 게임 가운데 깬 것 */
  done: readonly LobbyGame[];
  /** 깰 수 있는(열려 있는) 게임의 수 */
  total: number;
  /** 오늘 첫 판 보상을 받은 게임. 손님은 알 수 없어 null */
  takenToday: ReadonlySet<string> | null;
}

/** 어느 게임을 깼나. 서버가 그릴 때는 모두 '아직'이고, 화면이 뜬 뒤에 채워진다 */
export function useCleared(games: readonly LobbyGame[]): ClearedGames {
  const { me } = useRefresh();
  const key = useDeviceClears(() => clearedKeyOf(games), "");
  const ids = key === "" ? [] : key.split(",");
  const cleared = new Set([...ids, ...(me?.clearedToday ?? [])]);
  // 닫힌 게임이 섞이면 '몇 개 중 몇 개'와 도장 수가 어긋난다
  const playable = games.filter(({ event }) => event.phase === "live" && event.play);
  const done = playable.filter(({ event }) => cleared.has(event.eventId));
  const takenToday = me ? new Set(me.clearedToday) : null;
  return { cleared, done, total: playable.length, takenToday };
}

/* ─── 내부 ─────────────────────────── */

// 이 기기에서 깬 게임의 id 를 한 줄로(바뀔 때만 다른 값이 되게 — useSyncExternalStore 가 견준다)
function clearedKeyOf(games: readonly LobbyGame[]): string {
  const cleared = games.filter(({ event }) => readClear(event.eventId) !== null);
  return cleared.map(({ event }) => event.eventId).join(",");
}
