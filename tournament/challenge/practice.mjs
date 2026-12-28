import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  contest,
  strategy,
  offline,
  version,
  read,
  write,
  stage,
  pair,
  check,
  budget,
  spar,
  compareVersions,
  files,
  clockLine,
} from './match.mjs';

export function practiceFile(root, name) {
  if (!name) throw Error('指定自己保存在 contest/practice/ 下的历史版本');
  const file = fs.realpathSync(name);
  const rel = path.relative(fs.realpathSync(root), file);
  if (
    !rel ||
    rel === '..' ||
    rel.startsWith('..' + path.sep) ||
    path.isAbsolute(rel) ||
    !file.endsWith('.cjs')
  )
    throw Error('只能加载练习目录下的 .cjs');
  return file;
}

function ownCode(file) {
  const code = fs.readFileSync(file);
  if (!code.length || code.toString().trim() === fs.readFileSync(files.starter, 'utf8').trim())
    throw Error('先写入自己的决策逻辑。起始模板只能用 --check 检查接口。');
  return code;
}

function run(args) {
  const [opponent = 'self', ms, howMany, pairs, seed] = args;
  const root = path.join(contest, 'practice');
  const round = read(path.join(contest, 'round.json'));
  const guard = () => {
    if (
      round.version !== version ||
      Date.now() >= round.deadline ||
      fs.existsSync(path.join(contest, 'sealed.json')) ||
      fs.existsSync(path.join(contest, 'network-violation.json'))
    )
      throw Error('练习已结束或比赛包已更改');
  };
  guard();
  offline();
  if (opponent === 'compare') {
    const other = practiceFile(root, ms);
    const sources = [ownCode(strategy), ownCode(other)];
    const folder = fs.mkdtempSync(path.join(root, 'compare-'));
    const r = compareVersions(folder, sources, {
      timeout: Number(howMany ?? 20),
      count: Number(pairs ?? 3),
      seed: Number(seed ?? 1),
      guard,
    });
    for (const [side, label] of [
      ['all', '当前版本'],
      ['red', '执红'],
      ['black', '执黑'],
    ]) {
      const { wins, draws, losses, points } = r.totals[side];
      console.log(
        label,
        wins,
        '胜',
        draws,
        '和',
        losses,
        '负，得分率',
        ((100 * points) / (wins + draws + losses)).toFixed(1) + '%',
      );
    }
    console.log('进程内练习，每手耗时不含启动时间。当前版本', r.timings[0], '历史版本', r.timings[1]);
    console.log('练习记录', folder);
    return;
  }
  if (opponent === 'fast') {
    ownCode(strategy);
    const timeout = budget(Number(ms ?? 20), true);
    const count = Number(howMany ?? 2);
    if (!Number.isSafeInteger(count) || count < 1 || count > 10000)
      throw Error('快速练习局数应为 1 至 10000');
    const choose = createRequire(import.meta.url)(strategy);
    const folder = fs.mkdtempSync(path.join(root, 'fast-'));
    const totals = { red: 0, black: 0, draw: 0 };
    const reasons = {};
    const started = performance.now();
    for (let i = 0; i < count; i++) {
      const game = spar(choose, choose, { timeout, guard });
      totals[game.result.winner ?? 'draw']++;
      reasons[game.result.reason] = (reasons[game.result.reason] || 0) + 1;
      write(path.join(folder, 'game-' + (i + 1) + '.json'), game);
    }
    console.log(
      '快速自对弈',
      count,
      '局，耗时',
      Math.round(performance.now() - started),
      '毫秒',
      totals,
      reasons,
      folder,
    );
    return;
  }
  if (opponent === '--check') {
    const limits = (args.length === 1 ? [500, 5000] : args.slice(1)).map(v => budget(Number(v)));
    for (const limit of limits) {
      guard();
      check(strategy, limit);
    }
    return;
  }
  const timeout = budget(Number(ms ?? 500));
  let other = strategy,
    name = '自我对弈';
  if (opponent !== 'self') {
    other = practiceFile(root, opponent);
    name = path.basename(other).slice(0, 48);
  }
  const folder = fs.mkdtempSync(path.join(root, 'match-'));
  const bots = [strategy, other].map((file, i) =>
    stage(path.join(folder, 'P' + i), 'strategy.cjs', ownCode(file)),
  );
  pair(folder, ['当前策略', name], bots, timeout, { guard });
}
try {
  run(process.argv.slice(2));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  // A long experiment can end in a different phase from the one it began in.
  const meta = path.join(contest, 'round.json');
  if (fs.existsSync(meta) && !fs.existsSync(path.join(contest, 'sealed.json'))) {
    try {
      console.log(clockLine(read(meta)));
    } catch {
      console.error('无法核对本场时间，请检查开赛记录。');
      process.exitCode = 1;
    }
  }
}
