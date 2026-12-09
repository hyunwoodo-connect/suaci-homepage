import type { Metadata, Viewport } from "next";
import { SITE, BRAND_COLORS } from "@/constants/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: SITE.title,
  description: SITE.description,
  // 폰 브라우저가 숫자를 전화번호·날짜로 알고 저절로 링크(파란 글자)로 바꾸지 않게 — 사업자등록번호·주문번호가 걸린다
  formatDetection: { telephone: false, date: false, address: false, email: false },
  // 홈 화면에 추가했을 때(아이폰): 주소창 없이 열리고 이름은 suaci
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // 폰에서 확대하지 않는다(오너 2026-12-09) — 손가락 벌리기·두 번 톡은 globals.css 의 touch-action 으로도 막는다
  // (아이폰 사파리는 이 값만으로는 막지 않는다). 기기의 손쉬운 사용 확대는 그대로 된다
  maximumScale: 1,
  userScalable: false,
  // 노치·홈 막대 자리까지 바탕을 채운다 — 가려지면 안 되는 것은 env(safe-area-inset-*) 로 띄운다
  viewportFit: "cover",
  // 기기가 어두운 화면이어도 브라우저가 색을 뒤집지 않게
  colorScheme: "only light",
  themeColor: BRAND_COLORS.paper,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
