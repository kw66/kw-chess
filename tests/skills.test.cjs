const { test } = require('node:test');
const assert = require('node:assert/strict');
const createXiangqi = require('../assets/engine.js');
const { createMatch, findMoveIndex } = require('../assets/referee.js');
const e = createXiangqi('?mode=kw'),
  ai = e.createAI();

// x, y, piece (uppercase red), optional number of layers.
function position(spec) {
  const b = e.emptyBoard();
  for (const [x, y, p, n] of spec.split(' ')) {
    const layer = Number(n) || 1,
      type = p.toUpperCase(),
      owner = p === type ? 'red' : 'black';
    assert.equal(b[y][x], null);
    b[y][x] = { type, owner, layer, groups: [layer], upgraded: true };
  }
  return b;
}
function simulate(b, x, y, kind, u = x, v = y, layers = b[y][x].layer, rules = e) {
  const owner = b[y][x].owner;
  const move = rules
    .genAll(b, owner)
    .find(
      (m) =>
        m.srcCol === x &&
        m.srcRow === y &&
        m.kind === kind &&
        m.col === u &&
        m.row === v &&
        m.layers === layers,
    );
  assert.ok(move, `${kind} ${x},${y} -> ${u},${v}`);
  const before = structuredClone(b);
  const result = rules.applyMove(b, x, y, move, true);
  assert.deepEqual(b, before);
  return result;
}
function matchAt(b, limit) {
  return createMatch({ ...e, initBoard: () => b }, limit);
}

test('第一轮双王同归，终局优先于手数上限，双方估值为零', () => {
  const b = position('33K 44P 55k'),
    sim = simulate(b, 4, 4, 'explode');
  assert.equal(sim.kingCaptured, 'draw');
  assert.equal(sim.explosionRound, 1);
  assert.equal(sim.explosionRounds.length, 1);
  assert.equal(sim.board.flat().filter(Boolean).length, 0);
  const match = matchAt(b, 1);
  match.play(match.choices().findIndex((m) => m.kind === 'explode'));
  assert.deepEqual(match.result, { winner: null, reason: '双王同归', explosionRound: 1 });
  for (const owner of ['red', 'black']) {
    assert.equal(e.wouldLeaveOwnerUnsafe(sim.board, owner, 'draw'), false);
    for (const score of [ai.evaluate, ai.displayEval, ai.quickEval])
      assert.equal(Math.abs(score(sim.board, owner)), 0);
  }
  assert.notEqual(e.assessKingDanger(b, 'black', true), 'fatal');
  assert.ok(ai._debugTacticalMoves(b, 'red').some((m) => m.kind === 'explode'));
});

test('混合觉醒中未觉醒兵只受伤，不会续传爆炸或制造虚假杀王威胁', () => {
  const mixed = createXiangqi('?mode=mixed&pu=pawn');
  for (const [spec, unlit] of [
    ['49K 44P 54p 65k', true],
    ['49K 44P 54P 65k', true],
    ['49K 44P 54p 65k', false],
  ]) {
    const b = position(spec);
    b[4][5].upgraded = !unlit;
    const x = simulate(b, 4, 4, 'explode', 4, 4, 1, mixed);
    assert.equal(x.board[4][5], null);
    assert.equal(x.explosionRound, unlit ? 1 : 2);
    assert.equal(x.kingCaptured, unlit ? null : 'black');
    assert.equal(mixed.assessKingDanger(b, 'black', true), unlit ? 'safe' : 'fatal');
    assert.equal(
      mixed.genAll(b, b[4][5].owner).some((m) => m.srcRow === 4 && m.srcCol === 5 && m.kind === 'explode'),
      !unlit,
    );
  }
  const thick = position('49K 44P 54p2 64k');
  thick[4][5].upgraded = false;
  const r = simulate(thick, 4, 4, 'explode', 4, 4, 1, mixed);
  assert.deepEqual(r.board[4][5].groups, [1]);
  assert.equal(r.explosionRounds.length, 1);
  assert.equal(r.kingCaptured, null);
});

