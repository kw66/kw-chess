'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const make = require('../assets/engine.js');
const { createMatch } = require('../assets/referee.js');
const P = vm.runInNewContext(
  fs.readFileSync(require.resolve('../assets/position-meter.js'), 'utf8') + '\nPositionMeter',
);
const kw = make('?mode=kw');
const flipSide = (side) => (side === 'red' ? 'black' : 'red');
const rotate = (b) =>
  b
    .slice()
    .reverse()
    .map((row) =>
      row
        .slice()
        .reverse()
        .map((p) => p && { ...p, owner: flipSide(p.owner) }),
    );
const reverse = (m) => ({ ...m, srcCol: 8 - m.srcCol, col: 8 - m.col, srcRow: 9 - m.srcRow, row: 9 - m.row });
function charge() {
  const m = createMatch(kw);
  m.play(m.choices().findIndex((z) => z.kind === 'charge' && z.srcCol === 0));
  const take = m.choices().find((z) => z.srcCol === 7 && z.srcRow === 2 && z.row === 9);
  return [m, take];
}
function check(r) {
  const { red, draw, black } = r.wdl;
  assert.equal(red + draw + black, 100);
  for (const value of [red, draw, black]) assert.ok(Number.isInteger(value) && value >= 0 && value <= 100);
  assert.ok(Math.abs(red + draw / 2 - r.redPct) <= 1);
}
test('车九进二冲撞：冻结模型红胜、和棋和得分率分别计算，快算深算同一口径', () => {
  const [m, take] = charge();
  const ctx = { history: m.history, limit: kw.matchLimit, mode: 'kw' };
  const stats = { score: 376, depth: 4, reason: 'search' };
  const a = P.fromSearch(m.board, 'black', false, take, stats, ctx);
  check(a);
  assert.deepEqual({ ...a.wdl }, { red: 21, draw: 38, black: 41 });
  assert.equal(a.redPct, 40);
  const quick = P.measure(
    { bestMove: () => take, searchStats: () => stats },
    m.board,
    'black',
    false,
    false,
    null,
    ctx,
  );
  assert.deepEqual(quick, a);
  const deep = P.fromSearch(m.board, 'black', false, take, { ...stats, depth: 16 }, ctx);
  assert.deepEqual(deep.wdl, a.wdl);
  const p = P.predict(m.board, 'black', false, -376, take, ctx);
  assert.ok(Math.abs(p.red - 0.2084020116732393) < 1e-8);
  assert.ok(Math.abs(p.draw - 0.3838395493293123) < 1e-8);
  assert.equal(a.redPct, Math.round((p.red + p.draw / 2) * 100));
});
test('同一棋面红黑翻转只交换胜负，历史数组、棋子层数和预测输入保持原样', () => {
  const [m, take] = charge();
  const snap = JSON.stringify([m.board, m.history, take]);
  const flipped = m.history.map(({ board, turn }) => ({ board: rotate(board), turn: flipSide(turn) }));
  const a = P.predict(m.board, 'black', false, -376, take, { history: m.history });
  const b = P.predict(rotate(m.board), 'red', false, 376, reverse(take), { history: flipped });
  assert.ok(Math.abs(a.red - b.black) < 1e-10 && Math.abs(a.black - b.red) < 1e-10);
  assert.ok(Math.abs(a.draw - b.draw) < 1e-10);
  assert.equal(JSON.stringify([m.board, m.history, take]), snap);
});

test('全开快算只合并本次连续完成的搜索层，分歧大才追加节点，保持原计时', () => {
  const [m, take] = charge();
  const ctx = { history: m.history, limit: 200, mode: 'kw' };
  const sample = (scores, reason = 'search', mode = 'kw') => {
    let reserve;
    const bot = {
      bestMove(board, turn, ms, history, options) {
        assert.equal(ms, 60);
        assert.equal(options.nodes, 8192);
        scores.forEach((score, i) => options.report?.(take, { score, depth: i + 1 }));
        reserve = options.analysisReserve?.();
        return take;
      },
      searchStats: () => ({ reason, score: scores.at(-1), depth: scores.length }),
    };
    const info = P.measure(bot, m.board, 'black', false, false, null, { ...ctx, mode });
    check(info);
    return { info, reserve };
  };
  const { info, reserve } = sample([12, 120, 100, 950]);
  assert.equal(reserve, 16384);
  assert.equal(info.rawScore, -950);
  assert.ok(info.score < -120 && info.score > -950);
  assert.deepEqual(sample([-3500, 120, 100, 950]).info, info);
  assert.equal(sample([950, 940, 930]).reserve, 0);
  assert.equal(sample([950, 940]).info.score, -940);
  assert.equal(sample([120, 100, 950], 'search', 'mixed').reserve, undefined);
  assert.equal(sample([120, 100, 950], 'search', 'mixed').info.score, -950);
  assert.equal(sample([100, 200, 29995]).info.redPct, 1);
  assert.equal(sample([100, 29995, 200]).info.score, -200);
  assert.equal(sample([100, 200, 0], 'hold').info.wdl.draw, 100);
});

