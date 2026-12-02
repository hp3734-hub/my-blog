# CLAUDE.md

이 파일은 이 저장소에서 작업하는 Claude Code에게 프로젝트 맥락과 규칙을 알려준다.

## 프로젝트 개요

마크다운(`.md`) 파일로 작성한 글을 정적 블로그 웹사이트로 변환하는 프로젝트.

- **프레임워크·라이브러리 없음**: 순수 HTML, CSS, JavaScript(바닐라)로만 구현한다.
- React, Vue, Tailwind, Bootstrap, marked.js, highlight.js 등 외부 패키지나 CDN을 추가하지 않는다. 필요한 기능은 직접 구현한다.
- 빌드 스크립트는 Node.js 내장 모듈(`fs`, `path`, `http`)만 사용한다. `package.json`에 `dependencies`를 두지 않는다.

## 디렉터리 구조

```
my-blog/
├── posts/            # 마크다운 원고 (글 하나 = 파일 하나)
│   └── 2026-12-02-hello-world.md
├── src/
│   ├── templates/    # HTML 템플릿 (layout.html, post.html, index.html)
│   ├── css/
│   │   └── style.css # 전체 스타일 (CSS 변수로 테마 관리)
│   └── js/
│       └── theme.js  # 다크 모드 토글 등 클라이언트 스크립트
├── scripts/
│   ├── build.js      # posts/*.md → dist/*.html 변환
│   ├── markdown.js   # 직접 구현한 마크다운 파서
│   └── serve.js      # 로컬 미리보기 서버
├── dist/             # 빌드 결과물 (git에 커밋하지 않음)
└── CLAUDE.md
```

## 명령어

```powershell
npm run build    # = node scripts/build.js, dist/ 생성
npm run serve    # = node scripts/serve.js, 빌드 후 http://localhost:3000 미리보기 (posts/, src/ 변경 시 자동 재빌드)
```

- `npm install`은 필요 없다 (의존성 없음). Node.js 18 이상.
- 사이트 제목·설명은 `scripts/build.js` 상단의 `SITE` 상수에서 바꾼다.
- 템플릿은 `{{key}}` 자리표시자를 쓰며, 값의 HTML 이스케이프는 `build.js`에서 처리한다. 없는 키를 쓰면 빌드가 실패한다.

## 배포

- GitHub 저장소: `hp3734-hub/my-blog` (공개), 사이트: https://hp3734-hub.github.io/my-blog/
- `main`에 push하면 `.github/workflows/deploy.yml`이 `node scripts/build.js`로 빌드해 `dist/`를 GitHub Pages에 배포한다. `dist/`는 커밋하지 않는다.
- 사이트가 `/my-blog/` 하위 경로에서 서비스되므로, 템플릿의 링크·리소스 경로는 항상 `{{root}}` 기준 상대 경로로 쓴다 (`/`로 시작하는 절대 경로 금지).
- 커밋 작성자 이메일은 GitHub noreply 주소를 쓴다 (저장소 로컬 git 설정).

## 글 작성 형식

각 마크다운 파일은 맨 위에 front matter를 둔다.

```markdown
---
title: 글 제목
date: 2026-12-02
description: 목록과 메타 태그에 쓰일 한 줄 요약
tags: [javascript, css]
draft: false
---

본문...
```

- 파일명은 `YYYY-MM-DD-slug.md` 형식. 결과 URL은 `/posts/slug.html`.
- `draft: true`인 글은 빌드에서 제외한다.
- 목록 페이지는 날짜 내림차순으로 정렬한다. 같은 날 글이 여럿이면 `date: 2026-12-02 18:00`처럼 시각을 붙여 순서를 정한다 (시각은 화면에 표시되지 않음). 파일 생성 시각은 빌드 환경마다 달라서 정렬에 쓰지 않는다.

## 마크다운 파서 (`scripts/markdown.js`)

직접 구현하며, 최소한 다음을 지원한다.

- 제목 `#`~`######` (자동 `id` 부여 → 목차·앵커 링크용)
- 문단, 줄바꿈, `**굵게**`, `*기울임*`, `~~취소선~~`, `` `인라인 코드` ``
- 링크 `[text](url)`, 이미지 `![alt](src)`
- 순서/비순서 목록(중첩 포함), 인용문 `>`, 수평선 `---`
- 펜스 코드 블록 ```` ```lang ```` → `<pre><code class="language-lang">`
- 표(GFM 테이블)

규칙:
- 코드 블록과 인라인 코드 안의 내용은 마크다운으로 해석하지 않는다.
- 본문 텍스트는 반드시 HTML 이스케이프(`& < > " '`)한 뒤 변환한다.
- 파서는 순수 함수(`parse(markdown) → html`)로 유지해 테스트하기 쉽게 한다.

