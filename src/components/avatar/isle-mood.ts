import type { IsleMood } from "@/lib/avatar/room";

/** 섬에 화면을 맞춘다: 무대 아래로 이어지는 하늘색과, 밤이면 위 줄의 글자를 밝게(globals.css 의 data-night) */
export function wearIsleMood(node: HTMLElement | null, mood: IsleMood | null) {
  const shell = node?.closest<HTMLElement>(".store-shell");
  if (!shell) return;
  if (!mood) {
    shell.style.removeProperty("--sky-low");
    delete shell.dataset.night;
    return;
  }
  const hex = mood.low.toString(16).padStart(6, "0");
  shell.style.setProperty("--sky-low", `#${hex}`);
  if (mood.isNight) shell.dataset.night = "";
  else delete shell.dataset.night;
}