test('局势复核不改变对弈搜索的硬节点上限', () => {
  const ai = kw.createAI();
  const board = kw.initBoard();
  const run = (analyze, reserve) => {
    ai.bestMove(board, 'red', 2000, [], { analyze, nodes: 8192, analysisReserve: reserve });
    return ai.searchStats().nodes;
  };
  assert.equal(run(true, () => 16384), 24576);
  assert.equal(run(true, () => 0), 8192);
  assert.equal(run(false, () => { throw Error('对弈不得使用局势复核预算'); }), 8192);
});
test('三种模式的同一局面，搜索分提高时预期得分不会降低', () => {
  for (const q of ['?mode=classic', '?mode=kw', '?mode=mixed&pu=rook,pawn&au=horse']) {
    const e = make(q),
      m = createMatch(e),
      z = m.choices()[0],
      ctx = { history: m.history, mode: e._MODE };
    let last = -1;
    for (let s = -16000; s <= 16000; s += 125) {
      const r = P.fromSearch(m.board, 'red', e._CLASSIC, z, { score: s, depth: 6 }, ctx);
      check(r);
      assert.ok(r.redPct >= last && r.redPct > 0 && r.redPct < 100);
      assert.ok(Object.values(r.wdl).every((x) => x !== 100));
      last = r.redPct;
    }
  }
});
test('分轮终局、和棋及杀棋提示优先于预测，缺少搜索或首轮未完成时仍有三项估计', () => {
  const [m, take] = charge();
  for (const [winner, wdl, score] of [
    ['red', [100, 0, 0], 100],
    ['black', [0, 0, 100], 0],
    [null, [0, 100, 0], 50],
  ]) {
    const r = P.measure(null, m.board, 'black', false, false, { winner });
    assert.deepEqual(Object.values(r.wdl), wdl);
    assert.equal(r.redPct, score);
  }
  for (const reason of ['limit', 'hold']) {
    const r = P.fromSearch(m.board, 'black', false, take, { score: 0, depth: 0, reason });
    assert.deepEqual(Object.values(r.wdl), [0, 100, 0]);
    assert.equal(r.redPct, 50);
  }
  const mate = P.fromSearch(m.board, 'black', false, take, { score: 29998, depth: 1 });
  assert.deepEqual(Object.values(mate.wdl), [1, 0, 99]);
  const fallback = P.measure(
    { bestMove: () => take, searchStats: () => ({ depth: 1, score: 300 }), displayEval: () => -65 },
    m.board,
    'black',
    false,
    false,
    null,
    { history: m.history },
  );
  check(fallback);
  assert.equal(fallback.depth, 0);
});

test('普通、全开与混合局连续走子后，分数翻转、阵营交换保持一致', () => {
  for (const query of ['?mode=kw', '?mode=classic', '?mode=mixed&pu=rook,horse&au=rook']) {
    const e = make(query), m = createMatch(e);
    for (let ply = 0; ply < 9 && !m.result; ply++) {
      const list = m.choices();
      const move = list.find((z) => z.kind === 'stack') ||
        list.find((z) => z.kind === 'merge') || list[(31 * ply + 19) % list.length];
      const cfg = { mode: e._MODE, history: m.history, limit: 200 };
      const history = m.history.map(({ board, turn }) => ({ board: rotate(board), turn: flipSide(turn) }));
      let prev = -1;
      for (const score of [-4000,-900,-10,0,10,900,4000]) {
        const a = P.predict(m.board, m.turn, e._CLASSIC, score, move, cfg);
        const b = P.predict(rotate(m.board), flipSide(m.turn), e._CLASSIC, -score, reverse(move), { ...cfg, history });
        assert.ok(Math.abs(a.black-b.red)<1e-9 && Math.abs(a.red-b.black)<1e-9 && Math.abs(a.draw-b.draw)<1e-9);
        const pts = a.red + a.draw / 2;
        assert.ok(pts >= prev && pts >= 0 && pts <= 1);
        assert.ok(Math.abs(a.red+a.black+a.draw-1)<1e-10);
        assert.ok(Object.values(a).every(x=>Number.isFinite(x) && x>=0 && x<=1));
        prev = pts;
      }
      m.play(list.indexOf(move));
    }
  }
});
