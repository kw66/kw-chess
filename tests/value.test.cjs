'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const rules = require('../assets/engine.js');
const data = require('../assets/search-data.js');
const create = require('../assets/search-core.js');

test('七种棋子各有十横行五个对称位置，末行不和下一种棋子共享编号', () => {
  const training = data();
  const game = rules('?mode=mixed');
  const model = training.mixed;
  const half = model[0].length / 2;
  assert.ok(half >= 350);
  // A marker for each feature. All material and layer markers are zero.
  model[0].fill(0);
  for (let i = 0; i < 350; i++) {
    model[0][i] = (i + 1) / 1200;
    model[0][half + i] = (i + 351) / 1200;
  }
  model[3].fill(0);
  const ai = create(game, training),
    sim = ai._simulator;
  const set = new Set();
  for (const owner of ['red', 'black'])
    for (const upgraded of [true, false])
      for (const type of 'KRHCBAP') {
        for (let y = 0; y < 10; y++)
          for (let x = 0; x < 9; x++) {
            const b = game.emptyBoard();
            b[y][x] = { owner, type, layer: 1, groups: [1], upgraded };
            sim.setup(b);
            const actual = sim.evalParts()[1];
            const col = Math.min(x, 8 - x),
              rank = owner === 'red' ? 9 - y : y;
            const expected = 1 + col + rank * 5 + 'KRHCBAP'.indexOf(type) * 50 + (upgraded ? 0 : 350);
            assert.equal(actual, owner === 'red' ? expected : -expected);
            set.add(Math.abs(actual));
          }
      }
  assert.equal(set.size, 700);
});

test('多步推演跳过中间估值，分叉和撤销后仍与从头计算相同', () => {
  for (const query of [
    '?mode=kw',
    '?mode=classic',
    '?mode=mixed&pu=horse,pawn,rook,bishop&au=rook,cannon,advisor,pawn',
  ]) {
    const e = rules(query),
      s = e.createAI()._simulator,
      ref = e.createAI()._simulator;
    const start = e.initBoard();
    s.setup(start);
    const verify = (board) => {
      ref.setup(board);
      const stats = s.stat();
      assert.deepEqual(stats.with(3, 0), ref.stat());
      assert.deepEqual(s.evalParts(), ref.evalParts());
      return stats[3];
    };
    let seed = 80122;
    for (let i = 0; i < 30; i++) {
      let b = start,
        turn = 'red';
      const saved = [[0, start]];
      for (let j = 0; j < 30; j++) {
        const moves = e.genAll(b, turn);
        if (!moves.length) break;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const m = moves[seed % moves.length];
        s.make(s.pack(m));
        const next = e.applyMove(b, m.srcCol, m.srcRow, m);
        if (next.kingCaptured) break;
        b = next.board;
        turn = e.enemy(turn);
        if (j % 4 === 2) saved.push([verify(b), b]);
      }
      for (const [ptr, board] of saved.reverse()) {
        s.undo(ptr);
        verify(board);
        const m = e.genAll(board, 'red')[0];
        if (!m) continue;
        s.make(s.pack(m));
        verify(e.applyMove(board, m.srcCol, m.srcRow, m).board);
        s.undo(ptr);
        verify(board);
      }
    }
  }
});

test('长驻线程跨过有符号 32 位标记上限，马的前向与反向连跳仍与正常搜索一致', () => {
  const source = require('node:fs').readFileSync(require.resolve('../assets/search-core.js'), 'utf8');
  // Start just before wrapping, seed stale marks for generation 1 as well.
  // No testing option is exposed by the game worker.
  const init = source.replace('let stamp = 0;', 'let stamp = 0x7fffffff; seen.fill(1);');
  assert.notEqual(source, init);
  const build = require('node:vm').runInNewContext(init + '\ncreateBoardSearch');
  for (const query of ['?mode=kw', '?mode=mixed&pu=horse&au=rook', '?mode=mixed&au=horse&pu=bishop']) {
    const r = rules(query),
      b = r.initBoard(),
      normal = create(r, data())._simulator;
    normal.setup(b);
    for (const entry of ['check', 'gen']) {
      const edge = build(r, data())._simulator;
      edge.setup(b);
      if (entry === 'check') assert.equal(edge.check(0), normal.check(0));
      for (const side of [0, 8, 8, 0]) {
        for (const only of [false, true]) {
          const end = edge.gen(side, 0, only);
          assert.equal(end, normal.gen(side, 0, only));
          assert.deepEqual(Array.from(edge.moves.slice(0, end)), Array.from(normal.moves.slice(0, end)));
          assert.deepEqual(Array.from(edge.gains.slice(0, end)), Array.from(normal.gains.slice(0, end)));
        }
        assert.equal(edge.check(side), normal.check(side));
      }
    }
  }
});
