import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const dir = import.meta.dirname;
const root = fs.existsSync(path.join(dir, 'assets/engine.js')) ? dir : path.resolve(dir, '../..');
const load = createRequire(path.join(root, 'index.cjs'));
const engine = load('./assets/engine.js')('?mode=kw');
const { createMatch, matchScores, findMoveIndex } = load('./assets/referee.js');
const { takeTurn, playGame } = load('./tournament/duel.cjs');
export const files = {
  engine: path.join(root, 'assets/engine.js'),
  starter: path.join(root, 'tournament/starter.cjs'),
};
export const digest = (data) => createHash('sha256').update(data).digest('hex');
export const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const write = (file, obj) =>
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n', { flag: 'wx' });
export const version = digest(
  [
    files.engine,
    files.starter,
    path.join(dir, 'README.md'),
    path.join(dir, 'RULES.md'),
    path.join(dir, 'XIANGQI.md'),
    path.join(dir, 'CONTESTANT.md'),
    path.join(root, 'assets/referee.js'),
    path.join(root, 'tournament/duel.cjs'),
    path.join(dir, 'practice.mjs'),
    path.join(dir, 'match.mjs'),
    path.join(dir, 'challenge.mjs'),
    path.join(dir, 'assistant.mjs'),
    path.join(dir, '先读我.txt'),
    path.join(dir, '参赛助手.cmd'),
    path.join(dir, '参赛助手.command'),
  ]
    .map((p) => digest(fs.readFileSync(p)))
    .join(''),
);
export const contest = path.join(dir, 'contest');
export const strategy = path.join(contest, 'submission', 'strategy.cjs');

// One boundary for the clock, the hand-in gate and the feedback after practice.
export const developmentMs = 60 * 60 * 1000;
export const submitWindowMs = 5 * 60 * 1000;
export function developmentClock(round, now = Date.now()) {
  if (!Number.isSafeInteger(round?.start) || !Number.isSafeInteger(round?.deadline) ||
      round.deadline - round.start !== developmentMs || round.version !== version)
    throw Error('计时记录与挑战包不符。');
  const ms = round.deadline - now;
  const remainingSeconds = Math.max(0, Math.ceil(ms / 1000));
  const phase = ms <= 0 ? 'closed' : ms <= submitWindowMs ? 'submit' : 'develop';
  const note = phase === 'develop' ? '前 55 分钟禁止提前结束。请继续开发、实验和验证。'
    : phase === 'submit' ? '最后 5 分钟。核实终稿，查时后可以交卷。'
    : '时间已到，停止开发。';
  return { remainingSeconds, phase, note };
}
export function clockLine(round, now = Date.now()) {
  const { remainingSeconds, note } = developmentClock(round, now);
  return '【裁判计时】剩余 ' + remainingSeconds + ' 秒。' + note;
}

// A preflight and a monitor, not an OS network barrier. Provision an isolated guest first.
export function hasExternalInterface(interfaces = os.networkInterfaces()) {
  return Object.values(interfaces).some((items) => items?.some((x) => !x.internal));
}
export function offline() {
  if (hasExternalInterface()) throw Error('计时环境须断网，请使用只保留本机回环接口的隔离环境。');
}

// In-process experiments can simulate sub-competition clocks to gather data quickly.
export function budget(ms, training = false) {
  const min = training ? 1 : 500;
  if (!Number.isSafeInteger(ms) || ms < min || ms > 5000)
    throw Error('每手预算应为 ' + min + ' 至 5000 毫秒');
  return ms;
}

export function check(file, timeout = 1000) {
  budget(timeout);
  const match = createMatch(engine);
  const ms = takeTurn(match, file, 'kw', timeout, true);
  if (!match.moves.length) throw Error('首手检查失败，' + match.result.reason);
  console.log('首手检查通过。预算', timeout, '毫秒，含启动用时', ms.toFixed(1), '毫秒。');
}

export function verifyGame(game, red) {
  if (
    game.red !== red ||
    game.black !== 1 - red ||
    !Array.isArray(game.moves) ||
    game.moves.length > engine.matchLimit
  )
    throw Error('对局顺序或长度错误');
  const match = createMatch(engine);
  for (const move of game.moves) {
    const index = findMoveIndex(match.choices(), move);
    if (index === -1) throw Error('无法重放第 ' + (match.moves.length + 1) + ' 手');
    match.play(index);
  }
  // Process errors cannot be inferred from the board alone.
  if (!match.result && ['程序错误', '超时', '非法着法'].includes(game.result?.reason))
    match.lose(game.result.reason);
  if (!match.result || !isDeepStrictEqual(match.record(red, 1 - red), game))
    throw Error('棋谱与裁判结果不一致');
}

