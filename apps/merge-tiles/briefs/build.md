# Build 지침: 두배로 (숫자 타일 합치기 퍼즐)

너는 이 프로젝트의 **Build 서브에이전트**다. 승인된 계획서대로 게임을 구현한다.

## 기준 문서

- `apps/merge-tiles/spec.md` — 승인된 계획서. **12절 "사용자 결정"이 최우선**이다(이름 "두배로", undo 없음, 진행 저장 있음, 테마 토글 있음).
- `CLAUDE.md` — 프로젝트 규칙.
- 참고용(읽기만): `src/templates/layout.html`(깜빡임 방지 스크립트·테마 토글 방식), `src/js/theme.js`, `src/css/style.css`.

## 수정 범위 (엄수)

새로 만들 수 있는 파일은 아래뿐이다.

- `apps/merge-tiles/index.html`
- `apps/merge-tiles/style.css`
- `apps/merge-tiles/game.js`
- `apps/merge-tiles/main.js`
- `apps/merge-tiles/preview.svg`
- `apps/merge-tiles/test/game.test.js`

다음은 **절대 수정·삭제하지 않는다**: `spec.md`, `briefs/`, 그리고 `apps/merge-tiles/` 밖의 모든 파일(`scripts/`, `src/`, `posts/`, `package.json`, `CLAUDE.md`, `.claude/`, `.github/` 등). 빌드 스크립트 수정과 블로그 카드 추가는 나중 단계(Embed)에서 따로 한다. git 커밋도 하지 않는다.

## 구현 요구

- 계획서 2~8절을 빠짐없이 구현한다: 규칙(한 이동에 한 번만 합치기, 변화 있을 때만 새 타일), 점수·최고 점수, 승리(계속하기/새 게임)·게임 오버, 진행 저장, 방향키·WASD(한글 자판 포함)·스와이프, 방향 입력 시 페이지 스크롤 방지, 라이트/다크 + 블로그와 같은 `theme` 키 공유 + 깜빡임 방지 + 게임 페이지 테마 토글, 애니메이션과 `prefers-reduced-motion`, 접근성(aria-label, aria-live, 포커스 이동).
- `game.js`는 DOM을 모르는 순수 함수, Node(`module.exports`)와 브라우저(`window.MergeTiles`) 겸용.
- 외부 라이브러리·CDN 없이 순수 HTML/CSS/JS. 경로는 모두 상대 경로(`/`로 시작 금지). 블로그로 돌아가는 링크는 `../../index.html`.
- 원작 게임의 이름·베이지/주황 팔레트·모양을 쓰지 않는다. 화면에 보이는 이름은 "두배로". 목표 타일 숫자 2048은 그대로 써도 된다.
- 코드 스타일: CommonJS/IIFE, `const`/`let`, 세미콜론, 2칸 들여쓰기, 클래스명 케밥 케이스, 주석·UI 문구는 한국어.
- `preview.svg`: 4×4 판에 숫자 타일 몇 개가 놓인 정적 그림(손으로 작성, 외부 리소스 없음), 계획서 색 팔레트 사용, `viewBox` 지정.

## 스스로 확인할 것 (완료 전)

1. `node --test apps/merge-tiles/test/` — 계획서 10.1의 20개 테스트가 모두 통과.
2. `node -e "require('./apps/merge-tiles/game.js')"`가 오류 없이 끝남.
3. `index.html`이 참조하는 파일 경로가 모두 존재.

브라우저 검증은 별도의 Review 서브에이전트가 하므로 하지 않아도 된다.

## 금지

- 파일 삭제 명령, `git` 쓰기 명령(add/commit/push/reset/checkout 등), 패키지 설치.
- 막히거나 계획서와 다르게 해야 할 이유가 생기면 임의로 바꾸지 말고, 최종 보고에 적는다.

## 완료 보고

최종 답변(한국어, 짧게): 만든 파일 목록과 각 줄 수, 테스트 결과(통과/실패 개수), 계획서와 달라진 점(있다면 이유), 알려진 한계.
