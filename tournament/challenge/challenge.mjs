import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  contest,
  strategy,
  files,
  read,
  write,
  digest,
  stage,
  check,
  pair,
  version,
  leagueOpenings,
  offline,
} from './match.mjs';

const file = (name) => path.join(contest, name);
const meta = file('round.json'),
  finish = file('sealed.json');
const limit = 3600000;
const validRound = (round) =>
  round.version === version &&
  Number.isSafeInteger(round.start) &&
  Number.isSafeInteger(round.deadline) &&
  round.deadline - round.start === limit &&
  Array.isArray(round.identity) &&
  round.identity.length === 3 &&
  round.identity.every((s) => typeof s === 'string' && s.trim() && s.length <= 80 && !/[\r\n]/.test(s));
const validSource = (src, round) =>
  typeof src?.code === 'string' &&
  src.code.length > 0 &&
  Buffer.byteLength(src.code, 'utf8') <= 4 * 1024 * 1024 &&
  Number.isFinite(src.stamp) &&
  src.stamp >= round.start &&
  src.stamp <= round.deadline;
const readRound = () => {
  if (!fs.existsSync(meta)) throw Error('未开赛。先运行 node challenge.mjs play');
  const round = read(meta);
  if (!validRound(round)) throw Error('开赛记录或比赛包版本不符');
  return round;
};
function snapshot(round) {
  if (!fs.existsSync(strategy)) return;
  const stat = fs.statSync(strategy);
  if (
    stat.mtimeMs < round.start ||
    stat.mtimeMs > round.deadline ||
    stat.size > 4 * 1024 * 1024 ||
    !stat.size
  )
    return;
  const code = fs.readFileSync(strategy, 'utf8');
  if (fs.statSync(strategy).mtimeMs !== stat.mtimeMs) return;
  return { code, stamp: stat.mtimeMs };
}

// Only one of the timer, manual submission and cancellation may finalize a round.
function finalize(round, cancel = false) {
  if (fs.existsSync(finish)) return;
  const draft = file('draft.json');
  const source = cancel ? null : snapshot(round) || (fs.existsSync(draft) ? read(draft) : null);
  if (!cancel && !source) throw Error('没有找到截止前的策略');
  if (!cancel && !validSource(source, round)) throw Error('快照无效或超出计时区间');
  const result = cancel
    ? { cancelled: true }
    : { ...source, version, identity: round.identity, submitted: Date.now(), digest: digest(source.code) };
  try {
    write(finish, result);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
}

function sealed(dir) {
  const entry = read(path.join(dir, 'sealed.json'));
  if (entry.cancelled) throw Error('已取消');
  if (fs.existsSync(path.join(dir, 'network-violation.json')))
    throw Error('计时期间检测到外部网卡，不能进入赛程');
  const round = read(path.join(dir, 'round.json'));
  if (
    !validRound(round) ||
    !validSource(entry, round) ||
    !Number.isSafeInteger(entry.submitted) ||
    entry.submitted < round.deadline - 300000 ||
    entry.stamp > entry.submitted + 1 ||
    !isDeepStrictEqual(round.identity, entry.identity) ||
    entry.version !== version ||
    entry.digest !== digest(entry.code)
  )
    throw Error('终稿、截止记录或包版本不符');
  return entry;
}

async function watch() {
  const round = readRound();
  let last;
  while (!fs.existsSync(finish)) {
    const remaining = round.deadline - Date.now();
    try {
      if (remaining <= 0) {
        finalize(round);
        break;
      }
      try {
        offline();
      } catch {
        const marker = file('network-violation.json');
        if (!fs.existsSync(marker)) write(marker, { detected: Date.now() });
      }
      const current = snapshot(round);
      if (current && current.stamp !== last) {
        const tmp = file('draft.tmp');
        fs.writeFileSync(tmp, JSON.stringify(current));
        fs.renameSync(tmp, file('draft.json'));
        last = current.stamp;
      }
    } catch (e) {
      if (remaining <= 0) throw e;
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(remaining, 1000)));
  }
}

function status() {
  if (!fs.existsSync(meta)) {
    console.log('未开赛');
    return;
  }
  const round = readRound();
  const left = round.deadline - Date.now();
  if (fs.existsSync(finish)) {
    if (read(finish).cancelled) {
      console.log('已取消');
      return;
    }
    const entry = sealed(contest);
    stage(file('final'), 'strategy.cjs', entry.code);
    console.log('已封卷', entry.identity, entry.digest, file('final/strategy.cjs'));
  } else
    console.log(
      round.identity,
      '剩余秒数',
      Math.max(0, Math.ceil(left / 1000)),
      '截止',
      new Date(round.deadline).toISOString(),
      left <= 0 ? '请运行 node challenge.mjs submit 补封截止前版本' : '',
    );
}

