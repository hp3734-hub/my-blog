# Codex 리뷰 지침: my-blog 프로젝트 전체 코드 리뷰

너는 이 프로젝트의 **외부 리뷰어(Codex)**다. 코드를 고치지 말고, 문제를 찾아 보고서 한 개를 작성한다. 수정은 Claude가 한다.

## 리뷰 대상

- 블로그 빌드: `scripts/build.js`, `scripts/markdown.js`, `scripts/serve.js`, `src/templates/*.html`, `src/css/style.css`, `src/js/theme.js`, `.github/workflows/deploy.yml`, `package.json`
- 웹앱 1 "두배로": `apps/merge-tiles/` (`index.html`, `style.css`, `game.js`, `main.js`, `test/`)
- 웹앱 2 "도트 공방": `apps/pixel-art/` (`index.html`, `style.css`, `editor.js`, `main.js`, `test/`)
- 프로젝트 규칙: `CLAUDE.md`

## 기존 평가 (먼저 읽기)

- `apps/merge-tiles/review.md`, `apps/pixel-art/review.md`: 이전 Review 에이전트의 결과다. 여기서 이미 지적되고 고쳐진 문제는 반복하지 않는다.
- 각 앱의 `spec.md`: 승인된 계획서. "사용자 결정" 절은 의도된 동작이다.

## 무엇을 찾을지 (코덱스 관점의 추가 발견)

- 실제 버그: 경계 조건, 상태 불일치, 저장 데이터 복원, 이벤트 누수, 경쟁 상태
- 보안: 마크다운 파서의 XSS(링크 `javascript:` 등, HTML 이스케이프 누락), `serve.js`의 경로 순회
- 빌드 정확성: 상대 경로, 제외 목록, 템플릿 오류 처리
- CLAUDE.md 규칙 위반, 특히 최근 추가된 두 규칙:
  - 웹앱은 블로그 팔레트(`src/css/style.css`의 CSS 변수)를 따른다
  - 웹앱에 사용법 안내 문구를 반드시 포함한다
- 접근성, 모바일(375px) 문제 중 코드에서 명확히 확인되는 것
- 테스트가 놓치는 중요한 케이스

## 권한과 범위 (엄수)

- 파일 쓰기는 프로젝트 루트의 `codex-review.md` **하나만** 만든다. 다른 파일은 만들거나 고치거나 지우지 않는다.
- 실행해도 되는 것: 파일 읽기, `node --test apps/merge-tiles/test/ apps/pixel-art/test/`, `node scripts/build.js`(dist/ 재생성은 허용), 임시 검증용 `node -e` 스니펫.
- 금지: git 쓰기 명령(add/commit/push/reset/checkout 등), 파일 삭제, 패키지 설치, 네트워크 접근, `.claude/` 폴더 수정.

## codex-review.md 형식 (한국어)

1. **요약**: 전체 평가 한 단락, 심각도별 개수
2. **문제 목록**: 심각도(높음·중간·낮음) 순. 각 항목에:
   - ID (예: CX-1)
   - 심각도, 위치(파일:줄)
   - 문제 설명과 재현 방법(가능하면 실행한 명령과 결과)
   - 기대 동작, 제안 수정
   - 기존 review.md와의 관계(새 발견 / 기존 지적의 보완)
3. **확인했지만 문제 없음**: 살펴본 주요 영역과 근거 (짧게)
4. **참고 사항**: 문제는 아니지만 개선 여지가 있는 점

추측은 문제 목록에 올리지 않는다. 코드에서 명확히 확인했거나 실행으로 재현한 것만 적는다. 불확실한 것은 "참고 사항"에 둔다.

## 완료 보고

최종 답변은 한국어로 짧게: 심각도별 개수와 각 문제의 한 줄 요약.
