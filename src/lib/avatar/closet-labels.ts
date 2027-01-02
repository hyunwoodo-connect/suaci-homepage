import { ITEMS } from "./items";
import type { LookTab } from "./outfit";
import type { Rarity } from "./rarity";

// 옷장에 쓰는 글자. 꾸미기 씬은 React 밖에서 그려지므로 글자를 사이트의 문구 묶음(messages)이 아니라
// 여기에 언어별로 둔다 — 여는 쪽이 제 화면의 언어로 골라 넘긴다. 영문은 브랜드 규칙대로 모두 소문자.
// 아이템의 이름은 아이템 표(items.ts)에 적고 여기에는 단색의 이름만 둔다

/** 옷장 한 벌의 글자 */
export interface ClosetLabels {
  /** 뒤로·몸 바꾸기·되돌리기·아무거나 단추(읽는 이름), 완성 단추 */
  back: string;
  body: string;
  undo: string;
  shuffle: string;
  done: string;
  /** 다른 몸에 새 옷이 있을 때 몸 바꾸기 단추의 읽는 이름에 붙는 말 */
  newClothes: string;
  /** 아무것도 끼우지 않는 칸 · 원래 옷으로 두는 칸(읽는 이름) */
  none: string;
  original: string;
  /** 아직 받지 못한 칸을 눌렀을 때의 안내({from} 자리에 그것을 받는 놀이의 이름) */
  lockedIn: string;
  /** 등급 이름(기본은 적지 않는다 — 빈 글자) */
  rarity: Readonly<Record<Rarity, string>>;
  /** 섬의 한 벌: 보기 이름, 입어 보기·이사하기·지금 사는 섬 단추, 섬 이름(빈 키는 처음 섬) */
  sets: string;
  tryOn: string;
  moveIn: string;
  home: string;
  /** 사는 섬의 한 벌을 다시 입기 */
  wear: string;
  isles: Readonly<Record<string, string>>;
  /** 탭 이름 */
  tabs: Readonly<Record<LookTab, string>>;
  /** 칸의 읽는 이름(그림만 보이는 칸이라 화면 읽기 프로그램에 알린다): 아이템 id·색 → 이름 */
  options: Readonly<Record<string, string>>;
}

/** 옷장 글자가 있는 언어 */
type ClosetLocale = "ko" | "en" | "ja";

const LABELS: Readonly<Record<ClosetLocale, ClosetLabels>> = {
  ko: {
    back: "뒤로",
    body: "몸 바꾸기",
    newClothes: "새 옷",
    undo: "되돌리기",
    shuffle: "무작위로 입기",
    done: "OK",
    none: "없음",
    original: "기본",
    lockedIn: "DROP · {from}",
    rarity: { basic: "", rare: "RARE", epic: "EPIC", legend: "LEGEND" },
    sets: "SET",
    tryOn: "TRY",
    moveIn: "MOVE IN",
    home: "HOME",
    wear: "WEAR",
    isles: {
      "": "라임 섬",
      holiday: "휴가 섬",
      spa: "스파 섬",
      camp: "캠핑 섬",
      candy: "캔디 섬",
      moonlight: "달밤 섬",
      orbit: "우주 섬",
      cloudtop: "구름 섬",
    },
    tabs: {
      suit: "의상",
      top: "윗옷",
      bot: "아래옷",
      shoe: "신발",
      hair: "머리",
      hat: "모자",
      face: "얼굴",
      ear: "귀",
      hand: "손",
      back: "등",
      waist: "허리",
      board: "보드",
      pet: "펫",
    },
    options: {
      ...itemNames("ko"),
      "#ffffff": "흰색",
      "#2b2e2d": "먹색",
      "#ff5a1f": "주황",
      "#ffd400": "노랑",
      "#1e8fff": "파랑",
      "#caf15e": "라임",
      "#ff8fbd": "분홍",
      "#ff3d2e": "빨강",
      "#8a5cff": "보라",
      "#b5651d": "갈색",
    },
  },
  en: {
    back: "back",
    body: "switch body",
    newClothes: "new clothes",
    undo: "undo",
    shuffle: "random outfit",
    done: "OK",
    none: "none",
    original: "original",
    lockedIn: "DROP · {from}",
    rarity: { basic: "", rare: "RARE", epic: "EPIC", legend: "LEGEND" },
    sets: "SET",
    tryOn: "TRY",
    moveIn: "MOVE IN",
    home: "HOME",
    wear: "WEAR",
    isles: {
      "": "lime isle",
      holiday: "holiday isle",
      spa: "spa isle",
      camp: "camp isle",
      candy: "candy isle",
      moonlight: "moonlight isle",
      orbit: "space isle",
      cloudtop: "cloud isle",
    },
    tabs: {
      suit: "outfit",
      top: "top",
      bot: "bottoms",
      shoe: "shoes",
      hair: "hair",
      hat: "hat",
      face: "face",
      ear: "ears",
      hand: "hand",
      back: "back",
      waist: "waist",
      board: "board",
      pet: "pet",
    },
    options: {
      ...itemNames("en"),
      "#ffffff": "white",
      "#2b2e2d": "ink",
      "#ff5a1f": "orange",
      "#ffd400": "yellow",
      "#1e8fff": "blue",
      "#caf15e": "lime",
      "#ff8fbd": "pink",
      "#ff3d2e": "red",
      "#8a5cff": "purple",
      "#b5651d": "brown",
    },
  },
  ja: {
    back: "戻る",
    body: "ボディを変える",
    newClothes: "新しい服",
    undo: "元に戻す",
    shuffle: "ランダムに着替え",
    done: "OK",
    none: "なし",
    original: "もとのまま",
    lockedIn: "DROP · {from}",
    rarity: { basic: "", rare: "RARE", epic: "EPIC", legend: "LEGEND" },
    sets: "SET",
    tryOn: "TRY",
    moveIn: "MOVE IN",
    home: "HOME",
    wear: "WEAR",
    isles: {
      "": "ライムの島",
      holiday: "バカンスの島",
      spa: "スパの島",
      camp: "キャンプの島",
      candy: "キャンディの島",
      moonlight: "月夜の島",
      orbit: "宇宙の島",
      cloudtop: "雲の島",
    },
    tabs: {
      suit: "衣装",
      top: "トップス",
      bot: "ボトムス",
      shoe: "シューズ",
      hair: "ヘア",
      hat: "ぼうし",
      face: "フェイス",
      ear: "耳",
      hand: "手",
      back: "背中",
      waist: "腰",
      board: "ボード",
      pet: "ペット",
    },
    options: {
      ...itemNames("ja"),
      "#ffffff": "ホワイト",
      "#2b2e2d": "ブラック",
      "#ff5a1f": "オレンジ",
      "#ffd400": "イエロー",
      "#1e8fff": "ブルー",
      "#caf15e": "ライム",
      "#ff8fbd": "ピンク",
      "#ff3d2e": "レッド",
      "#8a5cff": "パープル",
      "#b5651d": "ブラウン",
    },
  },
};

/** 그 언어의 옷장 글자. 글자가 없는 언어면 한국어 */
export function closetLabels(locale: string): ClosetLabels {
  return Object.hasOwn(LABELS, locale) ? LABELS[locale as ClosetLocale] : LABELS.ko;
}

/* ─── 내부 ─────────────────────────── */

// 아이템 표의 이름을 그 언어로
function itemNames(locale: ClosetLocale): Record<string, string> {
  return Object.fromEntries(Object.entries(ITEMS).map(([id, item]) => [id, item.name[locale]]));
}
