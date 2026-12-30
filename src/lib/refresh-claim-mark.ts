// 이 탭에서 손님 것을 어느 회원에게 옮겼는지의 표시

const CLAIMED_KEY = "suaci.claimed";

/** 손님으로 새로 받은 것이 생겼다 — 다음 로그인 때 다시 옮기게 한다(같은 탭에서 로그아웃하고 논 사람) */
export function forgetClaim(): void {
  try {
    sessionStorage.removeItem(CLAIMED_KEY);
  } catch {
    // 저장을 막아 둔 브라우저 — 적어 둔 것도 없다
  }
}

/** 이 탭에서 마지막으로 옮겨 준 회원 */
export function readClaimed(): string | null {
  try {
    return sessionStorage.getItem(CLAIMED_KEY);
  } catch {
    return null;
  }
}

/** 그 회원에게 옮겼다고 적는다 */
export function writeClaimed(userId: string): void {
  try {
    sessionStorage.setItem(CLAIMED_KEY, userId);
  } catch {
    // 저장을 막아 둔 브라우저 — 다음에 또 묻는다(서버가 0 으로 답한다)
  }
}
