# 도트 공방 — 16×16 픽셀 아트 에디터 (계획서)

> 상태: **승인 대기**. 결정이 필요한 것은 맨 아래 12절 참고(각각 추천안 포함, 본문은 추천안 기준으로 썼다).
> 폴더: `apps/pixel-art/` · 한국어 표시명(가칭): **도트 공방**
> 사용자 요청: "픽셀 아트 에디터를 만들어줘. 16x16 격자에 도트를 찍어서 그림을 그리고, 완성하면 PNG로 저장할 수 있게 해줘. 색상 팔레트도 넣어줘."

이 문서는 구현 담당이 추가 질문 없이 만들 수 있도록 기능·구조·화면·검증 기준을 정한다. 공통 규칙은 `CLAUDE.md`를 따른다(상대 경로만, 한국어 UI·주석, 세미콜론·2칸 들여쓰기, 케밥 케이스 클래스명). 구조와 스타일은 먼저 만든 `apps/merge-tiles/`(두배로)와 같은 결로 맞춘다.

---

## 1. 결론 요약

- 순수 HTML/CSS/바닐라 JS로 충분하다. 필요한 것은 `<canvas>`, Pointer Events, `canvas.toBlob`, `localStorage`뿐이다. **외부 라이브러리·CDN을 쓰지 않는다.**
- 격자 데이터와 도구 동작(칠하기, 선 보간, 채우기, 스포이트, 실행 취소, PNG 픽셀 배열 생성)은 DOM을 모르는 순수 함수 모듈 `editor.js`에 두고, 화면·입력은 `main.js`가 맡는다.
- 테스트는 Node 내장 `node:test` + `node:assert/strict`(의존성 0).
- 화면은 **캔버스 하나**로 그린다(4절). 빈 칸은 체커보드로 보이는 투명 칸이다.
- PNG는 `editor.js`가 만든 RGBA 배열을 `putImageData`로 그대로 찍어 저장한다 → 보간이 끼어들 여지가 없고 투명도가 그대로 유지된다.

---

## 2. 기능

### 2.1 캔버스

| 항목 | 값 |
|---|---|
| 격자 | 16×16 (상수 `SIZE = 16`, 코드는 크기를 인자로 받게 일반화) |
| 칸 값 | `null`(투명) 또는 소문자 `#rrggbb` 문자열. 반투명 색은 다루지 않는다. |
| 빈 칸 표시 | 체커보드(칸 하나를 2×2 체크로 나눔). 체커 색은 테마를 따르고, 그림 색은 테마와 무관하다. |
| 격자선 | 기본 켬. "격자선" 토글 버튼으로 끄고 켠다(저장 PNG에는 절대 들어가지 않음). |

### 2.2 도구

| 도구 | 단축키 | 동작 |
|---|---|---|
| 펜 | `B` | 클릭/탭한 칸을 현재 색으로 칠한다. 누른 채 드래그하면 연속으로 칠한다. |
| 지우개 | `E` | 펜과 같지만 칸을 `null`(투명)로 만든다. 마우스 **오른쪽 버튼 드래그**는 도구와 무관하게 지우개로 동작(캔버스의 `contextmenu`는 막는다). |
| 채우기 | `G` | 누른 칸과 **같은 값(색 또는 투명)으로 상하좌우 연결된 영역**을 현재 색으로 바꾼다. 드래그 없음. 이미 같은 색이면 아무 일도 없다(기록도 안 남김). |
| 스포이트 | `I` | 누른 칸의 색을 현재 색으로 고른 뒤 **직전 그리기 도구(펜/채우기)로 자동 복귀**. 투명 칸이면 색을 바꾸지 않고 "빈 칸이에요"를 알린다. |
| 실행 취소 | `Ctrl/⌘+Z` | 한 획(누름~뗌) 단위로 되돌린다. 최대 100단계. |
| 다시 실행 | `Ctrl/⌘+Shift+Z`, `Ctrl+Y` | 되돌린 것을 다시 적용. 새 획을 그리면 다시 실행 목록은 비운다. |
| 전체 지우기 | (없음) | 확인 대화상자(`<dialog>`)를 거친 뒤 모든 칸을 비운다. 이것도 실행 취소 가능한 한 단계로 기록한다. 이미 빈 캔버스면 버튼을 비활성화. |

- 단축키는 포커스가 `input`/`select`/`textarea`에 있거나 `<dialog>`가 열려 있으면 무시한다. `Ctrl/⌘`가 눌린 상태에서는 실행 취소/다시 실행만 처리하고 나머지(`Ctrl+B` 등)는 브라우저에 맡긴다.
- 글자 단축키는 `event.code`(`KeyB`, `KeyE`, `KeyG`, `KeyI`, `KeyZ`, `KeyY`) 기준 → 한글 자판 상태에서도 동작.
- 실행 취소/다시 실행 버튼은 할 수 없을 때 `disabled`.

### 2.3 그리기 규칙 (드래그 연속성)

1. `pointerdown`(주 버튼 또는 오른쪽 버튼, 펜 입력 포함)에서 그 포인터만 추적한다(`setPointerCapture`). 이미 추적 중이면 다른 포인터(두 번째 손가락)는 무시한다.
2. 포인터 좌표를 칸 좌표로 바꾼다(`pointerToCell`, 3.3절). 캔버스 밖이면 칸 범위를 벗어난 좌표가 그대로 나온다.
3. `pointermove`마다 `event.getCoalescedEvents()`가 있으면 그 목록을, 없으면 이벤트 하나를 처리한다. 현재 칸이 직전 칸과 다르면 **직전 칸 → 현재 칸을 브레젠험 선으로 이어** 그 위 모든 칸을 칠한다. 범위 밖 칸은 건너뛴다(캔버스 밖으로 나갔다 들어와도 경계까지 이어짐).
4. `pointerup`/`pointercancel`/`lostpointercapture`에서 획을 끝낸다. 획 동안 실제로 바뀐 칸이 있으면 실행 취소 기록에 **획 전 격자**를 한 단계로 넣고 자동 저장을 예약한다.
5. 같은 칸에 같은 색을 다시 칠하면 변화 없음으로 본다(불필요한 다시 그리기·기록 방지).
6. 다시 그리기는 `requestAnimationFrame`으로 한 프레임에 한 번만 한다.

