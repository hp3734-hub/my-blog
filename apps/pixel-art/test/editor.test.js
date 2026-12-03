'use strict';

// 도트 공방 로직 테스트 — 실행: node --test apps/pixel-art/test/
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const P = require(path.join(__dirname, '..', 'editor.js'));

const RED = '#ef6b4b';
const BLUE = '#2f5fd0';

// 인접 점 사이 x·y 차가 각각 1 이하인지
function assertContinuous(points) {
  for (let i = 1; i < points.length; i += 1) {
    assert.ok(Math.abs(points[i].x - points[i - 1].x) <= 1, '가로로 끊김 ' + i);
    assert.ok(Math.abs(points[i].y - points[i - 1].y) <= 1, '세로로 끊김 ' + i);
  }
}

// ---------- 격자·칠하기 ----------

test('1. createGrid: 256칸 모두 null, 비어 있음', function () {
  const g = P.createGrid();
  assert.equal(g.size, 16);
  assert.equal(g.pixels.length, 256);
  assert.ok(g.pixels.every(function (p) { return p === null; }));
  assert.equal(P.isEmpty(g), true);
});

test('2. setPixel 후 getPixel이 그 색, 원래 격자는 불변', function () {
  const g = P.createGrid();
  const g2 = P.setPixel(g, 3, 5, RED);
  assert.equal(P.getPixel(g2, 3, 5), RED);
  assert.equal(P.getPixel(g, 3, 5), null);
  assert.equal(P.isEmpty(g), true);
  assert.equal(P.isEmpty(g2), false);
  assert.equal(P.getPixel(g2, -1, 0), undefined);
});

test('3. setPixel 같은 값·범위 밖이면 같은 객체', function () {
  const g = P.setPixel(P.createGrid(), 1, 1, RED);
  assert.equal(P.setPixel(g, 1, 1, RED), g);
  assert.equal(P.setPixel(g, 0, 0, null), g);
  assert.equal(P.setPixel(g, -1, 0, RED), g);
  assert.equal(P.setPixel(g, 16, 0, RED), g);
  assert.equal(P.setPixel(g, 0, 16, RED), g);
});

test('4. normalizeColor', function () {
  assert.equal(P.normalizeColor('#ABC'), '#aabbcc');
  assert.equal(P.normalizeColor('#FF00aa'), '#ff00aa');
  assert.equal(P.normalizeColor('red'), null);
  assert.equal(P.normalizeColor('#12345'), null);
  assert.equal(P.normalizeColor(''), null);
  assert.equal(P.normalizeColor(null), null);
});

// ---------- 선 보간 ----------

test('5. linePoints 한 점', function () {
  assert.deepEqual(P.linePoints(0, 0, 0, 0), [{ x: 0, y: 0 }]);
});

test('6. 가로·세로·45° 대각선: 양 끝 포함, 개수 = max(|dx|,|dy|)+1', function () {
  const cases = [[0, 0, 7, 0], [2, 9, 2, 1], [0, 0, 5, 5], [6, 1, 1, 6]];
  cases.forEach(function (c) {
    const pts = P.linePoints(c[0], c[1], c[2], c[3]);
    assert.equal(pts.length, Math.max(Math.abs(c[2] - c[0]), Math.abs(c[3] - c[1])) + 1);
    assert.deepEqual(pts[0], { x: c[0], y: c[1] });
    assert.deepEqual(pts[pts.length - 1], { x: c[2], y: c[3] });
    assertContinuous(pts);
  });
});

test('7. 가파른 선·역방향: 연속, 시작점부터 순서', function () {
  const steep = P.linePoints(0, 0, 3, 10);
  assert.deepEqual(steep[0], { x: 0, y: 0 });
  assert.deepEqual(steep[steep.length - 1], { x: 3, y: 10 });
  assert.equal(steep.length, 11);
  assertContinuous(steep);

  const rev = P.linePoints(10, 3, 0, 0);
  assert.deepEqual(rev[0], { x: 10, y: 3 });
  assert.deepEqual(rev[rev.length - 1], { x: 0, y: 0 });
  assert.equal(rev.length, 11);
  assertContinuous(rev);
});

