'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const make = require('../assets/engine.js');
const trace = require('../assets/move-trace.js');
const album = require('../assets/album.js');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const code = (name) => read('assets/' + name + '.js');
const load = (name, id) => vm.runInNewContext(code(name) + '\n' + id);
const director = load('match-cues', 'MatchCues');
const book = load('voice-book', 'VoiceBook');
const calls = load('move-reader', 'MoveReader');

test('红黑棋谱共用读音，保留双方路数和觉醒动作', () => {
  for (const [label, expected] of [
    ['马三进四', '马3 进4'],
    ['砲2平8 · 叠层', '炮2 平8 叠层'],
    ['車9退9', '车9 退9'],
    ['将5平6', '将5 平6'],
    ['相七进五', '象7 进5'],
    ['仕六退五', '士6 退5'],
    ['马三合体', '马3 合体'],
    ['卒5自爆', '卒5 自爆'],
    ['兵一平二 · 拆4层 · 叠层', '兵1 平2 拆4层 叠层'],
    ['車1进1 · 移上层 · 冲撞', '车1 进1 移上层 冲撞'],
    ['車0进3', ''],
    ['炮八平五 · 未知', ''],
  ])
    assert.equal(calls.tokens(label).join(' '), expected);
  const expected = new Set();
  const add = (key) => expected.add(path.basename(calls.file(key)));
  for (const name of '车马炮象士将帅兵卒进退平') for (let n = 1; n <= 9; n++) add(name + n);
  '自爆 合体 冲撞 叠层 移上层 拆1层 拆2层 拆3层 拆4层'.split(' ').forEach(add);
  const dir = path.join(__dirname, '../assets/audio/calls');
  assert.equal(expected.size, 117);
  assert.deepEqual(fs.readdirSync(dir).sort(), [...expected].sort());
  for (const name of expected) assert.ok(fs.statSync(path.join(dir, name)).size > 1900, name);
  for (const mode of ['classic', 'kw', 'mixed&au=rook']) {
    const e = make('?mode=' + mode),
      b = e.initBoard();
    for (const side of ['red', 'black'])
      for (const m of e.genAll(b, side)) {
        const full = album.caption(b[m.srcRow][m.srcCol], album.endpoints(m), m.kind, m.layers);
        const parts = calls.tokens(full);
        assert.ok(parts.length >= 2, full);
        for (const key of parts) assert.ok(expected.has(path.basename(calls.file(key))), key);
      }
  }
});

test('炮二平一后的我方局势直接取黑方估值，换手、悔棋和终局不混入旧局势', () => {
  const html = read('index-legacy.html');
  const source = html.slice(html.indexOf('function scoreToWR('), html.indexOf('function drawWinRateChart'));
  const e = make('?mode=mixed&au=rook&levelId=102&ai=1&aiSide=red&aiStrength=story');
  const ai = e.createAI(),
    start = e.initBoard();
  // Preserve the analysis node limit without depending on test-machine load.
  const search = ai.bestMove;
  ai.bestMove = (board, turn, ms, history, opt) => search(board, turn, 2000, history, opt);
  const ctx = vm.createContext({
    game: { board: start, turn: 'red', history: [] },
    getAI: () => ai,
    _MODE: e._MODE,
    rookEndings: null,
    PositionMeter: load('position-meter', 'PositionMeter'),
    enemy: e.enemy,
    RED: 'red',
    BLACK: 'black',
    _CLASSIC: false,
    document: { getElementById: () => null },
    drawWinRateChart() {},
    wrHistory: [],
    lastRedPct: 50,
    lastAdvantage: '',
    _LEVEL_ID: 0,
  });
  vm.runInContext(source, ctx);
  ctx.updateScoreDisplay(false);
  const startRed = ctx.lastRedPct;
  assert.ok(startRed < 45);
  const m = e
    .genAll(start, 'red')
    .find((m) => m.srcCol === 7 && m.srcRow === 7 && m.col === 8 && m.row === 7);
  ctx.game.board = e.applyMove(start, 7, 7, m).board;
  ctx.game.history.push({ board: start, turn: 'red' });
  ctx.updateScoreDisplay(true, 'black');
  const measured = ctx.PositionMeter.measure(ai, ctx.game.board, 'black', false, false, null, {
    history: ctx.game.history,
  });
  const pct = measured.redPct;
  assert.equal(ctx.lastRedPct, pct);
  const low = e.emptyBoard();
  low[0][4] = { type: 'K', layer: 5 };
  low[9][3] = { type: 'K', layer: 2 };
  const estimate = ctx.scoreToWR(1000, low);
  assert.ok(estimate < ctx.scoreToWR(1000, start));
  low[5][2] = { type: 'P', layer: 3, groups: [3] };
  assert.equal(ctx.scoreToWR(1000, low), estimate);
  ctx._CLASSIC = true;
  assert.equal(ctx.scoreToWR(1000, low), ctx.scoreToWR(1000, start));
  ctx._CLASSIC = false;
  assert.ok(100 - pct >= 60 && 100 - pct < 80);
  assert.deepEqual(ctx.wrHistory, [startRed / 100, pct / 100]);
  ctx.lastRedPct = 3;
  ctx.updateScoreDisplay(false, 'black');
  assert.equal(ctx.lastRedPct, pct);
  ctx.updateScoreDisplay(true, 'red', 'black');
  assert.equal(ctx.lastRedPct, 100);
  ctx.updateScoreDisplay(true, 'red', 'red');
  assert.equal(ctx.lastRedPct, 0);
  ctx.updateScoreDisplay(true, 'red', 'draw');
  assert.equal(ctx.lastRedPct, 50);
});

