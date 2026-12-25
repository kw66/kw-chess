const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

test('独立挑战包预检、交卷、换边、断点续赛和棋谱核验', async () => {
  const root = path.resolve(__dirname, '..');
  const work = path.join(root, 'work');
  fs.mkdirSync(work, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(work, 'kit-test-'));
  const zip = path.join(root, 'assets/ai-chess-challenge.zip');
  execFileSync('python', ['-m', 'zipfile', '-e', zip, tmp]);
  const {
    version,
    stage,
    read,
    write,
    files,
    check,
    hasExternalInterface,
    spar,
    verifyGame,
    practiceStarts,
    leagueOpenings,
  } = await import(pathToFileURL(path.join(tmp, 'match.mjs')));
  const run = (dir, args, fail = false) => {
    const p = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 30000 });
    assert.equal(p.status, fail ? 1 : 0, p.stderr + p.stdout);
    return p.stdout + p.stderr;
  };
  const cli = (...args) => run(tmp, ['challenge.mjs', ...args]);
  assert.match(cli('play'), /尚未计时/);
  assert.ok(!fs.existsSync(path.join(tmp, 'contest')));
  check(files.starter, 1000);
  // The entry can read the rule file, but cannot write scratch state or launch helpers.
  const guarded = stage(
    path.join(tmp, 'probe'),
    'strategy.cjs',
    `
    const fs=require('node:fs');
    const input=JSON.parse(fs.readFileSync(0,'utf8'));
    if (require('./engine.js')('?mode=kw').matchLimit !== 200 || !input.choices.length) throw Error('rules');
    if (!Number.isSafeInteger(input.deadline) || input.deadline > Date.now() + input.timeout) throw Error('deadline');
    if (!process.permission || process.permission.has('child') || process.permission.has('worker') ||
        process.permission.has('fs.write') || process.permission.has('fs.read',__dirname+'/secret') ||
        process.env.KW_ISOLATION_CHECK) throw Error('permission');
    console.log(JSON.stringify({index:0}));
  `,
  );
  const oldMarker = process.env.KW_ISOLATION_CHECK;
  try {
    process.env.KW_ISOLATION_CHECK = 'not passed';
    check(guarded, 2000);
  } finally {
    if (oldMarker === undefined) delete process.env.KW_ISOLATION_CHECK;
    else process.env.KW_ISOLATION_CHECK = oldMarker;
  }
  assert.equal(hasExternalInterface({ lo: [{ internal: true }] }), false);
  assert.equal(hasExternalInterface({ eth: [{ internal: false }] }), true);
  assert.equal(fs.existsSync(path.join(tmp, 'original.cjs')), false);
  assert.equal(require(path.join(tmp, 'assets/referee.js')).chooseBaseline, undefined);
  assert.equal(require(files.engine)().createAI, undefined);
  assert.match(run(tmp, ['challenge.mjs', 'score'], true), /league/);
  if (hasExternalInterface())
    assert.match(run(tmp, ['challenge.mjs', 'play', 'A', 'test', 'test', '--confirm'], true), /断网/);
  const publicRules = require(files.engine)(),
    gameRules = require('../assets/engine.js')();
  assert.equal(publicRules.rulesVersion, gameRules.rulesVersion);
  let called = 0;
  const decide = (input) => {
    ++called;
    assert.equal(input.timeout, 20);
    assert.equal(input.mode, 'kw');
    assert.ok(
      input.board
        .flat()
        .filter(Boolean)
        .every((p) => p.upgraded),
    );
    input.board[0][4] = null;
    input.history.length = 0;
    return { index: 0 };
  };
  assert.deepEqual(leagueOpenings(), [[]]);
  const starts = practiceStarts(4, 42);
  assert.deepEqual(starts.map((g) => g.length), [0, 2, 4, 6]);
  const sample = spar(decide, decide, { opening: starts[1] });
  assert.ok(called && sample.moves.length === called + 2);
  verifyGame(sample, 0);
  assert.throws(
    () =>
      spar(decide, decide, {
        guard: () => {
          throw Error('截止');
        },
      }),
    /截止/,
  );
  assert.equal(spar(() => ({ index: -1 }), decide).result.reason, '非法着法');
  assert.equal(
    spar(() => {
      throw Error('脚本退出');
    }, decide).result.reason,
    '程序错误',
  );
  const pos = publicRules.emptyBoard();
  for (const [x, t, owner] of [
    [2, 'K', 'red'],
    [3, 'P', 'black'],
    [4, 'P', 'red'],
    [5, 'P', 'black'],
    [6, 'K', 'black'],
  ])
    pos[4][x] = { type: t, owner, layer: 1, groups: [1], upgraded: true };
  const blast = { kind: 'explode', col: 4, row: 4, layers: 1 };
  const result = publicRules.applyMove(pos, 4, 4, blast, true);
  assert.deepEqual(result, gameRules.applyMove(pos, 4, 4, blast, true));
  assert.equal(result.kingCaptured, 'draw');
  assert.equal(result.explosionRound, 2);
  const entries = [];
  for (const name of ['A', 'B']) {
    const dir = path.join(tmp, name);
    execFileSync('python', ['-m', 'zipfile', '-e', zip, dir]);
    const out = path.join(dir, 'contest');
    const meta = path.join(out, 'round.json');
    const identity = [name, 'test', 'test'];
    const code =
      name === 'A' ? 'console.log(JSON.stringify({index:0}))' : 'console.log(JSON.stringify({index:-1}))';
    stage(path.join(out, 'submission'), 'strategy.cjs', code);
    const now = Date.now();
    // Isolated fixtures at the start, in the submission window, and at the deadline.
    write(meta, { version, identity, start: now, deadline: now + 3600000 });
    assert.match(run(dir, ['challenge.mjs', 'submit'], true), /最后 5 分钟/);
    const stamp = now - 3000;
    fs.utimesSync(path.join(out, 'submission/strategy.cjs'), stamp / 1000, stamp / 1000);
    fs.writeFileSync(meta, JSON.stringify({ version, identity, start: now - 3600100, deadline: now - 100 }));
    assert.match(
      run(dir, ['challenge.mjs', name === 'A' ? 'timer' : 'submit']) + run(dir, ['challenge.mjs', 'status']),
      /已封卷/,
    );
    fs.writeFileSync(path.join(out, 'submission/strategy.cjs'), 'changed');
    run(dir, ['challenge.mjs', 'submit']);
    assert.equal(read(path.join(out, 'sealed.json')).code, code);
    // Only the official sealed copy is returned. Never include practice,
    // paths, the development directory or edits made after the deadline.
    fs.mkdirSync(path.join(out, 'practice'));
    fs.writeFileSync(path.join(out, 'practice', 'do-not-send.txt'), 'private');
    assert.match(run(dir, ['assistant.mjs']), /交卷包已就绪/);
    const packages = () => fs.readdirSync(dir).filter((p) => /^交卷-[a-f0-9]{12}\.zip$/.test(p));
    assert.equal(packages().length, 1);
    const archive = path.join(dir, packages()[0]);
    const original = fs.readFileSync(archive);
    run(dir, ['assistant.mjs']);
    assert.equal(packages().length, 1);
    assert.deepEqual(fs.readFileSync(archive), original);
    const copy = path.join(tmp, 'received-' + name);
    execFileSync('python', ['-m', 'zipfile', '-e', archive, copy]);
    const returned = path.join(copy, 'contest');
    assert.deepEqual(fs.readdirSync(copy), ['contest']);
    assert.deepEqual(fs.readdirSync(returned).sort(), ['round.json', 'sealed.json']);
    assert.equal(read(path.join(returned, 'sealed.json')).code, code);
    assert.deepEqual(read(path.join(returned, 'round.json')), read(meta));
    entries.push(returned);
  }
  const first = path.join(entries[0], 'sealed.json');
  const sealed = read(first);
  const round = read(path.join(entries[0], 'round.json'));
  for (const stamp of [round.start - 1, round.deadline + 1]) {
    fs.writeFileSync(first, JSON.stringify({ ...sealed, stamp }));
    assert.match(run(tmp, ['challenge.mjs', 'league', ...entries], true), /终稿/);
  }
  fs.writeFileSync(first, JSON.stringify(sealed));
  const duplicate = path.join(tmp, 'copy');
  fs.cpSync(entries[0], duplicate, { recursive: true });
  assert.match(run(tmp, ['challenge.mjs', 'league', entries[0], duplicate], true), /同一份封卷/);
  assert.ok(!fs.existsSync(path.join(tmp, 'league')));
  cli('league', ...entries);
  cli('league', ...entries);
  const league = path.join(tmp, 'league');
  const mtimes = () =>
    fs.readdirSync(league, { recursive: true }).map((p) => [p, fs.statSync(path.join(league, p)).mtimeMs]);
  const before = mtimes();
  assert.match(cli('verify-league', ...entries), /核验通过/);
  assert.deepEqual(mtimes(), before);
  const analysis = path.join(league, 'analysis.md');
  const text = fs.readFileSync(analysis, 'utf8');
  fs.appendFileSync(analysis, '错误的计分说明');
  assert.match(run(tmp, ['challenge.mjs', 'verify-league', ...entries], true), /成绩说明/);
  fs.writeFileSync(analysis, text);
  const report = read(path.join(tmp, 'league/report.json'));
  assert.equal(report.timeout, 2000);
  assert.equal(publicRules.matchLimit, 200);
  assert.match(text, /标准初盘换边两局，首手自由选择/);
  assert.deepEqual(fs.readdirSync(path.join(league, 'P1-P2')).sort(), [
    'game-1.json', 'game-2.json', 'replay.json',
  ]);
  assert.deepEqual(
    report.rows.map((row) => row.points),
    [2, 0],
  );
  assert.deepEqual(
    report.results.map((g) => g.opening),
    [1, 1],
  );
  assert.deepEqual(
    report.results.map((g) => g.winner),
    ['red', 'black'],
  );
  const record = path.join(tmp, 'league/P1-P2/replay.json');
  const data = read(record);
  assert.equal(data.rules, publicRules.rulesVersion);
  assert.equal(data.timeout, 2000);
  assert.equal(data.openingPlies, 0);
  assert.deepEqual(data.games.map((g) => [g.red, g.black]), [[0, 1], [1, 0]]);
  assert.deepEqual(data.games.map((g) => g.moves.length), [1, 0]);
  assert.deepEqual(data.clocks.map((a) => a.length), [2, 1]);
  assert.ok(data.clocks.flat().every((ms) => ms > 0 && ms <= 2000));
  assert.deepEqual(
    report.rows.map((r) => [r.timing.turns, r.faults, r.redPoints, r.blackPoints]),
    [
      [1, 0, 1, 1],
      [2, 2, 0, 0],
    ],
  );
  const log = path.join(league, 'P1-P2/game-1.json');
  const game = read(log);
  for (const times of [[], [-2, 10], [22, 2001], [null, 10]]) {
    fs.writeFileSync(log, JSON.stringify({ ...game, times }));
    assert.match(run(tmp, ['challenge.mjs', 'verify-league', ...entries], true), /计时记录/);
  }
  const incorrect = structuredClone(game);
  incorrect.game.result.reason = '超时';
  incorrect.times[incorrect.times.length - 1] = 1;
  fs.writeFileSync(log, JSON.stringify(incorrect));
  assert.match(run(tmp, ['challenge.mjs', 'verify-league', ...entries], true), /计时记录/);
  fs.writeFileSync(log, JSON.stringify(game));
  assert.match(cli('verify-league', ...entries), /核验通过/);
  data.scores.reverse();
  fs.writeFileSync(record, JSON.stringify(data));
  assert.match(run(tmp, ['challenge.mjs', 'verify-league', ...entries], true), /不符/);
});
