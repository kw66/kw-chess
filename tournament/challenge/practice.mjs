import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { contest, strategy, offline, version, read, write, stage, pair, check, spar } from './match.mjs';

function run([opponent = 'self', ms, howMany = '2']) {
  const root = path.join(contest, 'practice');
  const round = read(path.join(contest, 'round.json'));
  const guard = () => {
    if (
      round.version !== version ||
      Date.now() >= round.deadline ||
      fs.existsSync(path.join(contest, 'sealed.json'))
    )
      throw Error('练习已结束或比赛包已更改');
  };
  guard();
  offline();
  if (opponent === 'fast') {
    const timeout = Number(ms ?? 20),
      count = Number(howMany);
    if (
      !Number.isSafeInteger(timeout) ||
      timeout < 1 ||
      timeout > 3000 ||
      !Number.isSafeInteger(count) ||
      count < 1 ||
      count > 10000
    )
      throw Error('快速练习参数为每手 1 至 3000 毫秒，1 至 10000 局');
    const choose = createRequire(import.meta.url)(strategy);
    const folder = fs.mkdtempSync(path.join(root, 'fast-'));
    const totals = { red: 0, black: 0, draw: 0 };
    const started = performance.now();
    for (let i = 0; i < count; i++) {
      const game = spar(choose, choose, { timeout, guard });
      totals[game.result.winner ?? 'draw']++;
      write(path.join(folder, 'game-' + (i + 1) + '.json'), game);
    }
    console.log(
      '快速自对弈',
      count,
      '局，耗时',
      Math.round(performance.now() - started),
      '毫秒',
      totals,
      folder,
    );
    return;
  }
  const timeout = Number(ms ?? 600);
  if (!Number.isSafeInteger(timeout) || timeout < 600 || timeout > 3000)
    throw Error('限时范围 600 至 3000 毫秒');
  if (opponent === '--check') return check(strategy, timeout);
  let other = strategy,
    name = '自我对弈';
  if (opponent !== 'self') {
    other = fs.realpathSync(opponent);
    const rel = path.relative(fs.realpathSync(root), other);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !other.endsWith('.cjs'))
      throw Error('只能加载练习目录下的 .cjs');
    name = path.basename(other).slice(0, 48);
  }
  const folder = fs.mkdtempSync(path.join(root, 'match-'));
  const bots = [strategy, other].map((file, i) =>
    stage(path.join(folder, 'P' + i), 'strategy.cjs', fs.readFileSync(file)),
  );
  pair(folder, ['当前策略', name], bots, timeout, { guard });
}
try {
  run(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
