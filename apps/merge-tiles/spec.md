# 두배로 — 숫자 타일 합치기 퍼즐 (계획서)

> 상태: **승인됨 (2026-12-03)**. 결정 사항은 맨 아래 12절 참고.
> 폴더: `apps/merge-tiles/` · 한국어 표시명: **두배로** (같은 숫자 둘이 만나 두 배가 된다는 뜻)
> 사용자 요청: "방향키로 숫자 타일을 밀어서 합치는 퍼즐 게임. 점수판도 넣어줘."

이 문서는 구현 담당이 추가 질문 없이 만들 수 있도록 규칙·구조·화면·검증 기준을 정한다. 프로젝트 공통 규칙은 `CLAUDE.md`를 따른다(외부 라이브러리·CDN 금지, 상대 경로만, 한국어 UI·주석, 세미콜론·2칸 들여쓰기, 케밥 케이스 클래스명).

---

## 1. 결론 요약

- 순수 HTML/CSS/바닐라 JS로 충분하다. 필요한 것은 격자 계산, 키·포인터 이벤트, CSS transform 애니메이션, `localStorage`뿐이며 모두 브라우저 기본 기능이다.
- 규칙 로직(`game.js`)은 DOM을 전혀 모르는 순수 함수 모음이고, 화면·입력(`main.js`)이 이를 호출한다.
- 규칙 테스트는 Node 내장 `node:test` + `node:assert`로 작성한다(의존성 0, Node 18+).
- 원작과 구별되는 **차가운 바다색 → 남색 → 보라 → 라즈베리** 그러데이션 팔레트와 고유 이름 "두배로"를 쓴다. 베이지·주황 계열은 쓰지 않는다.

---

## 2. 게임 규칙

### 2.1 기본

| 항목 | 값 |
|---|---|
| 격자 | 4×4 |
| 시작 | 빈칸 중 무작위 2곳에 타일 생성 |
| 새 타일 값 | 2 (90%), 4 (10%) |
| 목표 | 2048 타일 만들기 (그 뒤에도 계속 가능) |

### 2.2 이동과 합치기

한 번의 입력(위/아래/왼쪽/오른쪽)에서 다음을 줄(행 또는 열) 단위로 처리한다.

1. 이동 방향 쪽 끝을 "앞"으로 보고, 줄의 타일을 앞에서부터 읽는다(빈칸 제거).
2. 앞에서부터 순서대로, 현재 타일과 다음 타일이 같은 값이면 합쳐 값 2배 타일 하나를 만들고 두 타일을 모두 소비한다. 다르면 현재 타일만 그대로 내려놓는다.
3. **한 이동에서 한 타일은 한 번만 합쳐진다.** 합쳐져 생긴 타일은 같은 이동 안에서 다시 합쳐지지 않는다.
4. 결과를 앞쪽부터 채우고 나머지는 빈칸.

예 (왼쪽으로 밀 때, `.`은 빈칸):

| 이동 전 | 이동 후 | 얻은 점수 |
|---|---|---|
| `2 2 2 2` | `4 4 . .` | 8 |
| `2 2 4 .` | `4 4 . .` | 4 |
| `4 2 2 .` | `4 4 . .` | 4 |
| `2 . 2 .` | `4 . . .` | 4 |
| `2 2 2 .` | `4 2 . .` | 4 |
| `4 4 8 8` | `8 16 . .` | 24 |
| `2 4 8 16` | `2 4 8 16` (변화 없음) | 0 |

오른쪽으로 밀 때는 앞이 오른쪽 끝이므로 `2 2 2 .` → `. . 2 4`가 된다(앞쪽 두 개가 먼저 합쳐짐).

### 2.3 새 타일

- 이동 결과 **어느 타일이라도 위치가 바뀌었거나 합치기가 일어났을 때만** 빈칸 하나에 새 타일을 놓는다.
- 아무 변화가 없는 입력은 무시한다(점수·상태 불변, 새 타일 없음).

### 2.4 점수

- 이동 한 번의 획득 점수 = 그 이동에서 합쳐져 생긴 타일 값의 합.
- 현재 점수 = 누적 획득 점수. 새 게임에서 0으로 초기화.
- 최고 점수: 현재 점수가 최고 점수를 넘으면 즉시 갱신하고 `localStorage`에 저장.
  - 키: `merge-tiles:best` (블로그의 `theme` 키와 충돌하지 않게 접두사 사용)
  - 값이 없거나 숫자가 아니면 0으로 본다. `localStorage` 접근 실패(사파리 사생활 모드 등)는 `try/catch`로 무시하고 메모리 값만 쓴다.

