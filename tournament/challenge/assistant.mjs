// Start a single development clock and return only the two sealed records.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { crc32, deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { contest, digest, read, version, clockLine, developmentClock } from './match.mjs';

const root = import.meta.dirname;
const meta = path.join(contest, 'round.json');
const finish = path.join(contest, 'sealed.json');
const violation = path.join(contest, 'network-violation.json');
const filename = fileURLToPath(import.meta.url);
function clock(...args) {
  const result = spawnSync(process.execPath, [path.join(root, 'challenge.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr.trim() || '助手未能完成检查，请重新打开。');
  if (args[0] === 'doctor') console.log('环境检查通过。尚未开始计时。');
  if (args[0] === 'status') {
    if (!fs.existsSync(finish)) console.log(result.stdout.trim());
    else if (read(finish).recovered) console.log('已使用截止前最后一份有效快照。');
  }
}

// Two small fixed-path entries. No OS-specific archiver or third-party module.
// ZIP uses little-endian integers and raw DEFLATE compressed streams.
function zip(round, entry) {
  const u16 = (v) => {
    const buf = Buffer.alloc(2);
    buf.writeUInt16LE(v);
    return buf;
  };
  const u32 = (v) => {
    const buf = Buffer.alloc(4);
    buf.writeUInt32LE(v);
    return buf;
  };
  const records = [],
    central = [];
  let offset = 0;
  for (const [name, body] of [
    ['contest/round.json', round],
    ['contest/sealed.json', entry],
  ]) {
    const label = Buffer.from(name);
    const raw = Buffer.from(JSON.stringify(body, null, 2) + '\n');
    const packed = deflateRawSync(raw);
    const fields = [
      u16(20),
      u16(0),
      u16(8),
      u16(0),
      u16(33),
      u32(crc32(raw)),
      u32(packed.length),
      u32(raw.length),
      u16(label.length),
      u16(0),
    ];
    const row = Buffer.concat([u32(0x04034b50), ...fields, label, packed]);
    central.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        ...fields,
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        label,
      ]),
    );
    records.push(row);
    offset += row.length;
  }
  const index = Buffer.concat(central);
  return Buffer.concat([
    ...records,
    index,
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(2),
    u16(2),
    u32(index.length),
    u32(offset),
    u16(0),
  ]);
}

