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

/** 한쪽 눈을 볼 때 화면에 담는 자리: 눈 가운데에서 눈 너비의 이만큼 위(눈썹 위)부터 이만큼 아래(눈 밑)까지 */
const EYE_ABOVE = 1.1,
  EYE_BELOW = 0.5;

/** 얼굴 둘레(양 볼 끝)가 다 들어오는 너비(층 px) */
const ROOMY_WIDTH = 880;
/** 눈에서 이마 끝(헤어라인)까지의 높이 — 눈에서 입술까지 거리의 몇 배인가 */
const FOREHEAD = 1.2;
/** 낮은 화면에서 물러나는 한도(그림 폭의 배) */
const BACK_MOST = 1.35;

/**
 * 미리 잡아 둔 자리들. head 는 무대 위쪽을 주문표가 덮은 몫(0~1) — 한쪽 눈을 볼 때 눈썹이 그 밑에 깔리지 않게 내려 잡는다.
 * isRoomy 면 얼굴 전체를 볼 때 둘레가 다 들어오게 조금 물러난다(쿠션) — 세운 폰에서는 그림 위쪽 밖이 조금 보인다
 */
export function presetViews(
  face: FaceData,
  aspect: number,
  head = 0,
  isRoomy = false,
): Record<Preset, View> {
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
      width = eye.width * 2.1,
      tall = clampView(0, 0, width, aspect).h,
      // 눈썹에서 눈 밑까지의 한가운데를, 주문표 아래 남은 칸의 한가운데에 둔다
      middle = eye.center[1] + (eye.width * (EYE_BELOW - EYE_ABOVE)) / 2,
      centreY = middle - (tall * head) / 2;
    return viewAround(eye.center[0], centreY, width, aspect);
  };
  const eyesLiftedY = eyesY - left.width * 0.1,
    middleX = LAYER_W / 2;
  const fit = viewAround(middleX, faceY, LAYER_W, aspect),
    roomyHeight = ROOMY_WIDTH * aspect,
    // 그림 아래쪽에 맞춰 물러난다(남는 칸은 위, 주문표 뒤로 간다)
    roomy: View = {
      x: middleX - ROOMY_WIDTH / 2,
      y: LAYER_H - roomyHeight,
      w: ROOMY_WIDTH,
      h: roomyHeight,
    };
  const usual = isRoomy && fit.w < ROOMY_WIDTH ? roomy : fit,
    // 낮은 화면: 이마가 주문표 밑에 깔리지 않을 만큼 물러난다(그림 아래쪽에 맞춘다)
    brow = eyesY - (lipY - eyesY) * FOREHEAD,
    below = aspect * (1 - head),
    wanted = (LAYER_H - brow) / Math.max(0.2, below),
    // 너무 물러나면 얼굴이 작아져 바르기 어렵다 — 그림 폭의 1.35배까지만
    most = LAYER_W * BACK_MOST,
    needed = Math.min(wanted, most),
    back: View = {
      x: middleX - needed / 2,
      y: LAYER_H - needed * aspect,
      w: needed,
      h: needed * aspect,
    };
  return {
    full: needed > usual.w ? back : usual,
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