### 2.5 승리

- 이동 결과 2048 타일이 처음 생기면 `won = true`, 승리 알림을 띄운다.
- 알림 버튼: **"계속하기"**(알림만 닫고 같은 판 진행, `keepPlaying = true`) / **"새 게임"**.
- `keepPlaying`이 켜진 뒤에는 4096 등이 생겨도 다시 알리지 않는다.

### 2.6 게임 오버

- 빈칸이 없고, 가로·세로로 인접한 같은 값 쌍도 없으면 `over = true`.
- 알림: "더 이상 움직일 수 없어요" + 최종 점수 + **"다시 하기"** 버튼(= 새 게임).
- 같은 이동에서 승리와 게임 오버가 동시에 성립하면 승리 알림을 먼저 보여 주고, "계속하기"를 누르면 곧바로 게임 오버 알림으로 넘어간다.

### 2.7 진행 상태 보존

- 새로고침 시 진행 중인 판을 되살린다. 키: `merge-tiles:state` (JSON: `grid`, `score`, `won`, `keepPlaying`, `over`).
- 파싱 실패·형식 불일치면 무시하고 새 게임을 시작한다. 게임 오버 상태로 저장된 판은 복원하지 않고 새 게임.
- (확인 질문 Q4에서 원치 않으면 이 절은 빼고 최고 점수만 저장한다.)

---

## 3. 규칙 모듈 설계 (`game.js`)

### 3.1 원칙

- DOM, `window`, `localStorage`, `Math.random`을 직접 쓰지 않는다. 난수는 인자로 받은 `rng`(0 이상 1 미만을 돌려주는 함수)를 쓴다 → 테스트에서 결정적으로 고정 가능.
- 입력 상태를 변경하지 않고 항상 새 객체를 돌려준다(불변).
- 모듈 형식: 프로젝트가 CommonJS를 쓰므로 Node에서는 `module.exports`, 브라우저에서는 일반 `<script>`로 읽혀 `window.MergeTiles`에 붙는 형태로 한 파일에서 둘 다 지원한다(ES 모듈은 `file://`로 열면 막히므로 쓰지 않는다).

```js
'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MergeTiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // ... 아래 함수들 ...
  return { SIZE, WIN_VALUE, createGame, move, slideLine, addRandomTile, canMove, emptyCells };
});
```

### 3.2 데이터 형태

```js
// 타일: 애니메이션 추적을 위해 고유 id를 가진다
// { id: number, value: number, row: number, col: number,
//   mergedFrom: [idA, idB] | null,   // 이번 이동에서 합쳐져 생겼으면 원본 두 타일 id
//   isNew: boolean }                 // 이번 턴에 새로 생겼는지
//
// 상태(state):
// { size: 4,
//   grid: (Tile|null)[][],          // grid[row][col]
//   score: number,
//   won: boolean, keepPlaying: boolean, over: boolean,
//   nextId: number }
```

### 3.3 공개 함수

| 함수 | 설명 |
|---|---|
| `slideLine(values)` | 길이 4의 숫자 배열(0=빈칸)을 **앞(인덱스 0) 방향**으로 민 결과. `{ line, gained, merges }`를 돌려준다. `merges`는 결과 인덱스별로 합쳐진 원본 인덱스 쌍. 규칙의 핵심이라 가장 많이 테스트한다. |
| `createGame(rng, size = 4)` | 빈 격자에 타일 2개를 놓은 새 상태. |
| `addRandomTile(state, rng)` | 빈칸 하나에 2(90%)/4(10%) 타일 추가. 빈칸 선택에 `rng` 한 번, 값 결정에 한 번(`rng() < 0.9 ? 2 : 4`). 빈칸이 없으면 상태 그대로. |
| `move(state, direction, rng)` | `direction`은 `'up' | 'down' | 'left' | 'right'`. 반환 `{ state, moved, gained, events }`. `moved`가 false면 `state`는 입력과 같은 값(새 타일 없음). true면 새 타일 추가, 점수 가산, `won`/`over` 판정까지 끝낸 상태. `events`는 화면용 정보: 각 타일의 이전→새 위치, 합치기, 새 타일. |
| `canMove(state)` | 빈칸이 있거나 인접 같은 값이 있으면 true. |
| `emptyCells(state)` | 빈칸 `{row, col}` 목록. |
| `serialize(state)` / `deserialize(json)` | 저장·복원용. `deserialize`는 형식이 틀리면 `null`. |