const base = { mine: true, owner: 'red', ply: 1, left: 22, awake: true, piece: 'R', taken: 0 };
function cue(fields, pct = 50, mood = 50) {
  const c = director.create();
  c.reset(mood);
  return c.next({ ...base, ...fields }, pct);
}
test('吃掉整子、只伤一层、将军、露将与最后一手的台词互斥', () => {
  assert.equal(cue({ taken: 1, victims: ['卒'] }).id, 'myTake');
  assert.equal(cue({ capture: true, lastLayer: true }).id, 'myLayer');
  assert.equal(cue({ capture: true, lastLayer: true, classic: true }), undefined);
  assert.equal(cue({ taken: 1, victims: ['馬'] }).id, 'myTakeH');
  assert.equal(cue({ taken: 1, mine: false, victims: ['炮'] }).id, 'aiTakeC');
  assert.equal(cue({ skill: 'stack', join: 'P' }).id, 'myPawns');
  assert.equal(cue({ skill: 'charge', join: 'H' }).id, 'myPile');
  assert.equal(cue({ skill: 'merge', mine: false }).id, 'aiJoined');
  const e = make('?mode=mixed&pu=rook'),
    b = e.emptyBoard();
  for (const [x, type] of [
    [0, 'R'],
    [2, 'H'],
    [4, 'H'],
  ])
    b[5][x] = { type, owner: 'red', layer: 1, groups: [1], upgraded: type === 'R' };
  const z = e.genAll(b, 'red').find((m) => m.kind === 'charge');
  const out = e.applyMove(b, 0, 5, z),
    f = trace.inspect(b, z, out);
  assert.equal(f.dormantJoin, true);
  assert.equal(e.canMergePiece(out.board[5][4]), false);
  assert.doesNotMatch(book[cue({ ...f, skill: 'charge' }).id][1], /合/);
  assert.match(f.text, /未觉醒/);
  assert.equal(cue({ skill: 'shoot', screens: 1, classic: true }), undefined);
  assert.equal(cue({ skill: 'shoot', screens: 1, awake: false }), undefined);
  assert.equal(cue({ taken: 2, check: true, skill: 'explode' }).id, 'myQuickCheck');
  assert.equal(cue({ check: true, exposed: true }).kind, 'danger');
  assert.equal(cue({ ended: true, taken: 1, check: true }), undefined);
  assert.equal(cue({ skill: 'explode', rounds: 2 }).id, 'myChain');
  assert.equal(cue({ ability: 'wave', skill: 'wave', piece: 'A', mine: false }).id, 'aiSlice');
  assert.equal(cue({ skill: 'jump', depth: 1, leg: false }), undefined);
  assert.equal(cue({ skill: 'jump', leg: true }).id, 'myLeg');
  assert.equal(cue({ skill: 'jump', depth: 2 }).id, 'myJump');
});
test('局势从玩家视角判断，反超、守优、劣势各有对应的说话人，开局不报喜', () => {
  assert.equal(cue({}, 77, 29), undefined);
  const overtake = cue({ ply: 14 }, 73, 26);
  assert.equal(overtake.kind, 'position');
  assert.equal(book[overtake.id][0], '机');
  assert.match(book[overtake.id][1], /被你反超/);
  const down = cue({ ply: 13 }, 26, 51);
  assert.equal(book[down.id][0], '心');
  assert.equal(cue({ ply: 12 }, 54, 48), undefined);
  const c = director.create();
  c.reset(71);
  c.next({ ...base, ply: 7 }, 70);
  c.next({ ...base, ply: 8 }, 70);
  const hold = c.next({ ...base, ply: 9 }, 73);
  assert.equal(hold.id, 'myHold');
  c.mark(hold);
  assert.equal(c.next({ ...base, ply: 10 }, 31), undefined);
  c.reset(30);
  assert.equal(c.next({ ...base, ply: 12 }, 52).id, 'myRecover');
});