test('两枚兵分头在同一轮杀王，左右翻转和触发顺序不改变结果', () => {
  for (const spec of ['24K 34P 44P 54p 64k', '24k 34p 44P 54P 64K']) {
    const b = position(spec),
      sim = simulate(b, 4, 4, 'explode');
    assert.equal(sim.kingCaptured, 'draw');
    assert.equal(sim.explosionRound, 2);
    assert.deepEqual(
      sim.explosionRounds.map((r) => r.sources.length),
      [1, 2],
    );
    assert.equal(sim.explosionRounds[0].board[4][3].type, 'P');
    assert.equal(sim.explosionRounds[0].board[4][6].type, 'K');
    assert.deepEqual(sim.explosionRounds[1].board, sim.board);
    assert.equal(sim.board.flat().filter(Boolean).length, 0);
  }
});

test('不同轮失将只看首个致死轮，同轮其余伤害仍结算，预览截断', () => {
  for (const [spec, loser] of [
    ['33K 44P 54p 64k 55r', 'red'],
    ['33k 44P 54p 64K 55r', 'black'],
  ]) {
    const b = position(spec),
      sim = simulate(b, 4, 4, 'explode');
    assert.equal(sim.kingCaptured, loser);
    assert.equal(sim.explosionRound, 1);
    assert.equal(sim.board[5][5], null);
    assert.equal(sim.board[4][6].type, 'K');
    assert.equal(sim.board[4][5].type, 'P');
    assert.ok(!sim.explosionRounds.some((r) => r.cells.some((p) => p.col === 6 && p.row === 4)));
    const m = matchAt(b, 1);
    m.play(m.choices().findIndex((m) => m.kind === 'explode'));
    assert.equal(m.result.winner, e.enemy(loser));
    assert.equal(m.result.explosionRound, 1);
  }
  const b = position('24K 34p 44P 54p 64p 74k');
  const sim = simulate(b, 4, 4, 'explode');
  assert.equal(sim.explosionRound, 2);
  assert.equal(sim.kingCaptured, 'red');
  assert.equal(sim.board[4][7].type, 'K');
  assert.notEqual(e.assessKingDanger(b, 'black', true), 'fatal');
});

test('同轮重叠累计伤害，选中一枚兵只能引爆一次，跨轮保留剩余层数', () => {
  const b = position('49K 44P 33P 53p 42k2 43r3');
  const sim = simulate(b, 4, 4, 'explode');
  assert.equal(sim.explosionRounds[0].board[3][4].layer, 2);
  assert.equal(sim.board[3][4], null);
  assert.equal(sim.board[2][4], null);
  assert.equal(sim.kingCaptured, 'black');
  assert.equal(sim.explosionRound, 2);
  assert.equal(e.assessKingDanger(b, 'black', true), 'fatal');
  const chain = simulate(position('49K 44P 33P 53p 42p 41k2'), 4, 4, 'explode');
  assert.deepEqual(
    chain.explosionRounds.map((r) => r.sources.length),
    [1, 2, 1],
  );
  assert.equal(chain.kingCaptured, null);
  assert.deepEqual(chain.board[1][4].groups, [1]);
  const thick = simulate(position('49K 44P2 62k3'), 4, 4, 'explode');
  assert.equal(thick.kingCaptured, null);
  assert.deepEqual(thick.board[2][6].groups, [2]);
});

