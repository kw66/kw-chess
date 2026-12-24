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
