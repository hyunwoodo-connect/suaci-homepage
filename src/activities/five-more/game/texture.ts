import * as THREE from "three";

/** 그림판에 그려 재질에 입힐 그림을 만든다. draw 는 만들 때 한 번 부른다 */
export function paintTexture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = width;
  pad.height = height;
  const pen = pad.getContext("2d");
  if (pen) draw(pen);
  const texture = new THREE.CanvasTexture(pad);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** 가운데가 밝고 가장자리로 사라지는 빛 무리 */
export function glowTexture(): THREE.CanvasTexture {
  return paintTexture(128, 128, (pen) => {
    const glow = pen.createRadialGradient(64, 64, 2, 64, 64, 64);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.3, "rgba(255,255,255,.42)");
    glow.addColorStop(0.65, "rgba(255,255,255,.1)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 128, 128);
  });
}
