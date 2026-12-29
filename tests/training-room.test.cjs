'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const createXiangqi = require('../assets/engine.js');
const { createMatch, findMoveIndex, matchScores } = require('../assets/referee.js');
const scope = vm.createContext({ createXiangqi, createMatch, findMoveIndex, matchScores });
for (const name of ['players/roster', 'arena', 'training']) {
  const file = require.resolve('../assets/' + name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), scope, { filename: file });
}
const {
  TrainingRoom: room,
  trainingDraw,
  readDuelRecord,
} = vm.runInContext('({TrainingRoom,trainingDraw,readDuelRecord})', scope);
const json = (object) => JSON.parse(JSON.stringify(object));
const choose = ({ line, engine }, route, kind = 'move', layers = 1) => {
  const z = engine
    .genAll(line.board, line.turn)
    .find(
      (z) => z.kind === kind && z.layers === layers && [z.srcCol, z.srcRow, z.col, z.row].join('') === route,
    );
  assert.ok(z, route + ' ' + kind);
  return z;
};
function play(s, path, kind, layers) {
  const z = choose(s, path, kind, layers);
  assert.equal(s.line.play(z, s.controllers[s.line.turn]), true);
  return z;
}

test('练习场双方都能由玩家控制、使用同一棋手或轮流接管，不改当前行棋方', () => {
  const s = room.create(),
    { line, controllers } = s;
  assert.deepEqual(json(controllers), { red: 'human', black: 'human' });
  assert.deepEqual(json(s.list.map((p) => p.id)), [
    'human',
    'story',
    'astra',
    'deepseek',
    'doubao',
    'opus',
  ]);
  play(s, '0605');
  const before = json(line.board);
  controllers.red = controllers.black = 'opus';
  assert.equal(line.turn, 'black');
  assert.deepEqual(line.board, before);
  play(s, '0304');
  controllers.red = 'human';
  assert.equal(line.play(line.moves[1], 'opus'), false);
  assert.equal(line.cursor, 2);
  play(s, '0504', 'eat');
  assert.deepEqual(json(line.playedBy), ['human', 'opus', 'human']);
  assert.equal(line.board[4][0].owner, 'red');
  assert.equal(line.history.length, 3);
  const classic = room.create({ mode: 'classic', controllers: { red: 'opus', black: 'story' } });
  assert.deepEqual(json(classic.controllers), { red: 'human', black: 'story' });
  assert.equal(
    classic.list.some((p) => p.id === 'deepseek'),
    false,
  );
  assert.throws(() => room.create({ mode: 'mixed' }));
});

test('弈衡的旧练习席位、分支原谱和导出记录均由大肥鱼接续', () => {
  for (const mode of ['kw', 'classic']) {
    const s = room.create({ mode });
    play(s, '0605');
    const old = { ...json(s.line.save()), playedBy: ['house'] };
    const controllers = { red: 'house', black: 'human' };
    const resumed = room.create({ mode, ...old, controllers, source: old });
    assert.equal(resumed.controllers.red, 'story');
    assert.equal(resumed.player('story').name, '大肥鱼');
    assert.equal(resumed.line.playedBy[0], 'story');
    resumed.line.restore();
    assert.equal(resumed.line.playedBy[0], 'story');
    assert.deepEqual(resumed.line.board, s.line.board);
    assert.equal(resumed.line.turn, 'black');
    const record = json(s.line.export(['弈衡', '玩家'], controllers));
    record.practice.playedBy = ['house'];
    const parsed = readDuelRecord(record);
    assert.deepEqual(parsed.players, ['大肥鱼', '玩家']);
    assert.equal(parsed.extra.practice.controllers.red, 'story');
    assert.equal(parsed.extra.practice.playedBy[0], 'story');
    assert.equal(record.players[0], '弈衡');
    delete record.training;
    assert.equal(readDuelRecord(record).players[0], '弈衡');
  }
});

