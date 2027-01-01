// 이 폴더의 도구들이 같이 쓰는 것
import path from "node:path";

/** suaci-homepage 의 뿌리 */
export const ROOT = path.resolve(import.meta.dirname, "../../../..");
export const ACTIVITIES = path.join(ROOT, "src/activities");
export const SITE = "https://takesuaci.com";
/** 운영 백엔드. 시험할 때만 환경 변수로 바꾼다 */
export const API = (
  process.env.NEW_GAMES_API ?? "https://nnt9juu5rd.execute-api.ap-northeast-2.amazonaws.com/Prod"
).replace(/\/+$/, "");

/** 손님에게 열린 놀거리(누구나 읽는 목록) */
export async function fetchOpenGames() {
  const res = await fetch(`${API}/events`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`GET /events ${res.status}`);
  return (await res.json()).data;
}
