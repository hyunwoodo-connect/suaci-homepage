// 움직임 줄이기(기기 설정)를 켰는가. 켠 기기에서는 화면이 튀거나 크게 물러나는 움직임을 줄인다 —
// 알약·성공 판·라임 물결(waterBalloons), 끌기 시연(hud), 카메라의 물러남과 툭 치는 반응(player/camera), 나의 환호(avatar)

/** 움직임 줄이기를 켠 기기인가(불러올 때 한 번 본다) */
export const REDUCED_MOTION =
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
