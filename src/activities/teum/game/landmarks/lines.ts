import { say } from "@/lib/game-words";

// 랜드마크의 주민이 말풍선으로 하는 말. 코드는 어느 말을 할지만 고르고, 글은 여기에만 있다

/** 지역(지역 이름) → 처음 왔을 때의 인사 */
export const LANDMARK_HELLO: Readonly<Record<string, string>> = {
  "과자 언덕": say({
    ko: "밟으면 튀어 올라!",
    en: "Step on it and bounce!",
    ja: "踏むとはねるよ！",
  }),
  "티파티 정원": say({ ko: "차 한 잔 하고 가!", en: "Stay for some tea!", ja: "お茶していって！" }),
  "장난감 궁전": say({ ko: "놀다 가!", en: "Come and play!", ja: "遊んでいって！" }),
  꽃밭: say({ ko: "꽃을 건드려 봐!", en: "Touch the flowers!", ja: "花にさわってみて！" }),
  "구름 마을": say({ ko: "위로 올라가 봐!", en: "Go on up!", ja: "上にのぼってみて！" }),
  물가: say({
    ko: "물 위를 스치면 빨라져!",
    en: "Skim the water to speed up!",
    ja: "水面をかすめると速くなるよ！",
  }),
};

/** 다시 왔을 때 · 인사가 없는 지역에 처음 왔을 때 */
export const LANDMARK_LINES = {
  again: say({ ko: "또 왔네!", en: "You're back!", ja: "また来たね！" }),
  hello: say({ ko: "어서 와!", en: "Welcome!", ja: "ようこそ！" }),
};
