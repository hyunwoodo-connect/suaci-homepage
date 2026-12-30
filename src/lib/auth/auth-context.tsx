"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { TokenResponse, User } from "@/types";
import { api } from "@/lib/api";
import { isAuthRequired } from "@/lib/api/errors";
import { memberIdOf } from "./member-id";
import { TOKEN_KEY, tokenStore } from "./token-store";

/** 로그인 상태. 저장된 토큰을 확인하는 동안은 `loading` 이라 로그인 화면으로 보내지 않는다 */
type AuthStatus = "loading" | "authenticated" | "anonymous";

/** `useAuth` 가 돌려주는 값 — 지금 로그인한 사람과 로그인·로그아웃 동작 */
interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  /** 로그인해 있던 세션이 끝났다(토큰 만료 등) — '로그인이 풀렸어요' 안내용. 다시 로그인하거나 로그아웃하면 false */
  sessionEnded: boolean;
  login(email: string, password: string): Promise<void>;
  /** 소셜 로그인이 받아 온 토큰을 입양 — 저장하고 내 정보를 불러 authenticated 로 */
  adoptTokens(tokens: TokenResponse): Promise<void>;
  logout(): Promise<void>;
  /**
   * 회원 탈퇴 — 서버가 계정을 지우면 이 브라우저의 로그인도 비운다(`leaveWaitlist`: 출시 알림 명단에서도 빠진다).
   * 막혔거나(끝나지 않은 주문) 실패하면 그대로 던지고 로그인은 그대로 둔다
   */
  withdraw(leaveWaitlist: boolean): Promise<void>;
  /** 세션을 다시 확인한다. 로그인 중에 API 가 AUTH_REQUIRED 를 주면 부른다 — 토큰이 없거나 안 맞으면 세션 끝 */
  recheckSession(): Promise<void>;
}

/** 서버가 답하지 못했을 때 내 정보를 다시 묻기까지(ms) — 차례로, 다 쓰면 그만둔다 */
const RETRY_MS = [3000, 10000, 30000] as const;

const AuthContext = createContext<AuthContextValue | null>(null);

/** `[locale]` 화면 전체에 로그인 상태를 나눠 준다. 붙을 때 저장된 토큰으로 세션을 되살린다 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [sessionEnded, setSessionEnded] = useState(false);
  /** 로그인·로그아웃이 이미 정해졌다 — 처음의 되살리기가 뒤늦게 답을 받아도 덮지 않는다 */
  const isDecided = useRef(false);

  const endSession = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setStatus("anonymous");
    setSessionEnded(true);
  }, []);

  const recheckSession = useCallback(async () => {
    if (!tokenStore.getAccessToken()) {
      endSession();
      return;
    }
    try {
      const me = await api.getMe();
      isDecided.current = true;
      setUser(me);
      setStatus("authenticated");
      setSessionEnded(false);
    } catch (err) {
      // 서버가 잠깐 답하지 못한 것으로 로그인을 풀지 않는다
      if (isAuthRequired(err)) endSession();
    }
  }, [endSession]);

  useEffect(() => {
    let active = true,
      tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const restore = async () => {
      if (isDecided.current) return;
      if (!tokenStore.getAccessToken()) {
        if (active) setStatus("anonymous");
        return;
      }
      try {
        const me = await api.getMe();
        if (active && !isDecided.current) {
          setUser(me);
          setStatus("authenticated");
        }
      } catch (err) {
        if (isDecided.current) return;
        if (!isAuthRequired(err)) {
          // 서버가 답하지 못했다 — 토큰은 두고 손님처럼 보이다가, 조금 뒤에 다시 묻는다
          if (!active) return;
          setStatus("anonymous");
          const wait = RETRY_MS[tries];
          tries += 1;
          if (wait !== undefined) timer = setTimeout(() => void restore(), wait);
          return;
        }
        // 저장된 토큰이 있었는데 안 맞는다 = 지난 로그인이 풀렸다
        if (active) endSession();
        else tokenStore.clear();
      }
    };
    void restore();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [endSession]);

  // 다른 탭에서 로그아웃했거나 다른 사람으로 로그인했다 — 이 탭도 따라간다
  const userId = user?.userId;
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== TOKEN_KEY && e.key !== null) return;
      const token = tokenStore.getAccessToken();
      if (!token) {
        setUser(null);
        setStatus("anonymous");
        setSessionEnded(false);
        return;
      }
      // 같은 사람의 토큰이 새것으로 바뀐 것은 지나간다
      if (memberIdOf(token) === userId) return;
      // 앞사람의 배송지·포인트가 이 탭에 남지 않게 통째로 다시 연다
      if (userId) location.reload();
      else void recheckSession();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [recheckSession, userId]);

  const adoptTokens = useCallback(async (tokens: TokenResponse) => {
    isDecided.current = true;
    tokenStore.save(tokens);
    const me = await api.getMe();
    setUser(me);
    setStatus("authenticated");
    setSessionEnded(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const tokens = await api.login({ email, password });
      await adoptTokens(tokens);
    },
    [adoptTokens],
  );

  const logout = useCallback(async () => {
    isDecided.current = true;
    await forgetLook();
    await api.logout().catch(() => {});
    tokenStore.clear();
    setUser(null);
    setStatus("anonymous");
    setSessionEnded(false);
  }, []);

  const withdraw = useCallback(async (leaveWaitlist: boolean) => {
    await api.withdrawAccount({ leaveWaitlist });
    // 계정이 지워졌다 — 서버 로그아웃은 부르지 않는다(지워진 계정의 토큰이라 401 만 돌아온다)
    tokenStore.clear();
    setUser(null);
    setStatus("anonymous");
    setSessionEnded(false);
    void forgetLook();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, sessionEnded, login, adoptTokens, logout, withdraw, recheckSession }),
    [user, status, sessionEnded, login, adoptTokens, logout, withdraw, recheckSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** 로그인 상태와 동작을 읽는다. `AuthProvider` 밖에서 부르면 던진다 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}

/* ─── 내부 ─────────────────────────── */

// 이 기기에 남은 그 사람의 아바타를 치운다. 아바타 코드는 모든 화면이 쓰는 것이 아니라 이때만 받는다
async function forgetLook(): Promise<void> {
  try {
    const { forgetMemberLook } = await import("@/lib/avatar-sync");
    await forgetMemberLook();
  } catch {
    // 치우지 못해도 로그아웃은 된다 — 다음 사람이 로그인하면 그때 바뀐다
  }
}
