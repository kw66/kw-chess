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
  assert.match(run(tmp, ['challenge.mjs', 'score'], true), /doctor.*play.*status.*submit.*stop/);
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
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, 'challenge.mjs'), 'utf8'), /\bleague\b|verify-league|function report/);
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8'), /固定开局清单|固定每手时限|游戏 AI/);
  assert.match(fs.readFileSync(path.join(tmp, 'CONTESTANT.md'), 'utf8'), /500 至 5000/);
  assert.match(fs.readFileSync(path.join(tmp, 'CONTESTANT.md'), 'utf8'), /通过合法走法检查只是提交要求/);
  assert.match(fs.readFileSync(path.join(tmp, 'assistant.mjs'), 'utf8'), /尽可能强且稳健/);
  assert.doesNotMatch(fs.readdirSync(tmp).join('\n'), /SPRINT\.md/);

});
