# 개발과 운영

사이트를 고치거나 배포하는 사람을 위한 문서입니다. 행사 진행 방법은 [행사 진행 안내](guide.md)에 있습니다.

## 내 컴퓨터에서 실행하기

Firebase 없이 연습 모드로 해 볼 수 있습니다.

1. `site/admin.html`과 `site/index.html`을 브라우저로 엽니다.
2. 두 페이지 모두 주소 끝에 `?practice`를 붙이고 Enter를 누릅니다.
3. 관리자 비밀번호는 아무거나 넣습니다.

같은 브라우저의 탭끼리만 공유되고, 탭 하나가 한 사람입니다. `index.html?practice` 탭을 더 열면 관전자가 늘어납니다.

연습 모드가 아닐 때는 한 브라우저가 한 사람입니다. 같은 브라우저에서 관리자와 관전 페이지를 함께 열면 한 사람으로 셉니다. 다른 사람처럼 시험하려면 시크릿 창이나 다른 기기를 씁니다.

게임 장면만 볼 때는 `site/test.html`을 엽니다. 로그인과 Firebase가 필요 없습니다.

## Firebase 설정

[Firebase 콘솔](https://console.firebase.google.com)의 `ymagame` 프로젝트에서 처음 한 번 합니다.

1. Authentication > 로그인 방법 > **익명** 사용 설정.
2. Realtime Database > 규칙 탭에 `database.rules.json` 내용을 통째로 붙여 넣고 게시. 이 파일이 바뀌면 다시 게시합니다.
3. Realtime Database > 데이터 탭에서 관리자 비밀번호를 만듭니다. 맨 위 주소에 마우스를 올려 `+`를 누르고 키에 `secret`, 그 아래 다시 `+`를 눌러 키에 `adminPin`, 값에 비밀번호를 넣습니다. 추측하기 어렵게 8자 이상으로 정합니다.

비밀번호는 웹페이지에서 읽을 수 없습니다. 콘솔에서 값을 바꾸면 로그인해 둔 관리자가 모두 로그아웃됩니다. **비밀번호나 서비스 계정 키를 이 저장소에 넣지 마세요.**

다른 Firebase 프로젝트를 쓰려면 `site/firebase-config.js`의 값을 바꿉니다. 이 값은 웹페이지에 공개되는 설정이라 비밀이 아닙니다.

## 배포

`main`에 푸시하면 GitHub Actions가 `site` 폴더를 GitHub Pages에 자동으로 올립니다. 보통 1~2분 걸리고, 진행 상황은 레포의 Actions 탭에서 봅니다. 바뀐 내용이 안 보이면 Ctrl+F5로 새로고침합니다.

처음 한 번은 레포의 Settings > Pages > Source를 **GitHub Actions**로 바꿔야 합니다. `database.rules.json`은 자동으로 올라가지 않으므로 Firebase 콘솔에서 직접 게시합니다.

## 추첨 게임 추가하기

1. `site/games/`에 파일을 만듭니다. 만드는 방법은 `lottery.js` 맨 위에 있습니다. 크리스마스 게임은 `xmas.js`의 `Xmas.game`으로 만들면 짧습니다.
2. `index.html`, `admin.html`, `test.html`의 `games/mixes.js` 줄 아래에 같은 방식으로 추가합니다.

게임 선정 목록과 룰렛에는 저절로 들어갑니다.

당첨자를 여러 명 뽑는 라운드에도 쓰려면 게임에 `isMulti: true`를 넣고, `GameTools.winnersOf(game)`(당첨자들)와 `GameTools.goalOf(game)`(뽑는 사람 수)에 맞춰 그립니다. `fishing.js`가 가장 읽기 쉬운 예입니다.

등수를 보여 줄 때는 `GameKit.ranking`을 씁니다. 모든 게임에서 같은 모양으로 오른쪽 위에 나옵니다. 남은 사람 수 같은 짧은 안내는 왼쪽 위에 `GameKit.badge`로 씁니다.

산타의 선택과 크리스마스 레이스는 여러 장면을 묶은 게임입니다. 묶음은 `mixes.js`에서 고칩니다. 게임을 추가하면 [행사 진행 안내](guide.md)의 게임 목록도 고칩니다.

## 파일

| 파일 | 내용 |
|---|---|
| `site/games/` | 추첨 게임들, 게임 선정 룰렛(`picker.js`), 참가자 대기실(`lobby.js`), 선물 공개(`gift.js`), 공용 도구(`tools.js`, 여럿이 겨루는 게임은 `kit.js`, 크리스마스 게임은 `xmas.js`도) |
| `site/rounds.js` | 라운드와 추첨 진행 규칙 |
| `site/store.js` | Firebase 연결과 연습 모드 |
| `site/common.js` | 진행 화면, 참가 팝업, 당첨 내역 등 공통 기능 |
| `site/chat.js` | 채팅, 당첨자의 한마디 |
| `site/reactions.js` | 이모지 반응. 이모지 목록은 여기 있다 |
| `site/sound.js` | 효과음과 음량 조절. 소리 파일 없이 브라우저에서 만든다. 게임에서는 그릴 때마다 `Sfx.events`(일어난 때)나 `Sfx.step`(횟수)을 부른다 |
| `site/viewer.js`, `site/admin.js`, `site/test.js` | 페이지별 기능 |
| `database.rules.json` | 데이터베이스 접근 규칙 |

## 알아 둘 점

- 라운드, 추첨 진행, 당첨 기록은 관리자만 바꿀 수 있도록 데이터베이스 규칙에서 막습니다.
- 당첨자는 게임 시작을 누를 때 정해집니다. 관전 화면에는 발표 전까지 나오지 않지만, 개발 지식이 있는 접속자는 미리 볼 수 있습니다. 바꿀 수는 없습니다.
- 닉네임만으로 입장하므로 한 사람이 여러 기기로 참가하는 것은 막지 못합니다.
- 사람별 당첨 내역은 닉네임으로 묶습니다. 닉네임을 바꾸면 다른 사람으로 나옵니다.
- 행사 기록의 최종본은 데이터베이스의 `history`에 따로 보관됩니다.