## 디자인 원칙

**깔끔하고 읽기 좋게** — 장식보다 가독성이 우선이다.

- 본문 폭: `max-width: 70ch` 내외, 가운데 정렬
- 글꼴: 시스템 폰트 스택 (한글 우선)
  `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif`
- 본문 `font-size: 1.0625rem`~`1.125rem`, `line-height: 1.75`, 한글 줄바꿈은 `word-break: keep-all`
- 코드는 고정폭 폰트, 코드 블록은 가로 스크롤(`overflow-x: auto`) — 화면을 넘치지 않게
- 색은 절제해서 사용: 배경·본문·보조 텍스트·강조색(링크) 정도
- 여백은 `rem` 단위의 일관된 간격 스케일 사용
- 애니메이션은 최소화하고 `prefers-reduced-motion`을 존중한다

## 다크 모드

- 모든 색은 `:root`의 CSS 변수로 정의하고, 컴포넌트에서는 변수만 참조한다 (하드코딩 금지).
- 기본값은 OS 설정(`prefers-color-scheme`)을 따른다.
- 헤더의 토글 버튼으로 수동 전환하며, 선택은 `localStorage`에 저장한다.
- 테마는 `<html data-theme="light|dark">` 속성으로 적용한다.
- **깜빡임 방지**: 테마를 결정하는 작은 인라인 스크립트를 `<head>` 안, CSS 로드 전에 둔다.
- 다크 모드에서도 대비 비율 WCAG AA(본문 4.5:1) 이상을 유지한다. 순수 검정(`#000`) 대신 약간 밝은 어두운 배경을 쓴다.

```css
:root {
  --bg: #ffffff; --text: #1f2328; --muted: #656d76;
  --accent: #0969da; --border: #d0d7de; --code-bg: #f6f8fa;
}
[data-theme="dark"] {
  --bg: #0d1117; --text: #e6edf3; --muted: #8d96a0;
  --accent: #4493f8; --border: #30363d; --code-bg: #161b22;
}
```

## 반응형 / 모바일

- **모바일 우선**으로 작성하고 `min-width` 미디어 쿼리로 넓은 화면을 확장한다.
- 모든 페이지에 `<meta name="viewport" content="width=device-width, initial-scale=1">`.
- 좌우 여백은 모바일에서 최소 `1rem`, 이미지는 `max-width: 100%; height: auto`.
- 표는 래퍼로 감싸 가로 스크롤 처리한다.
- 터치 대상(버튼, 링크)은 최소 44×44px.
- 360px 폭에서도 가로 스크롤이 생기지 않아야 한다.

## HTML / 접근성 규칙

- 시맨틱 태그 사용: `<header>`, `<nav>`, `<main>`, `<article>`, `<time datetime>`, `<footer>`
- `<html lang="ko">`, 각 페이지에 고유한 `<title>`과 `<meta name="description">`
- 다크 모드 토글 버튼에 `aria-label`, 이미지에 `alt`
- 키보드 포커스가 보이도록 `:focus-visible` 스타일 유지

## 코드 스타일

- JavaScript: ES 모듈 또는 CommonJS 중 하나로 통일, `const`/`let` 사용, 세미콜론 사용, 들여쓰기 2칸
- CSS: 단일 `style.css`, 클래스명은 소문자 케밥 케이스(`post-meta`)
- 함수는 작고 하나의 일만 하도록 유지하고, 파서 같은 복잡한 로직에는 짧은 주석을 단다
- 사용자에게 보이는 텍스트와 주석은 한국어로 작성한다

## 작업 시 확인할 것

변경 후에는 다음을 확인한다.

1. `node scripts/build.js`가 오류 없이 끝나는가
2. 라이트/다크 모드 양쪽에서 글이 잘 읽히는가
3. 모바일 폭(375px)과 데스크톱 폭에서 레이아웃이 깨지지 않는가
4. 외부 라이브러리나 CDN 링크가 추가되지 않았는가
