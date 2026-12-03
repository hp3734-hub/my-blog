'use strict';

// 두배로 규칙 테스트 — 실행: node --test apps/merge-tiles/test/
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const G = require(path.join(__dirname, '..', 'game.js'));

// 정해진 값을 차례로 돌려주는 rng (다 쓰면 0)
function seq(values) {
  let i = 0;
  return function () {
    const v = i < values.length ? values[i] : 0;
    i += 1;
    return v;
  };
}

// 숫자 행렬(0=빈칸)로 상태를 만든다
function stateFrom(rows, extra) {
  const state = G.deserialize(JSON.stringify(Object.assign({
    grid: rows, score: 0, won: false, keepPlaying: false, over: false
  }, extra || {})));
  assert.ok(state, '테스트용 상태 생성 실패');
  return state;
}

function values(state) {
  return state.grid.map((row) => row.map((t) => (t ? t.value : 0)));
}

function tileCount(state) {
  return values(state).flat().filter((v) => v).length;
}

// ---------- slideLine ----------

test('1. [2,2,2,2] → [4,4,0,0], 한 타일은 한 번만 합쳐짐', () => {
  const r = G.slideLine([2, 2, 2, 2]);
  assert.deepEqual(r.line, [4, 4, 0, 0]);
  assert.equal(r.gained, 8);
});

test('2. [2,2,4,0] → [4,4,0,0], 새로 생긴 4는 기존 4와 합쳐지지 않음', () => {
  const r = G.slideLine([2, 2, 4, 0]);
  assert.deepEqual(r.line, [4, 4, 0, 0]);
  assert.equal(r.gained, 4);
});

test('3. [4,2,2,0] → [4,4,0,0]', () => {
  const r = G.slideLine([4, 2, 2, 0]);
  assert.deepEqual(r.line, [4, 4, 0, 0]);
  assert.equal(r.gained, 4);
});

test('4. [2,0,2,0] → [4,0,0,0], 빈칸 건너 합치기', () => {
  const r = G.slideLine([2, 0, 2, 0]);
  assert.deepEqual(r.line, [4, 0, 0, 0]);
  assert.equal(r.gained, 4);
  assert.deepEqual(r.merges[0], [0, 2]);
});

test('5. [2,2,2,0] → [4,2,0,0], 앞쪽 우선', () => {
  const r = G.slideLine([2, 2, 2, 0]);
  assert.deepEqual(r.line, [4, 2, 0, 0]);
  assert.equal(r.gained, 4);
});

test('6. [4,4,8,8] → [8,16,0,0], gained 24', () => {
  const r = G.slideLine([4, 4, 8, 8]);
  assert.deepEqual(r.line, [8, 16, 0, 0]);
  assert.equal(r.gained, 24);
});

test('7. [2,4,8,16] → 그대로, gained 0', () => {
  const r = G.slideLine([2, 4, 8, 16]);
  assert.deepEqual(r.line, [2, 4, 8, 16]);
  assert.equal(r.gained, 0);
  assert.ok(r.merges.every((m) => m === null));
});

test('8. [0,0,0,2] → [2,0,0,0], 이동만', () => {
  const r = G.slideLine([0, 0, 0, 2]);
  assert.deepEqual(r.line, [2, 0, 0, 0]);
  assert.equal(r.gained, 0);
});

test('9. [0,0,0,0] → 그대로', () => {
  const r = G.slideLine([0, 0, 0, 0]);
  assert.deepEqual(r.line, [0, 0, 0, 0]);
  assert.equal(r.gained, 0);
});

// ---------- move / 상태 ----------

test('10. 네 방향 이동 결과', () => {
  const rows = [
    [2, 2, 2, 0],
    [0, 4, 0, 4],
    [2, 0, 0, 2],
    [2, 4, 8, 4]
  ];
  // 새 타일이 결과를 흐리지 않도록, 결과에서 새 타일 자리는 따로 확인한다
  const check = (direction, expected) => {
    const r = G.move(stateFrom(rows), direction, seq([0, 0]));
    assert.equal(r.moved, true, direction);
    const got = values(r.state);
    const a = r.events.added;
    assert.ok(a, direction + ': 새 타일 있어야 함');
    assert.equal(expected[a.row][a.col], 0, direction + ': 새 타일은 빈칸에 놓임');
    got[a.row][a.col] = 0;
    assert.deepEqual(got, expected, direction);
  };
  check('left', [
    [4, 2, 0, 0],
    [8, 0, 0, 0],
    [4, 0, 0, 0],
    [2, 4, 8, 4]
  ]);
  check('right', [
    [0, 0, 2, 4],
    [0, 0, 0, 8],
    [0, 0, 0, 4],
    [2, 4, 8, 4]
  ]);
  check('up', [
    [4, 2, 2, 4],
    [2, 8, 8, 2],
    [0, 0, 0, 4],
    [0, 0, 0, 0]
  ]);
  check('down', [
    [0, 0, 0, 0],
    [0, 0, 0, 4],
    [2, 2, 2, 2],
    [4, 8, 8, 4]
  ]);
});

