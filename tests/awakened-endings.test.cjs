'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMatch, findMoveIndex } = require('../assets/referee.js');
const game = require('../assets/engine.js')('?mode=kw');
const board = (...pieces) => {
  const b = game.emptyBoard();
  for (const [name, i, groups = [1]] of pieces) {
    assert.equal(b[(i / 9) | 0][i % 9], null);
    b[(i / 9) | 0][i % 9] = {
      type: name.toUpperCase(),
      owner: name.toUpperCase() === name ? 'red' : 'black',
      upgraded: true,
      groups,
      layer: groups.reduce((a, x) => a + x, 0),
    };
  }
  return b;
};
const make = (...items) => board(['K', 85], ['k', 4], ...items);
const ai = game.createAI();
async function pick(b, t = 'red', limit = 200, history = []) {
  const m = await ai.bestMoveAsync(b, t, 3000, history, undefined, {
    nodes: 2048,
    matchLimit: limit,
    analyze: true,
  });
  assert.ok(findMoveIndex(game.genAll(b, t), m) >= 0);
  return { m, ...ai.searchStats() };
}
const horizontal = (b) => b.map((r) => r.slice().reverse());
const swap = (b) =>
  b
    .slice()
    .reverse()
    .map((r) => r.map((p) => (p ? { ...p, owner: game.enemy(p.owner) } : null)));

test('合体双马走同一格，拆开五手擒将，整叠要七手', async () => {
  const b = make(['H', 38, [2]]);
  const five = await pick(b, 'red', 5);
  assert.equal(five.reason, 'endgame');
  assert.equal(five.score, 29995);
  assert.deepEqual([five.m.col, five.m.row, five.m.layers], [4, 3, 1]);
  const whole = game.genAll(b, 'red').find((z) => z.col === 4 && z.row === 3 && z.layers === 2);
  const other = game.applyMove(b, whole.srcCol, whole.srcRow, whole);
  const defend = await pick(other.board, 'black', 6);
  assert.equal(defend.score, -29994);
  assert.equal((await pick(b, 'red', 4)).reason, 'hold');
  const split = game.applyMove(b, 2, 4, five.m);
  assert.equal(split.board[4][2].layer, 1);
  assert.equal(split.board[3][4].layer, 1);
  assert.equal((await pick(split.board, 'black')).score, -29996);
});

test('双兵自动合体，九手内按引擎的自爆结算擒将，末手之前不会提前判负', async () => {
  const b = make(['P', 47], ['P', 48]);
  assert.equal((await pick(b, 'red', 8)).score, 0);
  const m = createMatch({ ...game, initBoard: () => b }, 9);
  for (let n = 0; n < 9; n++) {
    assert.equal(m.result, null);
    const reply = await pick(m.board, m.turn, 9, m.history);
    assert.equal(reply.score, (n % 2 ? -1 : 1) * (30000 - 9 + n));
    if (!n) assert.equal(reply.m.kind, 'stack');
    if (n === 8) assert.equal(reply.m.kind, 'explode');
    m.play(findMoveIndex(m.choices(), reply.m));
    if (!n) assert.deepEqual(m.board[5][3].groups, [2]);
  }
  assert.deepEqual(m.result, { winner: 'red', reason: '爆炸杀王', explosionRound: 1 });
});

test('双仕的两条斜线、敌我相和交叉组合均按盘面左右与执色对称', async () => {
  for (const [b, d] of [
    [make(['A', 29], ['A', 62]), 9],
    [make(['A', 29], ['A', 61]), 0],
    [make(['C', 29], ['C', 62]), 0],
    [board(['k', 5], ['K', 66], ['b', 82], ['B', 89]), 19],
    [board(['k', 23], ['a', 49], ['B', 65], ['K', 67]), 7],
    [board(['k', 3], ['H', 12], ['B', 44], ['K', 66]), 5],
    [board(['k', 21], ['P', 26], ['K', 76], ['P', 81]), 31],
  ]) {
    for (const p of [b, horizontal(b)])
      for (const flipped of [false, true]) {
        const q = await pick(flipped ? swap(p) : p, flipped ? 'black' : 'red');
        assert.equal(q.reason, d ? 'endgame' : 'hold');
        assert.equal(q.score, d ? 30000 - d : 0);
      }
  }
});

test('车落在同一个格，顺手推仕五格反而让两仕走上同路', async () => {
  for (const pushed of [false, true]) {
    const start = make(['R', 63], ['r', 2], ['A', 55], ['A', 66]);
    const m = createMatch({ ...game, initBoard: () => start });
    for (const [from, to] of [
      [63, pushed ? 66 : 65],
      [2, 65],
      [55, 65],
    ]) {
      const i = m.choices().findIndex((z) => z.srcRow * 9 + z.srcCol === from && z.row * 9 + z.col === to);
      assert.ok(i >= 0);
      m.play(i);
      assert.equal(m.result, null);
    }
    assert.equal(m.board[7][2].type, 'A');
    assert.equal(m.board[7][pushed ? 8 : 3].type, 'A');
    const reply = await pick(m.board, m.turn, 200, m.history);
    assert.equal(reply.reason, pushed ? 'hold' : 'endgame');
    assert.equal(reply.score, pushed ? 0 : -29980);
  }
});

