import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    minimumCacheTTL: 0,
    // 제품 사진은 92 로 낸다(기본 75 는 병의 색 번짐·물방울이 뭉개진다) — 쓰는 값은 여기 적어야 한다
    qualities: [75, 92],
  },
};

export default withNextIntl(nextConfig);
