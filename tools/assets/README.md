# 아바타·세상 에셋 도구

아바타(모든 화면)와 세상(틈·내 섬)의 모델·그림·소리를 만들어 CDN 에 올린다.

- 공개 주소: `https://d1s7tfjxu4yefe.cloudfront.net/events/refresh/` — 이름에 내용 해시가 붙고 1년 캐시다.
- 원본(비공개): `s3://suaci-main-mediabucket-qtuvosjyqpbf/events/refresh/source/` — 공개본과 같은 폴더 나무, 해시 없음.
- 코드는 키로만 부르고 경로는 목록이 안다: `src/lib/asset-kit/live/`(`avatar.json`, `world.json`, 그 이름은 `names.json`). 주소를 만드는 곳은 `src/lib/avatar/bundle.ts` 하나다.

## 나무

```
avatar/body/a.glb · b.glb
avatar/<종류>/<id>.glb        종류는 아이템 표(src/lib/avatar/items.ts)의 kind 와 같다 · companion 은 틈의 고양이
avatar/print/<이름>.webp      키는 print_<이름>
avatar/thumb/<id>.webp        키는 thumb_<id>
world/<분류>/<키>.glb|jpg     creatures · sculptures · scenery · rides · brand · sky
audio/bgm|sfx/<이름>.mp3      키는 snd_<이름>
before/…                      싣지 않는 재료(뼈대를 입히기 전의 모델 등). 원본 자리에만 둔다
```

분류표는 따로 없다 — 폴더와 이름이 곧 키다(`tree.mjs`). 모델을 줄이는 목표는 `recipe.mjs` 에 폴더마다 있다.

## 에셋을 더하거나 바꿀 때

처음 한 번 `cd tools/assets && npm ci`. 원본을 다 받을 필요 없다 — 바꾸는 파일만 담은 나무로 한다.

1. 빈 폴더에 나무와 같은 경로로 원본을 넣는다. 예: `<작업>/source/avatar/print/<이름>.webp`(png 도 된다 — webp 로 바꿔 싣는다)
2. `node tools/assets/build.mjs <작업>/source <작업>/dist` — 배포 파일과 레포의 목록(`live/` 셋)을 쓴다
3. 올리기 전에 보려면 `node tools/assets/serve.mjs <작업>/dist` 를 켜고 `.env.local` 에 `NEXT_PUBLIC_TEUM_ASSET_BASE=http://localhost:4610`
4. `node tools/assets/upload.mjs <작업>/source <작업>/dist` — 계정을 스스로 확인하고 버킷에 없는 것만 더한다(`--dry-run` 으로 먼저 센다)
5. `live/` 의 바뀐 파일을 커밋한다. 배포는 올리기가 끝난 뒤에 한다

- 내 섬에 세우는 모델(`refresh-world/isles.ts`)을 더하면 `recipe.mjs` 의 `KEEPS_MAPS` 에도 적고 그 모델을 다시 빌드한다 — 빠뜨리면 테스트가 알린다.
- 이미 있는 원본을 다른 내용으로 바꾸면 올리기가 멈춘다(버킷에 버전 관리가 없다). 옛 원본을 `source/before/` 로 베껴 둔 뒤 사람이 바꾼다.
- 에셋을 뺄 때만 원본 나무를 모두 받아 `--all` 로 빌드한다. 올라간 파일은 지우지 않는다.
- 두 가지가 저마다 에셋을 더해 `live/` 가 부딪히면: 두 원본을 한 나무에 모아 main 의 목록 위에서 다시 빌드한다.
