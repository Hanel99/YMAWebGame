# YMAWebGame

연모아 상품 추첨 사이트

관리자가 라운드별 경품을 걸고 참가자를 모집하면, 게임으로 당첨자를 뽑습니다. 접속한 모두가 같은 추첨 장면을 실시간으로 봅니다.

## 사이트

| 사이트 | 용도 |
|---|---|
| [관전](https://hanel99.github.io/YMAWebGame/) | 참가자용. 닉네임을 넣고 들어와 추첨에 참가하고, 게임을 보며 채팅한다 |
| [관리자](https://hanel99.github.io/YMAWebGame/admin.html) | 진행자용. 경품을 등록하고 추첨을 진행한다. 비밀번호가 필요하다 |
| [게임 테스트](https://hanel99.github.io/YMAWebGame/test.html) | 게임 장면을 미리 본다. 결과는 저장되지 않는다 |

## 주요 기능

- 추첨 게임 26가지(기본 14가지, 크리스마스 12가지)와 게임을 고르는 룰렛
- 기본 게임을 크리스마스 모습으로 바꾸는 `크리스마스 분위기`
- 채팅, 당첨자의 한마디, 라운드별·사람별 당첨 내역
- 행사별 최종 결과 보관

## 문서

- [행사 진행 안내](docs/guide.md): 사이트별 사용법, 진행 순서, 참가자에게 보낼 안내문
- [개발과 운영](docs/development.md): 실행, Firebase 설정, 배포, 게임 추가, 파일 구성

서버 없이 HTML과 JavaScript로 만든 웹페이지가 Firebase Realtime Database에 바로 연결됩니다.