test('前面出现过同一个局面，仍能认出唯一的守和落点', async () => {
  const start = make(['b', 38], ['p', 67]);
  const match = createMatch({ ...game, initBoard: () => start }, 24);
  for (const [from, to] of [
    [85, 84],
    [4, 13],
    [84, 85],
    [13, 4],
    [85, 84],
    [38, 22],
    [84, 85],
    [67, 68],
  ]) {
    const i = match.choices().findIndex((z) => z.srcRow * 9 + z.srcCol === from && z.row * 9 + z.col === to);
    assert.ok(i >= 0);
    match.play(i);
    assert.equal(match.result, null);
  }
  assert.deepEqual(match.history[0], match.history[4]);
  const q = await pick(match.board, match.turn, 24, match.history);
  assert.equal(q.reason, 'hold');
  assert.deepEqual([q.score, q.m.col, q.m.row], [0, 5, 9]);
  const lost = match.choices().find((z) => z.col === 3 && z.row === 8);
  const a = game.applyMove(match.board, lost.srcCol, lost.srcRow, lost);
  assert.equal((await pick(a.board, 'black')).score, 29991);
});

test('多种守和着法不必耗尽整手预算，进度回报也不应显示静态子力差', async () => {
  const b = make(['C', 29], ['C', 62]);
  const results = [];
  const z = await ai.bestMoveAsync(b, 'red', 3000, [], undefined, {
    nodes: 65536,
    matchLimit: 200,
    report: (_z, stats) => results.push(stats.score),
  });
  const st = ai.searchStats();
  assert.equal(st.reason, 'hold');
  assert.equal(st.score, 0);
  assert.ok(st.nodes <= 4096);
  assert.ok(results.every((x) => x === 0));
  assert.ok(findMoveIndex(game.genAll(b, 'red'), z) >= 0);
});

test('将帅层数、宫外活动、未觉醒和第三层子力不能误用四子残局', async () => {
  const a = make(['P', 47], ['P', 48]);
  a[5][2].upgraded = false;
  const b = make(['P', 47], ['P', 48]);
  b[6][4] = b[9][4];
  b[9][4] = null;
  for (const p of [
    a,
    b,
    make(['P', 47, [3]]),
    make(['H', 38, [2]], ['P', 34]),
    board(['K', 85], ['k', 4, [2]], ['P', 47], ['P', 48]),
  ]) {
    const q = await pick(p);
    assert.ok(!['hold', 'endgame'].includes(q.reason));
  }
});

test('四子局存在可能的第三次重复时，不能套用不计历史的强制胜线', async () => {
  const b = make(['P', 47], ['P', 48]);
  const { m } = await pick(b);
  const next = game.applyMove(b, m.srcCol, m.srcRow, m).board;
  const old = [
    { board: next, turn: 'black' },
    { board: b, turn: 'red' },
    { board: next, turn: 'black' },
  ];
  const r = await pick(b, 'red', 200, old);
  assert.notEqual(r.reason, 'endgame');
  assert.ok(r.score < 29000);
});

test('叠在同一格的两枚棋子，合体前后有不同胜线', async () => {
  for (const [type, i, plies] of [
    ['H', 3, 7],
    ['B', 13, 5],
  ]) {
    const fused = await pick(make([type, i, [2]]));
    const piled = await pick(make([type, i, [1, 1]]));
    assert.equal(fused.score, 30000 - plies);
    assert.equal(piled.score, 30000 - plies - 2);
    assert.equal((await pick(make([type, i, [1, 1]]), 'red', plies)).reason, 'hold');
  }
});

test('只算一层也能看清吃卒后转入双兵残局，轮到对手先应', async () => {
  const b = make(['P', 56], ['P', 48], ['p', 47]);
  for (const flip of [false, true]) {
    const side = flip ? 'black' : 'red',
      at = flip ? swap(b) : b;
    const m = await ai.bestMoveAsync(at, side, 3000, [], undefined, {
      nodes: 2048,
      depth: 1,
      matchLimit: 200,
      analyze: true,
    });
    assert.equal(ai.searchStats().depth, 1);
    assert.equal(ai.searchStats().score, 29989);
    assert.deepEqual([m.kind, m.srcCol, m.col, m.row], ['eat', 2, 2, flip ? 4 : 5]);
    const out = game.applyMove(at, m.srcCol, m.srcRow, m);
    assert.equal((await pick(out.board, game.enemy(side))).score, -29990);
  }
});