### 2.4 색상 팔레트

기본 16색. 특정 게임기·유명 팔레트를 베끼지 않고, "무채색 4 + 따뜻한 색 5 + 자연색 3 + 차가운 색 4"로 직접 구성했다. 이름은 버튼의 접근성 이름과 현재 색 표시에 쓴다.

| # | 이름 | 값 | # | 이름 | 값 |
|---|---|---|---|---|---|
| 1 | 먹색 | `#1b1b24` | 9 | 새싹 | `#9bd45b` |
| 2 | 잿빛 | `#6b6b7a` | 10 | 숲 | `#2f8f4e` |
| 3 | 안개 | `#c2c2cc` | 11 | 청록 | `#2bb3b1` |
| 4 | 흰색 | `#ffffff` | 12 | 하늘 | `#6ec3f2` |
| 5 | 벽돌 | `#b23a3a` | 13 | 바다 | `#2f5fd0` |
| 6 | 다홍 | `#ef6b4b` | 14 | 제비꽃 | `#6f4bc2` |
| 7 | 호박 | `#f2a33a` | 15 | 진달래 | `#f08bb8` |
| 8 | 개나리 | `#f7dc5c` | 16 | 밤색 | `#7a4b2a` |

- 시작 색: 먹색.
- **사용자 색**: 팔레트 끝의 "색 고르기" 버튼 안에 `<input type="color">`를 둔다(버튼 모양 라벨로 감싸 44px 확보). `change`(모바일은 `input`도 받되 마지막 값만) 시 그 색이 현재 색이 되고 **최근 사용자 색** 줄 맨 앞에 추가된다(최대 6개, 중복은 앞으로 이동, 기본 16색과 같으면 추가하지 않음).
- 스포이트로 기본 팔레트에 없는 색을 집으면 그것도 최근 사용자 색에 추가한다.
- 팔레트 색은 그림 데이터이므로 CSS 변수가 아니라 `editor.js`의 `PALETTE` 상수(`{ name, hex }` 배열)에 두고, 버튼 배경은 `style.backgroundColor`로 넣는다. UI 색(배경·글자·테두리)은 모두 CSS 변수다.
- **현재 색 표시**: 팔레트 위에 큰 견본(40×40) + 글자 "현재 색 · 다홍 `#ef6b4b`"(사용자 색이면 "사용자 색 `#…`"). 투명/흰색도 보이도록 견본에 `1px solid var(--border)` 테두리.
- 선택된 색 버튼은 색만으로 표시하지 않는다: `aria-pressed="true"` + 두꺼운 테두리(`3px var(--text)` 바깥선) + 가운데 체크 표시(밝기 따라 흰/검정 체크, `editor.js`의 `isLightColor(hex)`로 결정).

### 2.5 PNG 저장

- 배율 선택(라디오 그룹, 기본 **16×**):

  | 선택지 | 결과 크기 |
  |---|---|
  | 1× | 16×16 px (원본, 게임 리소스용) |
  | 8× | 128×128 px |
  | 16× | 256×256 px (기본, SNS·블로그용) |
  | 32× | 512×512 px |

- 만드는 법: `editor.toRGBA(grid, scale)` → `{ width, height, data: Uint8ClampedArray }`. 숨긴 `canvas`(크기 = width×height)에 `new ImageData(data, width, height)`를 `putImageData`로 찍고 `toBlob('image/png')`. 투명 칸은 알파 0이라 **투명 배경이 그대로 유지**되고, 확대를 직접 픽셀로 하므로 보간이 생기지 않는다(안전을 위해 이 캔버스 컨텍스트에도 `imageSmoothingEnabled = false`).
- 파일 이름: `pixel-art-YYYYMMDD-HHmmss-{폭}px.png`(현지 시각, 예: `pixel-art-20261203-153012-256px.png`). ASCII만 써서 OS·브라우저 호환을 보장. 함수 `fileName(date, width)`는 순수 함수.
- 다운로드: `URL.createObjectURL(blob)` → 임시 `<a download>` 클릭 → 1초 뒤 `revokeObjectURL`.
- **다운로드가 안 될 때의 대안**(iOS Safari 구버전, 인앱 브라우저 등): 저장할 때마다 버튼 아래 "저장한 이미지" 영역에 같은 PNG를 `<img>`로 보여 주고 "다운로드가 안 되면 이미지를 길게 눌러(또는 오른쪽 클릭해) 저장하세요."라고 적는다. 브라우저 감지는 하지 않고 항상 보여 준다(단순하고 확실함). 이미지 `alt="저장한 픽셀 아트, 256×256"`, 표시 크기는 최대 128px로 줄이되 `image-rendering: pixelated`.
- `toBlob` 실패(`null`) 시 `toDataURL`로 대체. 그래도 실패하면 오류를 알린다.
- 빈 캔버스도 저장은 허용하되 알림에 "빈 그림(완전 투명)"이라고 덧붙인다.
- 결과 알림(`aria-live="polite"`): "256×256 PNG로 저장했어요".

### 2.6 자동 저장

