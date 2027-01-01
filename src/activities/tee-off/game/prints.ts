import type * as THREE from "three";

import { drawTexture } from "@/lib/game-kit/solid";

import { ROUND } from "./measure";

// 바닥에 그린 무늬: 도장 자국과 무빙워크의 화살표

/** 바닥에 찍힌 붉은 도장 자국: 여기로 내려온다 */
export function stampMark(): THREE.Texture {
  return drawTexture(256, 256, (pen) => {
    pen.strokeStyle = "rgba(214,52,62,.75)";
    pen.fillStyle = "rgba(214,52,62,.75)";
    pen.lineWidth = 12;
    for (const r of [118, 96]) {
      pen.beginPath();
      pen.arc(128, 128, r, 0, ROUND);
      pen.stroke();
      pen.lineWidth = 5;
    }
    pen.font = "900 96px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("OK", 128, 136);
  });
}

/** 무빙워크의 화살표 */
export function chevrons(): THREE.Texture {
  return drawTexture(128, 96, (pen) => {
    pen.fillStyle = "#6d6790";
    pen.fillRect(0, 0, 128, 96);
    pen.fillStyle = "#7a749e";
    pen.fillRect(0, 0, 128, 6);
    pen.strokeStyle = "#ffd23f";
    pen.lineWidth = 15;
    pen.lineCap = "round";
    pen.lineJoin = "round";
    pen.beginPath();
    pen.moveTo(36, 66);
    pen.lineTo(64, 36);
    pen.lineTo(92, 66);
    pen.stroke();
  });
}
