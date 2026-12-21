import { ApiClientError } from "@/lib/api";

/** 가입·로그인·비밀번호 화면이 따로 알리는 서버 오류 — 메시지 `auth.errors.{code}` */
const KNOWN_AUTH_ERRORS = [
  "AUTH_EMAIL_EXISTS",
  "AUTH_SIGNUP_PENDING",
  "AUTH_SIGNUP_INCOMPLETE",
  "AUTH_CODE_INVALID",
  "AUTH_RATE_LIMITED",
] as const;

/** 이어 갈 수 없는 가입의 문구 — 이 둘이면 코드를 다시 받는 대신 가입부터 다시 하게 한다 */
const RESTART_KEYS = {
  other: "errors.confirmOtherSignup",
  incomplete: "errors.AUTH_SIGNUP_INCOMPLETE",
} as const;

/** 서버 오류 → `auth` 메시지 키. 모르는 코드·네트워크 오류는 그 화면의 기본 문구(`fallback`) */
export function authErrorKey(err: unknown, fallback = "error"): string {
  return err instanceof ApiClientError &&
    (KNOWN_AUTH_ERRORS as readonly string[]).includes(err.code)
    ? `errors.${err.code}`
    : fallback;
}

/** 비밀번호는 맞는데 이메일 인증을 아직 안 마친 계정인가 — 로그인 화면이 인증 코드 걸음으로 잇는다 */
export function isNotConfirmed(err: unknown): boolean {
  return err instanceof ApiClientError && err.code === "AUTH_NOT_CONFIRMED";
}

/**
 * 인증 코드 화면의 오류 → `auth` 메시지 키. 비밀번호가 다르다(401)는 여기서 '다른 사람이 같은 이메일로 다시 가입했다'는 뜻이다 —
 * 코드만 맞다고 인증하면 그 사람의 비밀번호로 열리는 계정이 된다
 */
export function confirmErrorKey(err: unknown): string {
  return err instanceof ApiClientError && err.code === "AUTH_INVALID_CREDENTIALS"
    ? RESTART_KEYS.other
    : authErrorKey(err);
}

/** 이 가입은 더 이어 갈 수 없어 처음부터 다시 해야 하는 오류인가 — 코드를 다시 받아도 풀리지 않는다 */
export function needsNewSignup(errorKey: string | null): boolean {
  return errorKey === RESTART_KEYS.other || errorKey === RESTART_KEYS.incomplete;
}