test('合体教学按引擎走两种路线，双车要另走一手，双兵落地合体', () => {
  const steps = vm.runInNewContext(code('lessons') + '\nstackSteps', {
    createXiangqi: make,
    MoveTrace: trace,
    document: { addEventListener() {} },
  });
  const cars = steps('R'),
    pawns = steps('P');
  assert.equal(cars.length, 4);
  assert.equal(pawns.length, 3);
  assert.equal(cars[1].board[6][4].groups.join('+'), '1+1');
  assert.equal(cars[2].trace.kind, 'merge');
  for (const line of [cars, pawns]) {
    assert.equal(line.at(-2).board[6][4].groups.join('+'), '2');
    assert.equal(line.at(-1).board[6][4].layer, 1);
    assert.equal(line.at(-1).board[6][5].layer, 1);
  }
});

test('合体仕相的范围和伤害均为两层，拆一层只打一格，双兵单个爆点只伤一层', () => {
  const e = make('?mode=kw');
  const put = (b, x, y, type, n, side = 'black') =>
    (b[y][x] = { type, owner: side, layer: n, groups: [n], upgraded: true });
  for (const [type, x, y, col] of [
    ['A', 3, 5, 5],
    ['B', 2, 6, 4],
  ]) {
    const b = e.emptyBoard();
    put(b, x, y, type, 2, 'red');
    put(b, col, 3, 'C', 2);
    put(b, col * 2 - 4, 2, 'H', 2);
    for (const layers of [1, 2]) {
      const m = e.genAll(b, 'red').find((m) => m.col === 4 && m.row === 4 && m.layers === layers);
      const out = e.applyMove(b, x, y, m);
      const f = trace.inspect(b, m, out);
      assert.equal(f.range, layers);
      assert.equal(out.board[3][col]?.layer || 0, 2 - layers);
      assert.equal(out.board[2][col * 2 - 4]?.layer || 0, layers === 2 ? 0 : 2);
    }
  }
  const b = e.emptyBoard();
  put(b, 3, 4, 'P', 2, 'red');
  put(b, 5, 6, 'C', 2);
  put(b, 6, 4, 'R', 2);
  const explode = { col: 3, row: 4, kind: 'explode', layers: 2 };
  const first = e.applyMove(b, 3, 4, explode, true);
  assert.equal(first.board[6][5].layer, 1);
  assert.equal(first.board[4][6].layer, 2);
  put(b, 4, 5, 'P', 1);
  const next = e.applyMove(b, 3, 4, explode, true);
  assert.equal(next.explosionRound, 2);
  assert.equal(next.board[6][5], null);
});

test('图鉴的六种伤害预览与正式结算一致，展示实际命中数', () => {
  const run = vm.runInNewContext(code('lessons') + '\nrangeGuide', {
    createXiangqi: make,
    MoveTrace: trace,
    MatchAlbum: album,
    document: { addEventListener() {} },
  });
  for (const type of ['A', 'B', 'P'])
    for (const n of [1, 2]) {
      const html = run(type, n);
      assert.equal(html.match(/class="reached"/g).length, type === 'P' ? (n * 2 + 1) ** 2 - 1 : n * 4);
      assert.equal(html.match(/<i>−[12]<\/i>/g).length, n);
      assert.equal(html.includes('−2'), n === 2 && type !== 'P');
    }
});

test('局势文字与得分条同向，终局用实际结果', () => {
  const html = read('index-legacy.html');
  const describe = vm.runInNewContext(html.slice(html.indexOf('function advantageText('),
    html.indexOf('function updateScoreDisplay('))+'\nadvantageText');
  for (const [pct,label] of [[100,'红方胜'],[98,'红方大优'],[70,'红方优势'],[57,'红方微优'],
    [53,'均势'],[46,'均势'],[41,'黑方微优'],[31,'黑方优势'],[8,'黑方大优'],[0,'黑方胜']]) {
    assert.equal(describe(pct,{draw:0}),label);
  }
  assert.equal(describe(50,{draw:100}),'可守和');
  assert.equal(describe(50,{draw:100},true),'和棋');
});
