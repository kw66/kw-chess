'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const make = require('../assets/engine.js');
const { createMatch, findMoveIndex } = require('../assets/referee.js');
const classic = make('?mode=classic');

function position(text, awake = false) {
  const rows = text.split('/');
  assert.equal(rows.length, 10);
  return rows.map((row) => {
    assert.equal(row.length, 9);
    return Array.from(row, (c) =>
      c === '.'
        ? null
        : {
            owner: c === c.toUpperCase() ? 'red' : 'black',
            type: c.toUpperCase(),
            upgraded: awake,
            layer: 1,
            groups: [1],
          },
    );
  });
}
function swap(board) {
  return board
    .slice()
    .reverse()
    .map((row) => row.map((p) => (p ? { ...p, owner: classic.enemy(p.owner) } : null)));
}
const mirror = (b) => b.map((row) => row.slice().reverse());

test('棋子换到另一翼会改变配合估值，整盘左右翻转保持对称', () => {
  for (const q of ['?mode=classic', '?mode=kw', '?mode=mixed&pu=horse,king&au=horse']) {
    const e = make(q),
      ai = e.createAI(),
      b = e.initBoard();
    b[3][2] = b[6][6] = null;
    b[4][2] = b[9][1];
    b[9][1] = null;
    b[3][3] = b[0][7];
    b[0][7] = null;
    const val = ai.evaluate(b, 'red');
    assert.equal(ai.evaluate(mirror(b), 'red'), val);
    assert.equal(ai.evaluate(swap(b), 'black'), val);
    const c = e.cloneBoard(b);
    c[4][6] = c[4][2];
    c[4][2] = null;
    assert.notEqual(ai.evaluate(c, 'red'), val);
  }
});

test('单马残局两侧都能把 25 手胜势保持到最后实际吃将', async () => {
  const b = position(
    '........./........./....k...b/........./........./........./........./........./...K...h./..B......',
  );
  const ai = classic.createAI();
  for (const start of [swap(b), mirror(swap(b))]) {
    const m = createMatch({ ...classic, initBoard: () => start }, 25);
    for (let n = 25; n > 0; n--) {
      const z = await ai.bestMoveAsync(m.board, m.turn, 3000, m.history, undefined, {
        nodes: 4096,
        matchLimit: 25,
      });
      const stats = ai.searchStats();
      if (n > 2) assert.equal(stats.reason, 'endgame');
      assert.equal(stats.score, (n % 2 ? 1 : -1) * (30000 - n));
      const id = findMoveIndex(m.choices(), z);
      assert.ok(id >= 0);
      assert.equal(m.result, null);
      m.play(id);
    }
    assert.equal(m.result.winner, 'red');
    assert.equal(m.result.reason, '吃将');
  }
  const m = await ai.bestMoveAsync(b, 'black', 3000, [], undefined, { nodes: 4096, matchLimit: 25 });
  assert.ok(m);
  assert.equal(ai.searchStats().score, 29975);
  await ai.bestMoveAsync(b, 'black', 3000, [], undefined, { nodes: 4096, matchLimit: 24 });
  assert.notEqual(ai.searchStats().reason, 'endgame');
  assert.ok(ai.searchStats().score < 29000);
  const h = [
    { board: b, turn: 'black' },
    { board: b, turn: 'red' },
    { board: b, turn: 'black' },
  ];
  await ai.bestMoveAsync(b, 'black', 3000, h, undefined, { nodes: 4096, matchLimit: 200 });
  assert.notEqual(ai.searchStats().reason, 'endgame');
});

test('单马守和要先吃马，残局表不能替裁判结束对局', async () => {
  const b = position(
    '........./...k...../........b/........./........./........./........./........./....Kh.../.........',
  );
  const ai = classic.createAI();
  const m = createMatch({ ...classic, initBoard: () => b });
  const z = await ai.bestMoveAsync(b, 'red', 3000, [], undefined, { nodes: 4096, matchLimit: 200 });
  assert.equal(ai.searchStats().reason, 'hold');
  assert.equal(ai.searchStats().score, 0);
  assert.equal(z.kind, 'eat');
  assert.equal(z.col, 5);
  assert.equal(z.row, 8);
  m.play(findMoveIndex(m.choices(), z));
  assert.equal(m.result, null);
  const game = make('?mode=kw'),
    other = game.createAI();
  const awake = b.map((row) => row.map((x) => (x ? { ...x, upgraded: true } : null)));
  await other.bestMoveAsync(awake, 'red', 3000, [], undefined, { nodes: 4096 });
  assert.ok(!['endgame', 'hold'].includes(other.searchStats().reason));
});

