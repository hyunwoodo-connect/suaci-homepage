// 이 게임의 색. 물건의 제 색은 늘 같고, 새벽의 남보라에서 복숭아빛 아침까지는 빛(daylight)이 바꾼다

/** 방 */
export const ROOM = {
  wall: "#c9b6dc",
  wallStripe: "#bfabd6",
  trim: "#f6ead9",
  floor: "#a8705a",
  floorSeam: "#8d5a49",
  rug: "#efe0d6",
  rugEdge: "#b79ad8",
  wood: "#b9744c",
  woodDark: "#95583a",
  curtain: "#f2a488",
} as const;

/** 이불과 베개: 바탕·격자·안감 */
export const BEDDING = {
  cloth: "#fff4e3",
  check: "#8fa2e6",
  lining: "#6f86d6",
  sheet: "#e9e2f4",
  pillow: "#fdf6ff",
} as const;

/** 알람: 몸통·종·판·바늘 */
export const ALARM = {
  coral: "#ff5a45",
  yellow: "#ffc928",
  mint: "#35cdb2",
  bell: "#ffd257",
  bellCoral: "#ff6f52",
  dial: "#fffaf0",
  dark: "#352447",
} as const;
