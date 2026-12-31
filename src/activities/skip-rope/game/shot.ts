import * as THREE from "three";

import { MAT } from "./roof";

// 카메라: 놀 때는 비스듬한 앞에서 줄 전체를 보고, 끝나면 돗자리 위로 올라간다

/** 돌아선 각과 내려다보는 각(rad), 화각의 반(탄젠트), 담을 너비의 반(m), 보는 높이와 옆자리(m) */
const WIDE_SHOT = { yaw: 0.42, pitch: 0.2, half: 0.31, wide: 1.55, y: 0.98, x: 0 } as const,
  TALL_SHOT = { yaw: 0.54, pitch: 0.28, half: 0.36, wide: 1.83, y: 1.95, x: 0.18 } as const;

/** 카메라를 놓는다. look: 끝나고 돗자리를 보는 정도(0~1), room: 곰이 물러선 거리(m) */
export function lookOn(
  camera: THREE.PerspectiveCamera,
  view: { aspect: number; look: number; room: number },
) {
  const { aspect, look, room } = view,
    isWide = aspect > 1,
    shot = isWide ? WIDE_SHOT : TALL_SHOT,
    yaw = THREE.MathUtils.lerp(shot.yaw, 0.16, look),
    pitch = THREE.MathUtils.lerp(shot.pitch, 0.86, look),
    { half } = shot,
    // 좁은 화면일수록 멀어진다
    wide = shot.wide + room * 0.44,
    across = wide / (half * aspect),
    up = 1.34 / half,
    far = Math.max(across, up),
    bedAcross = 1.75 / (half * aspect),
    bedUp = (isWide ? 2.05 : 1.7) / half,
    bed = Math.max(bedAcross, bedUp),
    away = THREE.MathUtils.lerp(far, bed, look),
    bedZ = MAT.z + 0.4,
    x = (shot.x - room * 0.44) * (1 - look),
    y = THREE.MathUtils.lerp(shot.y, 0.1, look),
    z = THREE.MathUtils.lerp(0, bedZ, look),
    level = Math.cos(pitch) * away,
    eyeX = x + Math.sin(yaw) * level,
    eyeY = y + Math.sin(pitch) * away,
    eyeZ = z + Math.cos(yaw) * level;
  camera.fov = (Math.atan(half) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  camera.position.set(eyeX, eyeY, eyeZ);
  camera.lookAt(x, y, z);
}