test('仕相空落和成功吃子可杀王，叠层、未觉醒或未站住不发波', () => {
  for (const [spec, x, y] of [
    ['49K 38A 36k', 3, 8],
    ['49K 29B 46k', 2, 9],
  ]) {
    const b = position(spec);
    assert.equal(e.assessKingDanger(b, 'black', true), 'fatal');
    assert.equal(simulate(b, x, y, 'move', 4, 7).kingCaptured, 'black');
    assert.equal(simulate(position(spec + ' 47p'), x, y, 'eat', 4, 7).kingCaptured, 'black');
    assert.equal(simulate(position(spec + ' 47p2'), x, y, 'eat', 4, 7).kingCaptured, null);
    assert.equal(simulate(position(spec + ' 47' + b[y][x].type), x, y, 'stack', 4, 7).kingCaptured, null);
  }
  const s = position('49K 38A2 25k3');
  const after = simulate(s, 3, 8, 'move', 4, 7);
  assert.deepEqual(after.board[5][2].groups, [1]);
  assert.equal(e.assessKingDanger(s, 'black'), 'hurt');
  assert.equal(simulate(s, 3, 8, 'move', 4, 7, 1).board[5][2].layer, 3);
  const mixed = createXiangqi('?mode=mixed');
  const c = position('49K 38A 36k');
  c[8][3].upgraded = false;
  assert.equal(simulate(c, 3, 8, 'move', 4, 7, 1, mixed).kingCaptured, null);
});

test('车推子杀王按实际层数，推王对撞亦可失将或吃将成长', () => {
  for (const [spec, dead, left] of [
    ['49K 04R 24P 74k', 'black', 1],
    ['49K 04R 24P 74k2', null, 1],
    ['04R 24K 74k2', 'red', 1],
    ['04R 24K 74k', 'black', 2],
  ]) {
    const b = position(spec);
    const result = simulate(b, 0, 4, 'charge', 2, 4);
    assert.equal(result.kingCaptured, dead);
    assert.equal(result.board[4][7].owner, dead === 'black' ? 'red' : 'black');
    assert.deepEqual(result.board[4][7].groups, [left]);
  }
  assert.equal(e.assessKingDanger(position('49K 04R 24P 74k'), 'black', true), 'fatal');
  assert.equal(e.assessKingDanger(position('49K 04R 24P 74k2'), 'black'), 'hurt');
  assert.equal(e.assessKingDanger(position('49K 04R 24P 54h 74k'), 'black'), 'safe');
});

test('AI 同步与异步搜索能选出波动、冲撞、连爆的一手胜', async () => {
  for (const [spec, kind] of [
    ['49K 38A 36k', 'move'],
    ['49K 29B 46k', 'move'],
    ['49K 04R 24P 74k', 'charge'],
    ['49K 44P 54p 64k', 'explode'],
  ]) {
    const b = position(spec);
    for (const m of [ai.bestMove(b, 'red', 80, []), await ai.bestMoveAsync(b, 'red', 80, [])]) {
      assert.equal(m.kind, kind, spec);
      assert.equal(e.applyMove(b, m.srcCol, m.srcRow, m).kingCaptured, 'black');
    }
  }
});

test('全是危险走法时裁判继续给出候选，AI 落子，实际失将才判负', async () => {
  const m = matchAt(position('40K 37R 47R 57R 49k'));
  m.play(m.choices().findIndex((a) => a.srcCol === 4 && a.srcRow === 0 && a.col === 3 && a.row === 0));
  assert.equal(m.result, null);
  const list = m.choices();
  assert.ok(
    list.length &&
      list.every((a) => {
        const s = e.applyMove(m.board, a.srcCol, a.srcRow, a);
        return !s.kingCaptured && e.wouldLeaveOwnerUnsafe(s.board, 'black');
      }),
  );
  const reply = await ai.bestMoveAsync(m.board, m.turn, 80, m.history);
  assert.ok(findMoveIndex(list, reply) >= 0);
  m.play(findMoveIndex(list, reply));
  assert.equal(m.result, null);
  assert.ok(e.findKing(m.board, 'black'));
  const win = ai.bestMove(m.board, m.turn, 80, m.history);
  m.play(findMoveIndex(m.choices(), win));
  assert.equal(m.result.winner, 'red');
  assert.equal(m.moves.length, 3);
});