test('换人和断点续练保留叠子、合体、拆层与自爆，非法走法不截断原谱', () => {
  const s = room.create();
  play(s, '3948');
  play(s, '3021');
  play(s, '5948', 'stack');
  play(s, '0304');
  assert.deepEqual(s.line.board[8][4].groups, [1, 1]);
  s.controllers.red = 'deepseek';
  play(s, '4848', 'merge', 2);
  assert.deepEqual(s.line.board[8][4].groups, [2]);
  const next = room.create({ ...json(s.line.save()), controllers: { red: 'human', black: 'human' } });
  assert.deepEqual(next.line.board, s.line.board);
  play(next, '0404', 'explode');
  play(next, '4837', 'move', 1);
  assert.deepEqual(next.line.board[8][4].groups, [1]);
  assert.deepEqual(next.line.board[7][3].groups, [1]);
  const original = json(next.line.save());
  next.line.seek(4);
  assert.equal(next.line.play({ ...next.line.moves[4], layers: 9 }, 'human'), false);
  assert.deepEqual(json(next.line.moves), original.moves);
  assert.equal(next.line.hasSource, false);
  play(next, '0605');
  assert.equal(next.line.hasSource, true);
  const back = room.create(json(next.line.save())).line;
  back.restore();
  assert.equal(back.cursor, 4);
  assert.deepEqual(json(back.moves), original.moves);
  assert.deepEqual(json(back.playedBy), original.playedBy);
  assert.deepEqual(back.board[8][4].groups, [1, 1]);
});

test('移动游标、换棋手及分支后，判和仍只计当前变化中已经出现的局面', () => {
  for (const mode of ['kw', 'classic']) {
    const s = room.create({ mode });
    for (const route of ['0908', '0001', '0809', '0100', '0908', '0001', '0809']) play(s, route);
    const expected = choose(s, '0100');
    s.controllers.black = 'story';
    assert.deepEqual(trainingDraw(s.engine, s.line), expected);
    play(s, '0100');
    assert.equal(s.line.result.reason, '三次重复');
    assert.equal(s.line.play(expected, 'human'), false);
    s.line.seek(3);
    assert.equal(s.line.result, null);
    assert.equal(s.line.history.length, 3);
    assert.equal(trainingDraw(s.engine, s.line), undefined);
    s.line.seek(7);
    assert.deepEqual(trainingDraw(s.engine, s.line), expected);
    play(s, '8384');
    assert.equal(s.line.result, null);
    s.line.restore();
    assert.equal(s.line.cursor, 7);
    s.line.seek(8);
    assert.equal(s.line.result.reason, '三次重复');
  }
});

test('原谱和试走只在首次分叉的那一步对照，读档和更早改走仍能追到原手', () => {
  const s = room.create();
  play(s, '4645');
  const reply = play(s, '4344');
  s.line.seek(1);
  play(s, '1022');
  assert.deepEqual(s.line.originalAtFork, reply);
  const copy = room.create(json(s.line.save()));
  assert.deepEqual(copy.line.originalAtFork, reply);
  play(copy, '0605');
  assert.equal(copy.line.originalAtFork, null);
  copy.line.seek(2);
  assert.deepEqual(copy.line.originalAtFork, reply);
  const first = copy.line.moves[0];
  copy.line.seek(0);
  play(copy, '0605');
  assert.deepEqual(copy.line.originalAtFork, first);
  copy.line.restore();
  assert.equal(copy.line.originalAtFork, null);
  assert.equal(copy.line.cursor, 1);
});

test('撤回还原找回试走、棋手与进度，只保存原谱，离开或落子后失效', () => {
  const s = room.create(), { line } = s;
  play(s, '4645');
  play(s, '4344');
  line.seek(1);
  s.controllers.black = 'story';
  play(s, '1022');
  const fork = json(line.save()), board = json(line.board);
  line.restore();
  assert.equal(line.canUndoRestore, true);
  assert.equal(line.hasSource, false);
  assert.deepEqual(Object.keys(line.save()).sort(), ['cursor', 'moves', 'playedBy', 'source']);
  assert.equal(line.save().source, null);
  assert.equal(line.export(['甲', '乙'], s.controllers).games.length, 1);
  assert.equal(room.create(json(line.save())).line.canUndoRestore, false);
  line.seek(0);
  line.undoRestore();
  assert.equal(line.canUndoRestore, false);
  assert.deepEqual(json(line.save()), fork);
  assert.deepEqual(json(line.board), board);
  line.undoRestore();
  assert.deepEqual(json(line.save()), fork);
  line.restore();
  assert.equal(line.play({ ...line.moves[1], layers: 42 }, 'human'), false);
  assert.equal(line.canUndoRestore, true);
  play(s, '4344');
  assert.equal(line.canUndoRestore, false);
  line.undoRestore();
  assert.equal(line.hasSource, false);
});

