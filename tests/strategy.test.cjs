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
  const answer = await other.bestMoveAsync(awake, 'red', 3000, [], undefined, { nodes: 4096 });
  assert.equal(other.searchStats().reason, 'hold');
  assert.equal(other.searchStats().score, 0);
  assert.deepEqual([answer.kind, answer.col, answer.row], ['eat', 5, 8]);
  const after = game.applyMove(awake, answer.srcCol, answer.srcRow, answer);
  assert.equal(after.kingCaptured, null);
  assert.equal(after.board[8][5].layer, 2);
  assert.equal(m.board[8][5].layer, 1);
  // With the awakened tables unavailable the classic ones must stay disconnected.
  const classicOnly = require('../assets/search-core.js')(game, {
    endings: require('../assets/search-data.js')().endings,
  });
  await classicOnly.bestMoveAsync(awake, 'red', 3000, [], undefined, { nodes: 4096 });
  assert.ok(!['endgame', 'hold'].includes(classicOnly.searchStats().reason));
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

const awakeGame = make('?mode=kw');
const convoy = () =>
  position(
    '....k..../........./........./........./........./........./R......../........./........./....K....',
    true,
  );

test('全觉醒单车先退到底线，经过两次冲撞把帅送出宫，27 手实际吃将', async () => {
  const start = convoy();
  const ai = awakeGame.createAI();
  await ai.prepareAnalysis();
  const suggestion = ai.bestMove(start, 'red', 60, [], { nodes: 8192, analyze: true, matchLimit: 27 });
  assert.equal(suggestion.row, 9);
  assert.equal(ai.searchStats().reason, 'endgame');
  assert.equal(ai.searchStats().score, 29973);
  for (const initial of [start, mirror(start)]) {
    const m = createMatch({ ...awakeGame, initBoard: () => initial }, 27);
    let rides = 0,
      away = false;
    for (let left = 27; left > 0; left--) {
      assert.equal(m.result, null);
      const move = await ai.bestMoveAsync(m.board, m.turn, 3000, m.history, undefined, {
        nodes: 2048,
        matchLimit: 27,
      });
      const st = ai.searchStats();
      if (left > 2) assert.equal(st.reason, 'endgame');
      assert.equal(st.score, (left % 2 ? 1 : -1) * (30000 - left));
      if (left === 27) {
        assert.equal(move.row, 9);
        assert.equal(move.col, initial === start ? 0 : 8);
      }
      if (move.kind === 'charge') rides++;
      const i = findMoveIndex(m.choices(), move);
      assert(i >= 0);
      m.play(i);
      const k = awakeGame.findKing(m.board, 'red');
      away ||= !awakeGame.inPalace(k.col, k.row, 'red');
    }
    assert.ok(away);
    assert.ok(rides >= 1);
    if (initial === start) assert.equal(rides, 2);
    assert.deepEqual(m.result, { winner: 'red', reason: '吃将' });
  }
  const turn = 'black';
  const back = await ai.bestMoveAsync(swap(start), turn, 3000, [], undefined, { nodes: 2048 });
  assert.equal(ai.searchStats().score, 29973);
  assert.equal(back.row, 0);
  assert.equal(back.col, 0);
});

test('单车残局按将帅层数和剩余手数取舍，守方能拖到封顶时保和', async () => {
  const start = convoy(),
    ai = awakeGame.createAI();
  const pick = async (b, t, n) => ai.bestMoveAsync(b, t, 3000, [], undefined, { nodes: 2048, matchLimit: n });
  await pick(start, 'red', 26);
  assert.equal(ai.searchStats().score, 0);
  assert.equal(ai.searchStats().reason, 'hold');
  const short = awakeGame.cloneBoard(start);
  short[8][0] = short[6][0];
  short[6][0] = null;
  const defend = await pick(short, 'black', 26);
  assert.equal(ai.searchStats().reason, 'hold');
  assert.equal(ai.searchStats().score, 0);
  const next = awakeGame.applyMove(short, defend.srcCol, defend.srcRow, defend).board;
  await pick(next, 'red', 200);
  assert.equal(ai.searchStats().score, 29973);
  const shield = awakeGame.cloneBoard(start);
  Object.assign(shield[0][4], { layer: 2, groups: [2] });
  await pick(shield, 'red', 200);
  assert.equal(ai.searchStats().reason, 'hold');
  assert.equal(ai.searchStats().score, 0);
  Object.assign(shield[9][4], { layer: 3, groups: [3] });
  await pick(shield, 'red', 200);
  assert.equal(ai.searchStats().reason, 'endgame');
  assert.ok(ai.searchStats().score > 29000);
  for (const p of [
    { layer: 2, groups: [2] },
    { layer: 2, groups: [1, 1] },
  ]) {
    const two = convoy();
    Object.assign(two[6][0], p);
    await pick(two, 'red', 200);
    assert.ok(!['endgame', 'hold'].includes(ai.searchStats().reason));
  }
});