추천: **켠다**. 새로고침·탭을 닫았다 열어도 그림이 남는다.

| 키 | 내용 |
|---|---|
| `pixel-art:drawing` | `{"v":1,"size":16,"pixels":[256개, null 또는 "#rrggbb"]}` |
| `pixel-art:settings` | `{"color":"#1b1b24","tool":"pen","scale":16,"grid":true,"recent":["#…"]}` |

- 획이 끝날 때·채우기·전체 지우기·실행 취소/다시 실행 뒤 300ms 디바운스로 저장. `pagehide`에서 즉시 저장.
- 읽을 때 `deserialize`로 검증(크기·형식이 틀리면 무시하고 빈 캔버스). 설정 값도 하나씩 검증해 틀린 것만 기본값.
- `localStorage` 접근 실패(사생활 모드 등)는 `try/catch`로 무시하고 메모리에서만 동작.
- 실행 취소 기록은 저장하지 않는다(새로고침하면 기록은 비어서 시작).
- 블로그의 `theme` 키와 겹치지 않게 `pixel-art:` 접두사.

---

## 3. 로직 모듈 설계 (`editor.js`)

### 3.1 원칙

- DOM, `window`, `localStorage`, `Date.now()`를 직접 쓰지 않는다(시각은 인자로 받음).
- 입력을 변경하지 않고 새 값을 돌려준다(불변). 바뀐 것이 없으면 **같은 객체를 그대로 돌려준다**(호출 쪽이 `===`로 변화 여부를 판단).
- 두배로의 `game.js`와 같은 UMD 형태: Node에서는 `module.exports`, 브라우저에서는 `window.PixelArt`.

```js
'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PixelArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // ...
  return { SIZE, PALETTE, createGrid, getPixel, setPixel, linePoints, drawLine,
    floodFill, isEmpty, normalizeColor, isLightColor, hexToRgb, toRGBA,
    createHistory, record, undo, redo, canUndo, canRedo,
    pointerToCell, moveCursor, addRecentColor, fileName, serialize, deserialize };
});
```

### 3.2 데이터 형태

```js
// 격자: { size: 16, pixels: (string|null)[] }   // 길이 size*size, 인덱스 = y*size + x
// 좌표: x = 열(0..15, 왼→오), y = 행(0..15, 위→아래)
// 기록: { past: Grid[], present: Grid, future: Grid[], limit: 100 }
```

### 3.3 공개 함수

| 함수 | 설명 |
|---|---|
| `createGrid(size = 16)` | 모두 `null`인 격자. |
| `getPixel(grid, x, y)` | 범위 밖이면 `undefined`. |
| `setPixel(grid, x, y, color)` | `color`는 `#rrggbb` 또는 `null`. 범위 밖이거나 값이 같으면 입력 그대로 반환. |
| `linePoints(x0, y0, x1, y1)` | 브레젠험 선 위 정수 좌표 배열(양 끝 포함, 시작점부터 순서대로). 대각선·가파른 선·역방향 모두 빈틈 없이. |
| `drawLine(grid, x0, y0, x1, y1, color)` | 선 위 칸을 모두 칠한 격자. 범위 밖 점은 건너뜀. 펜·지우개 드래그가 쓴다. |
| `floodFill(grid, x, y, color)` | 4방향 연결 영역 채우기(재귀 대신 스택/큐 — 256칸이라도 습관상). 시작 칸 값과 `color`가 같거나 범위 밖이면 입력 그대로. |
| `isEmpty(grid)` | 모든 칸이 `null`이면 true. |
| `normalizeColor(str)` | `#RGB`/`#RRGGBB`(대소문자 무관)를 소문자 `#rrggbb`로, 그 외 `null`. |
| `hexToRgb(hex)` | `{ r, g, b }`. |
| `isLightColor(hex)` | 상대 휘도 > 0.4면 true(체크 표시를 검정으로). |
| `toRGBA(grid, scale)` | PNG용 `{ width, height, data }`. `scale`은 1 이상 정수(아니면 예외). 투명 칸은 `[0,0,0,0]`, 색 칸은 `[r,g,b,255]`, 각 칸이 `scale×scale` 블록. |
| `createHistory(grid, limit = 100)` | 기록 시작. |
| `record(history, grid)` | `grid !== present`면 present를 past 끝에 넣고 present 교체, future 비움. past가 limit 초과면 가장 오래된 것 버림. 같으면 그대로. |
| `undo(history)` / `redo(history)` | 할 수 없으면 그대로. |
| `canUndo(history)` / `canRedo(history)` | 불리언. |
| `pointerToCell(px, py, width, height, size = 16)` | 캔버스 요소 기준 좌표(px, py, CSS 픽셀)와 표시 크기로 `{ x: Math.floor(px / width * size), y: … }`. 범위 밖 값도 그대로 돌려준다(선 보간용). |
| `moveCursor(cursor, key, size = 16)` | `ArrowUp/Down/Left/Right`, `Home`(행 처음), `End`(행 끝), `PageUp`(열 맨 위), `PageDown`(열 맨 아래)에 따라 새 `{x, y}`. 가장자리에서 멈춤(감싸지 않음). 모르는 키면 `null`. |
| `addRecentColor(list, hex, max = 6)` | 앞에 추가, 중복 제거, `PALETTE`에 있는 색은 추가 안 함. |
| `fileName(date, width)` | `pixel-art-YYYYMMDD-HHmmss-{width}px.png` (date의 현지 시각, 두 자리 0 채움). |
| `serialize(grid)` / `deserialize(json)` | 저장 형식(2.6절). `deserialize`는 JSON 오류, `v`≠1, `size`≠16, 길이 불일치, 잘못된 색 문자열이면 `null`. 대문자 색은 정규화해서 받아들인다. |

