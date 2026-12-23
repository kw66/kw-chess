'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const make = require('../assets/engine.js');

function scenario(reason = 'search') {
  const rules = make('?mode=mixed&pu=horse&au=rook');
  const board = rules.initBoard();
  const messages = [],
    calls = [];
  const mock = {
    bestMoveAsync: async (b, turn, time, history, active, options = {}) => {
      calls.push({ turn, time, options });
      const z = rules.genAll(b, turn).find((z) => z.kind === 'move');
      assert.ok(z);
      if (reason === 'search') options.report?.(z, { depth: 6 });
      return z;
    },
    searchStats: () => ({ reason, depth: reason === 'search' ? 6 : 0 }),
  };
  // Exercise the same message handler used by the static and inline workers.
  // The deterministic selector isolates handoff from machine-dependent timing.
  const ctx = { self: {}, postMessage: (z) => messages.push(z), URLSearchParams };
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/engine.js'), 'utf8'), ctx);
  ctx.createXiangqi = () => ({ ...rules, createAI: () => mock });
  ctx.installSearchHandler('?mode=mixed&pu=horse&au=rook');
  const send = (data) => ctx.self.onmessage({ data });
  const history = Array.from({ length: 360 }, () => ({ board, turn: 'red' }));
  async function forecast() {
    await send({ board, turn: 'red', history, ply: 417, id: 1, kind: 'predict' });
    const f = messages.at(-1);
    assert.equal(f.kind, 'forecast');
    const { move } = f;
    const next = rules.applyMove(board, move.srcCol, move.srcRow, move).board;
    return { board: next, turn: 'black', time: 2828, history, ply: 418, id: 2, kind: 'play' };
  }
  return { forecast, send, calls, messages };
}

test('预判命中后可以在 360 手历史窗口外接续先前完成的搜索', async () => {
  const { forecast, send, calls, messages } = scenario();
  const input = await forecast();
  assert.deepEqual(
    messages.map((z) => z.kind),
    ['expect', 'forecast'],
  );
  await send(input);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].options.warm, true);
  assert.equal(messages[2].kind, 'iteration');
  assert.equal(messages.at(-1).hit, true);
  assert.equal(messages.at(-1).stats.ponderDepth, 6);
  await send({ ...input, id: 3 });
  assert.equal(messages.at(-1).hit, false);
  assert.equal(calls.at(-1).options.warm, false);
});

test('预判不能跨越实际手数、棋层、合体情况、觉醒状态或行棋方的改变', async () => {
  for (const kind of ['ply', 'layer', 'groups', 'awake', 'turn']) {
    const { forecast, send, calls, messages } = scenario();
    const input = await forecast();
    const p = input.board.flat().find((x) => x?.type === 'H');
    if (kind === 'ply') input.ply -= 2;
    if (kind === 'layer') p.layer += 1;
    if (kind === 'groups') p.groups = [1, 1];
    if (kind === 'awake') p.upgraded = !p.upgraded;
    if (kind === 'turn') input.turn = 'red';
    await send(input);
    assert.equal(messages.at(-1).hit, false, kind);
    assert.equal(calls.at(-1).options.warm, false, kind);
  }
});


test('观战深算在独立请求里搜索，不走开局库，不停在唯一应手，也不发出临时落子', async () => {
  const { send, calls, messages } = scenario();
  const board = make('?mode=mixed&pu=horse&au=rook').initBoard();
  await send({ kind: 'analyze', board, turn: 'red', time: 3000, id: 42, matchLimit: 200 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].time, 3000);
  assert.equal(calls[0].options.analyze, true);
  assert.equal(calls[0].options.matchLimit, 200);
  assert.ok(!calls[0].options.book && !calls[0].options.warm);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].kind, 'analyze');
  assert.equal(messages[0].id, 42);
  assert.ok(messages[0].move);
});


