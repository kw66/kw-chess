// Local referee for trusted submissions. No shell, clean process for every decision.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const createXiangqi = require('../assets/engine.js');
const { createMatch, matchScores, findMoveIndex } = require('../assets/referee.js');

// An extra guard for the single-file Node challenge. The organizer still
// provides the offline OS environment. Standalone trusted duels can use Python.
function entryProcess(bot) {
  const entry = path.resolve(bot);
  const cwd = path.dirname(entry);
  const env = {};
  for (const k of ['SystemRoot', 'WINDIR', 'LANG', 'LC_ALL', 'TZ'])
    if (process.env[k]) env[k] = process.env[k];
  return {
    args: [
      '--preserve-symlinks', '--preserve-symlinks-main', '--permission',
      '--allow-fs-read=' + entry,
      '--allow-fs-read=' + path.join(cwd, 'engine.js'),
      entry,
    ],
    options: { cwd, env },
  };
}

function takeTurn(match, bot, mode, timeout, competition = false) {
  const choices = match.choices();
  const { args, options } = competition ? entryProcess(bot) : { args: [bot], options: {} };
  const started = performance.now();
  // The absolute deadline includes Node startup. The referee enforces
  // elapsed time on its own monotonic clock irrespective of the worker.
  const input =
    JSON.stringify({
      mode,
      timeout,
      deadline: competition ? Date.now() + timeout : undefined,
      turn: match.turn,
      board: match.board,
      history: match.moves,
      choices,
    }) + '\n';
  const result = spawnSync(!competition && bot.endsWith('.py') ? 'python' : process.execPath, args, {
    ...options,
    input,
    encoding: 'utf8',
    timeout,
    killSignal: 'SIGKILL',
    windowsHide: true,
    maxBuffer: 65536,
  });
  const elapsed = performance.now() - started;
  // A host unable to start Node must not award a win to either entrant.
  if (result.error && !['ETIMEDOUT', 'ENOBUFS'].includes(result.error.code))
    throw result.error;
  if (result.error?.code === 'ETIMEDOUT' || elapsed > timeout) {
    match.lose('超时');
  } else if (result.error || result.status !== 0) {
    console.error(path.basename(bot), result.error?.message || result.stderr.slice(0, 400));
    match.lose('程序错误');
  } else {
    let decision;
    try {
      decision = JSON.parse(result.stdout);
    } catch {
      match.lose('非法着法');
    }
    if (!match.result) match.play(decision?.index);
  }
  return result.error?.code === 'ETIMEDOUT' ? Math.max(timeout, elapsed) : elapsed;
}

function playGame(bots, red, mode, timeout, check = () => {}, opening = [], times, competition = false) {
  const match = createMatch(createXiangqi('?mode=' + mode));
  for (const step of opening) {
    const i = findMoveIndex(match.choices(), step);
    if (i < 0) throw Error('开局着法不合法');
    match.play(i);
  }
  if (match.result || match.turn !== 'red') throw Error('开局须轮到红方且尚未终局');
  while (!match.result) {
    check();
    const elapsed = takeTurn(match, bots[match.turn === 'red' ? red : 1 - red], mode, timeout, competition);
    times?.push(+elapsed.toFixed(3));
  }
  return match.record(red, 1 - red);
}

function run([a, b, mode = 'kw', budget = '3000', out = 'duel-' + Date.now() + '.json']) {
  const timeout = Number(budget);
  if (
    !a ||
    !b ||
    !['kw', 'classic'].includes(mode) ||
    !Number.isSafeInteger(timeout) ||
    timeout < 100 ||
    timeout > 600000
  )
    throw Error('node tournament/duel.cjs A.cjs B.cjs [kw|classic] [100..600000 ms] [out.json]');
  const bots = [a, b].map((file) => fs.realpathSync(file));
  if (!bots.every((p) => /\.(cjs|mjs|js|py)$/i.test(p))) throw Error('仅支持 Node.js 或 Python 棋手');
  if (fs.existsSync(out)) throw Error('棋谱已存在，请指定新文件名');
  const players = bots.map((p) => path.basename(p).slice(0, 48));
  const games = [0, 1].map((red) => {
    const game = playGame(bots, red, mode, timeout);
    console.log('第' + (red + 1) + '局', players[red] + ' 执红', game.moves.length, ' 手', game.result);
    return game;
  });
  const scores = matchScores(games);
  fs.writeFileSync(
    out,
    JSON.stringify(
      { format: 'kw-duel-1', rules: createXiangqi().rulesVersion, mode, timeout, players, games, scores },
      null,
      2,
    ),
    { flag: 'wx' },
  );
  console.log(players[0], scores.join(' : '), players[1], out);
}
module.exports = { takeTurn, playGame };
if (require.main === module) run(process.argv.slice(2));
