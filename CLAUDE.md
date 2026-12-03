## 프로젝트 개요
마크다운 기반 블로그 + 미니 웹앱 포트폴리오, HTML, CSS, JavaScript만 사용.

## 작업 사이클
사용자가 웹앱 주제를 요청하면 다음 순서로 진행한다.

1. Plan - 서브에이전트를 만들어 계획을 작성한다. 어떤 웹앱을 만들지, 파일 구조는 어떻게 할지 정리한다. 작성한 계획은 spec.md로 저장하며, 사용자 승인을 받는다.

2. Build - 서브에이전트를 만들어 구현한다. 웹앱은 /apps/{앱이름}/폴더에 독립적으로 만든다. 블로그의 다른 파일은 건드리지 않는다.

3. Review - 별도 서브에이전트를 만들어 검증한다. 브라우저에서 정상 동작하는지, 코드에 문제가 없는지 확인하고 review.md를 작성한다. 문제가 있으면 수정한다.

4. Embed - 블로그 메인 페이지(index.html)에 웹앱 카드를 추가한다. 카드에는 제목, 설명, 미리보기 이미지 또는 iframe을 넣는다. 깃 커밋한다.

## 서브에이전트 규칙
- 서브에이전트에게 작업을 넘길 때 전용 지침 파일(.md)을 만들어 전달한다.
- Build 서브에이전트와 Review 서브에이전트는 반드시 분리한다.
- 서브에이전트는 지침 파일에 명시된 범위만 수정한다.

## 웹앱 규칙
- 모든 웹앱은 /apps/{앱이름}/폴더 안에 자체 완결된다.
- 외부 라이브러리 사용을 최소화한다. CDN은 허용한다.
- 모바일에서도 사용할 수 있어야 한다.
- 모든 웹앱은 블로그의 색상 팔레트를 따른다. `src/css/style.css`의 CSS 변수를 참조할 것.
- 웹앱에 사용법 안내 문구를 반드시 포함한다.

## 블로그 빌드·배포 (핵심)
- `npm run build`: `posts/*.md` → `dist/` 생성. `npm run serve`: 빌드 후 http://localhost:3000 미리보기. `npm install` 불필요(의존성 없음, Node.js 내장 모듈만 사용).
- 구조: `posts/`(글), `src/templates/`(layout·post·index 틀), `src/css/style.css`, `src/js/theme.js`, `scripts/`(build·markdown·serve).
- 메인 페이지는 `src/templates/index.html`과 `scripts/build.js`가 만든다. `dist/`는 빌드 결과물이라 직접 고치지 않고 커밋하지 않는다.
- 빌드는 `apps/`를 `dist/apps/`로 복사한다(`briefs/`·`test/`·`spec.md`·`review.md`·`app.json` 제외). 메인 페이지 카드는 각 앱의 `app.json`(title, description, preview, previewAlt, order, 선택 `cta` 버튼 문구)으로 만든다.
- 배포: `main`에 push하면 `.github/workflows/deploy.yml`이 GitHub Pages(https://hp3734-hub.github.io/my-blog/)에 배포한다.
- 사이트가 `/my-blog/` 하위 경로에서 서비스되므로 링크·리소스는 상대 경로로 쓴다(템플릿은 `{{root}}` 기준, `/`로 시작하는 절대 경로 금지).
- 글 파일명은 `YYYY-MM-DD-slug.md`, 맨 위에 front matter(`title`, `date`, `description`, `tags`, `draft`). 같은 날 글은 `date: 2026-12-02 18:00`처럼 시각으로 순서를 정한다.
- 색은 `style.css`의 CSS 변수로만 지정한다(라이트/다크 테마). 변경 후 라이트·다크, 모바일(375px)·데스크톱에서 확인한다.

## 규칙
- 승인 없이 구현을 시작하지 않는다.
- 막히면 사용자에게 알린다.