test('8. drawLine: 범위 밖 끝점에서 행 8만 칠하고 예외 없음', function () {
  const g = P.drawLine(P.createGrid(), -5, 8, 20, 8, RED);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      assert.equal(P.getPixel(g, x, y), y === 8 ? RED : null);
    }
  }
  // 바뀐 칸이 없으면 같은 객체
  assert.equal(P.drawLine(g, 0, 8, 15, 8, RED), g);
  assert.equal(P.drawLine(g, -5, -5, -1, -1, RED), g);
});

// ---------- 채우기 ----------

test('9. 빈 격자 채우기 → 256칸 모두 같은 색', function () {
  const g = P.floodFill(P.createGrid(), 0, 0, RED);
  assert.ok(g.pixels.every(function (p) { return p === RED; }));
});

test('10. 닫힌 사각형 안쪽만 채워짐', function () {
  let g = P.createGrid();
  // (2,2)~(6,6) 테두리
  for (let i = 2; i <= 6; i += 1) {
    g = P.setPixel(g, i, 2, BLUE);
    g = P.setPixel(g, i, 6, BLUE);
    g = P.setPixel(g, 2, i, BLUE);
    g = P.setPixel(g, 6, i, BLUE);
  }
  const f = P.floodFill(g, 4, 4, RED);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const inside = x > 2 && x < 6 && y > 2 && y < 6;
      const border = (x >= 2 && x <= 6 && y >= 2 && y <= 6) && !inside;
      const expected = inside ? RED : border ? BLUE : null;
      assert.equal(P.getPixel(f, x, y), expected, x + ',' + y);
    }
  }
});

test('11. 대각선으로만 닿은 칸은 채우지 않음', function () {
  let g = P.createGrid();
  // (0,0)을 둘러싸는 벽: (1,0), (0,1). (1,1)은 대각선 이웃
  g = P.setPixel(g, 1, 0, BLUE);
  g = P.setPixel(g, 0, 1, BLUE);
  const f = P.floodFill(g, 0, 0, RED);
  assert.equal(P.getPixel(f, 0, 0), RED);
  assert.equal(P.getPixel(f, 1, 1), null);
});

test('12. 같은 색으로 채우기·범위 밖 → 같은 객체', function () {
  const g = P.setPixel(P.createGrid(), 0, 0, RED);
  assert.equal(P.floodFill(g, 0, 0, RED), g);
  assert.equal(P.floodFill(g, -1, 0, BLUE), g);
});

test('13. 색 칸 위 채우기는 같은 색으로 연결된 영역만', function () {
  let g = P.drawLine(P.createGrid(), 0, 0, 5, 0, RED);
  g = P.setPixel(g, 10, 0, RED); // 떨어진 같은 색
  const f = P.floodFill(g, 2, 0, BLUE);
  for (let x = 0; x <= 5; x += 1) assert.equal(P.getPixel(f, x, 0), BLUE);
  assert.equal(P.getPixel(f, 10, 0), RED);
  assert.equal(P.getPixel(f, 6, 0), null);
  assert.equal(P.getPixel(f, 0, 1), null);
});

// ---------- 기록 ----------

test('14. record → undo → redo 왕복', function () {
  const g0 = P.createGrid();
  const g1 = P.setPixel(g0, 0, 0, RED);
  const g2 = P.setPixel(g1, 1, 0, BLUE);
  let h = P.createHistory(g0);
  assert.equal(P.canUndo(h), false);
  h = P.record(h, g1);
  h = P.record(h, g2);
  assert.equal(h.present, g2);
  h = P.undo(h);
  assert.equal(h.present, g1);
  assert.equal(P.canRedo(h), true);
  h = P.undo(h);
  assert.equal(h.present, g0);
  assert.equal(P.canUndo(h), false);
  h = P.redo(h);
  assert.equal(h.present, g1);
  h = P.redo(h);
  assert.equal(h.present, g2);
  assert.equal(P.canRedo(h), false);
});

test('15. undo 뒤 새 record → future 비워짐', function () {
  const g0 = P.createGrid();
  const g1 = P.setPixel(g0, 0, 0, RED);
  const g3 = P.setPixel(g0, 5, 5, BLUE);
  let h = P.record(P.createHistory(g0), g1);
  h = P.undo(h);
  h = P.record(h, g3);
  assert.equal(h.future.length, 0);
  assert.equal(P.canRedo(h), false);
  assert.equal(h.present, g3);
});

