"use client";

import { useEffect, useRef } from "react";

import { startPoseLab } from "./pose-lab";

/** 아바타 자세 시험 화면: 주소 값(top·bot·hand·pose·view·focus·grip)으로 차림과 자세를 골라 한 장을 그린다 */
export default function AvatarPoseLab() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const query = new URLSearchParams(window.location.search);
    return startPoseLab(canvas, query);
  }, []);
  return (
    <div id="pose-lab" className="fixed inset-0 z-[9999] overflow-auto bg-[#dfe6ee]">
      <canvas ref={canvasRef} className="block" />
    </div>
  );
}
