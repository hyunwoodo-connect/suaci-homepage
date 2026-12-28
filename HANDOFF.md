# first-out(차 좀 뺄게요) 3D — 인계 (2026-12-28, 두 번째)

브랜치 `feat/first-out`. 공통 브리프: `../.engineer-probe/refresh-3d-rebuild-brief.md`.

## 지금 화면

- 장난감 동네의 회사 주차장. 위로는 뒷벽·차단기·정류장·찻길·건물, 가운데가 주차장, 아래 앞마당에 아바타가 얼굴을 보이고 서서 기다린다(`stage.ts` — 주차장이 화면 너비를 채우게 다가서고, 앞마당 끝이 화면 아래에 닿게 보는 곳을 민다).
- 아바타는 1.6배(`hero.ts` BODY_SCALE). 차를 쓸면 폴짝 달려가 밀고 0.35초 뒤 앞마당 제자리로 돌아온다 — 큰 몸이 차들을 가리지 않게.
- 차는 힉스필드로 만든 장난감 차 하나를 색만 곱해 쓴다(`cars.ts` buildShell·`props.ts` fit/tint). 눈과 내 차의 줄무늬는 코드로 얹는다. 모델을 못 받으면 도형 차(buildCar)가 대신 선다.
- 짝은 목록의 솜뭉치 양(`mate.ts`, 뒷벽 위 → 헤매면 밀 차 지붕으로). 정류장·꽃도 목록의 모델(`lot.ts` addProps). 나무·가로등·고깔·화단·건물은 도형(`lot.ts` buildTown).
- 목표 그림은 게임 화면에서 오린 내 차(`public/events/first-out/car.webp`), 목록 그림 `thumb.webp` 도 새 화면에서 오렸다.

## 힉스필드에 쓴 것 (한도 25, 쓴 것 16.5)

- 그림 두 장(승용차·버스, nano_banana_3) 1.5 · 승용차 `tripo_h3_1_image_to_3d` 9(쓰는 것) · `hyper3d_rodin_v2_5_fast_image_to_3d` 두 번 6(승용차는 뭉개져서 버림, 버스는 쓴다).
- 받은 원본은 스크래치(`first-out-3d/hf-dl-*`, `hf-tripo-*`)에 있다. 줄이는 도구: 스크래치 `first-out-3d/tools/shrink.mjs`(텍스처 256 webp, meshopt), 오리는 도구 `cut2.mjs`.

## 남은 것

1. 버스는 뭉툭하다(값싼 모델 + 길이로 1.4배 늘림). 바꾸려면 tripo 로 하나 더(9크레딧 — 지금 한도로는 0.5 모자란다).
2. 세운 폰에서 주차장은 화면 높이의 4할 남짓이다. 정사각 판을 너비에 맞추면 더 키울 수 없다 — 위는 동네, 아래는 앞마당으로 채웠다.
3. 가로 화면(844×390)은 주차장이 가운데 작게 놓이고 양옆이 비어 보인다.
4. 굴러오는 차를 붙잡는 바로 그 순간은 스크린샷으로 못 봤다(붙잡고 깨는 것은 손 모형이 돈다). 소리는 귀로 못 들었다. 디렉터 채점 안 받음.

## 함정

- check:readability: 호출 인자 안에 호출·삼항·계산식 금지. 먼저 const 로 뺀다.
- 판(pool)·`rules.ts` 의 PUSH_MS·FLOP_MS 를 바꾸면 `round.test.ts` 의 손 모형이 같이 움직인다.
- 받은 모델의 앞: 승용차는 `CAR_TURN`(+90도), 버스는 `BUS_TURN`. 가까이 찍어서 꽁무니 등이 카메라 쪽인지 본다.
- `.playwright-mcp/` 는 남의 폴더다 — 커밋하지 않는다.

## 재는 법

- 손 모형: `pnpm exec vitest run src/activities/first-out`.
- 브라우저: `/refresh/first-out?probe` 의 `window.__firstOut.read()`. `../.engineer-probe/first-out-3d/mk.sh <tag> '<OPTS 조각>'` 이 `hand.js` 에 OPTS 를 박은 `h-<tag>.js` 를 만든다 → Playwright MCP `browser_run_code_unsafe` 의 `filename` 으로. mode: expert|clumsy|mash|wait|flop. 스크린샷은 `../.engineer-probe/first-out-3d/shots/`.
- 2026-12-28 브라우저 기록(390×844): 잘하는 손 26.3~31.6초 · 서툰 손(넷에 하나 헛밀기, 1.6초씩 생각) 66.6초 · 마구 미는 손 110초에 수요일(못 깸) · 짚어 주기만 기다리는 손 110초에 금요일(못 깸).
