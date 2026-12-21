"use client";

import { Suspense, useEffect, useState } from "react";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import { Link, useRouter } from "@/i18n/navigation";
import Button from "@/components/ui/Button";
import InputField from "@/components/ui/InputField";
import PasswordField from "@/components/ui/PasswordField";
import ErrorText from "@/components/ui/ErrorText";
import PageShell from "@/components/shell/PageShell";
import ConfirmCodeStep from "@/components/auth/ConfirmCodeStep";
import SocialLoginButtons from "@/components/auth/SocialLoginButtons";
import { api } from "@/lib/api";
import {
  afterLoginPath,
  readLastProvider,
  unlockedProviders,
  visibleProviders,
} from "@/lib/auth/social";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorKey, isNotConfirmed } from "@/lib/auth/auth-errors";
import { EMAIL_ERROR_KEY, emailProblem, isBlank, type EmailProblem } from "@/lib/auth/fields";
import { mailLocaleOf } from "@/lib/auth/mail-locale";
import { tokenStore } from "@/lib/auth/token-store";
import type { SocialProvider } from "@/types";

/**
 * 로그인·가입 한 화면 — 처음 온 사람도 같은 소셜 버튼으로 가입한다. 이메일·비밀번호는 접어 둔다.
 * ?next= 가 있으면 로그인 뒤 그 경로로(같은 사이트 경로만, 없으면 내 계정). 이미 로그인했으면 바로 보낸다.
 */
