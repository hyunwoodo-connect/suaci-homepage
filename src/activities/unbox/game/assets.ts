import type { BundleAddress, Manifest } from "@/lib/asset-kit/manifest";
import type { SoundSet } from "@/lib/game-kit/sound";

// 이 게임의 에셋. 상자에서 나오는 물건만 받은 모델이고 나머지는 도형으로 짓는다. 모두 합쳐 1.3MB 쯤이라 사이트와 같이 싣는다(public/events/unbox)

/** 에셋 주소: /events/unbox/<파일> */
export const BUNDLE: BundleAddress = { base: "/events", version: "unbox" };

/** 상자에서 나오는 물건의 묶음 열여섯 가지 — 판마다 열 개가 나온다(bytes 는 받는 동안의 진행 막대에 쓴다) */
export const MODELS: Manifest = {
  version: BUNDLE.version,
  assets: {
    teapot: { file: "teapot.glb", category: "goods", bytes: 60384 },
    donut: { file: "donut.glb", category: "goods", bytes: 72088 },
    clock: { file: "clock.glb", category: "goods", bytes: 60252 },
    macaron: { file: "macaron.glb", category: "goods", bytes: 58420 },
    board: { file: "board.glb", category: "goods", bytes: 80548 },
    cupcake: { file: "cupcake.glb", category: "goods", bytes: 60120 },
    bag: { file: "bag.glb", category: "goods", bytes: 77684 },
    top: { file: "top.glb", category: "goods", bytes: 58928 },
    bouquet: { file: "bouquet.glb", category: "goods", bytes: 76576 },
    pup: { file: "pup.glb", category: "goods", bytes: 56192 },
    lime: { file: "lime.glb", category: "goods", bytes: 35984 },
    sofa: { file: "sofa.glb", category: "goods", bytes: 41068 },
    sheep: { file: "sheep.glb", category: "goods", bytes: 39992 },
    gumball: { file: "gumball.glb", category: "goods", bytes: 84160 },
    lollipop: { file: "lollipop.glb", category: "goods", bytes: 31776 },
    bell: { file: "bell.glb", category: "goods", bytes: 50972 },
  },
};

/** 소리: 테이프 긋기 · 삐끗 · 상자가 열림 · 스티커 건너뛰기 · 고양이 · 다 뜯음 */
export const SOUNDS: SoundSet<"rip" | "slip" | "open" | "hop" | "meow" | "win"> = {
  id: "unbox",
  bundle: BUNDLE,
  volumes: { rip: 0.35, slip: 0.5, open: 0.7, hop: 0.5, meow: 0.4, win: 0.7 },
  // 100bpm 의 여덟 마디
  music: { volume: 0.2, from: 0.5, seconds: 19.2 },
};