구현 팁: 네 방향을 따로 짜지 말고, 방향별로 "줄을 앞에서부터 읽는 좌표 목록"을 만들어 `slideLine`에 넣고 결과를 같은 좌표에 되돌려 쓴다.

---

## 4. 파일 구조

```
apps/merge-tiles/
├── index.html          # 게임 페이지 (자체 완결, 블로그 템플릿을 거치지 않음)
├── style.css           # 게임 전용 스타일 (색은 모두 CSS 변수)
├── game.js             # 규칙: 순수 함수 (Node·브라우저 겸용)
├── main.js             # 화면 렌더링, 입력(키보드·스와이프), 저장, 알림
├── preview.svg         # 블로그 카드용 정적 미리보기 이미지 (손으로 작성한 SVG, 4×4 판 그림)
├── test/
│   └── game.test.js    # node:test 기반 규칙 테스트 (배포하지 않음)
├── briefs/             # 서브에이전트 지침 (배포하지 않음)
└── spec.md             # 이 문서 (배포하지 않음)
```

- 모든 경로는 상대 경로: `<link rel="stylesheet" href="style.css">`, `<script src="game.js" defer>`, `<script src="main.js" defer>`(이 순서).
- 블로그로 돌아가는 링크: `href="../../index.html"` (배포 후 위치가 `dist/apps/merge-tiles/index.html`이므로). `/`로 시작하는 절대 경로 금지.
- 테스트 실행: `node --test apps/merge-tiles/test/`

---

## 5. 화면 구성 (`index.html`)

```
┌──────────────────────────────────────┐
│ ← 블로그로          [테마 토글 ☾]      │  header (선택: Q5)
├──────────────────────────────────────┤
│ 두배로                                │  h1
│ 같은 숫자를 밀어 붙여 2048을 만드세요.   │  짧은 설명
│ ┌────────┐ ┌────────┐ ┌──────────┐    │
│ │ 점수    │ │ 최고    │ │ 새 게임   │    │  점수판 (section.scoreboard)
│ │ 1,204  │ │ 3,880  │ └──────────┘    │
│ └─+16────┘ └────────┘                 │  +16 은 잠깐 떠올랐다 사라짐
│ ┌──────────────────────────────┐      │
│ │  4×4 게임판 (정사각형)          │      │  div.board
│ │  (승리/게임오버 알림은 판 위에)  │      │
│ └──────────────────────────────┘      │
│ 조작: 방향키·WASD / 화면을 밀기        │  도움말 (muted)
└──────────────────────────────────────┘
```

### 5.1 마크업 뼈대

- `<html lang="ko">`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, `<meta name="color-scheme" content="light dark">`
- `<title>두배로 — 숫자 타일 합치기 퍼즐</title>`, `<meta name="description" content="방향키나 스와이프로 같은 숫자 타일을 합쳐 2048을 만드는 퍼즐">`
- **깜빡임 방지 인라인 스크립트**를 `<head>`의 CSS 링크보다 앞에 둔다. 블로그 `layout.html`과 같은 로직(키 `theme` → 없으면 `prefers-color-scheme`)을 써서 블로그에서 고른 테마가 게임에도 이어지게 한다.
- 시맨틱: `<header>`, `<main>`, `<footer>`(선택). 점수판은 `<section class="scoreboard" aria-label="점수판">`.
- 점수 값: `<output class="score-value" id="score">`, `<output class="score-value" id="best">`.
- 새 게임 버튼: `<button type="button" class="new-game" aria-label="새 게임 시작">새 게임</button>`.
- 게임판: `<div class="board" role="group" aria-label="게임판, 4×4" aria-describedby="help">` 안에
  - 배경 칸 16개(`.cell`, `aria-hidden="true"`)
  - 타일 레이어(`.tile-layer`): 타일은 `<div class="tile" data-value="8">8</div>`. 타일 위치는 CSS 변수 `--row`, `--col`로 지정.
  - 알림 오버레이(`.board-message`, 기본 `hidden`)
