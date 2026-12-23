const assert = require('node:assert/strict');
const { test } = require('node:test');
const make = require('../assets/engine.js');
const { findMoveIndex } = require('../assets/referee.js');

function position(rules, text) {
  const b = rules.emptyBoard();
  for (const item of text.split(' ')) {
    const [x, y, ch] = item,
      type = ch.toUpperCase();
    const layer = parseInt(item.slice(3), 10) || 1;
    b[y][x] = {
      type,
      owner: type === ch ? 'red' : 'black',
      layer,
      groups: item.endsWith('s') ? [1, 1] : [layer],
      upgraded: !item.endsWith('u'),
    };
  }
  return b;
}

function compare(rules, ai, b, side) {
  const sim = ai._simulator,
    turn = side === 'red' ? 0 : 8;
  sim.setup(b);
  const original = sim.stat();
  const end = sim.gen(turn, 0, false);
  const codes = new Map();
  for (let i = 0; i < end; i++) codes.set(sim.moves[i], sim.gains[i]);
  const choices = rules.genAll(b, side);
  assert.equal(choices.length, end);
  assert.equal(codes.size, end);
  let fatal = false;
  for (const m of choices) {
    const code = sim.pack(m);
    assert.ok(codes.has(code), JSON.stringify(m));
    const expected = rules.applyMove(b, m.srcCol, m.srcRow, m);
    const gain = codes.get(code);
    const outcome = gain > 30000 ? rules.enemy(side) : gain < 0 ? side : gain === 29000 ? 'draw' : null;
    assert.equal(outcome, expected.kingCaptured);
    fatal ||= outcome === rules.enemy(side);
    sim.make(code);
    for (let i = 0; i < 90; i++) {
      const p = expected.board[Math.floor(i / 9)][i % 9];
      const z = p
        ? '.KRHCBAP'.indexOf(p.type) +
          (p.owner === 'red' ? 0 : 8) +
          (p.layer << 4) +
          (p.groups.length > 1 ? 512 : 0) +
          (p.upgraded ? 0 : 1024)
        : 0;
      assert.equal(sim.bd[sim.squares[i]], z);
    }
    sim.undo(0);
    assert.deepEqual(sim.stat(), original);
  }
  assert.equal(sim.check(turn ^ 8), fatal);
  assert.equal(rules.assessKingDanger(b, rules.enemy(side), true) === 'fatal', fatal);
}

test('剧情每种觉醒组合的初盘，攻王检测和公开走法一致', () => {
  const list = ['king', 'rook', 'horse', 'cannon', 'bishop', 'advisor', 'pawn'];
  const ai = make('?mode=mixed').createAI();
  let count = 0;
  for (let mask = 0; mask < 128; mask++)
    for (let x = 0; x < 7; x++) {
      if (mask & (1 << x)) continue;
      const weak = list.filter((_, i) => mask & (1 << i)),
        strong = [...weak, list[x]];
      const [r, b] = weak.length % 2 ? [strong, weak] : [weak, strong];
      const e = make('?mode=mixed&pu=' + r + '&au=' + b);
      const board = e.initBoard(),
        sim = ai._simulator;
      sim.setup(board);
      for (const side of ['red', 'black']) {
        const ix = side === 'red' ? 0 : 8;
        const n = sim.gen(ix, 0, false);
        const choices = e.genAll(board, side);
        assert.equal(n, choices.length);
        const actions = new Set(sim.moves.slice(0, n));
        assert.equal(actions.size, n);
        assert.ok(choices.every((m) => actions.has(sim.pack(m))));
        assert.equal(sim.check(ix), e.assessKingDanger(board, side, true) === 'fatal');
      }
      count++;
    }
  assert.equal(count, 448);
});

test('推演与撤销覆盖跨 16 层、冲撞、连爆、双王贴面和同类棋子部分封印', () => {
  const e = make('?mode=mixed'),
    ai = e.createAI();
  for (const str of [
    '49K15 48c 68p 40k',
    '49K16 40k 39R 36P3 32b2 77H2s 74p',
    '40ku 41K',
    '49Ku 40ku 07R 37P 77Pu 28Hu 13p 35C',
    '49K 40ku 44P2 34P 54pu 24R 65c 35b 62b 89H',
    '49Ku 40ku 45B2 21Bu 41c 39A 77C 12hu 19Hu',
    '49K 40ku 34H 23Pu 02H 42p 43C 41p 11cu 37au',
    '49K 40k2 45Pu 44Pu 43P 42p 66R2s 63Hu 65H 08P3',
    '49K2 40k 42r 43p2 47Pu 37c 57H2 68Bu',
  ]) {
    const board = position(e, str);
    for (const side of ['red', 'black']) compare(e, ai, board, side);
  }
});

test('开局库只用于对应模式，节点训练、长考与取消互不影响', async () => {
  for (const q of ['?mode=kw', '?mode=classic', '?mode=mixed&pu=horse&au=']) {
    const e = make(q),
      ai = e.createAI(),
      b = e.initBoard(),
      choices = e.genAll(b, 'red');
    const move = ai.bestMove(b, 'red', 3000, [], { nodes: 512, book: true });
    assert.ok(findMoveIndex(choices, move) >= 0);
    assert.equal(ai.searchStats().reason === 'book', e._MODE !== 'mixed');
    assert.equal(await ai.bestMoveAsync(b, 'red', 15000, [], () => false), null);
    const deep = ai.bestMove(b, 'red', 15000, [], { nodes: 8192 });
    assert.ok(findMoveIndex(choices, deep) >= 0);
    assert.equal(ai.searchStats().reason, 'search');
    assert.equal(ai.searchStats().nodes, 8192);
    const sim = e.applyMove(b, deep.srcCol, deep.srcRow, deep);
    assert.equal(e.wouldLeaveOwnerUnsafe(sim.board, 'red', sim.kingCaptured), false);
    assert.deepEqual(b, e.initBoard());
  }
});

test('残局表候选须逐步验证，再按当前棋谱和剩余手数决定能否采用', async () => {
  const e = make('?mode=kw'),
    ai = e.createAI(),
    b = position(e, '49K 32R 33R 41k');
  const move = await ai.bestMoveAsync(b, 'red', 2000, []);
  assert.ok(findMoveIndex(e.genAll(b, 'red'), move) >= 0);
  assert.equal(ai.searchStats().reason, 'palace');
  assert.equal(ai.searchStats().score, 30000 - 9);
  ai.bestMove(b, 'red', 200, [], { matchLimit: 2 });
  assert.notEqual(ai.searchStats().reason, 'palace');
});

test('混合局中高层王仍能在己方宫内斜吃进入九宫的另一枚王', () => {
  const e = make('?mode=mixed');
  // An ordinary pawn elsewhere keeps the hybrid attack detector in use.
  for (const [side, positionText] of [
    ['red', '49K5 38k3 06Pu'],
    ['black', '40k5 51K3 83pu'],
  ]) {
    const b = position(e, positionText),
      ai = e.createAI();
    compare(e, ai, b, side);
    compare(e, ai, b, e.enemy(side));
    assert.equal(e.assessKingDanger(b, e.enemy(side), true), 'fatal');
    const z = ai.bestMove(b, side, 2000, [], { nodes: 4096 });
    assert.equal(e.applyMove(b, z.srcCol, z.srcRow, z).kingCaptured, e.enemy(side));
  }
});
