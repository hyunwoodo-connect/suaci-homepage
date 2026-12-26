/** 시험용 로그인 토큰: 회원 번호(sub)만 든 모양 */
export function fakeToken(member: string, serial = 0): string {
  const claims = JSON.stringify({ sub: member, serial });
  return `head.${btoa(claims)}.sign`;
}
