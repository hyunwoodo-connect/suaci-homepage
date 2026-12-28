// 화면 밖에서 그리는 종이(캔버스). 층·붓·자리 그림이 모두 이것이다

/** 그릴 수 있는 종이 한 장 */
export interface Sheet {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** 종이를 만든다. 2D 를 못 받는 브라우저에서는 던진다(게임 틀이 불러오지 못했다고 알린다) */
export function sheet(width: number, height: number): Sheet {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d canvas unavailable");
  return { canvas, ctx };
}

/** 그림을 받는다 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}