test('11. 변화 없는 이동은 상태 불변', () => {
  const s = stateFrom([
    [2, 4, 8, 16],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ], { score: 10 });
  const r = G.move(s, 'left', seq([0, 0]));
  assert.equal(r.moved, false);
  assert.equal(r.gained, 0);
  assert.equal(r.state, s);
  assert.equal(r.state.score, 10);
  assert.equal(r.state.nextId, s.nextId);
  assert.equal(tileCount(r.state), 4);
  assert.equal(r.events.added, null);
});

test('12. 변화 있는 이동: 타일 수 = 이동 전 − 합치기 횟수 + 1', () => {
  const s = stateFrom([
    [2, 2, 2, 2],
    [4, 4, 0, 0],
    [0, 0, 0, 8],
    [0, 0, 0, 0]
  ]);
  const r = G.move(s, 'left', seq([0.5, 0.5]));
  assert.equal(r.events.merges.length, 3);
  assert.equal(tileCount(r.state), tileCount(s) - 3 + 1);
});

test('13. 점수 누적: score가 gained 합과 같음', () => {
  let s = stateFrom([
    [2, 2, 4, 4],
    [8, 8, 0, 0],
    [2, 0, 2, 0],
    [0, 0, 0, 0]
  ]);
  let total = 0;
  const rng = seq([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  ['left', 'right', 'up', 'down', 'left'].forEach((dir) => {
    const r = G.move(s, dir, rng);
    total += r.gained;
    s = r.state;
  });
  assert.ok(total > 0);
  assert.equal(s.score, total);
});

test('14. 새 타일 값과 위치는 rng로 결정적', () => {
  const s = stateFrom([
    [2, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ]);
  const two = G.addRandomTile(s, seq([0, 0.89]));
  const four = G.addRandomTile(s, seq([0, 0.9]));
  assert.equal(two.grid[0][1].value, 2);
  assert.equal(four.grid[0][1].value, 4);
  assert.equal(two.grid[0][1].isNew, true);
  // 빈칸 15개 중 마지막(0.99 → 인덱스 14) = (3,3)
  const last = G.addRandomTile(s, seq([0.99, 0]));
  assert.equal(last.grid[3][3].value, 2);
  // 같은 rng 값이면 같은 결과
  assert.deepEqual(values(G.addRandomTile(s, seq([0.3, 0.5]))), values(G.addRandomTile(s, seq([0.3, 0.5]))));
  // 빈칸이 없으면 그대로
  const full = stateFrom([
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2]
  ]);
  assert.equal(G.addRandomTile(full, seq([0, 0])), full);
});

test('15. createGame: 타일 정확히 2개, 값은 2 또는 4', () => {
  for (let i = 0; i < 50; i += 1) {
    const s = G.createGame(Math.random);
    const vals = values(s).flat().filter((v) => v);
    assert.equal(vals.length, 2);
    vals.forEach((v) => assert.ok(v === 2 || v === 4));
    assert.equal(s.score, 0);
    assert.equal(s.won, false);
    assert.equal(s.over, false);
  }
});

test('16. 승리: 1024 두 개를 합치면 won, keepPlaying 뒤에는 재알림 없음', () => {
  const s = stateFrom([
    [1024, 1024, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ]);
  const r = G.move(s, 'left', seq([0, 0]));
  assert.equal(r.state.won, true);
  assert.equal(r.events.justWon, true);
  assert.equal(r.state.grid[0][0].value, 2048);

  const kept = G.continueGame(r.state);
  assert.equal(kept.keepPlaying, true);
  assert.equal(kept.won, true);

  const big = stateFrom([
    [2048, 2048, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ], { won: true, keepPlaying: true });
  const r2 = G.move(big, 'left', seq([0, 0]));
  assert.equal(r2.state.grid[0][0].value, 4096);
  assert.equal(r2.events.justWon, false);
  assert.equal(r2.state.won, true);
  assert.equal(r2.state.keepPlaying, true);
});

test('17. 게임 오버 판정', () => {
  // 이 이동 뒤 판이 꽉 차고 합칠 쌍이 없어짐
  const s = stateFrom([
    [0, 2, 4, 8],
    [8, 2, 4, 8],
    [2, 4, 8, 2],
    [4, 8, 2, 4]
  ]);
  // 왼쪽 밀기 → (0,3)만 빈칸, 새 타일 2 → 첫 줄 [2,4,8,2]
  const r = G.move(s, 'left', seq([0, 0]));
  assert.equal(r.moved, true);
  assert.deepEqual(values(r.state)[0], [2, 4, 8, 2]);
  assert.equal(r.state.over, true);
  assert.equal(G.canMove(r.state), false);

  const stuck = stateFrom([
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2]
  ]);
  assert.equal(G.canMove(stuck), false);

  const pair = stateFrom([
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 4]
  ]);
  assert.equal(G.emptyCells(pair).length, 0);
  assert.equal(G.canMove(pair), true);
});

test('18. 불변성: move 뒤 입력 상태가 바뀌지 않음', () => {
  const s = stateFrom([
    [2, 2, 4, 0],
    [0, 4, 4, 8],
    [2, 0, 0, 2],
    [0, 0, 0, 0]
  ], { score: 7 });
  const snapshot = JSON.parse(JSON.stringify(s));
  const gridRef = s.grid;
  const rowRefs = s.grid.slice();
  ['left', 'right', 'up', 'down'].forEach((d) => G.move(s, d, seq([0.4, 0.4])));
  assert.deepEqual(JSON.parse(JSON.stringify(s)), snapshot);
  assert.equal(s.grid, gridRef);
  s.grid.forEach((row, i) => assert.equal(row, rowRefs[i]));
});

test('19. deserialize: 잘못된 입력이면 null', () => {
  const ok = {
    grid: [[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 4]],
    score: 4, won: false, keepPlaying: false, over: false
  };
  assert.ok(G.deserialize(JSON.stringify(ok)));
  assert.equal(G.deserialize('{잘못된 json'), null);
  assert.equal(G.deserialize('null'), null);
  assert.equal(G.deserialize(JSON.stringify(Object.assign({}, ok, { grid: [[2, 0, 0], [0, 0, 0], [0, 0, 0]] }))), null);
  assert.equal(G.deserialize(JSON.stringify(Object.assign({}, ok, { grid: ok.grid.slice(0, 3) }))), null);
  const neg = JSON.parse(JSON.stringify(ok));
  neg.grid[1][1] = -2;
  assert.equal(G.deserialize(JSON.stringify(neg)), null);
  const odd = JSON.parse(JSON.stringify(ok));
  odd.grid[1][1] = 3;
  assert.equal(G.deserialize(JSON.stringify(odd)), null);
  const six = JSON.parse(JSON.stringify(ok));
  six.grid[1][1] = 6;
  assert.equal(G.deserialize(JSON.stringify(six)), null);
  assert.equal(G.deserialize(JSON.stringify(Object.assign({}, ok, { score: -1 }))), null);

  // 저장 → 복원 왕복
  const s = G.createGame(seq([0.1, 0.2, 0.3, 0.95]));
  const back = G.deserialize(G.serialize(s));
  assert.deepEqual(values(back), values(s));
  assert.equal(back.score, s.score);
});

test('20. 합치기 이벤트: mergedFrom이 원본 두 id를 가리킴', () => {
  const s = stateFrom([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ]);
  const idA = s.grid[0][0].id;
  const idB = s.grid[0][1].id;
  const r = G.move(s, 'left', seq([0.5, 0]));
  const merged = r.state.grid[0][0];
  assert.equal(merged.value, 4);
  assert.deepEqual(merged.mergedFrom, [idA, idB]);
  assert.notEqual(merged.id, idA);
  assert.notEqual(merged.id, idB);
  assert.equal(r.events.merges.length, 1);
  assert.deepEqual(r.events.merges[0].from, [idA, idB]);
  // 두 원본 모두 목적지 (0,0)으로 가는 이동 이벤트가 있다
  const toOrigin = r.events.moves.filter((m) => m.to.row === 0 && m.to.col === 0).map((m) => m.id);
  assert.deepEqual(toOrigin.sort(), [idA, idB].sort());
});