test('历史回放保留当时棋盘，不改变新开对局', () => {
  const old = createXiangqi('?mode=kw', { legacyReplay: true });
  assert.notEqual(e.rulesVersion, old.rulesVersion);
  for (const [spec, x, y, k, u, v] of [
    ['49K 44P 54p 64k', 4, 4, 'explode', 4, 4],
    ['49K 38A 36k', 3, 8, 'move', 4, 7],
    ['49K 04R 24P 74k', 0, 4, 'charge', 2, 4],
  ]) {
    const b = position(spec);
    assert.equal(simulate(b, x, y, k, u, v, 1, old).kingCaptured, null);
    assert.equal(simulate(b, x, y, k, u, v).kingCaptured, 'black');
  }
  for (const file of ['engine-duel', 'tactical-original', 'tactical-previous']) {
    const data = require('../docs/' + file + '.json');
    for (const g of data.games) {
      const match = createMatch(old);
      for (const move of g.moves) match.play(findMoveIndex(match.choices(), move));
      assert.deepEqual(match.result, g.result);
    }
  }
});
test('将帅反攻厚叠判失将，仕相直接吃将与波动杀王分开记录', () => {
  for (const [spec, x, y, action, reason, winner] of [
    ['49K 48p2 40k', 4, 9, 'eat', '失将', 'black'],
    ['49K 38A 47k', 3, 8, 'eat', '吃将', 'red'],
    ['49K 38A 47p 36k', 3, 8, 'eat', '波动杀王', 'red'],
    ['49K 29B 46k', 2, 9, 'move', '波动杀王', 'red'],
    ['49K 07R 47P 77k', 0, 7, 'charge', '冲撞杀王', 'red'],
    ['07R 47K 77k2', 0, 7, 'charge', '冲撞失将', 'black'],
  ]) {
    const m = matchAt(position(spec), 1);
    const dest = y === 9 && x === 4 ? 8 : 7;
    const id = m
      .choices()
      .findIndex(
        (a) => a.srcCol === x && a.srcRow === y && a.kind === action && a.col === 4 && a.row === dest,
      );
    assert.ok(id >= 0, spec);
    m.play(id);
    assert.deepEqual(m.result, { winner, reason });
  }
});
test('被双车封死时，AI 用自爆同轮杀双王保和', async () => {
  const b = position('39K 59P2 37r 47r 67k');
  const safe = e.genAll(b, 'red').filter((m) => {
    const sim = e.applyMove(b, m.srcCol, m.srcRow, m);
    return !e.wouldLeaveOwnerUnsafe(sim.board, 'red', sim.kingCaptured);
  });
  assert.equal(safe.length, 1);
  assert.equal(safe[0].kind, 'explode');
  for (const m of [ai.bestMove(b, 'red', 80, []), await ai.bestMoveAsync(b, 'red', 80, [])]) {
    assert.equal(e.applyMove(b, m.srcCol, m.srcRow, m).kingCaptured, 'draw');
  }
});
test('双方王都在，只有候选列表确实为空才触发无子可动和棋', () => {
  const m = createMatch({ ...e, genAll: (b, turn) => (turn === 'black' ? [] : e.genAll(b, turn)) });
  m.play(0);
  assert.ok(e.findKing(m.board, 'black'));
  assert.deepEqual(m.result, { winner: null, reason: '无子可动' });
});

test('车把友兵推上兵就自动合体，推马撞友马只叠层，异类前停车', () => {
  for (const type of ['P', 'H', 'C', 'A', 'B']) {
    const b = position('49K 40k 07R 27' + type + ' 67' + type);
    const result = simulate(b, 0, 7, 'charge', 2, 7);
    assert.equal(result.board[7][1].type, 'R');
    assert.equal(result.board[7][2], null);
    const stacked = result.board[7][6];
    assert.equal(stacked.layer, 2);
    assert.deepEqual(stacked.groups, type === 'P' ? [2] : [1, 1]);
    assert.equal(e.canMergePiece(stacked), type !== 'P');
    assert.equal(e.canSplitPiece(stacked), type === 'P');
    if (type !== 'P') {
      const joined = simulate(result.board, 6, 7, 'merge', 6, 7, 2);
      assert.deepEqual(joined.board[7][6].groups, [2]);
    }
  }
  const b = simulate(position('49K 40k 07R 27P 67C'), 0, 7, 'charge', 2, 7).board;
  assert.equal(b[7][5].type, 'P');
  assert.equal(b[7][6].type, 'C');
});
