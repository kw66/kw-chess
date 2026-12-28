const { test } = require('node:test');
const fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync, spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fixtureWork = require('./fixture-work.cjs');

async function kit() {
  const root = path.resolve(__dirname, '..');
  const dir = fixtureWork('paired-kit-');
  execFileSync('python', ['-m', 'zipfile', '-e', path.join(root, 'assets', 'ai-chess-challenge.zip'), dir]);
  const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
  const cli = (...args) =>
    spawnSync(process.execPath, ['challenge.mjs', ...args], { cwd: dir, encoding: 'utf8', timeout: 8000 });
  const m = await import(pathToFileURL(path.join(dir, 'match.mjs')));
  const rules = require(m.files.engine)('?mode=kw');
  const referee = require(path.join(dir, 'assets/referee.js'));
  return { dir, m, rules, referee, read, cli };
}
test('赛前 doctor 不启动计时，联网时拒绝开赛，发包不含网页棋手', async () => {
  const { dir, m, cli } = await kit();
  const r = cli('doctor');
  assert.equal(r.status, m.hasExternalInterface() ? 1 : 0);
  assert.match(r.stdout, /首手检查通过/);
  if (r.status) assert.match(r.stderr, /断网/);
  assert.ok(!fs.existsSync(m.contest));
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  assert.equal(files.length, 15);
  for(const name of ['先读我.txt','参赛助手.cmd','参赛助手.command','assistant.mjs'])
    assert.ok(files.some(f => f.name === name));
  for (const f of files) {
    const code = fs.readFileSync(path.join(f.parentPath, f.name), 'utf8');
    assert.doesNotMatch(
      code,
      /createAI\b|chooseBaseline\b|gameSearchData\b|createBoardSearch\b|search-core\.js["']\s*;|organizer[\\/]game-lab/,
    );
  }
  fs.writeFileSync(path.join(dir, 'index.html'), 'unexpected host game');
  assert.match(cli('doctor').stderr, /独立挑战包/);
});

test('同种子还原训练起点，开局不吃子、不将军、不同局面不重复', async () => {
  const { m, referee, rules } = await kit();
  const openings = m.practiceStarts(128, 1342);
  assert.deepEqual(openings, m.practiceStarts(128, 1342));
  assert.notDeepEqual(openings.slice(0, 6), m.practiceStarts(6, 1344));
  assert.deepEqual(openings[0], []);
  const seen = new Set();
  for (const opening of openings) {
    const game = referee.createMatch(rules);
    for (const z of opening) {
      game.play(referee.findMoveIndex(game.choices(), z));
      assert.equal(game.result, null);
      for (const side of ['red', 'black']) assert.equal(rules.assessKingDanger(game.board, side), 'safe');
      assert.equal(
        game.board.flat().reduce((n, p) => n + (p?.layer || 0), 0),
        32,
      );
    }
    assert.equal(game.turn, 'red');
    seen.add(JSON.stringify(game.board));
  }
  assert.equal(seen.size, 128);
  for (const args of [
    [129, 1],
    [0, 0],
    [1, -1],
    [1, 2 ** 32],
    [1.1, 2],
  ])
    assert.throws(() => m.practiceStarts(...args));
});

test('历史版本对照每局重载，双方换边共享前缀，棋谱可重放，错误按实际调用计入', async () => {
  const { dir, m } = await kit();
  // Deliberately noncompetitive interface fixtures. Every module expects
  // a fresh game. Both read the adjacent public rules, as a real entry can.
  const source = (k) =>
    Buffer.from(`const e=require('./engine.js')('?mode=kw');
 let n=0;
 module.exports=input=>{
   if(++n>80||input.timeout!==25||input.choices.length!==e.genAll(input.board,input.turn).length)throw Error('unexpected state');
   input.choices.length=0;
   input.board[0][4]=null;
   return {index:${k}};
 };`);
  const target = path.join(dir, 'out');
  const r = m.compareVersions(target, [source(0), source(-1)], { timeout: 25, count: 6, seed: 875 });
  assert.equal(r.totals.all.wins, 12);
  assert.equal(r.totals.red.points, 6);
  assert.equal(r.totals.black.points, 6);
  assert.equal(r.reasons['非法着法'], 12);
  assert.equal(r.timings[1].turns, 12);
  assert.equal(r.timings[0].turns, 6);
  for (const { group, opening } of r.pairs) {
    const file = m.read(path.join(target, group, 'replay.json'));
    assert.deepEqual(file.scores, [2, 0]);
    for (const [red, g] of file.games.entries()) {
      assert.deepEqual(g.moves.slice(0, opening.length), opening);
      m.verifyGame(g, red);
    }
  }
  assert.throws(() => m.compareVersions(target, [source(0), source(0)]), /相同/);
  assert.throws(
    () =>
      m.compareVersions(target, [source(0), source(1)], {
        guard() {
          throw Error('截止');
        },
      }),
    /截止/,
  );
  assert.deepEqual(m.timingSummary([1, 5, 3, 4, 2, 105], 10), {
    turns: 6,
    medianMs: 3,
    p95Ms: 105,
    maxMs: 105,
    over: 1,
  });
});

test('模板、空文件和损坏的 UTF-8 不能封卷，替换期间用已记录的快照', async () => {
  const { m, cli, read } = await kit();
  const stamp = Date.now() - 4500;
  const round = {
    identity: ['接口检验', '本地', '无'],
    version: m.version,
    start: stamp - 3599000,
    deadline: stamp + 1000,
  };
  const file = (n) => path.join(m.contest, n);
  m.stage(file('submission'), 'strategy.cjs', read('tournament/starter.cjs'));
  m.write(file('round.json'), round);
  for (const body of [read('tournament/starter.cjs'), Buffer.from([0xc3, 0x28]), '  ', '']) {
    fs.writeFileSync(m.strategy, body);
    fs.utimesSync(m.strategy, stamp / 1000, stamp / 1000);
    assert.match(cli('timer').stderr, /有效策略/);
    assert.equal(fs.existsSync(file('sealed.json')), false);
  }
  const draft = '// 有效时段的检查文本\n';
  m.write(file('draft.json'), { code: draft, stamp });
  assert.equal(cli('timer').status, 0);
  assert.equal(m.read(file('sealed.json')).code, draft);
});

test('每手用时覆盖整个进程，超时和程序错误只判当前一局', async () => {
  const { dir, rules, referee } = await kit();
  const { takeTurn } = require(path.join(dir, 'tournament/duel.cjs'));
  for (const [source, reason] of [
    ['setTimeout(()=>{},3000)', '超时'],
    ['process.exit(1)', '程序错误'],
    ['console.log("invalid")', '非法着法'],
    ['console.log(JSON.stringify({index:0}))', null],
  ]) {
    const mod = path.join(dir, 'case.cjs');
    fs.writeFileSync(mod, source);
    const m = referee.createMatch(rules);
    const ms = takeTurn(m, mod, 'kw', reason === '超时' ? 140 : 1800);
    assert.ok(ms > 0);
    assert.equal(m.result?.reason ?? null, reason);
    assert.equal(m.moves.length, reason ? 0 : 1);
  }
});

test('独立进程和进程内训练均覆盖比赛时限，进程内可低成本采样', async () => {
  const {dir,m}=await kit();
  for(const timeout of [500,5000]){
    m.check(m.files.starter,timeout);
    const source=Buffer.from('module.exports=input=>({index:input.timeout==='+timeout+'?0:-1})');
    const bad=Buffer.from('module.exports=()=>({index:-1})');
    const result=m.compareVersions(path.join(dir,'probe-'+timeout),[source,bad],{timeout,count:1});
    assert.equal(result.totals.all.wins,2);
    assert.equal(result.timings[0].turns,1);
  }
  assert.equal(m.budget(1,true),1);
  for(const v of [0,5001,Infinity,500.5])assert.throws(()=>m.budget(v,true),/预算/);
  assert.throws(()=>m.check(m.files.starter,499),/预算/);
  assert.throws(()=>m.budget(5001),/预算/);
});

test('预检版本覆盖助手及开赛提示，选手包不含精确赛程和旧参赛条件',async()=>{
  const {dir,m,read}=await kit();
  for(const file of ['README.md','CONTESTANT.md','先读我.txt','assistant.mjs']){
    assert.doesNotMatch(read(file), /每手\s*[23]\s*秒|双方叠马|双方飞相|verify-league|[a-f0-9]{64}/);
    assert.match(read(file),/实验/);
    assert.match(read(file),/55 分钟/);
    assert.match(read(file),/300 秒/);
    assert.match(read(file),/challenge\.mjs status/);
  }
  for(const file of ['assistant.mjs','先读我.txt','参赛助手.cmd','参赛助手.command']){
    const target=path.join(dir,file), original=fs.readFileSync(target);
    fs.appendFileSync(target,' ');
    const v=execFileSync(process.execPath,['--input-type=module','-e',"import {version} from './match.mjs';console.log(version)"],{cwd:dir,encoding:'utf8'});
    assert.notEqual(v.trim(),m.version);
    fs.writeFileSync(target,original);
  }
});