---

## 4. 렌더링 방식: `<canvas>` 하나 (추천)

| 기준 | 캔버스 1개 | DOM 칸 256개 |
|---|---|---|
| 성능 | 획마다 256칸을 다시 그려도 1ms 미만. 레이아웃 계산 없음. | 칸마다 스타일 변경 → 드래그 중 리플로·페인트 잦음. 충분히 돌아가긴 하나 불리. |
| 포인터 좌표 | `getBoundingClientRect` 한 번 + 나눗셈. 드래그 중 칸 경계를 넘나들어도 계산이 단순하고, 캔버스 밖으로 나가도 선 보간 가능. | `pointermove`의 대상이 포인터 캡처 때문에 고정되어 `elementFromPoint`가 필요. 결국 좌표 계산을 해야 함. |
| 격자선·체커보드 | 직접 그려 장치 픽셀 1px로 또렷. | 테두리/배경 이미지로 가능하나 축소 시 선 굵기가 들쭉날쭉. |
| PNG 저장 | 같은 데이터에서 바로 생성. | 별도 캔버스 필요(어차피 캔버스 사용). |
| 접근성 | 칸 단위 의미가 없으므로 키보드 커서 + `aria-live` 위치 낭독을 따로 만든다(7.2절). | 칸마다 버튼으로 만들면 Tab 정지 256개 → 오히려 불편, 결국 로빙 탭인덱스 등 추가 작업 필요. |

→ **캔버스 하나**로 그리고, 접근성은 키보드 커서·라이브 영역으로 보완한다.

### 4.1 그리기 세부

- 캔버스 CSS 크기: `width: min(100%, 32rem); aspect-ratio: 1;` (높이는 비율로).
- 내부 해상도: `ResizeObserver`로 CSS 폭 × `devicePixelRatio`를 구해 **16의 배수로 내림**(칸 하나가 정수 장치 픽셀이 되도록) → `canvas.width = canvas.height = n`. 이때 남는 1~15px 때문에 CSS 크기와 미세하게 달라도 `pointerToCell`은 CSS 크기 기준이라 문제없다.
- 컨텍스트 `imageSmoothingEnabled = false`.
- 순서: 체커보드 → 칠한 칸 → 격자선(켜졌을 때, 장치 픽셀 1px, 4칸마다 조금 진한 선) → 키보드 커서(캔버스가 `:focus-visible`일 때만, 2px 테두리 두 겹: 바깥 `--text`, 안쪽 `--bg` → 어떤 칸 색 위에서도 보임) → 마우스 호버 칸 미리보기(펜이면 현재 색 50% 불투명, 지우개면 테두리만; 터치에선 표시 안 함).
- 체커·격자선·커서 색은 `getComputedStyle(document.documentElement)`로 CSS 변수(`--checker-a`, `--checker-b`, `--grid-line`, `--grid-line-strong`)를 읽는다. 테마가 바뀌면 다시 읽고 다시 그린다.

---

## 5. 파일 구조

```
apps/pixel-art/
├── index.html          # 에디터 페이지 (자체 완결, 블로그 템플릿을 거치지 않음)
├── style.css           # 전용 스타일 (UI 색은 모두 CSS 변수)
├── editor.js           # 순수 로직 (Node·브라우저 겸용, window.PixelArt)
├── main.js             # 캔버스 렌더링, 포인터·키보드 입력, 저장, 알림, 테마 토글
├── preview.svg         # 블로그 카드용 정적 미리보기 (손으로 작성한 SVG)
├── app.json            # 블로그 카드 정보 (배포 안 함, build.js가 읽음)
├── test/
│   └── editor.test.js  # node:test 로직 테스트 (배포 안 함)
├── briefs/             # 서브에이전트 지침 (배포 안 함)
├── spec.md             # 이 문서 (배포 안 함)
└── review.md           # Review 단계에서 작성 (배포 안 함)
```

- 스크립트: `<script src="editor.js" defer>`, `<script src="main.js" defer>`(이 순서). ES 모듈은 `file://`로 열 때 막히므로 쓰지 않는다.
- 블로그로 돌아가는 링크: `href="../../index.html"`. `/`로 시작하는 절대 경로 금지.
- 테스트 실행: `node --test apps/pixel-art/test/`

---

## 6. 화면 구성 (`index.html`)

### 6.1 배치

모바일(폭 768px 미만, 세로 한 줄):

```
┌────────────────────────────────┐
│ ← 블로그로            [☾]       │ header
├────────────────────────────────┤
│ 도트 공방                        │ h1
│ 16×16 칸에 점을 찍어 그리고 PNG로 │ 설명
│ ┌────────────────────────────┐ │
│ │      캔버스 (정사각형)        │ │
│ └────────────────────────────┘ │
│ [펜][지우개][채우기][스포이트][↶][↷] │ 도구 줄 (6칸 × 44px 이상)
│ ■ 현재 색 · 먹색 #1b1b24          │
│ ■ ■ ■ ■ ■ ■                    │ 팔레트 6열
│ ■ ■ ■ ■ ■ ■                    │
│ ■ ■ ■ ■ [+색 고르기]             │
│ 최근: ■ ■ ■ (있을 때만)           │
│ 배율 (1× 8× [16×] 32×)           │
│ [PNG로 저장]  [격자선] [전체 지우기] │
│ (저장한 이미지 미리보기 + 안내)     │
│ 도움말 (단축키)                   │
└────────────────────────────────┘
```