test('从观战带入独立副本，不向原对局写入落子或未来棋谱', () => {
  const s = room.create();
  for (const route of ['0908', '0001', '0809', '0100']) play(s, route);
  const original = json(s.line.save());
  const imported = room.create(room.fromGame('kw', s.line.moves, ['GPT', 'Claude'], 1));
  assert.deepEqual(json(imported.controllers), { red: 'astra', black: 'human' });
  assert.equal(imported.line.turn, 'black');
  assert.equal(imported.line.history.length, 1);
  assert.deepEqual(json(imported.line.playedBy), ['astra', 'opus', 'astra', 'opus']);
  play(imported, '8384');
  assert.equal(imported.line.moves.length, 2);
  assert.deepEqual(json(s.line.save()), original);
  assert.deepEqual(json(room.fromGame('kw', s.line.moves, ['GPT', 'Claude']).controllers), {
    red: 'human',
    black: 'human',
  });
});

test('练习棋谱可双向导入，坐标、判决和比分都由共用裁判重算', () => {
  const s = room.create({ controllers: { red: 'doubao', black: 'human' } });
  play(s, '7770', 'eat');
  s.controllers.black = 'astra';
  play(s, '1070', 'eat');
  s.line.seek(1);
  const exported = json(s.line.export(['豆包', 'GPT'], s.controllers, 'black'));
  assert.equal(exported.training, true);
  const parsed = readDuelRecord(exported);
  const item = parsed.extra.practice;
  assert.deepEqual(json(item), exported.practice);
  const t = room.create(
    room.fromGame(exported.mode, parsed.loaded[0].moves, exported.players, item.cursor, item),
  );
  assert.deepEqual(t.line.board, s.line.board);
  assert.equal(t.view, 'black');
  assert.deepEqual(t.controllers, s.controllers);
  assert.deepEqual(t.line.playedBy, s.line.playedBy);
  for (const modify of [
    (d) => (d.games[0].moves[1].layers = 99),
    (d) => (d.games[0].moves[0].col = -1),
    (d) => (d.games[0].result = { winner: 'black', reason: '吃将' }),
    (d) => (d.scores = [1, 1]),
    (d) => (d.practice.cursor = 99),
    (d) => d.practice.playedBy.pop(),
    (d) => (d.rules = 'future'),
    (d) => (d.mode = 'mixed'),
    (d) => (d.clocks = [[-3, 15]]),
  ]) {
    const raw = json(exported);
    modify(raw);
    assert.throws(() => readDuelRecord(raw));
  }
  const annotated = json(exported);
  annotated.practice.playedBy[0] = '<b>陌生棋手</b>';
  annotated.practice.controllers.black = 'never-load';
  annotated.practice.extra = 'ignored';
  const safe = readDuelRecord(annotated).extra.practice;
  assert.equal(safe.playedBy[0], '');
  assert.equal(safe.controllers.black, 'human');
  assert.equal(safe.extra, undefined);
  const corrupt = { controllers: { red: 'constructor', black: 'file:///secret' }, cursor: 9, board: [[]] };
  assert.deepEqual(json(room.create(corrupt).controllers), { red: 'human', black: 'human' });
  assert.deepEqual(room.create(corrupt).line.board, s.engine.initBoard());
  assert.throws(() => room.create({ moves: [{ kind: 'pass' }] }));
  assert.throws(() => room.create({ moves: Array(201) }));
});