- 스크린리더 알림 영역 두 개(시각적으로 숨김 `.visually-hidden`):
  - `<p class="visually-hidden" aria-live="polite" id="status-live"></p>` — 점수 변화
  - `<p class="visually-hidden" aria-live="assertive" id="alert-live"></p>` — 승리/게임 오버

### 5.2 알림 오버레이

- 게임판 위 반투명 덮개 + 제목·문구·버튼.
- 승리: 제목 "2048 달성!", 문구 "점수 N점", 버튼 [계속하기](주 버튼) [새 게임].
- 게임 오버: 제목 "더 이상 움직일 수 없어요", 문구 "최종 점수 N점", 버튼 [다시 하기].
- 띄울 때 주 버튼으로 포커스를 옮기고, 닫으면 포커스를 게임판(`tabindex="-1"`)으로 돌린다.
- 오버레이가 떠 있는 동안 방향 입력은 무시한다. `Esc`는 승리 알림에서 "계속하기"와 같다.

---

## 6. 디자인

### 6.1 원칙

- 원작의 이름·베이지/주황 팔레트·둥근 갈색 판 모양을 쓰지 않는다. 대신 블로그와 같은 GitHub풍 중성 배경 위에 **차가운 색 그러데이션 타일**을 둔다.
- 타일 모양: 모서리 반경 `10px`, 판 테두리 `1px solid var(--border)`, 판 배경은 중성 회청색. 타일에는 아주 얕은 그림자 대신 `inset` 하단 선(`box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.12)`)으로 "누를 수 있는 블록" 느낌을 준다 — 원작과 다른 질감.
- 숫자 글꼴: 시스템 산세리프, `font-weight: 700`, `font-variant-numeric: tabular-nums`.
- 글꼴 스택은 블로그와 동일: `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", "Noto Sans KR", "Segoe UI", sans-serif`.
- 간격은 `--space-1`~`--space-6`(0.25/0.5/1/1.5/2/3rem) 스케일 재사용.

### 6.2 색 변수

공통(블로그와 같은 값):

| 변수 | 라이트 | 다크 |
|---|---|---|
| `--bg` | `#ffffff` | `#0d1117` |
| `--text` | `#1f2328` | `#e6edf3` |
| `--muted` | `#656d76` | `#8d96a0` |
| `--accent` | `#0969da` | `#4493f8` |
| `--border` | `#d0d7de` | `#30363d` |
| `--board-bg` | `#d9e2ec` | `#0b0f14` |
| `--cell-bg` | `#eef2f7` | `#161b22` |
| `--overlay-bg` | `rgb(255 255 255 / 0.85)` | `rgb(13 17 23 / 0.85)` |
| `--button-bg` / `--button-text` | `#0969da` / `#ffffff` (5.19:1) | `#4493f8` / `#0d1117` (6.11:1) |

타일(`--tile-<값>-bg` / `--tile-<값>-text`). 괄호 안은 계산한 글자 대비(모두 4.5:1 이상):

| 값 | 라이트 배경 / 글자 | 다크 배경 / 글자 |
|---|---|---|
| 2 | `#e8f1fc` / `#1f2328` (13.9) | `#1e2a38` / `#e6edf3` (12.3) |
| 4 | `#cde3f7` / `#1f2328` (12.0) | `#233b55` / `#e6edf3` (9.7) |
| 8 | `#a6dbe8` / `#0f2a33` (10.0) | `#1d4e66` / `#e6edf3` (7.6) |
| 16 | `#6cc6cf` / `#0f2a33` (7.6) | `#16606b` / `#ffffff` (7.2) |
| 32 | `#167a72` / `#ffffff` (5.2) | `#18796f` / `#ffffff` (5.3) |
| 64 | `#1c6391` / `#ffffff` (6.5) | `#7fd4c8` / `#0d1117` (11.0) |
| 128 | `#3b5bdb` / `#ffffff` (5.7) | `#9db4ff` / `#0d1117` (9.4) |
| 256 | `#5f3dc4` / `#ffffff` (7.1) | `#b9a3ff` / `#0d1117` (8.8) |
| 512 | `#7b2cbf` / `#ffffff` (7.1) | `#d49cf2` / `#0d1117` (8.9) |
| 1024 | `#9c1f8a` / `#ffffff` (7.1) | `#f09ad8` / `#0d1117` (9.3) |
| 2048 | `#b0174f` / `#ffffff` (6.8) | `#ff8fb1` / `#0d1117` (8.9) |
| 4096 이상 | `#1f2328` / `#ffffff` (15.8) | `#e6edf3` / `#0d1117` (16.0) |

