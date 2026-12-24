const test = require('node:test');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createMatch, findMoveIndex } = require('../assets/referee.js');
const rules = require('../assets/engine.js')('?mode=kw');
const roster = ['astra', 'deepseek', 'doubao'];
function browser() {
  const ctx = vm.createContext({ URLSearchParams, location: { protocol: 'https:' } });
  for (const file of ['engine', ...roster.map((p) => 'players/' + p), 'players/roster']) {
    vm.runInContext(fs.readFileSync(require.resolve('../assets/' + file + '.js'), 'utf8'), ctx);
  }
  ctx.createBlobWorker = (code) => code;
  return ctx;
}
function guest(ctx, key, mode = 'arena') {
  const source = ctx.startSearchWorker('?mode=kw&aiStrength=' + mode + '&guest=' + key);
  assert.doesNotMatch(source, /importScripts|require\(['"]\.\/engine\.js|process\.stdin/);
  assert.equal((source.match(/function choose(?:Astra|DeepSeek|Doubao)\(/g) || []).length, 1);
  let response;
  const self = {};
  vm.runInNewContext(source, {
    URLSearchParams,
    self,
    performance,
    postMessage(data) {
      response = data;
    },
  });
  return (match, overrides = {}) => {
    response = undefined;
    self.onmessage({
      data: structuredClone({
        id: 'turn',
        kind: 'play',
        time: 55,
        played: match.moves,
        turn: match.turn,
        board: match.board,
        ...overrides,
      }),
    });
    return response;
  };
}
function game() {
  const match = createMatch(rules);
  for (const kind of ['stack', 'charge', 'merge', 'stack']) {
    const i = match.choices().findIndex((m) => m.kind === kind);
    assert.ok(i >= 0);
    match.play(i);
  }
  return match;
}
test('三位棋手各自计算，叠炮、冲撞、合体和叠马之后仍返回本局合法着法', () => {
  const ctx = browser();
  assert.deepEqual(
    Array.from(ctx.reviewedContestants(), (p) => p.id),
    roster,
  );
  for (const p of ctx.reviewedContestants()) {
    assert.ok(fs.existsSync(require.resolve('../' + p.avatar)));
    const send = guest(ctx, p.id),
      match = game();
    for (let i = 0; i < 2; i++) {
      const response = send(match);
      assert.equal(response.kind, 'play');
      assert.equal(response.stats.player, p.id);
      const index = findMoveIndex(match.choices(), response.move);
      assert.ok(index >= 0);
      match.play(index);
    }
    assert.equal(send(match, { kind: 'predict' }), undefined);
    assert.equal(send(match, { played: undefined }).kind, 'failed');
    assert.equal(send(match, { until: 1 }).kind, 'failed');
    assert.equal(guest(ctx, p.id, 'practice')(createMatch(rules)).stats.player, p.id);
  }
  assert.throws(() => guest(ctx, 'other'), /未知棋手/);
  assert.throws(() => guest(ctx, '__proto__'), /未知棋手/);
});
test('棋手只收到当前对局的实际着法，红黑换边后清空历史', () => {
  const ctx = browser();
  // Replacement inside this test only, to check the worker input at the boundary.
  const source = fs.readFileSync(require.resolve('../assets/players/roster.js'), 'utf8');
  const env = {
    createXiangqi: ctx.createXiangqi,
    createBlobWorker: (s) => s,
    chooseAstra: function probe(input) {
      postMessage({ type: 'probe', input });
      return { index: 0 };
    },
    chooseDeepSeek: null,
    chooseDoubao: null,
  };
  const body = vm.runInNewContext(source + '\nChessRoster.worker("astra")', env);
  const self = {},
    probes = [];
  vm.runInNewContext(body, {
    self,
    URLSearchParams,
    postMessage: (x) => {
      if (x.type === 'probe') probes.push(x.input);
    },
  });
  for (const match of [game(), createMatch(rules)]) {
    const deadline = Date.now() + 1500;
    self.onmessage({
      data: {
        id: 1,
        kind: 'play',
        time: 2000,
        until: deadline,
        history: [{ ignored: true }],
        played: match.moves,
        turn: match.turn,
        board: match.board,
      },
    });
    const result = probes.at(-1);
    assert.deepEqual(result.history, match.moves);
    assert.equal(result.deadline, deadline);
    assert.equal(result.timeout, 2000);
    assert.equal(result.mode, 'kw');
    assert.deepEqual(JSON.parse(JSON.stringify(result.choices)), match.choices());
  }
  assert.equal(probes[0].history[1].dr, 1);
  assert.equal(probes[1].history.length, 0);
});

test('浏览器按棋局加载对应模型，传统残局与科王残局互不阻塞', () => {
  const full = require('../assets/search-data.js')();
  const read = (name) => fs.readFileSync(require.resolve('../assets/' + name), 'utf8');
  for (const [mode, keys] of [
    ['kw', ['book', 'model', 'order', 'lastUnits', 'tables']],
    ['classic', ['book', 'model', 'order', 'classic', 'endings']],
    ['mixed', ['book', 'model', 'order', 'mixed', 'tables']],
  ]) {
    const ctx = vm.createContext({ URLSearchParams, self: {}, location: { search: '?mode=' + mode } });
    ctx.importScripts = (...names) => {
      for (const name of names) vm.runInContext(read(name.split('?')[0]), ctx);
    };
    vm.runInContext(read('search-worker.js'), ctx);
    const data = vm.runInContext('gameSearchData()', ctx);
    assert.deepEqual(Object.keys(data).sort(), keys.sort());
    for (const k of keys) assert.equal(JSON.stringify(data[k]) === JSON.stringify(full[k]), true, k);
    assert.equal(typeof ctx.self.onmessage, 'function');
  }
});
test('剧情对手只加入表演赛，四名棋手都可重复选座', () => {
  const ctx = browser();
  const seats = vm.runInContext('ChessRoster.arena', ctx);
  assert.deepEqual(
    Array.from(seats, (p) => p.id),
    [...roster, 'story'],
  );
  assert.equal(seats.at(-1).name, '大肥鱼');
  assert.equal(ctx.reviewedContestants().length, 3);
  assert.equal(fs.existsSync(require.resolve('../' + seats.at(-1).avatar)), true);
  for (const a of seats)
    for (const b of seats) {
      const pair = vm.runInContext('ChessRoster.seats', ctx)(a, b);
      assert.equal(pair.length, 2);
      assert.notEqual(pair[0], pair[1]);
      if (a === b) assert.deepEqual(Array.from(pair), [a.name + ' 甲', a.name + ' 乙']);
      else assert.deepEqual(Array.from(pair), [a.name, b.name]);
    }
});