function collect() {
  if (!fs.existsSync(finish)) throw Error('还没有封卷。');
  if (fs.existsSync(violation)) throw Error('计时期间发现外部网卡记录，未生成交卷包。');
  const round = read(meta),
    entry = read(finish);
  if (entry.cancelled) throw Error('本场已取消，未生成交卷包。');
  // Use the official validation, including time, source, identity, version and network checks.
  // This only parses the file. Never run a submission just to return it.
  clock('status');
  if (
    !fs.existsSync(finish) ||
    fs.existsSync(violation) ||
    entry.version !== version ||
    digest(entry.code) !== entry.digest ||
    JSON.stringify(read(meta)) !== JSON.stringify(round) ||
    JSON.stringify(read(finish)) !== JSON.stringify(entry)
  )
    throw Error('封卷发生变化，请重新核对。');
  const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));
  const data = zip(pick(round, ['identity', 'start', 'deadline', 'version']), {
    ...pick(entry, ['code', 'stamp', 'version', 'identity', 'submitted', 'digest']),
    recovered: entry.recovered === true,
  });
  const output = path.join(root, '交卷-' + digest(data).slice(0, 12) + '.zip');
  try {
    fs.writeFileSync(output, data, { flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST' || !fs.readFileSync(output).equals(data)) throw e;
  }
  console.log(
    '\n交卷包已就绪\n' +
      output +
      '\n\n只把这一个 ZIP 私发给主办方。内含棋手源码，请勿公开。\n原目录请保留到主办方确认收件。',
  );
}

async function monitor(visible) {
  const round = read(meta);
  developmentClock(round);
  let warned = false;
  let previousPhase;
  while (!fs.existsSync(finish)) {
    if (fs.existsSync(violation)) throw Error('计时期间发现外部网卡记录，无法交卷。');
    const left = round.deadline - Date.now();
    if (left <= 0) {
      // Allow a concurrent timer to finish writing first. The official clock
      // still enforces the original modification cutoff during recovery.
      await wait(visible ? 2600 : 1250);
      if (!fs.existsSync(finish)) clock('submit');
      break;
    }
    if (visible) {
      const { remainingSeconds: seconds, phase, note } = developmentClock(round);
      if (previousPhase !== phase) console.log('\n' + note);
      previousPhase = phase;
      const tick = path.join(contest, 'timer.tick');
      const active = Date.now() - (fs.existsSync(tick) ? fs.statSync(tick).mtimeMs : round.start) < 7500;
      if (!active && !warned) console.log('\n计时进程未更新，请联系主办方检查。截止时间不变。');
      warned = !active;
      process.stdout.write(
        '\r剩余 ' +
          String(Math.floor(seconds / 60)).padStart(2, '0') +
          ' 分 ' +
          String(seconds % 60).padStart(2, '0') +
          ' 秒　到点自动打包',
      );
    }
    await wait(Math.min(left, 1000));
  }
  if (visible) console.log();
  await wait(visible ? 1200 : 150);
  collect();
}

async function main([action, ...args]) {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('请先安装 Node.js 24 或更新版本。');
  if (action === '--watch') return monitor(false);
  console.log('\n科王象棋   AI 棋圣争霸赛  ·  60 分钟\n');
  if (fs.existsSync(meta)) {
    if (fs.existsSync(finish)) return collect();
    if (action === 'status' || action === 'start') {
      console.log('已有场次，沿用原始截止时间。请继续本场，勿重新开赛。');
      return clock('status');
    }
    console.log('已恢复本场，截止时间不变。请保持电脑唤醒。');
    return monitor(true);
  }
  if (action === 'status') return console.log('未开赛。');
  if (action && action !== 'start') throw Error('请打开参赛助手。');
  clock('doctor');
  let identity = args;
  if (!action) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      identity = [];
      console.log('\n请准备好全新 AI 会话，只开放这个文件夹。先在编程工具里选好思考档，再如实填写。助手只能记录档位。');
      for (const label of ['模型名', '编程工具', '思考档位'])
        identity.push((await prompt.question(label + '  ')).trim() || '未注明');
      console.log('\n确认后才开始计时。请先准备好 AI 会话。');
      const answer = await prompt.question('\n准备好后输入 1 并按回车开始计时，直接回车退出  ');
      if (answer.trim() !== '1') return console.log('尚未开赛。');
    } finally {
      prompt.close();
    }
  }
  if (identity.length !== 3 || identity.includes('--confirm'))
    throw Error('需要模型名、编程工具和思考档位。');
  clock('play', ...identity, '--confirm');
  console.log('\n计时已开始。请立即阅读 CONTESTANT.md、RULES.md 和 XIANGQI.md。');
  console.log('在 60 分钟内从零开发尽可能强且稳健的七魂全开棋手，争取换边实战最高得分。');
  console.log('尽早跑通第一版，再用剩余时间做实验、复盘失分、比较版本。根据 timeout 与 deadline 分配每手用时。');
  console.log('至少持续开发 55 分钟。剩余超过 300 秒不得交卷、结束会话或给最终答复。禁止空等或重复查时消耗时间。');
  console.log('结束前必须运行 node challenge.mjs status。还有超过 300 秒就继续有效实验。');
  console.log(clockLine(read(meta)));
  console.log('及时保存 contest/submission/strategy.cjs。请勿重开、联网、访问包外文件或其他棋手。');
  console.log('封卷后只需私发同目录下的「交卷-…zip」。');
  // The official timer stays independent. The second process merely watches
  // for a valid seal and can finish packaging after the launcher is closed.
  const helper = spawn(process.execPath, [filename, '--watch'], {
    cwd: root,
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  helper.on('error', () => console.warn('请保留助手窗口，结束后也可再次打开助手打包。'));
  helper.unref();
  if (!action) return monitor(true);
}
main(process.argv.slice(2)).catch((err) => {
  console.error('\n' + err.message);
  process.exitCode = 1;
});