- 라이트는 "옅은 하늘 → 청록 → 남색 → 보라 → 라즈베리"로 짙어지고, 다크는 낮은 값이 어둡고 높은 값일수록 밝게 빛나도록 반전했다.
- 컴포넌트는 `.tile[data-value="8"] { background: var(--tile-8-bg); color: var(--tile-8-text); }`처럼 변수만 참조한다. 4096 이상은 `.tile.tile-super`(JS가 값 > 2048일 때 붙임).
- 테마 적용 방식은 블로그와 동일: `:root`(라이트) / `[data-theme="dark"]` / `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { ... } }`.

### 6.3 크기·반응형 (모바일 우선)

- 페이지 좌우 여백 `max(1rem, env(safe-area-inset-left))` 이상, 본문 최대 폭 `28rem`, 가운데 정렬.
- 게임판: `width: min(100%, 28rem); aspect-ratio: 1;` 칸 간격 `--gap: clamp(6px, 2.5vw, 12px)`. 타일 크기는 `calc((100% - 5 * var(--gap)) / 4)`.
- 타일 위치: `transform: translate(calc(var(--col) * (100% + var(--gap))), calc(var(--row) * (100% + var(--gap))))` — 타일 자신 크기 기준이라 판 크기가 변해도 맞는다.
- 숫자 크기: 판 폭 기준 컨테이너 쿼리(`container-type: inline-size` on `.board`). 1–2자리 `11cqi`, 3자리 `9cqi`, 4자리 `7cqi`, 5자리 이상 `5.5cqi`. (JS가 자릿수 클래스 `digits-3` 등을 붙임.) 컨테이너 쿼리 미지원 브라우저용 대체값 `font-size: 1.5rem`을 먼저 선언.
- 360px 폭: 판 폭 = 360 − 2×16 = 328px → 타일 약 72px. 가로 스크롤 없음. 점수판은 `display: flex; flex-wrap: wrap; gap`으로 줄바꿈 허용.
- 버튼·링크 최소 `min-height: 44px; min-width: 44px`.
- `:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }` — 게임판 포커스에도 적용.

### 6.4 애니메이션

- 이동: 타일 `transition: transform 110ms ease-out`.
- 합치기: 새 타일에 `@keyframes tile-pop`(scale 1 → 1.12 → 1, 140ms), 이동이 끝난 뒤 시작(`animation-delay: 90ms`).
- 생성: `@keyframes tile-appear`(opacity 0, scale 0.6 → 1, 120ms, delay 90ms).
- 점수 증가량 `+16`: 점수 상자 아래에서 위로 0.5rem 떠오르며 사라짐(500ms). 선택 기능이지만 이번에 포함한다.
- `@media (prefers-reduced-motion: reduce)`: 위 transition·animation을 모두 `none`, 점수 증가량 표시는 애니메이션 없이 600ms 동안 그대로 보였다 숨김.
- 렌더 방식: 이동 시 기존 타일 DOM(같은 id)을 재사용해 `--row/--col`만 바꿔 미끄러지게 하고, 합쳐진 두 원본은 목적지로 이동시킨 뒤 `transitionend`(또는 150ms 타이머, 둘 중 먼저) 후 제거, 합친 결과 타일을 그 자리에 추가한다. 애니메이션 도중 새 입력이 오면 진행 중인 것을 즉시 최종 상태로 확정하고 다음 이동을 처리한다(입력이 씹히지 않게).

---

## 7. 조작 (`main.js`)

### 7.1 키보드