데스크톱(768px 이상): 2열 그리드. 왼쪽 캔버스(최대 32rem), 오른쪽 패널(폭 약 19rem: 도구 3열×2행 → 현재 색 → 팔레트 6열 → 최근 색 → 저장 영역). 페이지 최대 폭 54rem, 가운데 정렬. 도움말은 아래 전체 폭.

- 360px: 본문 폭 360 − 2×16 = 328px. 캔버스 328px(칸 20.5px). 도구 6개: (328 − 5×6px) / 6 ≈ 49px. 팔레트 6열 동일 ≈ 49px → 모두 44px 이상, 가로 스크롤 없음.
- 버튼은 아이콘(인라인 SVG, `aria-hidden`) + 짧은 글자. 모바일 도구 줄에서는 글자를 아이콘 아래 작게(0.75rem) 표시하고, 실행 취소/다시 실행은 아이콘만 + `aria-label`.

### 6.2 마크업 뼈대

- `<html lang="ko">`, `charset`, `viewport`(`width=device-width, initial-scale=1`), `<meta name="color-scheme" content="light dark">`.
- `<title>도트 공방 — 16×16 픽셀 아트 에디터</title>`, `<meta name="description" content="16×16 칸에 점을 찍어 픽셀 아트를 그리고 PNG로 저장하는 에디터">`.
- 깜빡임 방지 테마 인라인 스크립트(두배로 `index.html`과 동일 코드)를 CSS 링크 앞에.
- 헤더: 두배로와 같은 `.site-header` / `.back-link` / `.theme-toggle`(달·해 SVG).
- 캔버스: `<canvas class="art-canvas" tabindex="0" role="application" aria-label="그림판, 16×16 칸" aria-describedby="help cursor-live" aria-roledescription="픽셀 그림판">`. 대체 내용으로 "이 에디터는 캔버스를 지원하는 브라우저가 필요합니다."
- 도구: `<div class="toolbar" role="toolbar" aria-label="도구">` 안에 `<button type="button" class="tool" data-tool="pen" aria-pressed="true">` 등. 실행 취소/다시 실행 버튼은 `aria-pressed` 없이 `aria-label="실행 취소 (Ctrl+Z)"` 형태, `aria-keyshortcuts` 지정.
- 팔레트: `<div class="palette" role="group" aria-label="색상 팔레트">` 안에 `<button type="button" class="swatch" aria-pressed="false" aria-label="다홍 #ef6b4b">`. 버튼은 `main.js`가 `PALETTE`로 만든다(마크업 중복 방지).
- 사용자 색: `<label class="swatch swatch-custom">` + 시각적으로 숨긴 `<input type="color" aria-label="사용자 색 고르기">`. 최근 색 줄은 `<div class="recent-colors" role="group" aria-label="최근 사용자 색">`, 비었으면 `hidden`.
- 배율: `<fieldset class="scale-picker"><legend>저장 크기</legend>` 라디오 4개(라벨 "1× 16px" 등, 각 라벨 44px 높이).
- 버튼: `PNG로 저장`(주 버튼), `격자선`(`aria-pressed`), `전체 지우기`(보조, 위험 색 글자).
- 확인 대화상자: `<dialog class="confirm-dialog" aria-labelledby="confirm-title">` 제목 "그림을 모두 지울까요?", 문구 "실행 취소로 되돌릴 수 있어요.", 버튼 [지우기](위험) [취소](기본 포커스). `Esc`는 취소. `<form method="dialog">`로 구현.
- 저장 결과 영역: `<figure class="export-result" hidden>` 안 `<img>` + `<figcaption>` 안내문.
- 라이브 영역(`.visually-hidden`):
  - `<p id="status-live" aria-live="polite">` — 저장·지우기·실행 취소·도구/색 변경 결과
  - `<p id="cursor-live" aria-live="polite">` — 키보드 커서 위치·칸 색
- `<noscript>` 안내.

---

## 7. 조작 (`main.js`)

### 7.1 포인터 (마우스·터치·펜 공통)

- Pointer Events만 쓴다(`mouse*`/`touch*` 이벤트 쓰지 않음).
- 캔버스: `touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;` → 캔버스 위 드래그·핀치가 페이지를 스크롤·확대하지 않는다. 캔버스 밖은 정상 스크롤.
- 2.3절 규칙대로 그린다. 펜 입력은 압력 무시.
- `pointerdown` 시 `event.preventDefault()`(텍스트 선택·드래그 이미지 방지), 캔버스에 포커스는 주되 마우스/터치로 포커스됐을 때는 커서 테두리를 그리지 않는다(`:focus-visible` 판정).
- 키보드 커서는 마지막으로 누른 칸으로 이동(키보드로 이어서 작업 가능).

### 7.2 키보드만으로 그리기 (접근성)

캔버스에 포커스(Tab)가 있을 때:

| 키 | 동작 |
|---|---|
| 방향키 | 커서 한 칸 이동(가장자리에서 멈춤). |
| `Home`/`End` | 행의 처음/끝. |
| `PageUp`/`PageDown` | 열의 맨 위/맨 아래. |
| `Space` 또는 `Enter` | 커서 칸에 현재 도구 적용(펜/지우개/채우기/스포이트). 한 번이 한 기록 단계. |
| `Shift` + 방향키 | 이동하면서 **지나간 칸에 현재 도구(펜·지우개) 적용** — 키보드로 선 긋기. `Shift`를 누른 동안 이어진 이동은 한 기록 단계로 묶고 `Shift`를 뗄 때 기록. |

