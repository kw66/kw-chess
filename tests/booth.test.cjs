'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'),
  fs = require('node:fs');
const create = require('../assets/engine.js');
const { createMatch } = require('../assets/referee.js');
const code = (name) => fs.readFileSync(require.resolve('../assets/' + name + '.js'), 'utf8');
const {
  ArenaDesk: desk,
  PositionMeter: meter,
  VoiceBook,
} = vm.runInNewContext(
  ['voice-book', 'board-assist', 'position-meter', 'booth'].map(code).join('\n') +
    '\n;({ArenaDesk,PositionMeter,VoiceBook})',
  { MatchAlbum: require('../assets/album.js'), MoveTrace: require('../assets/move-trace.js') },
);
const e = create('?mode=kw');
// Recorded exhibition. The defence runs out of time to use its material lead.
const moves = [
  52, 16, 54, 5, 67, 14, 44, 70, 55, 79, 27, 72, 19, 68, 67, 45, 42, 56, 81, 48, 80, 48, 47, 45, 11, 17, 39,
  0, 52,
];
function recorded() {
  const m = createMatch(e);
  for (const i of moves) m.play(i);
  assert.equal(m.result.winner, 'red');
  return m;
}
test('豆包按棋谱还原马连跳、叠层和合体，取胜与终局分开播报', () => {
  const m = recorded(),
    say = (i) => desk.inspect(e, m, i, [], 0);
  assert.equal(say(0).line, 'liveStart');
  assert.equal(desk.inspect(e, m, 0, [], 1).line, 'liveSwap');
  assert.equal(say(2).label, '馬2平8');
  assert.equal(say(2).line, 'liveJumpTake');
  assert.match(say(2).detail, /2 枚友子连跳 3 次，拿下炮/);
  assert.equal(say(3).line, 'liveStack');
  assert.equal(say(5).line, 'liveMerge');
  assert.match(say(28).detail, /炮五进七.*直接取胜/);
  assert.equal(say(29).line, 'judgeRed');
  for (let i = 0; i <= 29; i++) {
    const entry = say(i);
    if (entry.line) assert.equal(VoiceBook[entry.line][1], entry.quote);
    else assert.ok(entry.quote.includes(entry.label));
  }
});
test('复盘先估当前手，补齐曲线后仍用红方视角，能识别弃子后的连杀', () => {
  const m = recorded(),
    ai = e.createAI();
  const score = desk.scores(e, {
    ...ai,
    bestMove: (b, t, time, h, opt) => {
      assert.equal(opt.analyze, true);
      assert.equal(opt.nodes, 8192);
      assert.equal(opt.matchLimit, 200);
      assert.equal(time, 60);
      assert.equal(t, h.length % 2 ? 'black' : 'red');
      // Keep the node budget while insulating the test from parallel suite timing.
      return ai.bestMove(b, t, 2000, h, opt);
    },
  });
  const row = score(m, 27);
  assert.equal(row.complete, false);
  assert.equal(row.next, 0);
  assert.equal(row.values[0], undefined);
  assert.ok(row.reports[27].score > 29000);
  while (!row.complete) score(m, row.next);
  assert.ok(row.reports[0].depth >= 2);
  const initial = meter.predict(m.history[0].board, 'red', false, row.reports[0].score, row.reports[0].best);
  assert.equal(row.values[0], Math.round(100 * (initial.red + initial.draw / 2)));
  assert.ok(initial.draw > 0 && initial.red * 100 < row.values[0]);
  assert.ok(row.values[0] > 50);
  assert.equal(row.values.length, 30);
  assert.ok(row.values.slice(23, 29).every((p) => p === 99));
  assert.equal(row.values[29], 100);
  assert.equal(desk.swing(row.values, m.result, row.reports), 23);
  assert.equal(desk.swing([50, 54, 41, 100], true), 2);
  const other = createMatch(e);
  assert.notEqual(score(other, 0), row);
  assert.equal(score(other, 0).complete, true);
  other.play(moves[0]);
  assert.equal(score(other, 1).values[1], row.values[1]);
  assert.equal(desk.inspect(e, m, 2, row.values, 1).delta, row.values[2] - row.values[1]);
});
test('初盘和第一手使用相同的搜索预算，吃马后不会凭空跳高三十点', () => {
  const m = createMatch(e),
    ai = e.createAI();
  const read = desk.scores(e, {
    ...ai,
    bestMove: (board, turn, ms, history, options) => ai.bestMove(board, turn, 2000, history, options),
  });
  const first = read(m, 0).reports[0];
  m.play(m.choices().findIndex((z) => z.srcCol === 1 && z.srcRow === 7 && z.col === 1 && z.row === 0));
  const reply = read(m, 1).reports[1];
  assert.ok(first.best && reply.best && first.depth >= 2 && reply.depth >= 2);
  assert.ok(Math.abs(first.redPct - reply.redPct) < 10);
  const start = e.initBoard();
  assert.equal(meter.fraction(900, start, false), 1 / (1 + Math.exp(-1)));
  assert.equal(meter.fraction(600, start, true), 1 / (1 + Math.exp(-1)));
  start[0][0].upgraded = false;
  assert.equal(meter.fraction(750, start, false), 1 / (1 + Math.exp(-1)));
  const forced = meter.fromSearch(e.initBoard(), 'black', false, reply.best, { score: 29995, depth: 0 });
  assert.equal(forced.redPct, 1);
});
test('深算统一红黑视角，精确判和不被静态子力覆盖', () => {
  const m = recorded(),
    b = m.board;
  assert.equal(
    meter.fromSearch(b, 'black', false, moves[1], { score: 0, depth: 0, reason: 'limit' }).redPct,
    50,
  );
  assert.equal(
    meter.fromSearch(b, 'black', false, moves[1], { score: 2040, depth: 1, reason: 'search' }),
    undefined,
  );
  assert.equal(meter.fromSearch(b, 'black', false, moves[1], { score: -29996, depth: 0 }).redPct, 99);
  const reports = [];
  reports[21] = { best: m.moves[21], redPct: 63 };
  reports[22] = { best: m.moves[22], score: 29995, redPct: 99 };
  const text = desk.studyText(m, 22, { reports });
  assert.match(text, /黑方得分率 37% → 1%/);
  assert.match(text, /首选一致/);
  assert.match(text, /相七进五.*连续杀棋/);
  reports[22].distance = 5;
  assert.match(desk.studyText(m, 22, { reports }), /红方最快可在 5 手内取胜/);
  reports[22] = meter.fromSearch(b, 'red', true, m.moves[22], { depth: 0, score: 0, reason: 'hold' });
  assert.equal(reports[22].redPct, 50);
  assert.match(desk.studyText(m, 22, { reports }), /双方均可守和/);
  assert.equal(desk.outlook(35, 68), 'liveRedPass');
  assert.equal(desk.outlook(80, 34), 'liveBlackPass');
  assert.equal(desk.outlook(76, 50), 'liveEven');
});
test('大层将帅存活和同轮双王阵亡都不能报成一步取胜', () => {
  const b = e.emptyBoard();
  const put = (x, y, owner, type, layer = 1) =>
    (b[y][x] = { type, owner, layer, groups: [layer], upgraded: true });
  const start = () => createMatch({ ...e, initBoard: () => b });
  put(3, 2, 'red', 'K');
  put(5, 2, 'black', 'K');
  put(4, 3, 'red', 'P');
  const m = start(),
    boom = m.choices().findIndex((z) => z.kind === 'explode');
  assert.ok(boom >= 0);
  m.play(boom);
  assert.equal(m.result.reason, '双王同归');
  assert.equal(desk.inspect(e, m, 1, [50, 50], 0).line, 'liveBoth');
  assert.equal(desk.scores(e, e.createAI())(m, 1).values[1], 50);
  b[2][3] = null;
  put(3, 9, 'red', 'K');
  put(5, 2, 'black', 'K', 3);
  const t = start();
  t.play(t.choices().findIndex((z) => z.kind === 'explode'));
  assert.equal(t.result, null);
  assert.equal(t.board[2][5].layer, 2);
  assert.equal(desk.inspect(e, t, 1, [50, 50], 0).line, 'liveChip');
});