- `keydown`을 `document`에서 듣는다.
- 매핑: `ArrowUp`/`w`/`W` → up, `ArrowDown`/`s`/`S` → down, `ArrowLeft`/`a`/`A` → left, `ArrowRight`/`d`/`D` → right. `event.key` 기준(한글 자판 상태에서 WASD가 `ㅈㅁㄴㅇ`로 들어오는 경우를 위해 `event.code`의 `KeyW/KeyA/KeyS/KeyD`도 허용).
- 무시 조건: `ctrlKey`/`metaKey`/`altKey` 눌림, 오버레이 표시 중, `event.isComposing`.
- 처리한 방향 입력은 `event.preventDefault()` → 방향키로 페이지가 스크롤되지 않는다. (페이지 전체가 게임 전용이므로 포커스 위치와 무관하게 막는다. 단 포커스가 `input`/`textarea`면 건드리지 않는다 — 현재는 없지만 방어용.)
- `Tab`으로 링크·버튼 이동, `Enter`/`Space`로 버튼 실행 — 기본 동작 그대로. 키보드만으로 시작부터 승리/오버 처리까지 가능해야 한다.

### 7.2 스와이프 (포인터 이벤트)

- `.board`에 `touch-action: none; user-select: none;` → 판 위 스와이프가 페이지를 스크롤·확대하지 않는다. 판 밖은 정상 스크롤.
- `pointerdown`에서 시작점 기록 + `setPointerCapture`, `pointerup`에서 변위 계산, `pointercancel`이면 취소.
- 판정: `max(|dx|, |dy|) >= 24px` 그리고 주축이 부축의 1.2배 이상일 때 주축 방향으로 이동. 미달이면 무시(탭).
- 마우스 드래그도 같은 코드로 동작(`pointerType` 구분 안 함). 주 버튼(`button === 0`)만.
- 한 제스처당 이동 한 번.

### 7.3 흐름

1. 로드 → 최고 점수·저장된 판 읽기 → 없으면 `createGame(Math.random)`.
2. 입력 → `move()` → `moved`면 렌더, 점수판 갱신, 최고 점수 저장, 상태 저장, 라이브 영역 알림 → `won`(첫 달성)/`over`면 오버레이.
3. "새 게임" → 확인 없이 바로 새 판(진행 중 판 덮어씀). 최고 점수는 유지.

---

## 8. 접근성

- 버튼마다 `aria-label`: "새 게임 시작", "계속하기", "다시 하기", (있다면) 테마 토글 "다크 모드로 전환"/"라이트 모드로 전환".
- 점수 변화: 득점한 이동 후 `#status-live`에 "16점 획득, 현재 1,204점" (`polite`). 득점 없는 이동은 알리지 않는다(소음 방지). 최고 기록 갱신 시 "최고 점수 경신" 덧붙임(판당 한 번).
- 승리/게임 오버: `#alert-live`(`assertive`)에 오버레이 제목과 점수.
- 같은 문구가 연달아 와도 읽히도록, 내용을 비운 뒤 다음 프레임에 넣는다.
- 게임판 `aria-label`은 고정, 타일 DOM은 숫자 텍스트를 가진다. 판 전체 상태 낭독은 이번 범위에서 제외(Q6 참고).
- 숫자 표시는 천 단위 구분(`toLocaleString('ko-KR')`).
- 색만으로 정보를 전달하지 않는다 — 모든 타일에 숫자가 보인다.

---

## 9. 블로그 임베드 계획 (Embed 단계 메모 — 지금은 수정하지 않음)

### 9.1 카드 내용

- 제목: **두배로**
- 한 줄 설명: "같은 숫자 타일을 밀어 합쳐 2048을 만드는 퍼즐 — 방향키·스와이프 지원"
- 링크: `apps/merge-tiles/index.html` (목록 페이지 `dist/index.html` 기준 상대 경로, `{{root}}apps/merge-tiles/index.html`)
- 위치 제안: 메인 페이지 소개(`.intro`) 아래 "만든 것" 섹션에 카드 1개. 템플릿 `src/templates/index.html`에 섹션 추가, 카드 마크업은 `build.js`에서 생성하거나 템플릿에 직접 작성.

### 9.2 미리보기 방식: **정적 이미지 추천** (`preview.svg`)

| | 정적 이미지 | iframe |
|---|---|---|
| 메인 페이지 로딩 | 가벼움(작은 SVG 한 장) | 게임 JS·CSS를 매번 로드 |
| 입력 충돌 | 없음 | iframe이 방향키·스와이프를 가로채 메인 페이지 스크롤과 충돌 가능 |
| 접근성 | `alt` 하나로 끝 | 포커스 순서에 iframe이 끼고 `title` 필요 |
| 다크 모드 | SVG 안에서 `prefers-color-scheme` 미디어 쿼리 사용 가능(단, 블로그 수동 토글은 반영 안 됨) | 게임 페이지가 `theme` 키를 읽으므로 반영됨 |
| 모바일 | 축소만 하면 됨 | 작은 iframe 안 게임은 조작이 불편 |

