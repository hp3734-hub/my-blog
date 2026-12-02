'use strict';

/**
 * 다크 모드 토글.
 * 초기 테마는 layout.html <head>의 인라인 스크립트가 이미 정해 두었다.
 * 여기서는 버튼 동작, 선택 저장, OS 설정 변경 반영만 담당한다.
 */
(function () {
  const STORAGE_KEY = 'theme';
  const root = document.documentElement;
  const button = document.querySelector('.theme-toggle');
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  function getSaved() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function current() {
    return root.getAttribute('data-theme') || (media.matches ? 'dark' : 'light');
  }

  function apply(theme) {
    root.setAttribute('data-theme', theme);
    if (button) {
      button.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
    }
  }

  apply(current());

  if (button) {
    button.addEventListener('click', function () {
      const next = current() === 'dark' ? 'light' : 'dark';
      apply(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch (e) {
        // 저장할 수 없는 환경(사생활 보호 모드 등)에서는 이번 방문에만 적용
      }
    });
  }

  // 사용자가 직접 고른 적이 없으면 OS 설정 변경을 따라간다
  media.addEventListener('change', function (event) {
    if (!getSaved()) apply(event.matches ? 'dark' : 'light');
  });
})();