- 처리한 키는 `preventDefault`(페이지 스크롤 방지). 캔버스에 포커스가 없을 때 방향키는 건드리지 않는다.
- 커서 이동마다 `#cursor-live`에 "5행 3열, 다홍"(투명이면 "비어 있음") — 행·열은 1부터. 같은 문구 반복도 읽히게 비운 뒤 다음 프레임에 넣는다(두배로 `announce`와 동일).
- 처음 포커스 시 커서는 (0,0) 또는 마지막 위치.

### 7.3 전역 단축키

`document`의 `keydown`. 2.2절 표 + 다음:

- `[` / `]`: 팔레트에서 이전/다음 색(기본 16색 안에서 순환).
- `X`: 펜 ↔ 지우개 전환.
- `#` 같은 기호 단축키는 쓰지 않는다. 숫자키도 쓰지 않는다(입력 충돌 방지).
- 도구·색을 바꾸면 `#status-live`에 "펜 선택", "다홍 선택" 알림.
- 도움말 문구(`#help`): "칠하기: 클릭·탭·드래그 / 오른쪽 버튼: 지우개 / 단축키: B 펜 · E 지우개 · G 채우기 · I 스포이트 · X 펜↔지우개 · [ ] 색 바꾸기 · Ctrl+Z 실행 취소 · 그림판에서 방향키로 이동, Space로 칠하기, Shift+방향키로 선 긋기".

### 7.4 흐름

1. 로드 → 설정·그림 읽기(실패 시 기본값) → 팔레트 버튼 생성 → 캔버스 크기 맞추고 그리기 → 테마 초기화.
2. 그리기/채우기/지우기/실행 취소 → 격자 갱신 → 다시 그리기 → 버튼 상태(undo/redo/전체 지우기 disabled) 갱신 → 자동 저장 예약.
3. 저장 → PNG 생성 → 다운로드 + 결과 이미지 표시 → 알림.

---

## 8. 디자인

### 8.1 원칙

- 블로그와 같은 GitHub풍 중성 배경, 시스템 글꼴 스택(`-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", "Noto Sans KR", "Segoe UI", sans-serif`), 간격 `--space-1`~`--space-6`(0.25/0.5/1/1.5/2/3rem), 모서리 `--radius: 10px`.
- 캔버스는 `1px solid var(--border)` 테두리 + `--radius`의 절반(6px) 모서리, 그림자 없음.
- 팔레트 칸은 정사각형, 모서리 6px, 테두리 `1px solid var(--swatch-border)`(흰색·밝은 색도 경계가 보이게).
- 테마 적용 방식은 블로그·두배로와 동일: `:root`(라이트) / `[data-theme="dark"]` / `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { … } }`.

### 8.2 색 변수

| 변수 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--bg` | `#ffffff` | `#0d1117` | 배경 |
| `--surface` | `#f6f8fa` | `#161b22` | 패널·버튼 배경 |
| `--text` | `#1f2328` | `#e6edf3` | 글자 (대비 15.8 / 16.0) |
| `--muted` | `#656d76` | `#8d96a0` | 보조 글자 (5.4 / 6.2) |
| `--accent` | `#0969da` | `#4493f8` | 링크·포커스·선택 |
| `--border` | `#d0d7de` | `#30363d` | 테두리 |
| `--button-bg` / `--button-text` | `#0969da` / `#ffffff` (5.2) | `#4493f8` / `#0d1117` (6.1) | 주 버튼 |
| `--tool-active-bg` / `--tool-active-text` | `#ddf4ff` / `#0550ae` (7.0) | `#1f3a5f` / `#e6edf3` (9.6) | 선택된 도구 |
| `--danger` | `#cf222e` (5.4) | `#ff7b72` (7.0) | 전체 지우기 글자 |
| `--swatch-border` | `rgb(0 0 0 / 0.25)` | `rgb(255 255 255 / 0.3)` | 팔레트 칸 테두리 |
| `--checker-a` / `--checker-b` | `#ffffff` / `#e6e8eb` | `#1c2128` / `#262c36` | 투명 칸 체커 |
| `--grid-line` | `rgb(31 35 40 / 0.12)` | `rgb(230 237 243 / 0.12)` | 격자선 |
| `--grid-line-strong` | `rgb(31 35 40 / 0.28)` | `rgb(230 237 243 / 0.28)` | 4칸마다 격자선 |
| `--backdrop` | `rgb(31 35 40 / 0.4)` | `rgb(1 4 9 / 0.6)` | 대화상자 뒤 |

괄호 안은 배경 대비 글자 대비(WCAG AA 4.5:1 이상). 버튼·선택 테두리 같은 비텍스트 요소는 3:1 이상. 구현 후 Review에서 실제 값으로 재확인한다.

### 8.3 크기·반응형

- 좌우 여백 `max(1rem, env(safe-area-inset-left))`.
- 버튼·라디오 라벨·팔레트 칸 `min-width/min-height: 44px`.
- 도구 줄·팔레트는 CSS 그리드(`grid-template-columns: repeat(6, 1fr); gap: 6px`). 데스크톱 패널 도구는 `repeat(3, 1fr)`.
- `:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }` — 캔버스 포함.
- 저장 결과 이미지 `image-rendering: pixelated`(구형 대비 `crisp-edges` 먼저 선언).

### 8.4 움직임

- 버튼 hover/선택 색 전환 `transition: background-color 120ms` 정도만. 큰 애니메이션 없음.
- `@media (prefers-reduced-motion: reduce)`: 모든 `transition`·`animation`을 `none`. 대화상자 열기 효과도 없음.

---

## 9. 접근성 정리

