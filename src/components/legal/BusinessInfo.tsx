import { useTranslations } from "next-intl";

import { BUSINESS } from "@/constants/site";

/**
 * 사이버몰 운영자 표시(전자상거래법 제10조) — 상호·대표·등록번호·주소·연락처. 값은 `constants/site` 의 BUSINESS 한 곳, 항목 이름만 언어별.
 * 모든 화면의 끝(`StoreLegal`)에 선다. 카드사 심사는 이 줄들이 첫 화면에서 닿는 곳에 있는지 본다.
 */
export default function BusinessInfo() {
  const t = useTranslations("store.business");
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
          className="underline underline-offset-[3px] hover:opacity-70"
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
    // 폰: 글처럼 이어 붙여 줄 수를 줄인다(칸마다 줄을 바꾸지 않는다). 넓은 화면: 칸으로 나눠 흐른다
    <dl className="m-0 max-w-[760px] leading-[1.6] md:flex md:flex-wrap md:gap-x-[16px] md:gap-y-[6px]">
      {rows.map(([key, value]) => (
        <div key={key} className="max-md:inline md:flex md:gap-[6px]">
          <dt className="text-grey max-md:mr-[5px] max-md:inline md:shrink-0">{t(key)}</dt>
          <dd className="m-0 font-medium max-md:mr-[12px] max-md:inline">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
