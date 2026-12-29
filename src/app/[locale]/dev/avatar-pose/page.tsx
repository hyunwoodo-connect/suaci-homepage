import { notFound } from "next/navigation";

import AvatarPoseLab from "@/components/dev/AvatarPoseLab";

/** 아바타 자세 시험 화면 — 개발 빌드에서만 열린다(운영 빌드는 없는 주소다) */
export default function AvatarPosePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <AvatarPoseLab />;
}