// In-process practice only. No automatic opponent or engine evaluation is supplied.
// Callers may supply their own openings and move functions.
export function spar(red, black, { timeout = 20, opening = [], guard = () => {} } = {}) {
  budget(timeout, true);
  if (typeof red !== 'function' || typeof black !== 'function')
    throw Error('快速练习需要导出走法函数，见起始模板');
  const match = createMatch(engine);
  for (const move of opening) {
    const i = findMoveIndex(match.choices(), move);
    if (i < 0) throw Error('练习开局着法无效');
    match.play(i);
  }
  while (!match.result) {
    guard();
    const decide = match.turn === 'red' ? red : black;
    const input = structuredClone({
      mode: 'kw',
      timeout,
      turn: match.turn,
      board: match.board,
      history: match.moves,
      choices: match.choices(),
    });
    let choice;
    try {
      choice = decide(input);
    } catch {
      match.lose('程序错误');
      break;
    }
    if (choice?.then) throw Error('快速练习需要同步函数');
    match.play(choice?.index);
  }
  guard();
  return match.record(0, 1);
}

export function pair(
  folder,
  players,
  bots,
  timeout,
  { verify = false, guard = () => {}, opening = [] } = {},
) {
  budget(timeout);
  const games = [],
    clocks = [];
  for (const red of [0, 1]) {
    const file = path.join(folder, 'game-' + (red + 1) + '.json');
    guard();
    let game,
      times = [];
    if (fs.existsSync(file)) {
      ({ game, times } = read(file));
      verifyGame(game, red);
    } else {
      if (verify) throw Error('缺少已完成的对局');
      console.log('第' + (red + 1) + '局，' + players[red] + '执红');
      game = playGame(bots, red, 'kw', timeout, guard, opening, times, true);
      guard();
      verifyGame(game, red);
      write(file, { game, times });
    }
    if (!isDeepStrictEqual(game.moves.slice(0, opening.length), opening)) throw Error('配对开局不符');
    const fault = ['超时', '程序错误', '非法着法'].includes(game.result.reason);
    const calls = game.moves.length - opening.length + (fault ? 1 : 0);
    if (
      !Array.isArray(times) ||
      times.length !== calls ||
      (game.result.reason === '超时' && times.at(-1) < timeout) ||
      times.some(
        (v, i) =>
          !Number.isFinite(v) ||
          v < 0 ||
          (v > timeout && !(game.result.reason === '超时' && i === calls - 1)),
      )
    )
      throw Error('计时记录与对局不符');
    clocks.push(times);
    games.push(game);
    console.log(game.moves.length, '手', game.result.winner || '和', game.result.reason);
  }
  const record = {
    format: 'kw-duel-1',
    rules: engine.rulesVersion,
    mode: 'kw',
    timeout,
    players,
    games,
    clocks,
    openingPlies: opening.length,
    scores: matchScores(games),
  };
  const replay = path.join(folder, 'replay.json');
  if (fs.existsSync(replay)) {
    if (!isDeepStrictEqual(read(replay), record)) throw Error('复盘文件与原局不符');
  } else if (!verify) write(replay, record);
  else throw Error('找不到复盘文件');
  console.log(players[0], record.scores.join(' : '), players[1], replay);
  return record;
}

// All final programs see the same public engine next to their own file.
export function stage(folder, filename, code) {
  fs.mkdirSync(folder, { recursive: true });
  const target = path.join(folder, filename);
  for (const [file, body] of [
    [path.join(folder, 'engine.js'), fs.readFileSync(files.engine)],
    [target, code],
  ]) {
    if (!fs.existsSync(file)) fs.writeFileSync(file, body, { flag: 'wx' });
    if (digest(fs.readFileSync(file)) !== digest(body)) throw Error('文件已改变 ' + path.basename(file));
  }
  return target;
}