test('16. 101번 기록 → past 100개, 가장 오래된 것 하나만 버림, 100번 undo 가능', function () {
  // gs[0]은 시작 격자, gs[1]~gs[101]은 차례로 기록한 격자
  const gs = [P.createGrid()];
  let h = P.createHistory(gs[0]);
  for (let i = 0; i < 101; i += 1) {
    const g = P.setPixel(gs[i], i % 16, Math.floor(i / 16), RED);
    gs.push(g);
    h = P.record(h, g);
  }
  assert.equal(h.past.length, 100);
  assert.equal(h.present, gs[101]);
  // 가장 오래된 gs[0] 하나만 버려지고 순서는 그대로
  assert.equal(h.past[0], gs[1]);
  assert.equal(h.past[99], gs[100]);
  assert.equal(h.past.indexOf(gs[0]), -1);
  // 100번 되돌리면 gs[1]에 닿고, 더는 되돌릴 수 없음
  for (let i = 0; i < 100; i += 1) {
    assert.equal(P.canUndo(h), true, (i + 1) + '번째 undo');
    h = P.undo(h);
    assert.equal(h.present, gs[100 - i]);
  }
  assert.equal(h.present, gs[1]);
  assert.equal(P.canUndo(h), false);
  assert.equal(P.undo(h), h);
  assert.equal(h.future.length, 100);
});

test('17. 같은 격자 record·빈 기록 undo/redo → 그대로', function () {
  const g = P.createGrid();
  const h = P.createHistory(g);
  assert.equal(P.record(h, g), h);
  assert.equal(P.undo(h), h);
  assert.equal(P.redo(h), h);
});

// ---------- PNG·기타 ----------

test('18. toRGBA 1배', function () {
  const g = P.setPixel(P.createGrid(), 2, 1, RED);
  const img = P.toRGBA(g, 1);
  assert.equal(img.width, 16);
  assert.equal(img.height, 16);
  assert.equal(img.data.length, 1024);
  assert.equal(img.data[3], 0);
  const o = (1 * 16 + 2) * 4;
  assert.deepEqual(Array.from(img.data.slice(o, o + 4)), [239, 107, 75, 255]);
});

test('19. toRGBA 16배: 블록 전체 같은 색, 이웃과 섞이지 않음, 잘못된 scale은 예외', function () {
  let g = P.setPixel(P.createGrid(), 3, 4, RED);
  g = P.setPixel(g, 4, 4, BLUE);
  const s = 16;
  const img = P.toRGBA(g, s);
  assert.equal(img.width, 256);
  assert.equal(img.height, 256);
  function px(x, y) {
    const o = (y * img.width + x) * 4;
    return Array.from(img.data.slice(o, o + 4));
  }
  for (let y = 4 * s; y < 5 * s; y += 1) {
    for (let x = 3 * s; x < 4 * s; x += 1) {
      assert.deepEqual(px(x, y), [239, 107, 75, 255]);
    }
  }
  // 경계 픽셀
  assert.deepEqual(px(4 * s - 1, 4 * s), [239, 107, 75, 255]);
  assert.deepEqual(px(4 * s, 4 * s), [47, 95, 208, 255]);
  assert.deepEqual(px(3 * s - 1, 4 * s), [0, 0, 0, 0]);
  assert.deepEqual(px(3 * s, 4 * s - 1), [0, 0, 0, 0]);
  assert.deepEqual(px(3 * s, 5 * s), [0, 0, 0, 0]);
  assert.throws(function () { P.toRGBA(g, 0); });
  assert.throws(function () { P.toRGBA(g, 1.5); });
});

test('20. pointerToCell 경계값과 비율', function () {
  assert.deepEqual(P.pointerToCell(0, 0, 320, 320), { x: 0, y: 0 });
  assert.deepEqual(P.pointerToCell(319.99, 319.99, 320, 320), { x: 15, y: 15 });
  assert.deepEqual(P.pointerToCell(320, 320, 320, 320), { x: 16, y: 16 });
  assert.deepEqual(P.pointerToCell(-1, -0.5, 320, 320), { x: -1, y: -1 });
  assert.deepEqual(P.pointerToCell(100, 50, 200, 200), { x: 8, y: 4 });
  assert.deepEqual(P.pointerToCell(100, 50, 400, 400), { x: 4, y: 2 });
});

