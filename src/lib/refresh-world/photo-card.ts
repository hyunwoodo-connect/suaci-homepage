// 내 섬 사진 한 장: 찍은 화면을 세로 4:5 로 자르고 라임 테두리와 워드마크를 두른다

/** 사진의 크기(px)와 테두리·아래 띠 */
const WIDTH = 1080,
  HEIGHT = 1350,
  EDGE = 36,
  FOOT = 130;
// 사이트의 두 색(globals.css `:root` 의 `--ink`·`--paper`)
const INK = "#08341e",
  PAPER = "#caf15e";
/** 아바타가 선 높이(찍은 화면의 위에서부터의 몫) — 자를 때 여기를 가운데 둔다 */
const FOCUS = 0.47;

/** 찍은 화면에서 자를 자리: 틀의 비율에 맞는 가장 큰 칸 */
export function cropOf(width: number, height: number, ratio: number) {
  const widest = height * ratio,
    wide = Math.min(width, widest),
    tall = wide / ratio,
    room = height - tall,
    top = height * FOCUS - tall / 2,
    low = Math.min(room, top),
    y = Math.max(0, low);
  return { x: (width - wide) / 2, y, width: wide, height: tall };
}

/** 사진 파일을 만든다 */
export async function photoCard(shot: HTMLCanvasElement): Promise<File> {
  const card = document.createElement("canvas");
  card.width = WIDTH;
  card.height = HEIGHT;
  const pen = card.getContext("2d");
  if (!pen) throw new Error("그림판을 열지 못했다");
  const wide = WIDTH - EDGE * 2,
    tall = HEIGHT - EDGE - FOOT,
    ratio = wide / tall,
    from = cropOf(shot.width, shot.height, ratio);
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.save();
  pen.beginPath();
  pen.roundRect(EDGE, EDGE, wide, tall, 44);
  pen.clip();
  pen.drawImage(shot, from.x, from.y, from.width, from.height, EDGE, EDGE, wide, tall);
  pen.restore();
  pen.fillStyle = INK;
  pen.textBaseline = "middle";
  const family = getComputedStyle(document.body).fontFamily,
    middle = HEIGHT - FOOT / 2,
    left = EDGE + 8,
    right = WIDTH - left;
  pen.font = `800 60px ${family}`;
  pen.fillText("suaci", left, middle);
  pen.font = `600 34px ${family}`;
  pen.textAlign = "right";
  pen.fillText("takesuaci.com/refresh", right, middle);
  const blob = await new Promise<Blob | null>((done) => card.toBlob(done, "image/png"));
  if (!blob) throw new Error("사진을 만들지 못했다");
  return new File([blob], "suaci-island.png", { type: "image/png" });
}
