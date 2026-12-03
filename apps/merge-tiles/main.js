'use strict';

/**
 * 두배로 — 화면 렌더링, 입력(키보드·스와이프), 저장, 알림.
 * 규칙 계산은 모두 game.js(window.MergeTiles)에 맡긴다.
 */
(function () {
  const G = window.MergeTiles;
  if (!G) return;

  const BEST_KEY = 'merge-tiles:best';
  const STATE_KEY = 'merge-tiles:state';
  const THEME_KEY = 'theme';
  const SWIPE_MIN = 24;       // 스와이프로 인정할 최소 거리(px)
  const SWIPE_RATIO = 1.2;    // 주축이 부축보다 이 배수 이상 커야 함
  const REMOVE_DELAY = 150;   // 합쳐진 원본 제거 대기(ms), transitionend보다 늦으면 이 타이머로

  const root = document.documentElement;
  const board = document.querySelector('.board');
  const layer = document.querySelector('.tile-layer');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const deltaLayer = document.querySelector('.score-delta-layer');
  const newGameButton = document.querySelector('.new-game');
  const message = document.querySelector('.board-message');
  const messageTitle = document.getElementById('message-title');
  const messageText = document.getElementById('message-text');
  const messageActions = document.querySelector('.message-actions');
  const statusLive = document.getElementById('status-live');
  const alertLive = document.getElementById('alert-live');
  const themeButton = document.querySelector('.theme-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let state = null;
  let best = 0;
  let bestAtStart = 0;        // 이번 판 시작 시점의 최고 점수(경신 알림 판단용)
  let bestAnnounced = false;
  let messageKind = null;     // 'win' | 'over' | null
  const tileEls = new Map();  // 타일 id → DOM
  let pending = [];           // 합쳐지러 가는 중인 원본 { el, timer }

  // ---------- 저장소 (접근 실패는 조용히 무시) ----------

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      // 저장할 수 없는 환경에서는 메모리 값만 쓴다
    }
  }

  function loadBest() {
    const n = Number(storageGet(BEST_KEY));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function saveState() {
    storageSet(STATE_KEY, G.serialize(state));
  }

  function loadState() {
    const raw = storageGet(STATE_KEY);
    if (!raw) return null;
    const restored = G.deserialize(raw);
    if (!restored || restored.over || G.emptyCells(restored).length === restored.size * restored.size) {
      return null;
    }
    return restored;
  }

  // ---------- 표시 도우미 ----------

  function formatNumber(n) {
    return n.toLocaleString('ko-KR');
  }

  // 같은 문구가 연달아 와도 읽히도록 비운 뒤 다음 프레임에 넣는다
  function announce(el, text) {
    el.textContent = '';
    window.requestAnimationFrame(function () {
      el.textContent = text;
    });
  }

  function updateScores() {
    scoreEl.textContent = formatNumber(state.score);
    bestEl.textContent = formatNumber(best);
  }

  function showDelta(gained) {
    const span = document.createElement('span');
    span.className = 'score-delta';
    span.textContent = '+' + formatNumber(gained);
    deltaLayer.appendChild(span);
    const remove = function () {
      if (span.parentNode) span.parentNode.removeChild(span);
    };
    if (reducedMotion.matches) {
      window.setTimeout(remove, 600);
    } else {
      span.addEventListener('animationend', remove);
      window.setTimeout(remove, 700);
    }
  }

  // ---------- 타일 DOM ----------

  function setTileValue(el, value) {
    el.dataset.value = String(value);
    el.textContent = String(value);
    const digits = String(value).length;
    el.classList.remove('digits-3', 'digits-4', 'digits-5', 'tile-super');
    if (digits >= 5) el.classList.add('digits-5');
    else if (digits >= 3) el.classList.add('digits-' + digits);
    if (value > G.WIN_VALUE) el.classList.add('tile-super');
  }

  function setTilePosition(el, row, col) {
    el.style.setProperty('--row', String(row));
    el.style.setProperty('--col', String(col));
  }

  function createTileEl(tile, extraClass) {
    const el = document.createElement('div');
    el.className = 'tile';
    if (extraClass) el.classList.add(extraClass);
    setTileValue(el, tile.value);
    setTilePosition(el, tile.row, tile.col);
    // 애니메이션이 끝나면 클래스를 떼어 다음 렌더에 영향이 없게 한다
    // (tile-hide는 tile-pop보다 먼저 끝나므로 무시한다)
    el.addEventListener('animationend', function (event) {
      if (event.animationName !== 'tile-pop' && event.animationName !== 'tile-appear') return;
      el.classList.remove('tile-new', 'tile-merged');
    });
    tileEls.set(tile.id, el);
    layer.appendChild(el);
    return el;
  }

  // 진행 중인 애니메이션을 즉시 최종 상태로 확정한다
  function finishPending() {
    pending.forEach(function (item) {
      window.clearTimeout(item.timer);
      if (item.el.parentNode) item.el.parentNode.removeChild(item.el);
    });
    pending = [];
    layer.querySelectorAll('.tile-new, .tile-merged').forEach(function (el) {
      el.classList.remove('tile-new', 'tile-merged');
    });
  }

  // 상태 전체를 새로 그린다 (첫 로드·새 게임)
  function renderAll() {
    finishPending();
    tileEls.clear();
    layer.textContent = '';
    state.grid.forEach(function (row) {
      row.forEach(function (tile) {
        if (tile) createTileEl(tile, tile.isNew ? 'tile-new' : null);
      });
    });
  }

  // 원본 타일을 목적지로 보낸 뒤 제거한다
  function scheduleRemoval(el) {
    if (reducedMotion.matches) {
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    const item = { el: el, timer: 0 };
    const remove = function () {
      window.clearTimeout(item.timer);
      if (el.parentNode) el.parentNode.removeChild(el);
      pending = pending.filter(function (p) { return p !== item; });
    };
    item.timer = window.setTimeout(remove, REMOVE_DELAY);
    el.addEventListener('transitionend', remove, { once: true });
    pending.push(item);
  }

  // 이동 결과를 기존 DOM을 재사용해 그린다
  function renderMove(events) {
    const leaving = new Set();
    events.merges.forEach(function (m) {
      leaving.add(m.from[0]);
      leaving.add(m.from[1]);
    });

    events.moves.forEach(function (mv) {
      const el = tileEls.get(mv.id);
      if (!el) return;
      setTilePosition(el, mv.to.row, mv.to.col);
      if (leaving.has(mv.id)) {
        el.classList.add('tile-leaving');
        tileEls.delete(mv.id);
        scheduleRemoval(el);
      }
    });

    events.merges.forEach(function (m) {
      createTileEl(m, 'tile-merged');
    });

    if (events.added) createTileEl(events.added, 'tile-new');
  }

  // ---------- 알림 오버레이 ----------

  function makeButton(label, ariaLabel, secondary, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'message-button' + (secondary ? ' is-secondary' : '');
    button.textContent = label;
    button.setAttribute('aria-label', ariaLabel);
    button.addEventListener('click', onClick);
    return button;
  }

  function showMessage(kind) {
    messageKind = kind;
    messageActions.textContent = '';
    let primary;
    if (kind === 'win') {
      messageTitle.textContent = '2048 달성!';
      messageText.textContent = '점수 ' + formatNumber(state.score) + '점';
      primary = makeButton('계속하기', '계속하기', false, continuePlaying);
      messageActions.appendChild(primary);
      messageActions.appendChild(makeButton('새 게임', '새 게임 시작', true, newGame));
    } else {
      messageTitle.textContent = '더 이상 움직일 수 없어요';
      messageText.textContent = '최종 점수 ' + formatNumber(state.score) + '점';
      primary = makeButton('다시 하기', '다시 하기', false, newGame);
      messageActions.appendChild(primary);
    }
    message.hidden = false;
    announce(alertLive, messageTitle.textContent + ' ' + messageText.textContent);
    primary.focus();
  }

  function hideMessage() {
    const wasOpen = messageKind !== null;
    messageKind = null;
    message.hidden = true;
    messageActions.textContent = '';
    if (wasOpen) board.focus({ preventScroll: true });
  }

  function continuePlaying() {
    state = G.continueGame(state);
    saveState();
    hideMessage();
    // 승리와 게임 오버가 동시에 성립했으면 곧바로 오버 알림
    if (state.over) showMessage('over');
  }

  // ---------- 게임 흐름 ----------

  function startRound(newState) {
    state = newState;
    bestAtStart = best;
    bestAnnounced = false;
    renderAll();
    updateScores();
  }

  function newGame() {
    hideMessage();
    startRound(G.createGame(Math.random));
    saveState();
  }

  function handleMove(direction) {
    if (messageKind) return;
    finishPending();
    const result = G.move(state, direction, Math.random);
    if (!result.moved) return;

    state = result.state;
    renderMove(result.events);

    let text = '';
    if (result.gained > 0) {
      showDelta(result.gained);
      text = formatNumber(result.gained) + '점 획득, 현재 ' + formatNumber(state.score) + '점';
    }
    if (state.score > best) {
      best = state.score;
      storageSet(BEST_KEY, String(best));
      if (!bestAnnounced && bestAtStart > 0) {
        bestAnnounced = true;
        text += ', 최고 점수 경신';
      }
    }
    updateScores();
    saveState();
    if (text) announce(statusLive, text);

    if (result.events.justWon && !state.keepPlaying) showMessage('win');
    else if (state.over) showMessage('over');
  }

  // ---------- 키보드 ----------

  const KEY_MAP = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', W: 'up', s: 'down', S: 'down', a: 'left', A: 'left', d: 'right', D: 'right'
  };
  // 한글 자판(ㅈㅁㄴㅇ)에서도 WASD가 동작하도록 물리 키 위치도 본다
  const CODE_MAP = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };

  function isEditable(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }

  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (isEditable(event.target)) return;

    if (event.key === 'Escape' && messageKind === 'win') {
      event.preventDefault();
      continuePlaying();
      return;
    }

    const direction = KEY_MAP[event.key] || CODE_MAP[event.code];
    if (!direction) return;
    // 방향 입력은 페이지 스크롤을 막는다 (오버레이가 떠 있어도 스크롤은 막고 이동만 무시)
    event.preventDefault();
    handleMove(direction);
  }

  // ---------- 스와이프 (포인터 이벤트) ----------

  let swipe = null;

  function onPointerDown(event) {
    if (event.button !== 0 || messageKind) return;
    if (message.contains(event.target)) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try {
      board.setPointerCapture(event.pointerId);
    } catch (e) {
      // 캡처 실패해도 pointerup은 대개 같은 요소에서 온다
    }
  }

  function onPointerUp(event) {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (Math.max(ax, ay) < SWIPE_MIN) return; // 탭은 무시
    if (ax >= ay * SWIPE_RATIO) handleMove(dx > 0 ? 'right' : 'left');
    else if (ay >= ax * SWIPE_RATIO) handleMove(dy > 0 ? 'down' : 'up');
  }

  function onPointerCancel(event) {
    if (swipe && event.pointerId === swipe.id) swipe = null;
  }

  // ---------- 테마 토글 (블로그와 같은 theme 키) ----------

  function currentTheme() {
    return root.getAttribute('data-theme') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    if (themeButton) {
      themeButton.setAttribute('aria-label', theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
    }
  }

  function initTheme() {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(currentTheme());
    if (themeButton) {
      themeButton.addEventListener('click', function () {
        const next = currentTheme() === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        storageSet(THEME_KEY, next);
      });
    }
    // 직접 고른 적이 없으면 OS 설정 변경을 따라간다
    media.addEventListener('change', function (event) {
      const saved = storageGet(THEME_KEY);
      if (saved !== 'light' && saved !== 'dark') applyTheme(event.matches ? 'dark' : 'light');
    });
  }

  // ---------- 시작 ----------

  function init() {
    initTheme();
    best = loadBest();
    const restored = loadState();
    if (restored) {
      if (restored.score > best) {
        best = restored.score;
        storageSet(BEST_KEY, String(best));
      }
      startRound(restored);
    } else {
      startRound(G.createGame(Math.random));
      saveState();
    }

    document.addEventListener('keydown', onKeyDown);
    board.addEventListener('pointerdown', onPointerDown);
    board.addEventListener('pointerup', onPointerUp);
    board.addEventListener('pointercancel', onPointerCancel);
    newGameButton.addEventListener('click', newGame);

    // 승리 알림을 고르기 전에 새로고침했다면 알림을 다시 보여 준다
    if (state.won && !state.keepPlaying) showMessage('win');
  }

  init();
})();
