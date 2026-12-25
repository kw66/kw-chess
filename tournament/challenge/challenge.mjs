import fs from 'node:fs';
import path from 'node:path';
import { compileFunction } from 'node:vm';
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
  hasExternalInterface,
  timingSummary,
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
const template = fs.readFileSync(files.starter, 'utf8').trim();
// Check the CommonJS wrapper without running a contestant in the clock process.
let checkedCode, parsed;
function parses(code) {
  if (code === checkedCode) return parsed;
  try {
    compileFunction(code.replace(/^\uFEFF/, '').replace(/^#![^\r\n]*/, ''), [
      'exports',
      'require',
      'module',
      '__filename',
      '__dirname',
    ]);
    parsed = true;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    parsed = false;
  }
  checkedCode = code;
  return parsed;
}
const validSource = (src, round) =>
  typeof src?.code === 'string' &&
  src.code.trim().length > 0 &&
  src.code.trim() !== template &&
  Buffer.byteLength(src.code, 'utf8') <= 4 * 1024 * 1024 &&
  Number.isFinite(src.stamp) &&
  src.stamp >= round.start &&
  src.stamp <= round.deadline &&
  parses(src.code);
const readRound = () => {
  if (!fs.existsSync(meta)) throw Error('未开赛。先运行 node challenge.mjs play');
  const round = read(meta);
  if (!validRound(round)) throw Error('开赛记录或比赛包版本不符');
  return round;
};
function snapshot(round) {
  // Editors can atomically replace or temporarily remove the file. Retain
  // the last complete UTF-8 snapshot when that happens around the deadline.
  try {
    return takeSnapshot(round);
  } catch (error) {
    if (!['ENOENT', 'EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
  }
}
function takeSnapshot(round) {
  const stat = fs.statSync(strategy);
  if (
    !stat.isFile() ||
    stat.mtimeMs < round.start ||
    stat.mtimeMs > round.deadline ||
    stat.size > 4 * 1024 * 1024 ||
    !stat.size
  )
    return;
  const bytes = fs.readFileSync(strategy);
  const end = fs.statSync(strategy);
  if (end.mtimeMs !== stat.mtimeMs || end.ino !== stat.ino || bytes.length !== stat.size) return;
  const code = bytes.toString('utf8');
  if (!Buffer.from(code, 'utf8').equals(bytes)) return;
  const src = { code, stamp: stat.mtimeMs };
  return validSource(src, round) ? src : undefined;
}

// Only one of the timer, manual submission and cancellation may finalize a round.
function finalize(round, cancel = false) {
  if (fs.existsSync(finish)) return;
  const draft = file('draft.json');
  const current = cancel ? null : snapshot(round);
  const expired = Date.now() >= round.deadline;
  const source = !cancel && !current && expired && fs.existsSync(draft) ? read(draft) : current;
  if (!cancel && !source)
    throw Error(
      expired
        ? '没有找到截止前的有效策略。请检查模板、大小、UTF-8 编码与语法。'
        : '当前文件无法交卷，请检查模板、大小、编码与语法。尚未锁定。',
    );
  if (!cancel && !validSource(source, round)) throw Error('快照无效或超出计时区间');
  const result = cancel
    ? { cancelled: true }
    : {
        ...source,
        recovered: !current,
        version,
        identity: round.identity,
        submitted: Date.now(),
        digest: digest(source.code),
      };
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
  let last,
    updated = 0;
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
      if (current && (current.stamp !== last?.stamp || current.code !== last?.code)) {
        const tmp = file('draft.tmp');
        fs.writeFileSync(tmp, JSON.stringify(current));
        fs.renameSync(tmp, file('draft.json'));
        last = current;
      }
      if (Date.now() - updated >= 2000) {
        updated = Date.now();
        fs.writeFileSync(file('timer.tmp'), String(updated));
        fs.renameSync(file('timer.tmp'), file('timer.tick'));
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
  if (fs.existsSync(file('network-violation.json'))) console.log('发现外部网卡记录，本场无法计分。');
  if (fs.existsSync(finish)) {
    if (read(finish).cancelled) {
      console.log('已取消');
      return;
    }
    const entry = sealed(contest);
    if (entry.recovered) console.log('已回退到截止前语法完整的快照', new Date(entry.stamp).toISOString());
    stage(file('final'), 'strategy.cjs', entry.code);
    console.log('已封卷', entry.identity, entry.digest, file('final/strategy.cjs'));
  } else {
    const tick = file('timer.tick');
    if (left > 0 && Date.now() - (fs.existsSync(tick) ? fs.statSync(tick).mtimeMs : round.start) > 6000)
      console.log(
        '收卷进程未更新。截止时间不变，请主办方检查进程，确认已停止后运行 node challenge.mjs timer。',
      );
    console.log(
      round.identity,
      '剩余秒数',
      Math.max(0, Math.ceil(left / 1000)),
      '截止',
      new Date(round.deadline).toISOString(),
      left <= 0
        ? '请运行 node challenge.mjs submit 补封截止前版本'
        : snapshot(round)
          ? '交卷文件已更新'
          : '当前未检测到有效新稿，请检查模板、大小、编码与语法',
    );
  }
}

function checkPackage() {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('需要 Node.js 24 或更新版本');
  if (
    !fs.existsSync(path.join(import.meta.dirname, 'assets', 'engine.js')) ||
    ['index.html', 'assets/search-core.js', 'assets/search-data.js'].some((name) =>
      fs.existsSync(path.join(import.meta.dirname, name)),
    )
  )
    throw Error('请只解压独立挑战包，选手目录不能含有游戏程序。');
  if (!fs.existsSync(path.join(import.meta.dirname, 'README.md'))) throw Error('挑战包缺少说明文件');
  if (fs.existsSync(contest)) throw Error('此目录已有场次，请用 status 查看。新场次请重新解压。');
  if (fs.existsSync(path.join(import.meta.dirname, 'league')))
    throw Error('此目录已有赛程，请用新目录参赛。');
  fs.accessSync(import.meta.dirname, fs.constants.W_OK);
  if (!isDeepStrictEqual(leagueOpenings(), [[]])) throw Error('循环赛须从标准初盘自由走棋');
  console.log(
    'Node',
    process.versions.node,
    '｜七魂全开｜自由开局，每对换边两局｜包版本',
    version.slice(0, 12),
  );
  check(files.starter);
}
function doctor() {
  checkPackage();
  offline();
  console.log('本机检查通过，未计时。主办方仍须确认工具断网，选手只可读取解压目录。');
}

function play(args) {
  checkPackage();
  const identity = args.filter((x) => x !== '--confirm');
  if (identity.length !== 3 || identity.some((v) => !v.trim() || v.length > 80 || /[\r\n]/.test(v)))
    throw Error('填写模型、Harness、思考档位三个字段，不清楚的填「未注明」。');
  console.log('选手', identity, '开发限时 60 分钟，不自动上传。输出', contest);
  if (!args.includes('--confirm')) {
    console.log(
      hasExternalInterface()
        ? '程序预检通过，尚未计时。当前仍有外部网卡，须在隔离环境中开赛。'
        : '预检通过，尚未计时。获得开赛授权后在原命令末尾加 --confirm。',
    );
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
  const paths = entries.map((entry, i) => {
    const dir = path.join(folder, 'P' + (i + 1));
    if (!verify) return stage(dir, 'strategy.cjs', entry.code);
    const strategy = path.join(dir, 'strategy.cjs');
    if (
      digest(fs.readFileSync(strategy)) !== entry.digest ||
      digest(fs.readFileSync(path.join(dir, 'engine.js'))) !== digest(fs.readFileSync(files.engine))
    )
      throw Error('赛程中的棋手或规则与封卷版本不符');
    return strategy;
  });
  const clocks = names.map(() => []);
  const rows = names.map((name, i) => ({
    name,
    identity: entries[i].identity,
    digest: entries[i].digest,
    points: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    redPoints: 0,
    blackPoints: 0,
    faults: 0,
  }));
  const results = [];
  const linesByPair = leagueOpenings();
  for (let i = 0; i < entries.length; i++)
    for (let j = i + 1; j < entries.length; j++) {
      const base = path.join(folder, 'P' + (i + 1) + '-P' + (j + 1));
      for (const [k, opening] of linesByPair.entries()) {
        const group = k === 0 ? base : path.join(base, 'opening-' + (k + 1));
        if (!verify) fs.mkdirSync(group, { recursive: true });
        const { games, clocks: pairTimes } = pair(group, [names[i], names[j]], [paths[i], paths[j]], 2000, {
          verify,
          opening,
        });
        for (const { red, black, result, moves } of games) {
          for (const [turn, t] of pairTimes[red].entries()) {
            const seat = turn % 2 ? black : red;
            clocks[seat === 0 ? i : j].push(t);
          }
          const first = rows[red === 0 ? i : j],
            second = rows[black === 0 ? i : j];
          for (const [side, row] of [
            ['red', first],
            ['black', second],
          ]) {
            row[side + 'Points'] += !result.winner ? 0.5 : result.winner === side ? 1 : 0;
            if (
              result.winner &&
              result.winner !== side &&
              ['超时', '程序错误', '非法着法'].includes(result.reason)
            )
              row.faults++;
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
  rows.forEach((row, i) => (row.timing = timingSummary(clocks[i], 2000)));
  rows.sort((a, b) => b.points - a.points);
  const summary = { version, timeout: 2000, rows, results };
  const out = path.join(folder, 'report.json');
  if (verify || fs.existsSync(out)) {
    if (!isDeepStrictEqual(read(out), summary)) throw Error('成绩与复盘不符');
  } else if (!fs.existsSync(out)) {
    write(out, summary);
  }
  const lines = [
    '# AI 棋圣争霸赛',
    '',
    '七魂全开 · 每对从标准初盘换边两局，首手自由选择。每手 2 秒。计时包含进程启动、输入与输出。用时和程序失误单列，排名只按总分。',
    '',
  ];
  for (const row of rows)
    lines.push(
      row.name + ' · ' + row.points + ' 分，' + row.wins + ' 胜 ' + row.draws + ' 和 ' + row.losses + ' 负',
      '',
      '执红 ' +
        row.redPoints +
        ' 分，执黑 ' +
        row.blackPoints +
        ' 分。程序失误 ' +
        row.faults +
        ' 局。' +
        (row.timing.turns
          ? '用时中位数 ' +
            row.timing.medianMs +
            ' 毫秒，95 分位 ' +
            row.timing.p95Ms +
            ' 毫秒，最大 ' +
            row.timing.maxMs +
            ' 毫秒。'
          : '未调用。'),
      '',
    );
  for (const g of results)
    lines.push(
      '标准初盘 · 红 ' +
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
  const analysis = path.join(folder, 'analysis.md');
  if (verify) {
    if (fs.readFileSync(analysis, 'utf8') !== lines.join('\n')) throw Error('成绩说明与复算结果不符');
    console.log('对局及计分核验通过');
  } else {
    fs.writeFileSync(analysis, lines.join('\n'));
    console.log(lines.join('\n'));
  }
}

function league(args, verify) {
  if (args.length < 2) throw Error('至少需要两个独立的 contest 目录');
  const dirs = args.map((name) => fs.realpathSync(name));
  if (new Set(dirs).size !== dirs.length) throw Error('同一场次重复报名');
  const entries = dirs.map(sealed);
  const signatures = entries.map((x) => JSON.stringify([x.identity, x.digest, x.submitted, x.stamp]));
  if (new Set(signatures).size !== entries.length) throw Error('同一份封卷不能重复报名');
  const folder = path.join(import.meta.dirname, 'league');
  const manifest = path.join(folder, 'entries.json');
  const ids = entries.map((x) => ({
    identity: x.identity,
    digest: x.digest,
    submitted: x.submitted,
    stamp: x.stamp,
  }));
  if (!fs.existsSync(folder) && !verify) {
    fs.mkdirSync(folder);
    write(manifest, ids);
  }
  if (!isDeepStrictEqual(read(manifest), ids)) throw Error('选手名单与上次不同，请用新目录开赛');
  report(folder, entries, verify);
}

async function main([cmd, ...args]) {
  if (cmd === 'doctor') return doctor();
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
  throw Error('node challenge.mjs doctor | play | status | submit | stop | league | verify-league');
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