- 도구 버튼: 이름(보이는 글자 또는 `aria-label`) + `aria-pressed`. 툴바는 Tab 한 번으로 들어가 버튼마다 Tab 이동(로빙 탭인덱스는 이번 범위 밖 — 버튼 수가 적음).
- 팔레트 버튼: `aria-label="이름 #hex"` + `aria-pressed`. 사용자 색은 "사용자 색 #hex".
- 격자선 토글: `aria-pressed`.
- 결과 알림(`#status-live`, polite): 저장("256×256 PNG로 저장했어요"), 전체 지우기("그림을 모두 지웠어요. Ctrl+Z로 되돌릴 수 있어요"), 실행 취소/다시 실행("실행 취소함", 더 없으면 버튼 비활성화로 표시), 스포이트("다홍을 골랐어요" / "빈 칸이에요"), 도구·색 변경.
- 드래그로 칠하는 동안에는 알리지 않는다(소음 방지).
- 대화상자: `showModal()`로 포커스 가두기, 닫히면 "전체 지우기" 버튼으로 포커스 복귀.
- 색만으로 정보를 전달하지 않는다(선택 표시에 체크·테두리, 도구에 글자).

---

## 10. 블로그 임베드 계획 (Embed 단계 메모 — 지금은 수정하지 않음)

### 10.1 `app.json`

```json
{
  "title": "도트 공방",
  "description": "16×16 칸에 점을 찍어 픽셀 아트를 그리고 PNG로 저장하는 에디터. 마우스·터치·키보드로 그릴 수 있어요.",
  "preview": "preview.svg",
  "previewAlt": "도트 공방 미리보기: 체커보드 위에 16×16 픽셀로 그린 작은 화분",
  "previewWidth": 320,
  "previewHeight": 320,
  "order": 2
}
```

### 10.2 미리보기: 정적 SVG 추천

- 두배로와 같은 이유(가볍고, 입력 충돌 없고, `alt` 하나로 접근성 해결)로 iframe 대신 `preview.svg`.
- 내용: 320×320, 20px 칸 16×16. 체커보드(`#ffffff`/`#e6e8eb`) 위에 팔레트 색으로 그린 **작은 화분**(밤색 화분, 숲·새싹 잎, 진달래 꽃 하나) + 옅은 격자선. 고유 그림이며 기존 캐릭터를 쓰지 않는다.
- `shape-rendering="crispEdges"`, `<title>`, `role="img"`, `aria-label` 포함. 외부 글꼴·이미지 참조 없음.

### 10.3 빌드

- `scripts/build.js`는 이미 `apps/*`를 `dist/apps/`로 복사하고(`briefs`·`test`·`spec.md`·`review.md`·`app.json` 제외), `app.json`이 있는 폴더를 `order` 순으로 카드로 만든다. **`build.js` 수정은 필요 없다.**
- 단, 카드의 행동 문구가 `플레이하기 →`로 고정되어 있어 에디터에는 어색하다. 12절 Q6에서 결정한다(바꾸려면 `app.json`에 선택 필드 `cta`를 받도록 `renderAppCard` 한 줄 수정).

---

## 11. 검증 계획 (Review 단계)

### 11.1 로직 테스트 (`test/editor.test.js`, `node --test apps/pixel-art/test/`)

격자·칠하기:

1. `createGrid()` → 길이 256, 모두 `null`, `isEmpty` true.
2. `setPixel` 후 `getPixel`이 그 색. 원래 격자는 불변.
3. `setPixel` 같은 값 → 같은 객체(`===`). 범위 밖(−1, 16) → 같은 객체.
4. `normalizeColor`: `#ABC`→`#aabbcc`, `#FF00aa`→`#ff00aa`, `red`/`#12345`/`""`/`null` → `null`.

선 보간:

5. `linePoints(0,0,0,0)` → 점 하나.
6. 가로·세로·45° 대각선: 양 끝 포함, 개수 = max(|dx|,|dy|)+1.
7. 가파른 선 `(0,0)→(3,10)`, 역방향 `(10,3)→(0,0)`: 연속(인접 점 간 x·y 차가 각각 1 이하), 시작점부터 순서.
8. `drawLine`이 범위 밖 끝점 `(-5,8)→(20,8)`에서 행 8 전체(16칸)만 칠하고 예외 없음.

채우기·스포이트:

9. 빈 격자 `floodFill(0,0,c)` → 256칸 모두 c.
10. 닫힌 사각형 테두리 안쪽만 채워짐, 바깥은 그대로.
11. 대각선으로만 닿은 칸은 채워지지 않음(4방향).
12. 같은 색으로 채우기 → 같은 객체.
13. 색 칸 위 채우기는 같은 색으로 연결된 영역만 바뀜.

기록:

14. `record` → `undo` → `redo` 왕복이 원래 격자들과 같음.
15. `undo` 뒤 새 `record` → `future` 비워짐, `canRedo` false.
16. 101번 기록 → `past` 길이 100(가장 오래된 것 버림).
17. 같은 격자 `record` → 기록 불변. 빈 기록에서 `undo`/`redo` → 그대로.

PNG·기타:

18. `toRGBA(grid, 1)` → 16×16, 데이터 길이 1024, 빈 칸 알파 0, `#ef6b4b` 칸 = `[239,107,75,255]`.
19. `toRGBA(grid, 16)` → 256×256, (x,y) 칸의 블록 16×16 전체가 같은 색, 이웃 블록과 섞이지 않음(경계 픽셀 확인). `scale` 0·1.5 → 예외.
20. `pointerToCell`: 경계값(0 → 0, width−0.01 → 15, width → 16, 음수 → −1), 표시 크기가 바뀌어도 비율대로.
21. `moveCursor`: 각 키, 가장자리 정지, 모르는 키 → `null`.
22. `addRecentColor`: 앞 추가, 중복 이동, 최대 6개, 팔레트 색 무시.
23. `fileName(new Date(2026, 11, 3, 9, 5, 7), 256)` → `pixel-art-20261203-090507-256px.png`.
24. `serialize`→`deserialize` 왕복. `deserialize`가 잘못된 JSON·`v`/`size` 불일치·길이 255·`"#zzzzzz"`에 `null`, 대문자 색은 정규화.
25. `PALETTE`: 16개, 모두 정규화된 hex, 중복 없음, 이름 중복 없음.