test('首手偏离开局首选时，保留局势变化，但不播报尚未出手的黑方反超', () => {
  const m = createMatch(e);
  m.play(m.choices().findIndex((z) => z.kind === 'charge' && z.srcCol === 0));
  const entry = desk.inspect(e, m, 1, [72, 40], 0);
  assert.equal(entry.delta, -32);
  assert.equal(entry.line, null);
  assert.match(entry.quote, /车九进二/);
});

test('车推兵后的反击示例会复核打马、将军和借马吃回，不改动现场棋局', () => {
  const m = createMatch(e);
  const ix = m.choices().findIndex((z) => z.kind === 'charge' && z.srcCol === 0);
  m.play(ix);
  const before = JSON.stringify(m.record(0, 1)),
    board = JSON.stringify(m.board);
  const take = m.choices().find((z) => z.srcCol === 1 && z.srcRow === 2 && z.row === 9);
  const report = { best: take, score: -920 };
  const row = {
    reports: [
      { best: m.moves[0], redPct: 70 },
      { ...report, redPct: 25 },
    ],
  };
  assert.match(desk.studyText(m, 1, row), /砲2进7/);
  assert.equal(desk.studyText(m, 1, row, true), '深算 · 红方得分率 70% → 25%　实战与首选一致。');
  assert.equal(desk.counterplay(e, m, 1, report), '黑可「砲2进7」吃马将军，红可「马二平八」吃回');
  assert.equal(desk.counterplay(e, m, 1, { ...report, score: -29999 }), '');
  assert.equal(desk.counterplay({ ...e, matchLimit: 2 }, m, 1, report), '');
  assert.equal(JSON.stringify(m.board), board);
  assert.equal(JSON.stringify(m.record(0, 1)), before);
  const blocked = createMatch(e);
  blocked.play(ix);
  blocked.board[9][7] = null;
  assert.equal(desk.counterplay(e, blocked, 1, report), '黑可「砲2进7」吃马将军');
  blocked.board[9][1].layer = 2;
  blocked.board[9][1].groups = [2];
  assert.equal(desk.counterplay(e, blocked, 1, report), '');
});
