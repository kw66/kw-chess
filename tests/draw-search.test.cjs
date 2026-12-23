const { test } = require('node:test');
const assert = require('node:assert/strict');
const create = require('../assets/engine.js');
const { createMatch, findMoveIndex } = require('../assets/referee.js');

// A rook can push an awakened king outside its palace. There it moves
// orthogonally. Only two squares are reachable from this corner.
function corner(items, limit = 200) {
  const e = create('?mode=kw');
  const m = createMatch(e, limit);
  for (const row of m.board) row.fill(null);
  for (const [x, y, t, layers] of ('40k ' + items).split(' ')) {
    const type = t.toUpperCase();
    const layer = Number(layers) || 1;
    m.board[y][x] = { owner: type === t ? 'red' : 'black', type, upgraded: true, layer, groups: [layer] };
  }
  return { e, m, ai: e.createAI() };
}
function search(m, ai, options) {
  const z = ai.bestMove(m.board, m.turn, 1500, m.history, { nodes: 4096, ...options });
  const i = findMoveIndex(m.choices(), z);
  assert.ok(i >= 0);
  return i;
}

test('末手有受攻击但不失将的走法，不能撞厚子自杀', () => {
  const { e, m, ai } = corner('09K 19h2 00r', 1);
  const move = search(m, ai, { matchLimit: 1 });
  assert.equal(m.choices()[move].kind, 'move');
  assert.equal(Math.abs(ai.searchStats().score), 0);
  m.play(move);
  assert.deepEqual(m.result, { winner: null, reason: '达到手数上限' });
  assert.equal(e.assessKingDanger(m.board, 'red'), 'fatal');
  const { m: unbounded, ai: same } = corner('09K 19h2 00r');
  const lastChance = search(unbounded, same);
  assert.equal(unbounded.choices()[lastChance].kind, 'move');
  assert.ok(same.searchStats().score < -29000);
});
test('末手若所有候选都立即失将，不能当作满手和棋', () => {
  const { m, ai } = corner('09K 19h2 08r2', 1);
  m.play(search(m, ai, { matchLimit: 1 }));
  assert.equal(m.result.winner, 'black');
  assert.equal(ai.searchStats().score, -29999);
});
test('实际杀王优先于封顶保和', () => {
  const { m, ai } = corner('09K 19h2 00r 46R', 1);
  m.play(search(m, ai, { matchLimit: 1 }));
  assert.equal(m.result.winner, 'red');
});
test('三次重复可解必败，第二次出现不能冒充和棋', () => {
  const { m, ai } = corner('07K 00r 10r');
  const step = (col, row) => {
    const i = m
      .choices()
      .findIndex((v) => v.col === col && v.row === row && m.board[v.srcRow][v.srcCol].type === 'K');
    assert.ok(i >= 0);
    m.play(i);
    assert.equal(m.result, null);
  };
  for (let round = 0; round < 2; round++) {
    step(0, 8);
    step(4, 1);
    step(0, 9);
    step(4, 0);
    if (round === 0) {
      search(m, ai, { matchLimit: 200 });
      assert.ok(ai.searchStats().score < -29000);
    }
  }
  m.play(search(m, ai, { matchLimit: 200 }));
  assert.deepEqual(m.result, { winner: null, reason: '三次重复' });
  assert.equal(Math.abs(ai.searchStats().score), 0);
});

test('第三次重复在比赛可保和，剧情和自由对弈仍要避开车口', () => {
  const { e, m, ai } = corner('07K 00r');
  for (let i = 0; i < 2; i++) {
    for (const [x, y] of [
      [0, 8],
      [4, 1],
      [0, 9],
      [4, 0],
    ]) {
      const k = m
        .choices()
        .findIndex((z) => z.col === x && z.row === y && m.board[z.srcRow][z.srcCol].type === 'K');
      assert.ok(k >= 0);
      m.play(k);
      assert.equal(m.result, null);
    }
  }
  const live = m.choices()[search(m, ai)];
  assert.deepEqual([live.col, live.row], [1, 9]);
  const next = e.applyMove(m.board, live.srcCol, live.srcRow, live);
  assert.equal(e.assessKingDanger(next.board, 'red'), 'safe');
  m.play(search(m, ai, { matchLimit: 200 }));
  assert.deepEqual(m.result, { winner: null, reason: '三次重复' });
});

test('唯一解围后对方真的无子可动，搜索与裁判都记和', () => {
  const e = create('?mode=mixed&pu=rook&au=rook'),
    m = createMatch(e);
  for (const row of m.board) row.fill(null);
  // 两枚普通将帅都被车推出九宫。红帅正受黑车威胁，红车只能吃掉它。
  for (const [x, y, p] of ['09K', '83k', '00r', '10R']) {
    const type = p.toUpperCase();
    m.board[y][x] = {
      type,
      owner: type === p ? 'red' : 'black',
      layer: 1,
      groups: [1],
      upgraded: type === 'R',
    };
  }
  const ai = e.createAI();
  m.play(search(m, ai));
  assert.deepEqual(m.result, { winner: null, reason: '无子可动' });
  assert.equal(Math.abs(ai.searchStats().score), 0);
});