test('无安全着时仍实际落子，优先压缩对方一步制胜的选择', () => {
  const b = position(
    '...ak.R.H/....aR.../b...b..../........p/........./....C...P/....P..../......H../........./..BAKAB..',
  );
  const m = createMatch({ ...classic, initBoard: () => swap(b) });
  const finishes = (z) => {
    const { board } = classic.applyMove(m.board, z.srcCol, z.srcRow, z);
    return classic
      .genAll(board, 'black')
      .filter((t) => classic.applyMove(board, t.srcCol, t.srcRow, t).kingCaptured === 'red').length;
  };
  const scores = m.choices().map(finishes);
  assert.equal(Math.min(...scores), 1);
  assert.ok(scores.some((x) => x > 1));
  const ai = classic.createAI();
  const choice = ai.bestMove(m.board, 'red', 2000, [], { nodes: 4096 });
  assert.equal(ai.searchStats().reason, 'forced-loss');
  assert.equal(finishes(choice), 1);
  m.play(findMoveIndex(m.choices(), choice));
  assert.equal(m.result, null);
});

test('浏览器无法解压残局库时，保留普通搜索并只返回真实候选', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(require.resolve('../assets/search-core.js'), 'utf8');
  const create = vm.runInNewContext(source + '\ncreateBoardSearch', { DecompressionStream: undefined });
  const ai = create(classic, require('../assets/search-data.js')());
  const b = position(
    '........./........./....k...b/........./........./........./........./........./...K...h./..B......',
  );
  const move = await ai.bestMoveAsync(b, 'black', 2000, [], undefined, { nodes: 4096 });
  assert.ok(findMoveIndex(classic.genAll(b, 'black'), move) >= 0);
  assert.ok(!['endgame', 'hold'].includes(ai.searchStats().reason));
});

test('黑马吃车后要用 36 手制胜，允许运行时从换子前探到库内，不能越过比赛上限', async () => {
  const before = position(
    '........./........./.....k.../........./......R../........h/....P..../....K..../........./.........',
  );
  const ai = classic.createAI();
  for (const start of [before, mirror(before), swap(before), mirror(swap(before))]) {
    const side = start.flat().find((p) => p?.type === 'H').owner;
    const pick = async (cap) =>
      ai.bestMoveAsync(start, side, 3000, [], undefined, { nodes: 2048, depth: 1, matchLimit: cap });
    await pick(36);
    assert.ok(Math.abs(ai.searchStats().score) < 29000);
    const m = await pick(37);
    assert.equal(ai.searchStats().score, 30000 - 37);
    assert.equal(start[m.srcRow][m.srcCol].type, 'H');
    assert.equal(start[m.row][m.col].type, 'R');
    const board = classic.applyMove(start, m.srcCol, m.srcRow, m).board;
    await ai.bestMoveAsync(board, classic.enemy(side), 3000, [], undefined, { nodes: 2048, matchLimit: 36 });
    assert.equal(ai.searchStats().reason, 'endgame');
    assert.equal(ai.searchStats().score, 36 - 30000);
  }
  const game = createMatch({ ...classic, initBoard: () => swap(before) }, 37);
  for (let left = 37; left > 0; left--) {
    assert.equal(game.result, null);
    const z = await ai.bestMoveAsync(game.board, game.turn, 3000, game.history, undefined, {
      nodes: 4096,
      matchLimit: 37,
    });
    assert.equal(ai.searchStats().score, (left % 2 ? 1 : -1) * (30000 - left));
    game.play(findMoveIndex(game.choices(), z));
  }
  assert.deepEqual(game.result, { winner: 'red', reason: '吃将' });
});
