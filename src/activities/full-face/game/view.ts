import type { FaceData } from "./faceData";
import { LAYER_H, LAYER_W } from "./zones";

// 얼굴의 어디를 얼마나 크게 보나. 보는 칸은 층 좌표의 네모이고, 화면(무대)의 세로 비율을 따른다

/** 보는 칸(층 좌표) */
export interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 미리 잡아 둔 자리: 전체 · 두 눈 · 왼쪽 눈 · 오른쪽 눈 · 입술 */
export type Preset = "full" | "eyes" | "eye0" | "eye1" | "lips";

/** 가장 깊이 확대했을 때 보는 너비(층 px) */
const MIN_WIDTH = 130;

/** 칸을 얼굴 안에 가둔다. aspect 는 무대의 높이 ÷ 너비 */
export function clampView(x: number, y: number, width: number, aspect: number): View {
  const tallest = LAYER_H / aspect,
    widest = Math.min(LAYER_W, tallest),
    narrowed = Math.min(widest, width),
    w = Math.max(MIN_WIDTH, narrowed),
    h = w * aspect;
  const maxX = LAYER_W - w,
    maxY = LAYER_H - h,
    left = Math.min(maxX, x),
    top = Math.min(maxY, y);
  return { x: Math.max(0, left), y: Math.max(0, top), w, h };
}

/** (cx, cy) 를 가운데에 둔 칸 */
export function viewAround(cx: number, cy: number, width: number, aspect: number): View {
  const sized = clampView(0, 0, width, aspect);
  const left = cx - sized.w / 2,
    top = cy - sized.h / 2;
  return clampView(left, top, sized.w, aspect);
}

/** 미리 잡아 둔 자리들 */
export function presetViews(face: FaceData, aspect: number): Record<Preset, View> {
  const [left, right] = face.eyes,
    [lipLeft, lipTop, lipRight, lipBottom] = face.lipBox;
  const eyesX = (left.center[0] + right.center[0]) / 2,
    eyesY = (left.center[1] + right.center[1]) / 2,
    lipX = (lipLeft + lipRight) / 2,
    lipY = (lipTop + lipBottom) / 2;
  const faceY = (eyesY + lipY) / 2,
    eyeGap = left.center[0] - right.center[0],
    // 눈썹 꼬리와 눈꼬리 바깥까지 보이게 넉넉히
    eyesWidth = Math.abs(eyeGap) + left.width * 2.7,
    lipWidth = (lipRight - lipLeft) * 1.7;
  const oneEye = (index: 0 | 1) => {
    const eye = face.eyes[index],
      liftedY = eye.center[1] - eye.width * 0.12,
      width = eye.width * 2.1;
    return viewAround(eye.center[0], liftedY, width, aspect);
  };
  const eyesLiftedY = eyesY - left.width * 0.1,
    middleX = LAYER_W / 2;
  return {
    full: viewAround(middleX, faceY, LAYER_W, aspect),
    eyes: viewAround(eyesX, eyesLiftedY, eyesWidth, aspect),
    eye0: oneEye(0),
    eye1: oneEye(1),
    lips: viewAround(lipX, lipY, lipWidth, aspect),
  };
}

/** 눈 단추를 누를 때마다: 두 눈 → 왼쪽 → 오른쪽 → 두 눈 */
export function nextEyePreset(current: Preset | "free"): Preset {
  if (current === "eyes") return "eye0";
  if (current === "eye0") return "eye1";
  return "eyes";
}
