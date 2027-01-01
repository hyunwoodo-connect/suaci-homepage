"use client";

import { useEffect, useState } from "react";

import { avatarAssetUrl, loadAvatarManifest } from "@/lib/avatar/bundle";
import { PARTS } from "@/lib/avatar/parts";

interface BodyMarkProps {
  /** 옷 id */
  item: string;
  className?: string;
}

/** 한 몸만 입는 옷에 붙는 그 몸의 작은 얼굴. 두 몸이 다 입는 옷이거나 그림을 못 받았으면 아무것도 그리지 않는다 */
export default function BodyMark({ item, className = "" }: BodyMarkProps) {
  const body = PARTS[item]?.body;
  const [pictures, setPictures] = useState<Partial<Record<string, string | null>>>({});

  useEffect(() => {
    if (body === undefined) return;
    let cancelled = false;
    loadAvatarManifest()
      .then((manifest) => {
        if (cancelled) return;
        const url = avatarAssetUrl(manifest, `thumb_doll_${body}`);
        setPictures({ [body]: url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [body]);

  const picture = body && pictures[body];
  if (!picture) return null;
  return (
    <span
      data-body={body}
      aria-hidden="true"
      className={`rounded-full border-2 border-ink bg-white bg-cover bg-center ${className}`}
      style={{ backgroundImage: `url("${picture}")` }}
    />
  );
}
