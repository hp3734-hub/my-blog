# Build 지침: 도트 공방 (16×16 픽셀 아트 에디터)

너는 이 프로젝트의 **Build 서브에이전트**다. 승인된 계획서대로 에디터를 구현한다.

## 기준 문서

- `apps/pixel-art/spec.md`: 승인된 계획서. **12.1절 "사용자 결정"이 최우선**이다.
  - 이름은 "도트 공방"이다.
  - 도구는 모두 넣는다: 펜, 지우개, 채우기, 스포이트, 실행 취소/다시 실행(100단계), 전체 지우기(확인 후, 되돌리기 가능).
  - 팔레트는 16색에 사용자 색 고르기를 더하고, 최근 사용자 색 6개를 기억한다.
  - PNG 배율은 1×·8×·16×·32× 중 고르게 하고 기본은 16×다.
  - `localStorage`에 자동 저장한다.
- `CLAUDE.md`: 프로젝트 규칙.
- 참고용(읽기만):
  - `apps/merge-tiles/` 전체: 이미 검증된 앱이다. 테마 토글, 깜빡임 방지 스크립트, "← 블로그로" 링크, UMD식 모듈, 테스트 구조를 같은 결로 맞춘다.
  - `src/css/style.css`

## 수정 범위 (엄수)

새로 만들 수 있는 파일은 아래뿐이다.

- `apps/pixel-art/index.html`
- `apps/pixel-art/style.css`
- `apps/pixel-art/editor.js`
- `apps/pixel-art/main.js`
- `apps/pixel-art/preview.svg`
- `apps/pixel-art/test/editor.test.js`

다음은 **절대 수정하거나 삭제하지 않는다**.

- `spec.md`, `briefs/`
- `apps/pixel-art/` 밖의 모든 파일: `apps/merge-tiles/`, `scripts/`, `src/`, `posts/`, `package.json`, `CLAUDE.md`, `.claude/`, `.github/` 등

`app.json` 작성과 `build.js`의 `cta` 수정은 나중 단계(Embed)에서 따로 한다. git 커밋도 하지 않는다.

## 구현 요구

- 계획서 2~9절을 빠짐없이 구현한다. 특히 아래 항목을 지킨다.
  - **드래그 연속성:** 브레젠험 선 보간과 `getCoalescedEvents`를 쓴다.
  - **입력:** Pointer Events와 포인터 캡처를 쓰고, `touch-action: none`으로 스크롤과 확대를 막는다.
  - **실행 취소 단위:** 한 획 전체를 한 번의 실행 취소로 되돌린다.
  - **PNG 저장:**
    - 보간 없이 또렷하게 저장하고 투명 배경을 유지한다.
    - 파일 이름은 계획서 규칙을 따른다.
    - 다운로드가 안 되는 브라우저에서는 이미지를 보여 주며 길게 눌러 저장하라고 안내한다.
  - **키보드:** 커서 칸 이동과 칠하기, 그리고 단축키를 지원한다.
  - **테마와 접근성:**
    - 라이트/다크를 지원하고, 블로그와 `theme` 키를 공유하며, 깜빡임 방지 스크립트를 넣는다.
    - 접근성: `aria-pressed`, `aria-live`, 각 컨트롤의 이름을 넣는다.
- `editor.js`는 DOM을 모르는 순수 함수로 만든다. Node(`module.exports`)와 브라우저(`window.PixelArt`)에서 함께 쓴다.
- 외부 라이브러리와 CDN 없이 순수 HTML/CSS/JS로 만든다.
- 경로는 모두 상대 경로로 쓴다(`/`로 시작 금지). 블로그로 돌아가는 링크는 `../../index.html`이다.
- 팔레트 16색은 계획서에 정한 고유 구성을 쓴다(유명 팔레트 복제 금지).
- UI 색은 CSS 변수로만 지정한다. 그림 자체의 색은 테마와 무관하다.
- 코드 스타일:
  - CommonJS/IIFE, `const`/`let`, 세미콜론, 2칸 들여쓰기
  - 클래스명은 케밥 케이스
  - 주석과 UI 문구는 한국어
- `preview.svg`:
  - 계획서의 정적 미리보기 그림(작은 화분 픽셀 그림)을 손으로 작성한다.
  - 외부 리소스 없이, `viewBox`를 정사각형으로 지정한다.
  - `shape-rendering="crispEdges"`를 쓴다.

## 스스로 확인할 것 (완료 전)

1. `node --test apps/pixel-art/test/`: 계획서 11.1절의 테스트가 모두 통과한다.
2. `node -e "require('./apps/pixel-art/editor.js')"`가 오류 없이 끝난다.
3. `index.html`이 참조하는 파일 경로가 모두 존재한다.

브라우저 검증은 별도의 Review 서브에이전트가 하므로 하지 않아도 된다.

## 금지

- 파일 삭제 명령, `git` 쓰기 명령(add/commit/push/reset/checkout 등), 패키지 설치
- 막히거나 계획서와 다르게 해야 할 이유가 생기면 임의로 바꾸지 말고 최종 보고에 적는다.

## 완료 보고

최종 답변은 한국어로 짧게 쓴다. 담을 내용은 다음과 같다.

- 만든 파일 목록과 각 파일의 줄 수
- 테스트 결과(통과/실패 개수)
- 계획서와 달라진 점(있다면 이유)
- 알려진 한계
