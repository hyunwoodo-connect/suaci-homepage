"use client";

import { useState } from "react";

import { useLocale, useTranslations } from "next-intl";

import Button from "@/components/ui/Button";
import ErrorText from "@/components/ui/ErrorText";
import InputField from "@/components/ui/InputField";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorKey, confirmErrorKey, needsNewSignup } from "@/lib/auth/auth-errors";
import { mailLocaleOf } from "@/lib/auth/mail-locale";

interface ConfirmCodeStepProps {
  email: string;
  /** 방금 넣은 비밀번호 — 화면 상태로만 들고 온다. 내가 한 가입인지 서버가 확인하고, 인증이 끝나면 이걸로 바로 로그인한다 */
  password: string;
  /** 왜 이 화면이 나왔는지 한 줄 */
  lead: string;
  /** 열자마자 보일 오류의 `auth` 메시지 키 — 로그인에서 왔는데 코드 메일을 못 보냈을 때 */
  initialErrorKey?: string | null;
  /** 인증하고 로그인까지 끝났다 */
  onDone?: () => void;
  /** 이 가입은 이어 갈 수 없어 가입을 처음부터 다시 한다 */
  onRestart: () => void;
}

/** 이메일 인증 코드 걸음 — 가입 화면과(가입 직후) 로그인 화면이(인증을 안 마친 계정) 같이 쓴다 */
export default function ConfirmCodeStep({
  email,
  password,
  lead,
  initialErrorKey = null,
  onDone,
  onRestart,
}: ConfirmCodeStepProps) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const { login } = useAuth();
  const [code, setCode] = useState("");
  const [errorKey, setErrorKey] = useState<string | null>(initialErrorKey);
  const [hasResent, setHasResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const mustRestart = needsNewSignup(errorKey);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorKey(null);
    setHasResent(false);
    try {
      // 메일에서 붙여 넣으면 앞뒤에 공백이 따라온다
      const typed = code.trim();
      await api.confirm({ email, code: typed, password });
      await login(email, password);
      onDone?.();
    } catch (err) {
      const nextErrorKey = confirmErrorKey(err);
      setErrorKey(nextErrorKey);
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setErrorKey(null);
    setHasResent(false);
    try {
      const mailLocale = mailLocaleOf(locale);
      await api.resendCode({ email, locale: mailLocale });
      setHasResent(true);
    } catch (err) {
      const nextErrorKey = authErrorKey(err);
      setErrorKey(nextErrorKey);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form noValidate onSubmit={handleConfirm} className="flex flex-col gap-[16px]">
      {/* 띄어쓰기 없는 긴 이메일 주소가 폰 화면 밖으로 나가지 않게 */}
      <p className="m-0 text-[15px] wrap-anywhere text-ink">{lead}</p>
      <InputField
        label={t("codeLabel")}
        required
        autoFocus
        // 칸 하나뿐인 폼은 보내기 버튼이 없어도 엔터로 보내진다 — 이어 갈 수 없는 가입이면 막는다
        disabled={mustRestart}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
        }}
      />
      {errorKey && <ErrorText>{t(errorKey)}</ErrorText>}
      {hasResent && (
        <p role="status" className="m-0 text-[13px] text-ink">
          {t("resent")}
        </p>
      )}
      {mustRestart ? (
        <Button type="button" onClick={onRestart} className="mt-[4px]">
          {t("restartSignup")}
        </Button>
      ) : (
        <>
          <Button type="submit" disabled={busy || code.trim() === ""} className="mt-[4px]">
            {t("submitConfirm")}
          </Button>
          <Button
            type="button"
            variant="text"
            size="sm"
            disabled={busy}
            onClick={handleResend}
            className="self-start"
          >
            {t("resend")}
          </Button>
        </>
      )}
    </form>
  );
}