function play(args) {
  if (fs.existsSync(contest)) throw Error('此目录已有场次，请用 status 查看。新场次请重新解压。');
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('需要 Node.js 24 或更新版本');
  check(files.starter);
  const identity = args.filter((x) => x !== '--confirm');
  if (identity.length !== 3 || identity.some((v) => !v.trim() || v.length > 80 || /[\r\n]/.test(v)))
    throw Error('填写模型、Harness、思考档位三个字段，不清楚的填「未注明」。');
  console.log('选手', identity, '开发限时 60 分钟，不自动上传。输出', contest);
  if (!args.includes('--confirm')) {
    console.log('预检通过，尚未计时。得到明确授权后在原命令末尾添加 --confirm。');
    return;
  }
  offline();
  fs.mkdirSync(contest);
  fs.mkdirSync(file('practice'));
  const start = Date.now();
  stage(file('submission'), 'strategy.cjs', fs.readFileSync(files.starter));
  write(meta, { identity, start, deadline: start + limit, version });
  const timer = spawn(process.execPath, [fileURLToPath(import.meta.url), 'timer'], {
    cwd: import.meta.dirname,
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  timer.unref();
  status();
  console.log('阅读 CONTESTANT.md。交卷文件', strategy);
}

function report(folder, entries, verify) {
  const names = entries.map((entry, i) => ('P' + (i + 1) + ' ' + entry.identity[0]).slice(0, 48));
  const paths = entries.map((entry, i) =>
    stage(path.join(folder, 'P' + (i + 1)), 'strategy.cjs', entry.code),
  );
  const rows = names.map((name, i) => ({
    name,
    identity: entries[i].identity,
    digest: entries[i].digest,
    points: 0,
    wins: 0,
    draws: 0,
    losses: 0,
  }));
  const results = [];
  const linesByPair = leagueOpenings();
  for (let i = 0; i < entries.length; i++)
    for (let j = i + 1; j < entries.length; j++) {
      const base = path.join(folder, 'P' + (i + 1) + '-P' + (j + 1));
      for (const [k, opening] of linesByPair.entries()) {
        const group = k === 0 ? base : path.join(base, 'opening-' + (k + 1));
        if (!verify) fs.mkdirSync(group, { recursive: true });
        const { games } = pair(group, [names[i], names[j]], [paths[i], paths[j]], 2000, { verify, opening });
        for (const { red, black, result, moves } of games) {
          const first = rows[red === 0 ? i : j],
            second = rows[black === 0 ? i : j];
          for (const [side, row] of [
            ['red', first],
            ['black', second],
          ]) {
            if (!result.winner) {
              row.draws++;
              row.points += 0.5;
            } else if (result.winner === side) {
              row.wins++;
              row.points++;
            } else row.losses++;
          }
          results.push({
            opening: k + 1,
            red: first.name,
            black: second.name,
            plies: moves.length,
            ...result,
          });
        }
      }
    }
  rows.sort((a, b) => b.points - a.points);
  const summary = { version, timeout: 2000, rows, results };
  const out = path.join(folder, 'report.json');
  if (verify || fs.existsSync(out)) {
    if (!isDeepStrictEqual(read(out), summary)) throw Error('成绩与复盘不符');
    console.log('对局及计分核验通过');
  } else if (!fs.existsSync(out)) {
    write(out, summary);
  }
  const lines = ['# AI 棋圣争霸赛', ''];
  for (const row of rows)
    lines.push(
      row.name + ' · ' + row.points + ' 分，' + row.wins + ' 胜 ' + row.draws + ' 和 ' + row.losses + ' 负',
      '',
    );
  for (const g of results)
    lines.push(
      '红 ' +
        g.red +
        ' 对 黑 ' +
        g.black +
        '，' +
        g.plies +
        ' 手，' +
        (g.winner ? (g.winner === 'red' ? '红胜' : '黑胜') : '和棋') +
        '（' +
        g.reason +
        '）',
      '',
    );
  fs.writeFileSync(path.join(folder, 'analysis.md'), lines.join('\n'));
  console.log(lines.join('\n'));
}

function league(args, verify) {
  if (args.length < 2) throw Error('至少需要两个独立的 contest 目录');
  const dirs = args.map((name) => fs.realpathSync(name));
  if (new Set(dirs).size !== dirs.length) throw Error('同一场次重复报名');
  const entries = dirs.map(sealed);
  const folder = path.join(import.meta.dirname, 'league');
  const manifest = path.join(folder, 'entries.json');
  const ids = entries.map((x) => ({ identity: x.identity, digest: x.digest }));
  if (!fs.existsSync(folder) && !verify) {
    fs.mkdirSync(folder);
    write(manifest, ids);
  }
  if (!isDeepStrictEqual(read(manifest), ids)) throw Error('选手名单与上次不同，请用新目录开赛');
  report(folder, entries, verify);
}

async function main([cmd, ...args]) {
  if (cmd === 'play')
    return play(args.some((x) => x !== '--confirm') ? args : ['未注明', '未注明', '未注明', ...args]);
  if (cmd === 'timer') return watch();
  if (cmd === 'status') return status();
  if (cmd === 'submit' || cmd === 'stop') {
    const round = readRound();
    const remaining = round.deadline - Date.now();
    if (remaining > 300000 && cmd === 'submit')
      throw Error('最后 5 分钟才能交卷，剩余秒数 ' + Math.ceil(remaining / 1000));
    if (cmd === 'submit' && remaining > 0) offline();
    finalize(round, cmd === 'stop' && remaining > 0);
    return status();
  }
  if (cmd === 'league' || cmd === 'verify-league') return league(args, cmd === 'verify-league');
  throw Error('node challenge.mjs play | status | submit | stop | league | verify-league');
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
