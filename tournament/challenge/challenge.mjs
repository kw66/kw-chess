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
  version,
  developmentMs,
  submitWindowMs,
  developmentClock,
  clockLine,
  offline,
  hasExternalInterface,
} from './match.mjs';

const file = (name) => path.join(contest, name);
const meta = file('round.json'),
  finish = file('sealed.json');
const limit = developmentMs;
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
    entry.submitted > Date.now() + 1000 ||
    typeof entry.recovered !== 'boolean' ||
    (entry.recovered && entry.submitted < round.deadline) ||
    entry.submitted < round.deadline - submitWindowMs ||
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
    console.log(round.identity, '截止', new Date(round.deadline).toISOString());
    console.log(
      left <= 0
        ? '请运行 node challenge.mjs submit 补封截止前版本'
        : snapshot(round)
          ? '已有有效草稿，尚未封卷。'
          : '当前未检测到有效新稿，请检查模板、大小、编码与语法',
    );
    console.log(clockLine(round));
  }
}

function checkPackage() {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('需要 Node.js 24 或更新版本');
  if (
    !fs.existsSync(path.join(import.meta.dirname, 'assets', 'engine.js')) ||
    ['index.html', 'assets/players', 'assets/arena.js', 'assets/campaign-pilot.js',
      'assets/search-core.js', 'assets/search-data.js'].some((name) =>
      fs.existsSync(path.join(import.meta.dirname, name)),
    )
  )
    throw Error('请只解压独立挑战包，选手目录不能含有游戏程序。');
  if (!fs.existsSync(path.join(import.meta.dirname, 'README.md'))) throw Error('挑战包缺少说明文件');
  if (fs.existsSync(contest)) throw Error('此目录已有场次，请用 status 查看。新场次请重新解压。');
  fs.accessSync(import.meta.dirname, fs.constants.W_OK);
  console.log(
    'Node',
    process.versions.node,
    '｜七魂全开｜包版本',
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

async function main([cmd, ...args]) {
  if (cmd === 'doctor') return doctor();
  if (cmd === 'play')
    return play(args.some((x) => x !== '--confirm') ? args : ['未注明', '未注明', '未注明', ...args]);
  if (cmd === 'timer') return watch();
  if (cmd === 'status') return status();
  if (cmd === 'submit' || cmd === 'stop') {
    const round = readRound();
    const remaining = round.deadline - Date.now();
    if (cmd === 'submit' && !fs.existsSync(finish) && developmentClock(round).phase === 'develop')
      throw Error('最后 5 分钟才能交卷。' + clockLine(round));
    if (cmd === 'submit' && remaining > 0) offline();
    finalize(round, cmd === 'stop' && remaining > 0);
    return status();
  }
  throw Error('node challenge.mjs doctor | play | status | submit | stop');
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
