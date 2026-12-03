'use strict';

/**
 * 두배로 — 규칙 모듈.
 * DOM·window·localStorage·Math.random을 쓰지 않는 순수 함수 모음이다.
 * 난수는 인자로 받은 rng(0 이상 1 미만을 돌려주는 함수)만 쓴다.
 * Node에서는 module.exports로, 브라우저에서는 window.MergeTiles로 쓴다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MergeTiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SIZE = 4;
  const WIN_VALUE = 2048;
  const DIRECTIONS = ['up', 'down', 'left', 'right'];

  // ---------- 작은 도우미 ----------

  function emptyGrid(size) {
    const grid = [];
    for (let r = 0; r < size; r += 1) {
      const row = [];
      for (let c = 0; c < size; c += 1) row.push(null);
      grid.push(row);
    }
    return grid;
  }

  function cloneTile(tile) {
    return {
      id: tile.id,
      value: tile.value,
      row: tile.row,
      col: tile.col,
      mergedFrom: tile.mergedFrom ? tile.mergedFrom.slice() : null,
      isNew: tile.isNew
    };
  }

  function cloneState(state) {
    return {
      size: state.size,
      grid: state.grid.map(function (row) {
        return row.map(function (tile) { return tile ? cloneTile(tile) : null; });
      }),
      score: state.score,
      won: state.won,
      keepPlaying: state.keepPlaying,
      over: state.over,
      nextId: state.nextId
    };
  }

  // rng 값을 0..length-1 정수 인덱스로 바꾼다 (rng가 1을 돌려줘도 안전하게)
  function pickIndex(rng, length) {
    const index = Math.floor(rng() * length);
    return Math.min(Math.max(index, 0), length - 1);
  }

  function isPowerOfTwo(n) {
    return Number.isInteger(n) && n >= 2 && (n & (n - 1)) === 0;
  }

  // ---------- 핵심: 줄 하나 밀기 ----------

  /**
   * values를 앞(인덱스 0) 방향으로 민다. 0은 빈칸.
   * - 빈칸을 뺀 타일을 앞에서부터 읽고, 현재와 다음이 같으면 합쳐 둘 다 소비한다.
   * - 합쳐서 생긴 타일은 같은 이동에서 다시 합쳐지지 않는다.
   * 반환:
   *   line    결과 배열
   *   gained  이번에 합쳐져 생긴 값의 합
   *   merges  결과 인덱스별 [원본 인덱스 A, 원본 인덱스 B] 또는 null
   *   sources 결과 인덱스별 원본 인덱스(합치기면 첫 원본, 빈칸이면 -1)
   */
  function slideLine(values) {
    const length = values.length;
    const tiles = [];
    values.forEach(function (value, index) {
      if (value) tiles.push({ value: value, index: index });
    });

    const line = [];
    const merges = [];
    const sources = [];
    let gained = 0;
    let i = 0;
    while (i < tiles.length) {
      const current = tiles[i];
      const next = tiles[i + 1];
      if (next && next.value === current.value) {
        const merged = current.value * 2;
        line.push(merged);
        merges.push([current.index, next.index]);
        sources.push(current.index);
        gained += merged;
        i += 2;
      } else {
        line.push(current.value);
        merges.push(null);
        sources.push(current.index);
        i += 1;
      }
    }
    while (line.length < length) {
      line.push(0);
      merges.push(null);
      sources.push(-1);
    }
    return { line: line, gained: gained, merges: merges, sources: sources };
  }

  // ---------- 격자 조회 ----------

  function emptyCells(state) {
    const cells = [];
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (!state.grid[r][c]) cells.push({ row: r, col: c });
      }
    }
    return cells;
  }

  function canMove(state) {
    const size = state.size;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const tile = state.grid[r][c];
        if (!tile) return true;
        const right = c + 1 < size ? state.grid[r][c + 1] : null;
        const down = r + 1 < size ? state.grid[r + 1][c] : null;
        if (right && right.value === tile.value) return true;
        if (down && down.value === tile.value) return true;
      }
    }
    return false;
  }

  function maxTileValue(state) {
    let max = 0;
    state.grid.forEach(function (row) {
      row.forEach(function (tile) {
        if (tile && tile.value > max) max = tile.value;
      });
    });
    return max;
  }

  // ---------- 타일 추가·새 게임 ----------

  /**
   * 빈칸 하나에 2(90%) 또는 4(10%) 타일을 놓는다.
   * rng는 빈칸 선택에 한 번, 값 결정에 한 번 쓴다. 빈칸이 없으면 그대로 돌려준다.
   */
  function addRandomTile(state, rng) {
    const cells = emptyCells(state);
    if (cells.length === 0) return state;
    const cell = cells[pickIndex(rng, cells.length)];
    const value = rng() < 0.9 ? 2 : 4;
    const next = cloneState(state);
    next.grid[cell.row][cell.col] = {
      id: next.nextId,
      value: value,
      row: cell.row,
      col: cell.col,
      mergedFrom: null,
      isNew: true
    };
    next.nextId += 1;
    return next;
  }

  function createGame(rng, size) {
    const n = size || SIZE;
    let state = {
      size: n,
      grid: emptyGrid(n),
      score: 0,
      won: false,
      keepPlaying: false,
      over: false,
      nextId: 1
    };
    state = addRandomTile(state, rng);
    state = addRandomTile(state, rng);
    return state;
  }

  // ---------- 이동 ----------

  // 방향별로 "앞에서부터 읽는 좌표 목록"을 줄마다 만든다
  function lineCoords(size, direction) {
    const lines = [];
    for (let i = 0; i < size; i += 1) {
      const coords = [];
      for (let j = 0; j < size; j += 1) {
        if (direction === 'left') coords.push({ row: i, col: j });
        else if (direction === 'right') coords.push({ row: i, col: size - 1 - j });
        else if (direction === 'up') coords.push({ row: j, col: i });
        else coords.push({ row: size - 1 - j, col: i });
      }
      lines.push(coords);
    }
    return lines;
  }

  /**
   * state를 direction으로 민다.
   * 반환 { state, moved, gained, events }
   *   events.moves  [{ id, from:{row,col}, to:{row,col} }] — 살아남거나 합쳐지러 가는 모든 기존 타일
   *   events.merges [{ id, value, row, col, from:[idA, idB] }] — 합쳐져 새로 생긴 타일
   *   events.added  새로 놓인 타일 또는 null
   *   events.justWon 이번 이동에서 처음 승리했는지
   */
  function move(state, direction, rng) {
    const noChange = {
      state: state,
      moved: false,
      gained: 0,
      events: { moves: [], merges: [], added: null, justWon: false }
    };
    if (DIRECTIONS.indexOf(direction) === -1) return noChange;

    const size = state.size;
    const grid = emptyGrid(size);
    const moves = [];
    const merges = [];
    let nextId = state.nextId;
    let gained = 0;
    let moved = false;

    lineCoords(size, direction).forEach(function (coords) {
      const tiles = coords.map(function (p) { return state.grid[p.row][p.col]; });
      const values = tiles.map(function (t) { return t ? t.value : 0; });
      const result = slideLine(values);
      gained += result.gained;

      result.line.forEach(function (value, k) {
        if (!value) return;
        const to = coords[k];
        const pair = result.merges[k];
        if (pair) {
          // 합치기: 원본 두 타일을 목적지로 보내고, 새 id로 결과 타일을 만든다
          const a = tiles[pair[0]];
          const b = tiles[pair[1]];
          [a, b].forEach(function (src) {
            moves.push({ id: src.id, from: { row: src.row, col: src.col }, to: { row: to.row, col: to.col } });
          });
          const tile = {
            id: nextId,
            value: value,
            row: to.row,
            col: to.col,
            mergedFrom: [a.id, b.id],
            isNew: false
          };
          nextId += 1;
          grid[to.row][to.col] = tile;
          merges.push({ id: tile.id, value: value, row: to.row, col: to.col, from: [a.id, b.id] });
          moved = true;
        } else {
          const src = tiles[result.sources[k]];
          if (src.row !== to.row || src.col !== to.col) moved = true;
          moves.push({ id: src.id, from: { row: src.row, col: src.col }, to: { row: to.row, col: to.col } });
          grid[to.row][to.col] = {
            id: src.id,
            value: value,
            row: to.row,
            col: to.col,
            mergedFrom: null,
            isNew: false
          };
        }
      });
    });

    if (!moved) return noChange;

    let next = {
      size: size,
      grid: grid,
      score: state.score + gained,
      won: state.won,
      keepPlaying: state.keepPlaying,
      over: false,
      nextId: nextId
    };

    // 승리는 처음 한 번만 표시한다 (이미 won이면 그대로)
    let justWon = false;
    if (!next.won && maxTileValue(next) >= WIN_VALUE) {
      next.won = true;
      justWon = true;
    }

    const addedId = next.nextId;
    next = addRandomTile(next, rng);
    let added = null;
    if (next.nextId !== addedId) {
      next.grid.forEach(function (row) {
        row.forEach(function (tile) {
          if (tile && tile.id === addedId) added = { id: tile.id, value: tile.value, row: tile.row, col: tile.col };
        });
      });
    }
    next.over = !canMove(next);

    return {
      state: next,
      moved: true,
      gained: gained,
      events: { moves: moves, merges: merges, added: added, justWon: justWon }
    };
  }

  /** 승리 알림 뒤 "계속하기": 같은 판을 이어 간다 */
  function continueGame(state) {
    const next = cloneState(state);
    next.keepPlaying = true;
    return next;
  }

  // ---------- 저장·복원 ----------

  function serialize(state) {
    return JSON.stringify({
      size: state.size,
      grid: state.grid.map(function (row) {
        return row.map(function (tile) { return tile ? tile.value : 0; });
      }),
      score: state.score,
      won: state.won,
      keepPlaying: state.keepPlaying,
      over: state.over
    });
  }

  /** 형식이 틀리면 null. 타일 id는 1부터 다시 붙인다. */
  function deserialize(json) {
    let data;
    try {
      data = typeof json === 'string' ? JSON.parse(json) : json;
    } catch (e) {
      return null;
    }
    if (!data || typeof data !== 'object') return null;

    const grid = data.grid;
    if (!Array.isArray(grid) || grid.length !== SIZE) return null;
    for (let r = 0; r < SIZE; r += 1) {
      if (!Array.isArray(grid[r]) || grid[r].length !== SIZE) return null;
      for (let c = 0; c < SIZE; c += 1) {
        const v = grid[r][c];
        if (v !== 0 && !isPowerOfTwo(v)) return null;
      }
    }
    if (!Number.isInteger(data.score) || data.score < 0) return null;
    if (typeof data.won !== 'boolean' || typeof data.keepPlaying !== 'boolean' || typeof data.over !== 'boolean') {
      return null;
    }

    const state = {
      size: SIZE,
      grid: emptyGrid(SIZE),
      score: data.score,
      won: data.won,
      keepPlaying: data.keepPlaying,
      over: data.over,
      nextId: 1
    };
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const v = grid[r][c];
        if (v) {
          state.grid[r][c] = { id: state.nextId, value: v, row: r, col: c, mergedFrom: null, isNew: false };
          state.nextId += 1;
        }
      }
    }
    return state;
  }

  return {
    SIZE: SIZE,
    WIN_VALUE: WIN_VALUE,
    createGame: createGame,
    move: move,
    slideLine: slideLine,
    addRandomTile: addRandomTile,
    canMove: canMove,
    emptyCells: emptyCells,
    continueGame: continueGame,
    serialize: serialize,
    deserialize: deserialize
  };
});
