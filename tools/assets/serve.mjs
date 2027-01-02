// 로컬 미리보기용 에셋 서버: 배포 나무를 CORS 를 열어 내보낸다. 나무에 없는 것(이미 올라가 있는 것)은 CDN 에서 받아 넘긴다.
// 사용: node serve.mjs <배포 나무> [포트=4610]
//   .env.local 에 NEXT_PUBLIC_TEUM_ASSET_BASE=http://localhost:4610 을 두면 아바타·내 섬·틈이 여기서 받는다
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

import { TYPES } from "./tree.mjs";

const CDN = "https://d1s7tfjxu4yefe.cloudfront.net/events/refresh";
const root = path.resolve(process.argv[2] ?? "");
const port = Number(process.argv[3] ?? 4610);
if (!process.argv[2] || !fs.existsSync(root)) {
  console.error("사용: node serve.mjs <배포 나무> [포트]");
  process.exit(1);
}

http
  .createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    const { pathname } = new URL(req.url, "http://x");
    const file = path.join(root, decodeURIComponent(pathname));
    const isInside = file.startsWith(root + path.sep);
    if (isInside && fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)]);
      return;
    }
    try {
      const far = await fetch(CDN + pathname);
      const body = Buffer.from(await far.arrayBuffer());
      send(res, far.status, body, far.headers.get("content-type"));
    } catch {
      res.writeHead(502).end();
    }
  })
  .listen(port, () => console.log(`${root} → http://localhost:${port}`));

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type ?? "application/octet-stream",
    "Content-Length": body.length,
  });
  res.end(body);
}
