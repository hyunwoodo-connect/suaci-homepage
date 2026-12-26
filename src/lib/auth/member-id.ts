/**
 * 로그인 토큰이 누구의 것인가 — 토큰을 새로 받아도 바뀌지 않는 회원 번호(sub). 읽을 수 없으면 null.
 * 서명은 보지 않는다: 이 기기에서 사람이 바뀌었는지 가를 때만 쓰고, 권한은 서버가 본다
 */
export function memberIdOf(token: string): string | null {
  try {
    const body = token.split(".")[1],
      base64 = body.replace(/-/g, "+").replace(/_/g, "/"),
      text = atob(base64);
    const claims: unknown = JSON.parse(text);
    if (typeof claims !== "object" || claims === null || !("sub" in claims)) return null;
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}