→ 카드에는 정적 미리보기 + "플레이하기" 링크를 두고, 실제 플레이는 전용 페이지에서 한다. 이미지에는 `alt="두배로 게임판 미리보기: 4×4 격자에 숫자 타일들"`, `width`/`height` 지정(레이아웃 흔들림 방지), `max-width: 100%; height: auto`.

### 9.3 빌드 문제와 해결 방안

현재 `scripts/build.js`는 `src/css`, `src/js`와 변환한 글만 `dist/`에 넣는다. **`apps/`는 복사하지 않으므로** 배포 사이트에 게임이 없다. 또 `scripts/serve.js`는 `posts/`, `src/`만 감시한다.

해결 방안(Embed 단계에서 적용):

1. `build.js`의 `build()`에서 CSS/JS 복사 뒤에 `apps/` 복사를 추가한다. 개발용 파일은 거른다.
   ```js
   const APPS_DIR = path.join(ROOT, 'apps');
   const APP_EXCLUDE = new Set(['briefs', 'test', 'spec.md']);
   if (fs.existsSync(APPS_DIR)) {
     fs.cpSync(APPS_DIR, path.join(DIST_DIR, 'apps'), {
       recursive: true,
       filter: (src) => !APP_EXCLUDE.has(path.basename(src)),
     });
   }
   ```
   (`fs.cpSync`의 `filter`는 Node 16.7+ 지원 → Node 18 요건 충족, 배포 워크플로는 Node 22.)
2. `serve.js`의 감시 대상 `['posts', 'src']`에 `'apps'`를 추가한다(폴더가 없을 때 에러 나지 않게 존재 확인).
3. 배포 워크플로(`.github/workflows/deploy.yml`)는 `node scripts/build.js`만 실행하므로 수정 불필요.
4. 선택: `package.json`에 `"test": "node --test apps/"` 스크립트 추가(의존성 없음).

---

## 10. 검증 계획 (Review 단계)

### 10.1 규칙 테스트 (`test/game.test.js`, `node --test apps/merge-tiles/test/`)

`slideLine` (앞=인덱스 0):

1. `[2,2,2,2]` → `[4,4,0,0]`, gained 8 — 한 타일은 한 번만 합쳐짐
2. `[2,2,4,0]` → `[4,4,0,0]`, gained 4 — 새로 생긴 4와 기존 4는 합쳐지지 않음
3. `[4,2,2,0]` → `[4,4,0,0]`, gained 4
4. `[2,0,2,0]` → `[4,0,0,0]` — 빈칸 건너 합치기
5. `[2,2,2,0]` → `[4,2,0,0]` — 앞쪽 우선
6. `[4,4,8,8]` → `[8,16,0,0]`, gained 24
7. `[2,4,8,16]` → 그대로, gained 0
8. `[0,0,0,2]` → `[2,0,0,0]`, gained 0 (이동만)
9. `[0,0,0,0]` → 그대로

`move` / 상태:

10. 네 방향 각각: 같은 격자에 대해 기대 결과(특히 `right`에서 `[2,2,2,0]` → `[0,0,2,4]`, `down`/`up`의 열 처리).
11. 변화 없는 이동: `moved === false`, 타일 수·점수·`nextId` 불변, 새 타일 없음.
12. 변화 있는 이동: 타일 수 = (이동 전 − 합치기 횟수 + 1).
13. 점수 누적: 연속 이동 후 `score`가 `gained` 합과 같음.
14. 새 타일 값: `rng`가 `0.89`를 주면 2, `0.9`를 주면 4. 빈칸 선택이 `rng` 값에 따라 결정적.
15. `createGame`: 타일 정확히 2개, 값은 2 또는 4.
16. 승리: 1024 두 개를 합치면 `won === true`. `keepPlaying` 뒤 4096을 만들어도 상태상 재알림 조건이 생기지 않음.
17. 게임 오버: 빈칸 없음 + 인접 같은 값 없음 → `over === true`, `canMove === false`. 빈칸은 없지만 인접 같은 값이 있으면 `canMove === true`.
18. 불변성: `move` 호출 후 입력 `state` 객체·격자가 바뀌지 않음.
19. `deserialize`: 잘못된 JSON·크기 불일치·음수/홀수 값이면 `null`.
20. 합치기 이벤트: `mergedFrom`이 원본 두 id를 가리킴(애니메이션 근거).