test('离线预判在后台线程启动前保留脚本，回复、失败和提前取消后均能释放', () => {
  for (const signal of ['message', 'error', 'cancel', 'throw']) {
    let released = 0;
    let timer = null;
    const ctx = {
      location: { protocol: 'file:' },
      Blob,
      URL: {
        createObjectURL: () => 'blob:story',
        revokeObjectURL(url) { assert.equal(url, 'blob:story'); released++; },
      },
      Worker: class extends EventTarget {
        constructor() {
          super();
          if (signal === 'throw') throw new Error('launch failed');
        }
      },
      setTimeout(fn) { timer = fn; return 1; },
      clearTimeout() { timer = null; },
    };
    for (const file of ['search-data', 'search-core', 'engine']) {
      vm.runInNewContext(fs.readFileSync(require.resolve('../assets/' + file + '.js'), 'utf8'), ctx);
    }
    if (signal === 'throw') assert.throws(() => ctx.startSearchWorker(''), /launch failed/);
    else {
      const worker = ctx.startSearchWorker('?mode=mixed');
      assert.equal(released, 0);
      if (signal === 'cancel') timer();
      else worker.dispatchEvent(new Event(signal));
      worker.dispatchEvent(new Event('message'));
    }
    assert.equal(released, 1);
    assert.equal(timer, null);
  }
});

test('预判已找到可验证的开局应手时不重复启动搜索', async () => {
  const { forecast, send, calls, messages } = scenario('book');
  const input = await forecast();
  const answer = messages.at(-1).response;
  await send(input);
  assert.equal(calls.length, 2);
  assert.equal(messages.at(-1).move, answer);
  assert.equal(messages.at(-1).stats.elapsed, 0);
});

test('手动合体和自爆与 AI 预判、裁判使用相同层数，合体后仍可拆分', () => {
  const page = fs.readFileSync(require.resolve('../index-legacy.html'), 'utf8');
  const source = page.slice(
    page.indexOf('function chooseSector('),
    page.indexOf('function openSpecialMenu('),
  );
  const e = make('?mode=kw');
  const board = e.initBoard();
  const first = e.genAll(board, 'red').find((m) => m.kind === 'stack' && m.srcRow === 7 && m.srcCol === 1);
  const game = {
    board: e.applyMove(board, 1, 7, first).board,
    phase: 'pickLayer',
    selected: { col: 7, row: 7 },
  };
  const expected = e.genAll(game.board, 'red').find((m) => m.kind === 'merge');
  const actions = [];
  const ctx = {
    game,
    anim: { playing: false },
    isAITurn: () => false,
    getPieceSectors: () => ['merge', 'explode', 1].map((value) => ({ value })),
    executeMove: (move) => actions.push({ srcRow: game.selected.row, srcCol: game.selected.col, ...move }),
    confirmLayer: (n) => actions.push(n),
  };
  vm.runInNewContext(source, ctx);
  ctx.chooseSector('merge');
  assert.deepEqual(actions.pop(), expected);
  assert.equal(expected.layers, 2);
  game.board = e.applyMove(game.board, 7, 7, expected).board;
  ctx.chooseSector(1);
  assert.equal(actions.pop(), 1);
  game.selected = { col: 0, row: 6 };
  const blast = e.genAll(game.board, 'red').find((m) => m.srcCol === 0 && m.kind === 'explode');
  ctx.chooseSector('explode');
  assert.deepEqual(actions.pop(), blast);
});

test('红黑两边点按九路十行，边角落点与生成器坐标完全一致', () => {
  const page = fs.readFileSync(require.resolve('../index-legacy.html'), 'utf8');
  const code = page.slice(page.indexOf('const cx = col =>'), page.indexOf('function boardCellRect('));
  const { CELL, PAD, COLS, ROWS } = make('?mode=kw');
  for (const flipped of [true, false]) {
    const ctx = { CELL, PAD, COLS, ROWS, isBoardFlipped: () => flipped };
    const { cx, cy, pointToBoard } = vm.runInNewContext(code + '\n({cx, cy, pointToBoard})', ctx);
    for (let col = 0; col < COLS; col++) {
      for (let row = 0; row < ROWS; row++) {
        for (const d of [-0.49, -0.02, 0, 0.02, 0.49]) {
          const p = pointToBoard(cx(col) + d * CELL, cy(row) - d * CELL);
          assert.equal(p.col, col);
          assert.equal(p.row, row);
        }
      }
    }
  }
});
