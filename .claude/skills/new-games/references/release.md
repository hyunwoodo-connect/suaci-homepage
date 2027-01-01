# 배포하고 운영에 열기

차례가 중요하다. 홈페이지 코드가 먼저 나가고, 그다음 놀거리 기록을 만든다. 거꾸로 하면 손님이 빈 게임을 연다.

## 1. 홈페이지 배포

1. `CLAUDE.md`(워크스페이스)의 확인 목록: 커밋 이메일, 원격 주소, AWS 계정 `609124256714`, `suaci` 프로필.
2. `git fetch` 뒤 main 이 앞서 갔으면 합치고 검사를 다시 돌린다. `git merge --ff-only` 로 main 에 넣고 푸시한다. main 에 푸시하면 Amplify 가 홈페이지를 배포한다(4분쯤).
3. 배포를 기다린다. 앱은 `aws amplify list-apps --profile suaci --region ap-northeast-2` 의 `suaci-homepage`. 그 `list-jobs` 의 맨 위 작업이 내 커밋이고 `SUCCEED` 인지 본다. zsh 에서는 옵션을 변수 하나에 묶으면 한 낱말로 넘어가니 명령에 그대로 적는다.

## 2. 놀거리 기록 만들기

게임마다 파일 하나를 스크래치에 쓴다.

```json
{
  "id": "claw",
  "title": "인형 뽑기",
  "summary": "내가 집게가 되어 인형을 건져요.",
  "live": "끌어서 움직이고 놓아 내려가요.",
  "print": "plush",
  "minSeconds": 22,
  "like": "skip-rope"
}
```

- `minSeconds`: 이보다 빨리 깼다는 보고는 서버가 버린다. 가장 잘하는 자동 손이 낸 가장 빠른 시간보다 몇 초 짧게. 길게 잡으면 잘한 손님의 기록이 사라진다.
- `like`: 포인트·상자 수·상자 속의 비율·옷값을 본뜰, 이미 열린 게임. 보상을 새로 정하지 않고 같은 규칙을 따른다.
- 점수로 겨루면 `"rank": "score", "scoreMax": <나올 수 있는 가장 큰 점수>`.

```bash
node .claude/skills/new-games/scripts/open-game.mjs <파일>          # 미리 보기: 아무것도 안 바꾼다
node .claude/skills/new-games/scripts/open-game.mjs <파일> --live   # 잠긴 옷에 더하고 기록을 공개로 만든다
```

스크립트는 게임 그림이 운영에 나가 있는지, 같은 기록이 이미 있는지부터 보고, 있으면 멈춘다. 관리 툴이 쓰는 서비스 계정을 SSM 에서 읽으며 값은 찍지 않는다.

막히면 다른 길로 돌아가지 않는다. 홈페이지 배포까지 된 것을 알리고, 관리 툴(admin.takesuaci.com → 놀거리 → 새 놀거리)에 넣을 값을 표로 준다.

## 3. 확인하고 보고

- `https://takesuaci.com/refresh/<id>` 가 200 이고, 공개 목록(`list-games.mjs`)에 새 게임이 있다. 사이트에 잠금이 걸려 있으면 운영에서 직접 해 보지는 못하니 그렇게 알린다.
- 잘못 열었으면 지우지 말고 관리 툴에서 `숨김`으로 바꾼다.
- 개발 현황 보고(`../suaci-ops/scripts/dev-status-report.sh`)를 보낸다. 쓰는 법은 워크스페이스 `CLAUDE.md` 에 있다.
- 로컬 브랜치를 지우고, 띄운 개발 서버를 끈다.
