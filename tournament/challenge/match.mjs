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
    path.join(dir, 'RULES.md'),
    path.join(dir, 'XIANGQI.md'),
    path.join(dir, 'CONTESTANT.md'),
    path.join(root, 'assets/referee.js'),
    path.join(root, 'tournament/duel.cjs'),
    path.join(dir, 'practice.mjs'),
    path.join(dir, 'match.mjs'),
    path.join(dir, 'challenge.mjs'),
  ]
    .map((p) => digest(fs.readFileSync(p)))
    .join(''),
);
export const contest = path.join(dir, 'contest');
export const strategy = path.join(contest, 'submission', 'strategy.cjs');

// A preflight and a monitor, not an OS network barrier. Provision an isolated guest first.
export function hasExternalInterface(interfaces = os.networkInterfaces()) {
  return Object.values(interfaces).some((items) => items?.some((x) => !x.internal));
}
export function offline() {
  if (hasExternalInterface()) throw Error('计时环境须断网，请使用只保留本机回环接口的隔离环境。');
}

export function check(file, timeout = 1000) {
  const match = createMatch(engine);
  takeTurn(match, file, 'kw', timeout);
  if (!match.moves.length) throw Error('首手检查失败，' + match.result.reason);
  console.log('首手检查通过', match.moves[0]);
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
// Callers may supply their own openings and move functions. league always uses playGame.
export function spar(red, black, { timeout = 20, opening = [], guard = () => {} } = {}) {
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

// Each opponent pair receives the same positions. The opening counts toward the limit.
export function leagueOpenings() {
  const lines = [
    [],
    [
      [1, 9, 7, 9, 'stack'],
      [7, 0, 1, 0, 'stack'],
    ],
    [
      [2, 9, 4, 7, 'move'],
      [6, 0, 4, 2, 'move'],
    ],
  ];
  return lines.map((line) => {
    const m = createMatch(engine);
    for (const [srcCol, srcRow, col, row, kind] of line) {
      const i = findMoveIndex(m.choices(), { srcCol, srcRow, col, row, kind, layers: 1 });
      if (i < 0) throw Error('开局着法不合法');
      m.play(i);
    }
    if (!['red', 'black'].every((s) => engine.assessKingDanger(m.board, s) === 'safe'))
      throw Error('开局不安全');
    return m.moves;
  });
}
export function pair(
  folder,
  players,
  bots,
  timeout,
  { verify = false, guard = () => {}, opening = [] } = {},
) {
  const games = [];
  for (const red of [0, 1]) {
    const file = path.join(folder, 'game-' + (red + 1) + '.json');
    guard();
    let game;
    if (fs.existsSync(file)) {
      game = read(file);
      verifyGame(game, red);
    } else {
      if (verify) throw Error('缺少已完成的对局');
      console.log('第' + (red + 1) + '局，' + players[red] + '执红');
      game = playGame(bots, red, 'kw', timeout, guard, opening);
      guard();
      verifyGame(game, red);
      write(file, game);
    }
    if (!isDeepStrictEqual(game.moves.slice(0, opening.length), opening)) throw Error('配对开局不符');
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