test('全觉醒车吃掉最后一枚黑士之前就能看到运帅胜线', async () => {
  const b = convoy(),
    ai = awakeGame.createAI();
  b[6][1] = b[6][0];
  b[6][0] = { ...b[6][1], type: 'A', owner: 'black' };
  const first = await ai.bestMoveAsync(b, 'red', 3000, [], undefined, {
    nodes: 4096,
    depth: 1,
    matchLimit: 200,
  });
  assert.equal(first.kind, 'eat');
  assert.equal(first.col, 0);
  assert.equal(first.row, 6);
  const m = awakeGame.applyMove(b, first.srcCol, first.srcRow, first);
  assert.equal(m.kingCaptured, null);
  const score = ai.searchStats().score;
  assert.ok(score > 29000);
  await ai.bestMoveAsync(m.board, 'black', 3000, [], undefined, { nodes: 4096, matchLimit: 199 });
  assert.equal(score, -ai.searchStats().score - 1);
});

test('炮打马被回吃后，叠马与借子出马两条开局在左右两翼均可走', (ctx) => {
  const ai = awakeGame.createAI();
  const random = ctx.mock.method(Math, 'random', () => 0);
  for (const x of [1, 7]) {
    const m = createMatch(awakeGame);
    const play = (a, b, c, d) => {
      const i = m
        .choices()
        .findIndex((z) => z.srcCol === a && z.srcRow === b && z.col === c && z.row === d && z.kind === 'eat');
      assert.ok(i >= 0);
      m.play(i);
    };
    play(x, 7, x, 0);
    play(8 - x, 0, x, 0);
    for (const seed of [0, 0.9999]) {
      random.mock.mockImplementation(() => seed);
      const z = ai.bestMove(m.board, m.turn, 1000, m.history, { nodes: 2048, book: true });
      assert.equal(ai.searchStats().reason, 'book');
      assert.equal(z.srcCol, 8 - x);
      assert.equal(z.kind, seed ? 'move' : 'stack');
      assert.equal(z.row, seed ? 8 : 9);
      assert.equal(z.col, seed ? (x === 1 ? 3 : 5) : x);
      assert.ok(findMoveIndex(m.choices(), z) >= 0);
      const next = awakeGame.applyMove(m.board, z.srcCol, z.srcRow, z);
      assert.equal(awakeGame.assessKingDanger(next.board, 'red'), 'safe');
    }
  }
});

test('残局库不会把未觉醒棋子或宫外守将当成已解的全开局面', async () => {
  const ai = awakeGame.createAI(),
    b = convoy();
  await ai.prepareEndgames(b, 'red', Date.now() + 2000);
  const outside = convoy();
  outside[3][4] = outside[0][4];
  outside[0][4] = null;
  const sleeping = convoy();
  sleeping[6][0].upgraded = false;
  const high = convoy();
  Object.assign(high[0][4], { layer: 4, groups: [4] });
  for (const c of [outside, sleeping, high]) {
    const z = await ai.bestMoveAsync(c, 'red', 1000, [], undefined, { nodes: 4096 });
    assert.ok(findMoveIndex(awakeGame.genAll(c, 'red'), z) >= 0);
    assert.ok(!['hold', 'endgame'].includes(ai.searchStats().reason));
  }
});

test('两车落在同一格兑掉，冲撞改变相路后单相能胜，平车后黑方可守和', async () => {
  const initial = position(
    '...rk..../........./........./........./........./........./........./........./....K..../..B.R....',
    true,
  );
  const ai = awakeGame.createAI();
  await ai.prepareEndgames(initial, 'red', Date.now() + 2000);
  const boards = [];
  for (const push of [false, true]) {
    const m = createMatch({ ...awakeGame, initBoard: () => initial }, 13);
    for (const [x, y, u, v] of [
      [4, 9, push ? 2 : 3, 9],
      [3, 0, 3, 9],
      [4, 8, 3, 9],
    ]) {
      const i = m.choices().findIndex((z) => z.srcCol === x && z.srcRow === y && z.col === u && z.row === v);
      assert.ok(i >= 0);
      m.play(i);
    }
    assert.equal(m.result, null);
    assert.equal(m.board[9][3].layer, 2);
    assert.equal(m.board[9][push ? 0 : 2].type, 'B');
    boards.push(m.board);
    const step = () => {
      const z = ai.bestMove(m.board, m.turn, 100, m.history, { matchLimit: 13, nodes: 2048, analyze: true });
      return findMoveIndex(m.choices(), z);
    };
    const i = step();
    assert.ok(i >= 0);
    assert.equal(ai.searchStats().reason, push ? 'endgame' : 'hold');
    assert.equal(ai.searchStats().score, push ? -29990 : 0);
    if (!push) continue;
    m.play(i);
    while (!m.result) {
      const k = step();
      assert.ok(k >= 0);
      m.play(k);
    }
    assert.equal(m.moves.length, 13);
    assert.deepEqual(m.result, { winner: 'red', reason: '波动杀王' });
  }
  const withoutBishop = (b) => b.map((row) => row.map((p) => (p?.type === 'B' ? null : p)));
  assert.deepEqual(...boards.map(withoutBishop));
});
