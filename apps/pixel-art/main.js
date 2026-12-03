'use strict';

/**
 * 도트 공방 — 캔버스 렌더링, 입력(포인터·키보드), PNG 저장, 자동 저장, 알림, 테마 토글.
 * 격자 계산은 모두 editor.js(window.PixelArt)에 맡긴다.
 */
(function () {
  const P = window.PixelArt;
  if (!P) return;

  const DRAWING_KEY = 'pixel-art:drawing';
  const SETTINGS_KEY = 'pixel-art:settings';
  const THEME_KEY = 'theme';
  const SAVE_DELAY = 300;          // 자동 저장 디바운스(ms)
  const COLOR_COMMIT_DELAY = 800;  // 색 고르기 input 이벤트를 최근 색에 넣기까지 기다림(ms)
  const TOOLS = ['pen', 'eraser', 'fill', 'picker'];
  const SCALES = [1, 8, 16, 32];
  const TOOL_NAMES = { pen: '펜', eraser: '지우개', fill: '채우기', picker: '스포이트' };
  const DEFAULT_COLOR = P.PALETTE[0].hex;
  const MAX_CANVAS_REM = 32;       // 캔버스 최대 표시 폭(rem)

  const root = document.documentElement;
  const canvas = document.querySelector('.art-canvas');
  const canvasArea = document.querySelector('.canvas-area');
  const ctx = canvas.getContext('2d');
  const toolButtons = Array.from(document.querySelectorAll('.tool[data-tool]'));
  const undoButton = document.querySelector('[data-action="undo"]');
  const redoButton = document.querySelector('[data-action="redo"]');
  const palette = document.querySelector('.palette');
  const customLabel = document.querySelector('.swatch-custom');
  const colorInput = document.querySelector('.color-input');
  const recentRow = document.querySelector('.recent-row');
  const recentBox = document.querySelector('.recent-colors');
  const currentSwatch = document.querySelector('.current-swatch');
  const currentText = document.getElementById('current-text');
  const scaleInputs = Array.from(document.querySelectorAll('input[name="scale"]'));
  const saveButton = document.querySelector('.save-button');
  const gridButton = document.querySelector('.grid-toggle');
  const clearButton = document.querySelector('.clear-button');
  const dialog = document.querySelector('.confirm-dialog');
  const exportResult = document.querySelector('.export-result');
  const exportImage = document.querySelector('.export-image');
  const statusLive = document.getElementById('status-live');
  const cursorLive = document.getElementById('cursor-live');
  const themeButton = document.querySelector('.theme-toggle');

  // ---------- 상태 ----------

  let grid = P.createGrid();        // 화면에 보이는 격자(획 중에는 아직 기록 전)
  let history = P.createHistory(grid);
  let tool = 'pen';
  let lastDrawTool = 'pen';         // 스포이트 뒤 돌아갈 도구(펜/채우기)
  let color = DEFAULT_COLOR;
  let recent = [];
  let scale = 16;
  let showGrid = true;

  let stroke = null;                // 포인터 획 { id, type, color, last, moved }
  let keyStroke = false;            // Shift+방향키로 긋는 중인지
  let strokeBase = null;            // 획 시작 전 격자
  let cursor = { x: 0, y: 0 };      // 키보드 커서
  let cursorVisible = false;        // 키보드로 포커스했을 때만 커서 테두리
  let pointerFocus = false;
  let hover = null;                 // 마우스 호버 칸

  let themeColors = {};
  let renderQueued = false;
  let saveTimer = 0;
  let colorTimer = 0;
  let exportUrl = null;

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
      // 저장할 수 없는 환경에서는 메모리에서만 동작한다
    }
  }

  function saveNow() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    storageSet(DRAWING_KEY, P.serialize(history.present));
    storageSet(SETTINGS_KEY, JSON.stringify({
      color: color,
      tool: tool,
      scale: scale,
      grid: showGrid,
      recent: recent
    }));
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveNow, SAVE_DELAY);
  }

  function loadDrawing() {
    const raw = storageGet(DRAWING_KEY);
    return raw ? P.deserialize(raw) : null;
  }

  // 설정 값은 하나씩 검증해 틀린 것만 기본값으로 둔다
  function loadSettings() {
    let data = null;
    try {
      data = JSON.parse(storageGet(SETTINGS_KEY) || 'null');
    } catch (e) {
      data = null;
    }
    if (!data || typeof data !== 'object') return;
    const c = P.normalizeColor(data.color);
    if (c) color = c;
    if (TOOLS.indexOf(data.tool) !== -1) tool = data.tool;
    if (SCALES.indexOf(data.scale) !== -1) scale = data.scale;
    if (typeof data.grid === 'boolean') showGrid = data.grid;
    if (Array.isArray(data.recent)) {
      let list = [];
      data.recent.slice().reverse().forEach(function (v) {
        list = P.addRecentColor(list, v);
      });
      recent = list;
    }
  }

  // ---------- 알림 ----------

  // 같은 문구가 연달아 와도 읽히도록 비운 뒤 다음 프레임에 넣는다
  function announce(el, text) {
    el.textContent = '';
    window.requestAnimationFrame(function () {
      el.textContent = text;
    });
  }

  // 받침에 따라 '을'/'를'
  function objectParticle(word) {
    const code = word.charCodeAt(word.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 ? '을' : '를';
    return '을';
  }

  function paletteEntry(hex) {
    for (let i = 0; i < P.PALETTE.length; i += 1) {
      if (P.PALETTE[i].hex === hex) return P.PALETTE[i];
    }
    return null;
  }

  function colorName(hex) {
    const entry = paletteEntry(hex);
    return entry ? entry.name : '사용자 색 ' + hex;
  }

  // ---------- 렌더링 ----------

  function readThemeColors() {
    const s = window.getComputedStyle(root);
    const v = function (name) { return s.getPropertyValue(name).trim(); };
    themeColors = {
      checkerA: v('--checker-a'),
      checkerB: v('--checker-b'),
      gridLine: v('--grid-line'),
      gridLineStrong: v('--grid-line-strong'),
      text: v('--text'),
      bg: v('--bg')
    };
  }

  // 내부 해상도: 쓸 수 있는 CSS 폭 × devicePixelRatio를 16의 배수로 내림(칸이 정수 장치 픽셀).
  // 표시 크기는 "내부 px / devicePixelRatio"로 정확히 맞춰 늘림(보간)이 생기지 않게 하고,
  // 남는 폭은 가운데 정렬로 흡수한다. 부모(.canvas-area) 폭을 기준으로 하므로
  // 캔버스 크기를 바꿔도 ResizeObserver가 다시 불리며 반복되지 않는다.
  function fitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const fontSize = parseFloat(window.getComputedStyle(root).fontSize) || 16;
    const border = (canvas.offsetWidth - canvas.clientWidth) || 2;
    const avail = Math.min((canvasArea.clientWidth || 322) - border, MAX_CANVAS_REM * fontSize);
    const n = Math.max(P.SIZE, Math.floor(avail * dpr / P.SIZE) * P.SIZE);
    if (canvas.width !== n || canvas.height !== n) {
      canvas.width = n;
      canvas.height = n;
    }
    const cssSize = (n / dpr) + 'px';
    if (canvas.style.width !== cssSize) {
      canvas.style.width = cssSize;
      canvas.style.height = cssSize;
    }
    render();
  }

  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    window.requestAnimationFrame(function () {
      renderQueued = false;
      render();
    });
  }

  function render() {
    const n = canvas.width;
    const size = P.SIZE;
    const cell = n / size;
    const half = Math.floor(cell / 2);
    const dpr = window.devicePixelRatio || 1;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;

    // 1) 체커보드(투명 칸), 2) 칠한 칸
    ctx.fillStyle = themeColors.checkerA;
    ctx.fillRect(0, 0, n, n);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const p = grid.pixels[y * size + x];
        const x0 = x * cell;
        const y0 = y * cell;
        if (p) {
          ctx.fillStyle = p;
          ctx.fillRect(x0, y0, cell, cell);
        } else {
          ctx.fillStyle = themeColors.checkerB;
          ctx.fillRect(x0, y0, half, half);
          ctx.fillRect(x0 + half, y0 + half, cell - half, cell - half);
        }
      }
    }

    // 3) 격자선: 장치 픽셀 1px, 4칸마다 조금 진하게
    if (showGrid) {
      for (let i = 1; i < size; i += 1) {
        ctx.fillStyle = i % 4 === 0 ? themeColors.gridLineStrong : themeColors.gridLine;
        ctx.fillRect(i * cell, 0, 1, n);
        ctx.fillRect(0, i * cell, n, 1);
      }
    }

    // 4) 마우스 호버 미리보기
    if (hover && !stroke && hover.x >= 0 && hover.y >= 0 && hover.x < size && hover.y < size) {
      const hx = hover.x * cell;
      const hy = hover.y * cell;
      if (tool === 'pen') {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = color;
        ctx.fillRect(hx, hy, cell, cell);
        ctx.globalAlpha = 1;
      } else {
        const w = Math.max(1, Math.round(dpr));
        ctx.strokeStyle = themeColors.text;
        ctx.lineWidth = w;
        ctx.strokeRect(hx + w / 2, hy + w / 2, cell - w, cell - w);
      }
    }

    // 5) 키보드 커서: 바깥 --text, 안쪽 --bg 두 겹
    if (cursorVisible && document.activeElement === canvas) {
      const w = Math.max(2, Math.round(2 * dpr));
      const cx = cursor.x * cell;
      const cy = cursor.y * cell;
      ctx.lineWidth = w;
      ctx.strokeStyle = themeColors.text;
      ctx.strokeRect(cx + w / 2, cy + w / 2, cell - w, cell - w);
      ctx.strokeStyle = themeColors.bg;
      ctx.strokeRect(cx + w * 1.5, cy + w * 1.5, cell - 3 * w, cell - 3 * w);
    }
  }

  // ---------- 버튼·표시 갱신 ----------

  function updateButtons() {
    undoButton.disabled = !P.canUndo(history);
    redoButton.disabled = !P.canRedo(history);
    clearButton.disabled = P.isEmpty(grid);
  }

  function updateTools() {
    toolButtons.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    });
  }

  function updateColorUI() {
    currentSwatch.style.backgroundColor = color;
    const entry = paletteEntry(color);
    currentText.textContent = '';
    currentText.appendChild(document.createTextNode('현재 색 · ' + (entry ? entry.name : '사용자 색') + ' '));
    const code = document.createElement('code');
    code.textContent = color;
    currentText.appendChild(code);
    if (colorInput.value !== color) colorInput.value = color;
    palette.querySelectorAll('.swatch[data-color]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.color === color));
    });
    recentBox.querySelectorAll('.swatch[data-color]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.color === color));
    });
  }

  function makeSwatch(hex, label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    if (P.isLightColor(hex)) b.classList.add('is-light');
    b.dataset.color = hex;
    b.style.backgroundColor = hex;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<svg class="swatch-check" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
      '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return b;
  }

  function buildPalette() {
    P.PALETTE.forEach(function (c) {
      palette.insertBefore(makeSwatch(c.hex, c.name + ' ' + c.hex), customLabel);
    });
  }

  function renderRecent() {
    recentBox.textContent = '';
    recent.forEach(function (hex) {
      recentBox.appendChild(makeSwatch(hex, '사용자 색 ' + hex));
    });
    recentRow.hidden = recent.length === 0;
    updateColorUI();
  }

  // ---------- 도구·색 ----------

  function setTool(next, silent) {
    if (TOOLS.indexOf(next) === -1) return;
    finishStroke();
    tool = next;
    if (next === 'pen' || next === 'fill') lastDrawTool = next;
    updateTools();
    scheduleRender();
    scheduleSave();
    if (!silent) announce(statusLive, TOOL_NAMES[next] + ' 선택');
  }

  function setColor(hex, silent) {
    const c = P.normalizeColor(hex);
    if (!c) return;
    color = c;
    updateColorUI();
    scheduleRender();
    scheduleSave();
    if (!silent) announce(statusLive, colorName(c) + ' 선택');
  }

  function addRecent(hex) {
    const next = P.addRecentColor(recent, hex);
    if (next === recent) return;
    recent = next;
    renderRecent();
    scheduleSave();
  }

  function cyclePalette(step) {
    const hexes = P.PALETTE.map(function (c) { return c.hex; });
    let i = hexes.indexOf(color);
    if (i === -1) i = step > 0 ? -1 : 0;
    const next = (i + step + hexes.length) % hexes.length;
    setColor(hexes[next]);
  }

  // ---------- 격자 변경·기록 ----------

  function commit() {
    const before = history;
    history = P.record(history, grid);
    updateButtons();
    scheduleRender();
    if (history !== before) scheduleSave();
  }

  function finishStroke() {
    if (stroke) {
      try {
        if (canvas.hasPointerCapture(stroke.id)) canvas.releasePointerCapture(stroke.id);
      } catch (e) {
        // 이미 풀린 캡처
      }
      stroke = null;
    }
    keyStroke = false;
    strokeBase = null;
    commit();
  }

  function doUndo() {
    finishStroke();
    if (!P.canUndo(history)) return;
    history = P.undo(history);
    grid = history.present;
    updateButtons();
    scheduleRender();
    scheduleSave();
    announce(statusLive, '실행 취소함');
  }

  function doRedo() {
    finishStroke();
    if (!P.canRedo(history)) return;
    history = P.redo(history);
    grid = history.present;
    updateButtons();
    scheduleRender();
    scheduleSave();
    announce(statusLive, '다시 실행함');
  }

  function pickAt(x, y) {
    const p = P.getPixel(grid, x, y);
    if (p === undefined) return;
    if (p === null) {
      announce(statusLive, '빈 칸이에요');
      return;
    }
    setColor(p, true);
    addRecent(p);
    const name = colorName(p);
    setTool(lastDrawTool, true);
    announce(statusLive, name + objectParticle(name) + ' 골랐어요');
  }

  function fillAt(x, y) {
    const next = P.floodFill(grid, x, y, color);
    if (next === grid) return;
    grid = next;
    commit();
  }

  // 펜/지우개를 한 칸에 적용(획 안에서는 기록하지 않음)
  function paintCell(x, y, c) {
    grid = P.setPixel(grid, x, y, c);
    updateButtons();
    scheduleRender();
  }

  // ---------- 포인터 ----------

  function eventCell(event) {
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left - canvas.clientLeft;
    const py = event.clientY - rect.top - canvas.clientTop;
    return P.pointerToCell(px, py, canvas.clientWidth, canvas.clientHeight, P.SIZE);
  }

  function inGrid(c) {
    return c.x >= 0 && c.y >= 0 && c.x < P.SIZE && c.y < P.SIZE;
  }

  function onPointerDown(event) {
    // 이미 추적 중인 포인터가 있으면 다른 포인터는 무시한다
    if (stroke) {
      // 터치 획이 첫 칸을 벗어나기 전에 두 번째 손가락이 닿으면(핀치 시도) 획을 취소한다
      if (event.pointerType === 'touch' && stroke.type === 'touch' && !stroke.moved && strokeBase) {
        grid = strokeBase;
        stroke = null;
        strokeBase = null;
        updateButtons();
        scheduleRender();
      }
      return;
    }
    // 진행 중인 키보드 획(Shift+방향키)은 포인터 입력 전에 확정한다
    if (keyStroke) finishStroke();
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    pointerFocus = true;
    cursorVisible = false;
    canvas.focus({ preventScroll: true });
    pointerFocus = false;

    const c = eventCell(event);
    if (!inGrid(c)) return;
    cursor = { x: c.x, y: c.y };
    hover = null;

    const erase = event.button === 2 || tool === 'eraser';
    if (!erase && tool === 'fill') {
      fillAt(c.x, c.y);
      return;
    }
    if (!erase && tool === 'picker') {
      pickAt(c.x, c.y);
      return;
    }

    finishStroke();
    strokeBase = grid;
    stroke = {
      id: event.pointerId,
      type: event.pointerType,
      color: erase ? null : color,
      last: c,
      moved: false
    };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (e) {
      // 캡처를 못 해도 그리기는 계속된다
    }
    paintCell(c.x, c.y, stroke.color);
  }

  function onPointerMove(event) {
    if (!stroke) {
      // 마우스 호버 미리보기(터치·펜에선 표시 안 함)
      if (event.pointerType === 'mouse') {
        const c = eventCell(event);
        const next = inGrid(c) ? c : null;
        if (!hover || !next || hover.x !== next.x || hover.y !== next.y) {
          hover = next;
          scheduleRender();
        }
      }
      return;
    }
    if (event.pointerId !== stroke.id) return;
    const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
    const list = events.length ? events : [event];
    let next = grid;
    list.forEach(function (e) {
      const c = eventCell(e);
      if (c.x === stroke.last.x && c.y === stroke.last.y) return;
      next = P.drawLine(next, stroke.last.x, stroke.last.y, c.x, c.y, stroke.color);
      stroke.last = c;
      stroke.moved = true;
    });
    if (next !== grid) {
      grid = next;
      updateButtons();
      scheduleRender();
    }
  }

  function onPointerEnd(event) {
    if (!stroke || event.pointerId !== stroke.id) return;
    if (inGrid(stroke.last)) cursor = { x: stroke.last.x, y: stroke.last.y };
    finishStroke();
  }

  function onPointerLeave(event) {
    if (event.pointerType === 'mouse' && hover) {
      hover = null;
      scheduleRender();
    }
  }

  // ---------- 키보드: 그림판 ----------

  function announceCursor() {
    const p = P.getPixel(grid, cursor.x, cursor.y);
    const desc = p ? colorName(p) : '비어 있음';
    announce(cursorLive, (cursor.y + 1) + '행 ' + (cursor.x + 1) + '열, ' + desc);
  }

  function applyToolAtCursor() {
    const x = cursor.x;
    const y = cursor.y;
    if (tool === 'fill') {
      fillAt(x, y);
    } else if (tool === 'picker') {
      pickAt(x, y);
    } else {
      const c = tool === 'eraser' ? null : color;
      paintCell(x, y, c);
      if (!keyStroke) commit();
    }
    announceCursor();
  }

  function onCanvasKeyDown(event) {
    // Shift를 뗀 keyup이 오지 않는 환경(화상 키보드·원격 입력 등)에서도
    // Shift가 풀린 다음 키 입력에서 이전 키보드 획을 확정한다
    if (keyStroke && !event.shiftKey) finishStroke();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const moveKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'];
    if (moveKeys.indexOf(event.key) !== -1) {
      event.preventDefault();
      cursorVisible = true;
      const next = P.moveCursor(cursor, event.key, P.SIZE);
      const drawing = event.shiftKey && (tool === 'pen' || tool === 'eraser');
      if (drawing) {
        // Shift를 누른 동안 이어진 이동은 한 기록 단계로 묶는다
        if (!keyStroke) {
          finishStroke();
          keyStroke = true;
          strokeBase = grid;
        }
        grid = P.drawLine(grid, cursor.x, cursor.y, next.x, next.y, tool === 'eraser' ? null : color);
        updateButtons();
      }
      cursor = next;
      scheduleRender();
      announceCursor();
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      cursorVisible = true;
      applyToolAtCursor();
      scheduleRender();
    }
  }

  function onKeyUp(event) {
    if (event.key === 'Shift' && keyStroke) finishStroke();
  }

  // ---------- 키보드: 전역 단축키 ----------

  function isEditable(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'select' || tag === 'textarea' || target.isContentEditable;
  }

  function onKeyDown(event) {
    if (dialog.open || isEditable(event.target)) return;
    if (event.ctrlKey || event.metaKey) {
      if (event.altKey) return;
      if (event.code === 'KeyZ') {
        event.preventDefault();
        if (event.shiftKey) doRedo();
        else doUndo();
      } else if (event.code === 'KeyY' && event.ctrlKey && !event.shiftKey) {
        event.preventDefault();
        doRedo();
      }
      return;
    }
    if (event.altKey) return;
    switch (event.code) {
      case 'KeyB': setTool('pen'); break;
      case 'KeyE': setTool('eraser'); break;
      case 'KeyG': setTool('fill'); break;
      case 'KeyI': setTool('picker'); break;
      case 'KeyX': setTool(tool === 'eraser' ? 'pen' : 'eraser'); break;
      case 'BracketLeft': cyclePalette(-1); break;
      case 'BracketRight': cyclePalette(1); break;
      default: return;
    }
    event.preventDefault();
  }

  // ---------- 전체 지우기 ----------

  function clearAll() {
    finishStroke();
    if (P.isEmpty(grid)) return;
    grid = P.createGrid();
    commit();
    announce(statusLive, '그림을 모두 지웠어요. Ctrl+Z로 되돌릴 수 있어요');
  }

  function onClearClick() {
    if (P.isEmpty(grid)) return;
    if (typeof dialog.showModal === 'function') {
      dialog.returnValue = '';
      dialog.showModal();
    } else if (window.confirm('그림을 모두 지울까요? 실행 취소로 되돌릴 수 있어요.')) {
      clearAll();
    }
  }

  function onDialogClose() {
    if (dialog.returnValue === 'clear') clearAll();
    // 지운 뒤 버튼이 비활성화되면 포커스를 받을 수 없으므로 그림판으로 보낸다
    if (clearButton.disabled) canvas.focus({ preventScroll: true });
    else clearButton.focus({ preventScroll: true });
  }

  // ---------- PNG 저장 ----------

  function downloadUrl(url, name) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function showExport(url, width) {
    if (exportUrl && exportUrl.indexOf('blob:') === 0) URL.revokeObjectURL(exportUrl);
    exportUrl = url;
    exportImage.src = url;
    exportImage.alt = '저장한 픽셀 아트, ' + width + '×' + width;
    exportResult.hidden = false;
  }

  function savePng() {
    finishStroke();
    const art = history.present;
    const img = P.toRGBA(art, scale);
    const out = document.createElement('canvas');
    out.width = img.width;
    out.height = img.height;
    const octx = out.getContext('2d');
    if (!octx) {
      announce(statusLive, '이미지를 만들지 못했어요');
      return;
    }
    octx.imageSmoothingEnabled = false;
    octx.putImageData(new ImageData(img.data, img.width, img.height), 0, 0);

    const name = P.fileName(new Date(), img.width);
    const empty = P.isEmpty(art);
    const done = function () {
      let msg = img.width + '×' + img.height + ' PNG로 저장했어요';
      if (empty) msg += '. 빈 그림(완전 투명)이에요';
      announce(statusLive, msg);
    };
    const fallback = function () {
      let dataUrl = null;
      try {
        dataUrl = out.toDataURL('image/png');
      } catch (e) {
        dataUrl = null;
      }
      if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) {
        announce(statusLive, 'PNG를 만들지 못했어요. 다른 브라우저에서 다시 시도해 주세요');
        return;
      }
      downloadUrl(dataUrl, name);
      showExport(dataUrl, img.width);
      done();
    };

    if (typeof out.toBlob !== 'function') {
      fallback();
      return;
    }
    out.toBlob(function (blob) {
      if (!blob) {
        fallback();
        return;
      }
      const dlUrl = URL.createObjectURL(blob);
      downloadUrl(dlUrl, name);
      window.setTimeout(function () { URL.revokeObjectURL(dlUrl); }, 1000);
      showExport(URL.createObjectURL(blob), img.width);
      done();
    }, 'image/png');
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
    readThemeColors();
    scheduleRender();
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
    loadSettings();
    const saved = loadDrawing();
    if (saved) grid = saved;
    history = P.createHistory(grid);
    if (tool === 'pen' || tool === 'fill') lastDrawTool = tool;

    buildPalette();
    renderRecent();
    updateTools();
    updateButtons();
    scaleInputs.forEach(function (input) {
      input.checked = Number(input.value) === scale;
    });
    gridButton.setAttribute('aria-pressed', String(showGrid));

    initTheme();
    fitCanvas();
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(fitCanvas).observe(canvasArea);
    }
    window.addEventListener('resize', fitCanvas);

    // 포인터
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    canvas.addEventListener('lostpointercapture', onPointerEnd);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('contextmenu', function (event) { event.preventDefault(); });

    // 키보드
    canvas.addEventListener('keydown', onCanvasKeyDown);
    canvas.addEventListener('focus', function () {
      if (!pointerFocus) {
        cursorVisible = true;
        announceCursor();
      }
      scheduleRender();
    });
    canvas.addEventListener('blur', function () {
      if (keyStroke) finishStroke();
      scheduleRender();
    });
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    // 도구·실행 취소
    toolButtons.forEach(function (b) {
      b.addEventListener('click', function () { setTool(b.dataset.tool); });
    });
    undoButton.addEventListener('click', doUndo);
    redoButton.addEventListener('click', doRedo);

    // 팔레트·최근 색
    const onSwatchClick = function (event) {
      const b = event.target.closest('.swatch[data-color]');
      if (b) setColor(b.dataset.color);
    };
    palette.addEventListener('click', onSwatchClick);
    recentBox.addEventListener('click', onSwatchClick);
    colorInput.addEventListener('input', function () {
      // 끌어서 고르는 동안은 현재 색만 바꾸고, 멈추면 최근 색에 넣는다
      setColor(colorInput.value, true);
      window.clearTimeout(colorTimer);
      colorTimer = window.setTimeout(function () { addRecent(colorInput.value); }, COLOR_COMMIT_DELAY);
    });
    colorInput.addEventListener('change', function () {
      window.clearTimeout(colorTimer);
      setColor(colorInput.value);
      addRecent(colorInput.value);
    });

    // 저장 크기·격자선·전체 지우기·저장
    scaleInputs.forEach(function (input) {
      input.addEventListener('change', function () {
        if (!input.checked) return;
        scale = Number(input.value);
        scheduleSave();
      });
    });
    gridButton.addEventListener('click', function () {
      showGrid = !showGrid;
      gridButton.setAttribute('aria-pressed', String(showGrid));
      scheduleRender();
      scheduleSave();
      announce(statusLive, showGrid ? '격자선 켬' : '격자선 끔');
    });
    clearButton.addEventListener('click', onClearClick);
    dialog.addEventListener('close', onDialogClose);
    saveButton.addEventListener('click', savePng);

    window.addEventListener('pagehide', function () {
      finishStroke();
      saveNow();
    });
  }

  init();
})();
