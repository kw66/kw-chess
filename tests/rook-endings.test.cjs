'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const make = require('../assets/engine.js');
const rules = make('?mode=kw');

function getTable(id) {
  const el = {};
  const text = fs.readFileSync(require.resolve('../assets/rook-endings/' + id + '.js'), 'utf8');
  vm.runInNewContext(text, { document: { currentScript: el } });
  return el.rookData;
}

function position(rows) {
  const board = rules.emptyBoard();
  for (const [owner, type, x, y, layer = 1] of rows) {
    board[y][x] = { owner, type, layer, upgraded: true, groups: [layer] };
  }
  return board;
}

const study = () => position([
  ['red', 'K', 0, 5], ['black', 'K', 5, 1], ['red', 'R', 6, 9], ['black', 'P', 4, 6],
]);
const reflect = board => board.slice().reverse().map(row => row.map(p => p && { ...p, owner: rules.enemy(p.owner) }));

test('宫外车卒按最短路线走到实际失将，换边和重复访问不会改变结算', async () => {
  for (const side of ['red', 'black']) {
    const loaded = [];
    const guide = make.createRookEndings(rules, id => {
      loaded.push(id);
      return getTable(id);
    });
    let b = side === 'red' ? study() : reflect(study()), turn = side;
    const history = [];
    for (let step = 0; step < 25; step++) {
      await guide.prepare(b);
      const before = JSON.stringify(b);
      const { move, stats } = guide.pick(b, turn, history);
      assert.equal(JSON.stringify(b), before);
      assert.equal(stats.distance, 25 - step);
      assert.equal(Math.sign(stats.score), turn === side ? 1 : -1);
      assert.ok(rules.genAll(b, turn).some(x => JSON.stringify(x) === JSON.stringify(move)));
      const r = rules.applyMove(b, move.srcCol, move.srcRow, move);
      if (step === 24) assert.equal(r.kingCaptured, rules.enemy(side));
      else assert.ok(!r.kingCaptured);
      history.push({ board: b, turn });
      b = r.board;
      turn = rules.enemy(turn);
    }
    assert.deepEqual(loaded, ['P-1']);
  }
});

test('两层宫外将帅会被仕相波及，减层后仍能接续正确的残局', async () => {
  const loaded = [];
  const guide = make.createRookEndings(rules, id => {
    loaded.push(id);
    return getTable(id);
  });
  const b = position([
    ['red', 'K', 3, 0, 2], ['black', 'K', 5, 0], ['red', 'R', 0, 2], ['black', 'B', 2, 2],
  ]);
  await guide.prepare(b);
  assert.deepEqual(loaded.sort(), ['B-1', 'B-2']);
  assert.equal(guide.pick(b, 'black').stats.score, -29992);
  const m = rules.genAll(b, 'black').find(m => m.srcCol === 2 && m.col === 4 && m.row === 0);
  assert.ok(m);
  const r = rules.applyMove(b, m.srcCol, m.srcRow, m);
  assert.equal(r.board[0][3].layer, 1);
  assert.ok(!r.kingCaptured);
  assert.ok(guide.pick(r.board, 'red'));
});

test('初盘、未觉醒、非适用材料不加载，下载失败回到正常搜索', async () => {
  const noDOM = make.createRookEndings(rules);
  await noDOM.prepare(study());
  assert.equal(noDOM.pick(study(), 'red'), undefined);
  let calls = 0;
  const fallback = make.createRookEndings(rules, () => { calls++; throw Error('unavailable'); });
  const a = study();
  a[6][4].upgraded = false;
  const b = study();
  b[9][4] = b[5][0];
  b[5][0] = null;
  const c = study();
  c[6][4].layer = 2;
  const other = study();
  other[2][1] = other[1][5];
  other[1][5] = null;
  for (const s of [rules.initBoard(), a, b, c, other]) {
    await fallback.prepare(s);
    assert.equal(fallback.pick(s, 'red'), undefined);
  }
  assert.equal(calls, 0);
  await fallback.prepare(study());
  await fallback.prepare(study());
  assert.equal(calls, 1);
  assert.equal(fallback.pick(study(), 'red'), undefined);
});

test('悔棋切换残局时，较早的异步结果不会替换当前棋面所用的表', async () => {
  let done;
  const guide = make.createRookEndings(rules, id => id === 'P-1'
    ? new Promise(resolve => { done = () => resolve(getTable(id)); }) : getTable(id));
  const saved = study(), changed = study();
  changed[6][4].type = 'C';
  const pending = guide.prepare(saved);
  await guide.prepare(changed);
  done();
  await pending;
  assert.equal(guide.pick(saved, 'red'), undefined);
  assert.ok(guide.pick(changed, 'red'));
});