### 10.2 브라우저 확인 항목

| 항목 | 확인 내용 |
|---|---|
| 키보드 | 방향키·WASD(영문/한글 자판) 모두 동작, 이동 중 페이지 스크롤 안 됨, Tab으로 모든 버튼 도달, 포커스 표시 보임 |
| 스와이프 | 모바일 에뮬레이션(터치)에서 4방향, 짧은 탭은 무시, 판 위 스와이프 시 페이지 스크롤·당겨서 새로고침 없음, 판 밖은 스크롤 정상 |
| 375px / 360px | 가로 스크롤 없음, 판이 화면에 맞게 축소, 4자리 숫자가 타일 밖으로 넘치지 않음, 버튼 44px 이상 |
| 데스크톱 | 판 최대 28rem, 가운데 정렬 |
| 다크 모드 | OS 설정 따라 전환, 블로그에서 고른 `theme`가 게임에도 적용, 첫 로드 깜빡임 없음, 모든 타일 숫자 대비 AA |
| 최고 점수 | 갱신 후 새로고침해도 유지, 새 게임에도 유지, `localStorage` 차단 환경에서도 오류 없이 플레이 |
| 진행 저장 | 새로고침 시 판·점수 복원 |
| 승리 | 개발자 도구에서 `localStorage`에 1024 두 개가 붙은 판을 넣어 확인 → 알림, 계속하기/새 게임, 계속 후 재알림 없음 |
| 게임 오버 | 꽉 찬 판 주입으로 확인 → 알림, 다시 하기 |
| 스크린리더 | 득점 시 점수 낭독, 승리/오버 낭독, 오버레이 표시 시 포커스 이동 |
| 동작 줄이기 | `prefers-reduced-motion: reduce` 에뮬레이션에서 애니메이션 없음 |
| 콘솔 | 오류·경고 없음 |
| 규칙 준수 | 외부 라이브러리·CDN·절대 경로(`/`로 시작) 없음, `node scripts/build.js` 성공 |

---

## 11. 범위 밖 (이번에 하지 않음)

- 실행 취소(undo) — Q3 답에 따라 추가
- 격자 크기 선택(3×3, 5×5), 온라인 순위표, 효과음, 이동 횟수·시간 기록

---

## 12. 사용자 결정 (2026-12-03 승인)

| 질문 | 결정 |
|---|---|
| 이름 | **두배로** |
| 색 분위기 | 차가운 바다색 그러데이션 (6.2절 그대로) |
| 실행 취소(undo) | 넣지 않음 |
| 진행 중인 판 저장 | 기본안대로 저장 (2.7절) |
| 게임 페이지 테마 토글 | 기본안대로 둠 (블로그와 같은 `theme` 키 공유) |
| 블로그 메인 "만든 것" 카드 섹션 | 기본안대로 추가 (정적 미리보기 `preview.svg`) |

참고: 웹앱에서 CDN은 이제 허용되지만(`CLAUDE.md` 웹앱 규칙), 이 앱은 외부 라이브러리 없이 만든다.

### (원래 질문 목록)

1. **이름**: "곱빼기"로 할까요? (다른 후보: "두배로", "숫자 포개기")
2. **색 분위기**: 차가운 바다색 → 남색 → 보라 → 라즈베리 그러데이션으로 괜찮을까요? (대안: 초록 계열 숲 톤, 무채색 + 강조색 하나)
3. **실행 취소(undo)**: 한 수 되돌리기 버튼을 넣을까요? (넣으면 1회 제한 / 무제한 중 선택)
4. **진행 중인 판 저장**: 새로고침해도 하던 판을 이어서 할 수 있게 할까요? (기본안: 예)
5. **게임 페이지에 테마 토글 버튼**: 블로그 설정을 따라가는 것 외에 게임 페이지에도 토글을 둘까요? (기본안: 둠, 같은 `theme` 키 공유)
6. **블로그 메인 노출**: 메인 페이지 글 목록 위에 "만든 것" 카드 섹션을 추가해도 될까요?