// Neutral paired starts for development. No policy or opponent is bundled.
// Generate from both players' public candidate lists. Reject lost material,
// immediate threats, repeats within a line and duplicate starting positions.
export function practiceStarts(count, seed) {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 128 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    throw Error('练习需 1 到 128 组开局，种子为 0 到 4294967295 的整数');
  let s = seed;
  const rnd = (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
  const key = (b, turn) => turn + JSON.stringify(b.flat().map((p) => p && [p.owner, p.type, ...p.groups]));
  const used = new Set([key(engine.initBoard(), 'red')]);
  const starts = [[]];
  for (let retry = 0; starts.length < count && retry < count * 20; retry++) {
    const match = createMatch(engine),
      seen = new Set([key(match.board, match.turn)]);
    const depth = 2 + 2 * ((starts.length - 1) % 3);
    for (let ply = 0; ply < depth; ply++) {
      const options = match.choices().map((move, index) => ({ move, index }));
      let advanced = false;
      while (options.length) {
        const { move: m, index } = options.splice(rnd(options.length), 1)[0];
        if (m.kind === 'eat' || m.kind === 'explode') continue;
        const out = engine.applyMove(match.board, m.srcCol, m.srcRow, m);
        if (out.kingCaptured || out.board.flat().reduce((n, p) => n + (p?.layer || 0), 0) !== 32) continue;
        if (
          engine.assessKingDanger(out.board, 'red') !== 'safe' ||
          engine.assessKingDanger(out.board, 'black') !== 'safe'
        )
          continue;
        const next = key(out.board, engine.enemy(match.turn));
        if (seen.has(next)) continue;
        seen.add(next);
        match.play(index);
        advanced = true;
        break;
      }
      if (!advanced) break;
    }
    if (match.moves.length !== depth || match.turn !== 'red' || match.result) continue;
    const last = key(match.board, match.turn);
    if (used.has(last)) continue;
    used.add(last);
    starts.push([...match.moves]);
  }
  if (starts.length !== count) throw Error('练习开局生成不足，请换种子');
  return starts;
}

// This in-process helper uses two versions written by the same entrant.
// It reports elapsed time for diagnosis. Only the separate-process referee
// enforces a deadline on individual moves.
export function compareVersions(
  folder,
  sources,
  { timeout = 20, count = 3, seed = 1, guard = () => {} } = {},
) {
  guard();
  budget(timeout, true);
  if (sources.length !== 2 || sources.some((x) => !Buffer.isBuffer(x))) throw Error('需要自己的两份版本');
  if (sources[0].equals(sources[1])) throw Error('两份策略相同，请使用 fast 自对弈');
  const starts = practiceStarts(count, seed);
  const bots = sources.map((body, i) => stage(path.join(folder, 'v' + i), 'strategy.cjs', body));
  const names = ['当前', '历史'];
  const score = { wins: 0, draws: 0, losses: 0, points: 0 };
  const totals = { all: { ...score }, red: { ...score }, black: { ...score } };
  const clocks = [[], []],
    reasons = {},
    pairs = [];
  for (const [i, opening] of starts.entries()) {
    const games = [];
    for (const red of [0, 1]) {
      guard();
      const handles = bots.map((script, j) => {
        delete load.cache[load.resolve(script)];
        const fn = load(script);
        if (typeof fn !== 'function') throw Error('版本需要导出同步走法函数');
        return (input) => {
          const t = performance.now();
          try {
            return fn(input);
          } finally {
            clocks[j].push(performance.now() - t);
          }
        };
      });
      const game = spar(handles[red], handles[1 - red], { timeout, opening, guard });
      game.red = red;
      game.black = 1 - red;
      verifyGame(game, red);
      const side = red === 0 ? 'red' : 'black';
      const { winner, reason } = game.result;
      reasons[reason] = (reasons[reason] || 0) + 1;
      for (const row of [totals.all, totals[side]]) {
        row[!winner ? 'draws' : winner === side ? 'wins' : 'losses']++;
        row.points += !winner ? 0.5 : winner === side ? 1 : 0;
      }
      games.push(game);
    }
    guard();
    const group = 'pair-' + (i + 1),
      dir = path.join(folder, group);
    fs.mkdirSync(dir);
    const scores = matchScores(games);
    write(path.join(dir, 'replay.json'), {
      format: 'kw-duel-1',
      rules: engine.rulesVersion,
      mode: 'kw',
      training: true,
      openingPlies: opening.length,
      timeout,
      players: names,
      games,
      scores,
    });
    pairs.push({ group, opening, plies: games.map((g) => g.moves.length), scores });
  }
  const timings = clocks.map((a) => timingSummary(a, timeout));
  const report = {
    training: true,
    version,
    seed,
    count,
    timeout,
    digests: sources.map(digest),
    totals,
    timings,
    reasons,
    pairs,
  };
  guard();
  write(path.join(folder, 'report.json'), report);
  return report;
}

export function timingSummary(samples, limit) {
  const a = [...samples].sort((a, b) => a - b);
  const at = (p) => (a.length ? +a[Math.ceil(a.length * p) - 1].toFixed(3) : null);
  return {
    turns: a.length,
    medianMs: at(0.5),
    p95Ms: at(0.95),
    maxMs: at(1),
    over: a.filter((v) => v > limit).length,
  };
}
