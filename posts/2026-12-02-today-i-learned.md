---
title: 오늘 배운 것
date: 2026-12-02 18:00
description: 클로드 코드로 블로그를 만들면서 알게 된 HTML, CSS, JavaScript의 역할을 정리했습니다.
tags: [HTML, CSS, JavaScript, 클로드코드]
draft: false
---

오늘은 클로드 코드와 함께 프레임워크 없이 블로그를 만들어 봤습니다.
직접 만들어 보니 웹 페이지를 이루는 세 가지 언어가 각자 무슨 일을 하는지 더 또렷하게 보였습니다.

한 문장으로 줄이면 이렇습니다.

> **HTML은 뼈대, CSS는 옷, JavaScript는 움직임.**

## HTML — 내용과 구조

HTML은 페이지에 **무엇이 있는지**를 알려 줍니다.
제목, 문단, 목록, 링크 같은 내용을 태그로 감싸서 각 부분이 어떤 의미인지 표시합니다.

```html
<article class="post">
  <h1 class="post-title">오늘 배운 것</h1>
  <p>본문 내용...</p>
</article>
```

이번에 배운 점:

- `<div>`만 쓰기보다 `<header>`, `<main>`, `<article>`, `<footer>`처럼 **의미 있는 태그**를 쓰면 구조가 읽기 쉬워지고, 화면 낭독기 같은 보조 기기도 페이지를 더 잘 이해합니다.
- `<meta name="viewport">` 한 줄이 있어야 모바일에서 화면이 제대로 보입니다.
- 마크다운으로 쓴 글도 결국 HTML로 바뀌어야 브라우저에 보입니다. 이 블로그에서는 `scripts/markdown.js`가 그 변환을 맡습니다.

## CSS — 모양과 배치

CSS는 HTML이 **어떻게 보일지**를 정합니다.
색, 글꼴, 여백, 배치가 모두 CSS의 몫입니다.

```css
.post-title {
  color: var(--accent);
  font-size: 2rem;
}
```

이번에 배운 점:

- **CSS 변수**(`--accent` 같은 것)로 색을 한곳에 모아 두면 다크 모드를 만들기 쉽습니다. 다크 모드에서는 변수 값만 바꾸면 됩니다.
- **미디어 쿼리**(`@media`)로 화면 폭에 따라 다른 스타일을 줄 수 있습니다. 작은 화면을 먼저 기준으로 만들고 큰 화면을 덧붙이는 방식을 *모바일 우선*이라고 합니다.
- 한글은 `word-break: keep-all`을 주면 단어 중간에서 줄이 끊기지 않아 훨씬 읽기 편합니다.
- 제목 색 하나를 바꾸는 데도 HTML은 건드리지 않고 CSS 한 줄만 고치면 됐습니다. 역할이 나뉘어 있다는 게 이런 뜻이었습니다.

## JavaScript — 동작과 상호작용

JavaScript는 페이지가 **무엇을 할지**를 정합니다.
버튼을 눌렀을 때 반응하거나, 정보를 기억하거나, 내용을 바꾸는 일을 합니다.

```js
button.addEventListener('click', function () {
  const next = current() === 'dark' ? 'light' : 'dark';
  apply(next);
  localStorage.setItem('theme', next);
});
```

이번에 배운 점:

- 다크 모드 버튼은 JavaScript가 `<html>`의 `data-theme` 속성을 바꾸고, 그러면 CSS가 그에 맞는 색을 보여 주는 식으로 동작합니다. **JavaScript와 CSS가 함께 일하는 것**입니다.
- `localStorage`에 선택을 저장해 두면 다음에 방문해도 같은 테마가 유지됩니다.
- JavaScript는 브라우저 밖에서도 쓸 수 있습니다. 이 블로그의 빌드 스크립트는 **Node.js**로 실행되는 JavaScript로, 마크다운 파일을 읽어 HTML 파일을 만들어 냅니다.

## 한눈에 보기

| 언어 | 역할 | 이 블로그에서 맡은 일 |
| :--- | :--- | :--- |
| HTML | 내용과 구조 | 페이지 틀(`src/templates/`) |
| CSS | 모양과 배치 | 글꼴, 색, 다크 모드, 모바일 화면(`src/css/style.css`) |
| JavaScript | 동작 | 다크 모드 버튼(`src/js/theme.js`), 빌드(`scripts/`) |

## 마치며

프레임워크 없이 만들어 보니 세 언어의 경계가 분명하게 보였습니다.
구조는 HTML에, 모양은 CSS에, 동작은 JavaScript에 맡기면 무엇을 고쳐야 할지 찾기도 쉬워집니다.
다음에는 글 목록에 태그별로 모아 보는 기능을 추가해 보고 싶습니다.
