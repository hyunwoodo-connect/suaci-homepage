import { useTranslations } from "next-intl";

import { BUSINESS } from "@/constants/site";

interface BusinessInfoProps {
  /** 링크(사업자정보 확인)에 마우스를 올렸을 때의 글자색 클래스 — 바탕마다 다르다 */
  linkHoverClassName?: string;
  /** 값(오른쪽 글)의 클래스 — 항목 이름보다 또렷하게 */
  valueClassName?: string;
}

/**
 * 사이버몰 운영자 표시(전자상거래법 제10조) — 상호·대표·등록번호·주소·연락처. 값은 `constants/site` 의 BUSINESS 한 곳, 항목 이름만 언어별.
 * 스토어 화면과 안쪽 화면의 푸터가 같이 쓴다. 카드사 심사는 이 줄들이 첫 화면에서 닿는 곳에 있는지 본다.
 */
export default function BusinessInfo({
  linkHoverClassName = "hover:text-ink",
  valueClassName = "text-ink-soft",
}: BusinessInfoProps) {
  const t = useTranslations("shell.footer.business");
  const rows: Array<[keyof typeof BUSINESS & string, React.ReactNode]> = [
    ["name", BUSINESS.name],
    ["representatives", BUSINESS.representatives],
    [
      "registrationNo",
      <>
        {BUSINESS.registrationNo}{" "}
        <a
          href={BUSINESS.verifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline underline-offset-[3px] transition-colors ${linkHoverClassName}`}
        >
          {t("verify")}
        </a>
      </>,
    ],
    ["mailOrderNo", BUSINESS.mailOrderNo],
    ["cosmeticsNo", BUSINESS.cosmeticsNo],
    ["address", BUSINESS.address],
    ["phone", BUSINESS.phone],
    ["email", BUSINESS.email],
    ["privacyOfficer", BUSINESS.privacyOfficer],
  ];

  return (
    <dl className="m-0 flex max-w-[760px] flex-wrap gap-x-[16px] gap-y-[6px] leading-[1.6]">
      {rows.map(([key, value]) => (
        <div key={key} className="flex gap-[6px]">
          <dt className="shrink-0">{t(key)}</dt>
          <dd className={`m-0 ${valueClassName}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