### 11.2 브라우저 확인 항목

| 항목 | 확인 내용 |
|---|---|
| 마우스 | 클릭 한 칸, 드래그 연속 칠하기, 오른쪽 버튼 드래그 지우기(메뉴 안 뜸), 호버 미리보기 |
| 빠른 드래그 | 대각선·곡선을 빠르게 그어도 칸 빠짐 없음, 캔버스 밖으로 나갔다 들어와도 경계까지 이어짐 |
| 터치 | 모바일 에뮬레이션(터치)에서 탭·드래그, 캔버스 위 드래그 시 페이지 스크롤·확대·당겨서 새로고침 없음, 캔버스 밖은 스크롤 정상, 두 손가락은 그림을 망치지 않음 |
| 도구 | 지우개, 채우기(닫힌 영역), 스포이트(자동 복귀·빈 칸 알림), 실행 취소/다시 실행(버튼·단축키, 한 획 단위), 전체 지우기 확인·취소·되돌리기 |
| 팔레트 | 16색 선택 표시(테두리+체크+`aria-pressed`), 사용자 색 고르기, 최근 색 6개 제한 |
| PNG 저장 | 배율별 실제 파일 크기(16/128/256/512px), 투명 배경 유지(이미지 뷰어·체커 배경에서 확인), 가장자리 번짐 없음, 파일 이름 규칙, 결과 이미지 미리보기·안내문 표시, 빈 그림 저장 |
| 375px / 360px 모바일 | 가로 스크롤 없음, 캔버스가 폭에 맞게 축소, 모든 터치 대상 44px 이상 |
| 데스크톱 | 2열 배치, 캔버스 최대 32rem, 창 크기 바꿀 때 캔버스 선명도 유지(흐림 없음) |
| 다크 모드 | OS 설정·블로그에서 고른 `theme` 반영, 토글 동작, 첫 로드 깜빡임 없음, 그림 색은 테마와 무관, 체커·격자선 테마별로 보임, 글자 대비 AA |
| 새로고침 | 그림·현재 색·도구·배율·격자선·최근 색 유지. `localStorage`를 망가뜨린 값으로 바꿔도 오류 없이 빈 캔버스 |
| 키보드 | Tab으로 모든 컨트롤 도달·포커스 보임, 캔버스에서 방향키·Space·Shift+방향키로 그리기, 단축키(영문·한글 자판), 커서 위치 낭독 |
| 스크린리더 | 도구·색 이름과 눌림 상태, 저장·지우기·실행 취소 결과 낭독 |
| 동작 줄이기 | `prefers-reduced-motion: reduce`에서 전환 효과 없음 |
| 콘솔 | 오류·경고 없음 |
| 규칙 준수 | 외부 라이브러리·CDN·절대 경로(`/`로 시작) 없음, `npm run build` 성공, `dist/apps/pixel-art/`에 `briefs`·`test`·`spec.md`·`review.md`·`app.json` 없음, 메인 페이지에 카드 2개(두배로 다음) |

---

## 12. 사용자에게 확인받을 질문 (각각 추천안)

1. **앱 이름**: "도트 공방"으로 할까요? (다른 후보: "콕콕 도트", "점 하나") — 추천: **도트 공방**
2. **팔레트 분위기**: 2.4절의 "무채색 4 + 따뜻한 색 5 + 자연색 3 + 차가운 색 4" 16색으로 괜찮을까요? (대안: 파스텔 16색, 어두운 레트로풍 16색) — 추천: **2.4절 그대로**
3. **추가 도구 범위**: 펜·지우개 외에 채우기, 스포이트, 실행 취소/다시 실행(100단계), 전체 지우기(확인 후, 되돌리기 가능)를 모두 넣을까요? (최소안: 펜·지우개·전체 지우기만) — 추천: **모두 넣음**
4. **PNG 저장 배율**: 1×·8×·16×·32× 중 고르게 하고 기본 16×(256px)로 할까요? (대안: 16× 고정) — 추천: **선택식, 기본 16×**
5. **자동 저장**: 그리던 그림을 `localStorage`에 저장해 새로고침해도 남길까요? — 추천: **예**
6. **블로그 카드 버튼 문구**: 지금 카드 문구가 "플레이하기 →"로 고정입니다. 에디터에 맞게 "그려 보기 →"로 바꾸려면 `app.json`에 `cta` 필드를 받도록 `build.js`를 한 줄 고쳐야 합니다(두배로는 기본값 유지). — 추천: **`cta` 추가해 "그려 보기 →"**

### 12.1 사용자 결정 (2026-12-03)

- 이름: **도트 공방**
- 도구: 펜·지우개 + 채우기, 스포이트, 실행 취소/다시 실행(100단계), 전체 지우기(확인 후, 되돌리기 가능) **모두 넣기**
- 팔레트: 직접 구성한 **16색 + 사용자 색 고르기**(최근 사용자 색 6개 기억)
- 카드 문구: `app.json`에 `cta` 필드를 받도록 `build.js`를 고친다(없으면 "플레이하기 →"). 도트 공방은 "그려 보기 →". 이 수정은 **Embed 단계**에서 한다.
- PNG 배율(1×·8×·16×·32×, 기본 16×)과 `localStorage` 자동 저장은 추천안대로 한다.