export default function LoginPage() {
  return (
    <Suspense>
      <LoginBody />
    </Suspense>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

/** 로그인에서 넘어온 인증 코드 걸음 — `errorKey` 는 코드 메일을 못 보낸 이유(`auth` 메시지 키) */
interface ConfirmingState {
  errorKey: string | null;
}

function LoginBody() {
  const t = useTranslations("auth");
  const tp = useTranslations("pay.login");
  // 인증번호 메일을 이 화면 언어로 보낸다
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, status, recheckSession } = useAuth();

  const justReset = searchParams.get("reset") === "1";
  const nextParam = searchParams.get("next");
  const next = afterLoginPath(nextParam);

  // 구매 시트의 '이메일로 로그인'은 ?email=1 로 와서 폼을 펼친 채로 연다
  const opensEmailForm = justReset || searchParams.get("email") === "1";
  const [showEmail, setShowEmail] = useState(opensEmailForm);
  const [lastProvider, setLastProvider] = useState<SocialProvider | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // 칸 아래 오류(보낼 때 본다) — 고쳐 쓰기 시작하면 지운다
  const [emailIssue, setEmailIssue] = useState<EmailProblem | null>(null);
  const [passwordMissing, setPasswordMissing] = useState(false);
  // 로그인하지 못한 이유의 메시지 키
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // 비밀번호는 맞는데 가입 때 이메일 인증을 안 마쳤다 — 같은 화면에서 코드 걸음으로 잇는다
  const [confirming, setConfirming] = useState<ConfirmingState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") return;
    // 다른 탭에서 로그아웃했거나 토큰이 만료돼 지워졌는데 화면 상태만 남은 경우 — 바로 보내면 주문서와 여기를 왔다 갔다 한다.
    // 토큰이 없으면 상태를 다시 확인해(로그인 풀림) 폼을 보여 준다
    if (!tokenStore.getAccessToken()) {
      void recheckSession();
      return;
    }
    router.replace(next);
  }, [status, router, next, recheckSession]);

  // 다른 버튼으로 들어오면 계정이 하나 더 생긴다 — 지난번 버튼을 알려 준다(지금 보이는 버튼일 때만)
  useEffect(() => {
    Promise.resolve().then(() => {
      const last = readLastProvider();
      const unlocked = unlockedProviders(window.location.search);
      const visible = visibleProviders(unlocked);
      const shownLast = last && visible.includes(last) ? last : null;
      setLastProvider(shownLast);
    });
  }, []);

  /** 가입 때 받은 코드는 만료됐을 수 있다 — 코드 걸음을 열기 전에 새 코드를 한 번 보낸다 */
  const sendConfirmCode = async (): Promise<ConfirmingState> => {
    try {
      const mailLocale = mailLocaleOf(locale);
      await api.resendCode({ email, locale: mailLocale });
      return { errorKey: null };
    } catch (err) {
      return { errorKey: authErrorKey(err) };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // 칸 아래 우리 문구로(브라우저 기본 말풍선 대신) — 비었거나 이메일 모양이 틀리면 보내지 않는다
    const nextEmailIssue = emailProblem(email);
    const nextPasswordMissing = isBlank(password);
    setEmailIssue(nextEmailIssue);
    setPasswordMissing(nextPasswordMissing);
    if (nextEmailIssue || nextPasswordMissing) return;
    setBusy(true);
    setErrorKey(null);
    try {
      // 성공하면 status 가 authenticated 로 바뀌고 위 효과가 next 로 보낸다
      await login(email, password);
    } catch (err) {
      if (isNotConfirmed(err)) {
        const nextConfirming = await sendConfirmCode();
        setConfirming(nextConfirming);
        return;
      }
      const nextErrorKey = authErrorKey(err, "loginError");
      setErrorKey(nextErrorKey);
    } finally {
      setBusy(false);
    }
  };

  const lastProviderName = lastProvider && t(`provider.${lastProvider}`);
  const emailErrorKey = emailIssue ? EMAIL_ERROR_KEY[emailIssue] : null;
  const emailError = emailErrorKey ? t(emailErrorKey) : null;

  if (confirming) {
    return (
      <PageShell title={t("confirmSub")}>
        <div className="flex max-w-[400px] flex-col gap-[4px]">
          {/* 인증이 끝나면 로그인 상태가 바뀌고 위 효과가 next 로 보낸다 */}
          <ConfirmCodeStep
            email={email}
            password={password}
            lead={confirming.errorKey ? t("confirmUnsent") : t("confirmFromLogin")}
            initialErrorKey={confirming.errorKey}
            onRestart={() => {
              router.push({ pathname: "/signup", query: { next } });
            }}
          />
          <Button
            type="button"
            variant="text"
            size="sm"
            onClick={() => {
              setConfirming(null);
            }}
            className="self-start"
          >
            {t("backToLogin")}
          </Button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell title={tp("title")} meta={t("loginSub")}>
      <div className="flex max-w-[400px] flex-col">
        {justReset && (
          <p role="status" className="m-0 mb-[24px] text-[15px] text-ink">
            {t("resetDone")} {t("resetSignsOut")}
          </p>
        )}

        {/* 소셜 로그인 — 카카오·네이버만(오너 결정 #93). 공식 버튼은 손대지 않는다 */}
        <SocialLoginButtons next={next} />
        {lastProviderName && (
          <p className="m-0 mt-[14px] flex items-center gap-[8px] text-[13px] text-grey">
            <span aria-hidden="true" className="size-[6px] shrink-0 rounded-full bg-ink" />
            {t("lastUsed", { provider: lastProviderName })}
          </p>
        )}

        <p className="m-0 mt-[14px] text-center text-[12px] text-grey">{tp("hint")}</p>
        {/* 이메일은 접어 둔다(결정 2: 숨김, 삭제 아님) — 구매 시트와 같은 테두리 버튼으로 연다 */}
        <div className={showEmail ? "mt-[28px] border-t border-line pt-[20px]" : "mt-[16px]"}>
          {!showEmail ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowEmail(true);
              }}
              className="w-full"
            >
              {t("emailLogin")}
            </Button>
          ) : (
            <>
              <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-[16px]">
                <InputField
                  label={t("email")}
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  placeholder="you@email.com"
                  value={email}
                  error={emailError}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailIssue(null);
                  }}
                />
                <PasswordField
                  label={t("password")}
                  required
                  autoComplete="current-password"
                  value={password}
                  error={passwordMissing ? t("passwordRequired") : null}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordMissing(false);
                  }}
                />
                {errorKey && <ErrorText>{t(errorKey)}</ErrorText>}
                <Button type="submit" disabled={busy} className="mt-[4px]">
                  {t("submitLogin")}
                </Button>
              </form>
              <div className="mt-[20px] flex flex-col gap-[10px] text-[13px] text-grey">
                <Link
                  href="/password/forgot"
                  className="-mb-[8px] inline-flex min-h-[44px] items-center self-start hover:text-ink"
                >
                  {t("forgotPassword")}
                </Link>
                <p className="m-0">
                  {t("noAccount")}{" "}
                  <Link
                    href={{ pathname: "/signup", query: { next } }}
                    className="text-ink underline underline-offset-[3px]"
                  >
                    {t("goSignup")}
                  </Link>
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </PageShell>
  );
}