test('21. moveCursor: 각 키, 가장자리 정지, 모르는 키 null', function () {
  const c = { x: 5, y: 5 };
  assert.deepEqual(P.moveCursor(c, 'ArrowUp'), { x: 5, y: 4 });
  assert.deepEqual(P.moveCursor(c, 'ArrowDown'), { x: 5, y: 6 });
  assert.deepEqual(P.moveCursor(c, 'ArrowLeft'), { x: 4, y: 5 });
  assert.deepEqual(P.moveCursor(c, 'ArrowRight'), { x: 6, y: 5 });
  assert.deepEqual(P.moveCursor(c, 'Home'), { x: 0, y: 5 });
  assert.deepEqual(P.moveCursor(c, 'End'), { x: 15, y: 5 });
  assert.deepEqual(P.moveCursor(c, 'PageUp'), { x: 5, y: 0 });
  assert.deepEqual(P.moveCursor(c, 'PageDown'), { x: 5, y: 15 });
  assert.deepEqual(P.moveCursor({ x: 0, y: 0 }, 'ArrowUp'), { x: 0, y: 0 });
  assert.deepEqual(P.moveCursor({ x: 0, y: 0 }, 'ArrowLeft'), { x: 0, y: 0 });
  assert.deepEqual(P.moveCursor({ x: 15, y: 15 }, 'ArrowDown'), { x: 15, y: 15 });
  assert.deepEqual(P.moveCursor({ x: 15, y: 15 }, 'ArrowRight'), { x: 15, y: 15 });
  assert.equal(P.moveCursor(c, 'KeyA'), null);
});

test('22. addRecentColor: 앞 추가, 중복 이동, 최대 6개, 팔레트 색 무시', function () {
  let list = [];
  list = P.addRecentColor(list, '#123456');
  list = P.addRecentColor(list, '#ABCDEF');
  assert.deepEqual(list, ['#abcdef', '#123456']);
  list = P.addRecentColor(list, '#123456');
  assert.deepEqual(list, ['#123456', '#abcdef']);
  const before = list;
  assert.equal(P.addRecentColor(list, '#ef6b4b'), before);
  for (let i = 0; i < 10; i += 1) list = P.addRecentColor(list, '#00000' + i);
  assert.equal(list.length, 6);
  assert.equal(list[0], '#000009');
});

test('23. fileName', function () {
  assert.equal(P.fileName(new Date(2026, 11, 3, 9, 5, 7), 256), 'pixel-art-20261203-090507-256px.png');
});

test('24. serialize/deserialize 왕복과 검증', function () {
  const g = P.setPixel(P.setPixel(P.createGrid(), 0, 0, RED), 15, 15, BLUE);
  const back = P.deserialize(P.serialize(g));
  assert.deepEqual(back, g);

  assert.equal(P.deserialize('{oops'), null);
  assert.equal(P.deserialize(JSON.stringify({ v: 2, size: 16, pixels: g.pixels })), null);
  assert.equal(P.deserialize(JSON.stringify({ v: 1, size: 8, pixels: g.pixels })), null);
  assert.equal(P.deserialize(JSON.stringify({ v: 1, size: 16, pixels: g.pixels.slice(0, 255) })), null);
  const bad = g.pixels.slice();
  bad[3] = '#zzzzzz';
  assert.equal(P.deserialize(JSON.stringify({ v: 1, size: 16, pixels: bad })), null);
  assert.equal(P.deserialize('null'), null);

  const upper = g.pixels.slice();
  upper[1] = '#ABCDEF';
  const u = P.deserialize(JSON.stringify({ v: 1, size: 16, pixels: upper }));
  assert.equal(P.getPixel(u, 1, 0), '#abcdef');
});

test('25. PALETTE: 16개, 정규화된 hex, 값·이름 중복 없음', function () {
  assert.equal(P.PALETTE.length, 16);
  P.PALETTE.forEach(function (c) {
    assert.equal(P.normalizeColor(c.hex), c.hex);
  });
  assert.equal(new Set(P.PALETTE.map(function (c) { return c.hex; })).size, 16);
  assert.equal(new Set(P.PALETTE.map(function (c) { return c.name; })).size, 16);
});

test('isLightColor·hexToRgb', function () {
  assert.deepEqual(P.hexToRgb('#ef6b4b'), { r: 239, g: 107, b: 75 });
  assert.equal(P.isLightColor('#ffffff'), true);
  assert.equal(P.isLightColor('#f7dc5c'), true);
  assert.equal(P.isLightColor('#1b1b24'), false);
  assert.equal(P.isLightColor('#2f5fd0'), false);
});
