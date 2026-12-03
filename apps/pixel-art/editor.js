'use strict';

/**
 * 도트 공방 — 에디터 로직 모듈.
 * DOM·window·localStorage·Date.now()를 쓰지 않는 순수 함수 모음이다.
 * 입력을 바꾸지 않고 새 값을 돌려주며, 바뀐 것이 없으면 입력을 그대로 돌려준다.
 * Node에서는 module.exports로, 브라우저에서는 window.PixelArt로 쓴다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PixelArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SIZE = 16;
  const HISTORY_LIMIT = 100;

  // 직접 구성한 기본 16색: 무채색 4 + 따뜻한 색 5 + 자연색 3 + 차가운 색 4
  const PALETTE = Object.freeze([
    { name: '먹색', hex: '#1b1b24' },
    { name: '잿빛', hex: '#6b6b7a' },
    { name: '안개', hex: '#c2c2cc' },
    { name: '흰색', hex: '#ffffff' },
    { name: '벽돌', hex: '#b23a3a' },
    { name: '다홍', hex: '#ef6b4b' },
    { name: '호박', hex: '#f2a33a' },
    { name: '개나리', hex: '#f7dc5c' },
    { name: '새싹', hex: '#9bd45b' },
    { name: '숲', hex: '#2f8f4e' },
    { name: '청록', hex: '#2bb3b1' },
    { name: '하늘', hex: '#6ec3f2' },
    { name: '바다', hex: '#2f5fd0' },
    { name: '제비꽃', hex: '#6f4bc2' },
    { name: '진달래', hex: '#f08bb8' },
    { name: '밤색', hex: '#7a4b2a' }
  ].map(function (c) { return Object.freeze(c); }));

  const PALETTE_HEXES = PALETTE.map(function (c) { return c.hex; });

  // ---------- 색 ----------

  // '#RGB'/'#RRGGBB'(대소문자 무관)를 소문자 '#rrggbb'로, 그 외는 null
  function normalizeColor(str) {
    if (typeof str !== 'string') return null;
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(str.trim());
    if (!m) return null;
    let h = m[1].toLowerCase();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return '#' + h;
  }

  function hexToRgb(hex) {
    const n = normalizeColor(hex);
    if (!n) return null;
    return {
      r: parseInt(n.slice(1, 3), 16),
      g: parseInt(n.slice(3, 5), 16),
      b: parseInt(n.slice(5, 7), 16)
    };
  }

  // 상대 휘도(WCAG)가 0.4보다 크면 밝은 색으로 본다
  function isLightColor(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return true;
    const lin = function (v) {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const l = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
    return l > 0.4;
  }

  // ---------- 격자 ----------

  function createGrid(size) {
    const n = size === undefined ? SIZE : size;
    const pixels = new Array(n * n).fill(null);
    return { size: n, pixels: pixels };
  }

  function inBounds(grid, x, y) {
    return Number.isInteger(x) && Number.isInteger(y) &&
      x >= 0 && y >= 0 && x < grid.size && y < grid.size;
  }

  function getPixel(grid, x, y) {
    if (!inBounds(grid, x, y)) return undefined;
    return grid.pixels[y * grid.size + x];
  }

  function setPixel(grid, x, y, color) {
    if (!inBounds(grid, x, y)) return grid;
    const i = y * grid.size + x;
    if (grid.pixels[i] === color) return grid;
    const pixels = grid.pixels.slice();
    pixels[i] = color;
    return { size: grid.size, pixels: pixels };
  }

  function isEmpty(grid) {
    return grid.pixels.every(function (p) { return p === null; });
  }

  // 브레젠험 선: 양 끝 포함, 시작점부터 순서대로
  function linePoints(x0, y0, x1, y1) {
    const points = [];
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      points.push({ x: x, y: y });
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
    return points;
  }

  // 선 위 칸을 모두 칠한다. 범위 밖 점은 건너뛴다.
  function drawLine(grid, x0, y0, x1, y1, color) {
    let pixels = null;
    linePoints(x0, y0, x1, y1).forEach(function (p) {
      if (!inBounds(grid, p.x, p.y)) return;
      const i = p.y * grid.size + p.x;
      const current = pixels ? pixels[i] : grid.pixels[i];
      if (current === color) return;
      if (!pixels) pixels = grid.pixels.slice();
      pixels[i] = color;
    });
    return pixels ? { size: grid.size, pixels: pixels } : grid;
  }

  // 4방향 연결 영역 채우기 (스택 사용)
  function floodFill(grid, x, y, color) {
    if (!inBounds(grid, x, y)) return grid;
    const n = grid.size;
    const target = grid.pixels[y * n + x];
    if (target === color) return grid;
    const pixels = grid.pixels.slice();
    const stack = [y * n + x];
    while (stack.length) {
      const i = stack.pop();
      if (pixels[i] !== target) continue;
      pixels[i] = color;
      const cx = i % n;
      const cy = (i - cx) / n;
      if (cx > 0) stack.push(i - 1);
      if (cx < n - 1) stack.push(i + 1);
      if (cy > 0) stack.push(i - n);
      if (cy < n - 1) stack.push(i + n);
    }
    return { size: n, pixels: pixels };
  }

  // ---------- PNG용 픽셀 배열 ----------

  // 각 칸을 scale×scale 블록으로 키운 RGBA 배열. 투명 칸은 알파 0.
  function toRGBA(grid, scale) {
    if (!Number.isInteger(scale) || scale < 1) {
      throw new RangeError('scale은 1 이상의 정수여야 합니다');
    }
    const n = grid.size;
    const width = n * scale;
    const height = n * scale;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let cy = 0; cy < n; cy += 1) {
      for (let cx = 0; cx < n; cx += 1) {
        const rgb = grid.pixels[cy * n + cx] ? hexToRgb(grid.pixels[cy * n + cx]) : null;
        if (!rgb) continue;
        for (let py = cy * scale; py < (cy + 1) * scale; py += 1) {
          for (let px = cx * scale; px < (cx + 1) * scale; px += 1) {
            const o = (py * width + px) * 4;
            data[o] = rgb.r;
            data[o + 1] = rgb.g;
            data[o + 2] = rgb.b;
            data[o + 3] = 255;
          }
        }
      }
    }
    return { width: width, height: height, data: data };
  }

  // ---------- 실행 취소 기록 ----------

  function createHistory(grid, limit) {
    return {
      past: [],
      present: grid,
      future: [],
      limit: limit === undefined ? HISTORY_LIMIT : limit
    };
  }

  function record(history, grid) {
    if (grid === history.present) return history;
    let past = history.past.concat([history.present]);
    if (past.length > history.limit) past = past.slice(past.length - history.limit);
    return { past: past, present: grid, future: [], limit: history.limit };
  }

  function undo(history) {
    if (!history.past.length) return history;
    const past = history.past.slice(0, -1);
    return {
      past: past,
      present: history.past[history.past.length - 1],
      future: [history.present].concat(history.future),
      limit: history.limit
    };
  }

  function redo(history) {
    if (!history.future.length) return history;
    return {
      past: history.past.concat([history.present]),
      present: history.future[0],
      future: history.future.slice(1),
      limit: history.limit
    };
  }

  function canUndo(history) {
    return history.past.length > 0;
  }

  function canRedo(history) {
    return history.future.length > 0;
  }

  // ---------- 좌표·커서 ----------

  // 캔버스 요소 기준 CSS 좌표를 칸 좌표로. 범위 밖 값도 그대로 돌려준다.
  function pointerToCell(px, py, width, height, size) {
    const n = size === undefined ? SIZE : size;
    return {
      x: Math.floor(px / width * n),
      y: Math.floor(py / height * n)
    };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // 키에 따라 새 커서 위치. 가장자리에서 멈추고, 모르는 키면 null.
  function moveCursor(cursor, key, size) {
    const n = size === undefined ? SIZE : size;
    const last = n - 1;
    let x = cursor.x;
    let y = cursor.y;
    switch (key) {
      case 'ArrowUp': y -= 1; break;
      case 'ArrowDown': y += 1; break;
      case 'ArrowLeft': x -= 1; break;
      case 'ArrowRight': x += 1; break;
      case 'Home': x = 0; break;
      case 'End': x = last; break;
      case 'PageUp': y = 0; break;
      case 'PageDown': y = last; break;
      default: return null;
    }
    return { x: clamp(x, 0, last), y: clamp(y, 0, last) };
  }

  // ---------- 최근 사용자 색 ----------

  function addRecentColor(list, hex, max) {
    const limit = max === undefined ? 6 : max;
    const c = normalizeColor(hex);
    if (!c || PALETTE_HEXES.indexOf(c) !== -1) return list;
    if (list[0] === c) return list;
    const next = [c].concat(list.filter(function (v) { return v !== c; }));
    return next.slice(0, limit);
  }

  // ---------- 파일 이름 ----------

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  // pixel-art-YYYYMMDD-HHmmss-{width}px.png (현지 시각)
  function fileName(date, width) {
    const stamp = String(date.getFullYear()) + pad2(date.getMonth() + 1) + pad2(date.getDate()) +
      '-' + pad2(date.getHours()) + pad2(date.getMinutes()) + pad2(date.getSeconds());
    return 'pixel-art-' + stamp + '-' + width + 'px.png';
  }

  // ---------- 저장 형식 ----------

  function serialize(grid) {
    return JSON.stringify({ v: 1, size: grid.size, pixels: grid.pixels });
  }

  // 형식이 틀리면 null. 대문자 색은 정규화해서 받아들인다.
  function deserialize(json) {
    let data;
    try {
      data = JSON.parse(json);
    } catch (e) {
      return null;
    }
    if (!data || typeof data !== 'object') return null;
    if (data.v !== 1 || data.size !== SIZE) return null;
    if (!Array.isArray(data.pixels) || data.pixels.length !== SIZE * SIZE) return null;
    const pixels = [];
    for (let i = 0; i < data.pixels.length; i += 1) {
      const p = data.pixels[i];
      if (p === null) {
        pixels.push(null);
        continue;
      }
      if (typeof p !== 'string' || !/^#[0-9a-f]{6}$/i.test(p)) return null;
      pixels.push(p.toLowerCase());
    }
    return { size: SIZE, pixels: pixels };
  }

  return {
    SIZE: SIZE,
    PALETTE: PALETTE,
    createGrid: createGrid,
    getPixel: getPixel,
    setPixel: setPixel,
    linePoints: linePoints,
    drawLine: drawLine,
    floodFill: floodFill,
    isEmpty: isEmpty,
    normalizeColor: normalizeColor,
    isLightColor: isLightColor,
    hexToRgb: hexToRgb,
    toRGBA: toRGBA,
    createHistory: createHistory,
    record: record,
    undo: undo,
    redo: redo,
    canUndo: canUndo,
    canRedo: canRedo,
    pointerToCell: pointerToCell,
    moveCursor: moveCursor,
    addRecentColor: addRecentColor,
    fileName: fileName,
    serialize: serialize,
    deserialize: deserialize
  };
});
