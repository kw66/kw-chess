'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const engine = require('../assets/engine.js')('?mode=kw');
const { createMatch } = require('../assets/referee.js');

function load() {
  const memory = new Map();
  const context = vm.createContext({
    app: { querySelector: () => null },
    document: { addEventListener() {} },
    localStorage: { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) },
  });
  for (const file of ['convoy', 'trials', 'honors', 'match-cues', 'chronicle', 'album']) {
    vm.runInContext(fs.readFileSync(require.resolve('../assets/' + file + '.js'), 'utf8'), context);
  }
  return vm.runInContext('({Trials,Honors,Chronicle,MatchCues,MatchAlbum})', context);
}

test('十二关均可逐手通过正式裁判，最后一手才失将', () => {
  const { Trials } = load();
  assert.equal(new Set(Trials.list).size, 12);
  let length = 0;
  for (const key of Trials.list) {
    const { example, men, black = [4, 0] } = Trials.problem(key);
    assert(example.length >= length);
    length = example.length;
    const b = engine.emptyBoard();
    for (const [x, y, type, layer = 1, owner = 'red'] of men.concat([[...black, 'K', 1, 'black']])) {
      assert(!b[y][x]);
      b[y][x] = { type, layer, groups: [layer], owner, upgraded: true };
    }
    const match = createMatch({ ...engine, initBoard: () => b }, length);
    for (const k of example) {
      assert(!match.result, key);
      match.play(k);
    }
    assert.equal(match.result.winner, 'red', key);
    assert(!engine.findKing(match.board, 'black'));
  }
});

test('演示不加星，提示、加时和独立挑战分档，只留最高星级', () => {
  const { Trials: t, Honors: h } = load();
  const id = t.list[0];
  for (const [n, help, watched, stars] of [
    [3, false, true, 0],
    [9, false, false, 0],
    [7, false, false, 1],
    [3, true, false, 2],
    [3, false, false, 3],
    [3, true, false, 3],
  ]) {
    t.earned(id, t.score(n, 3, help, watched));
    assert.equal(t.count(), stars);
    assert.equal(!!h.saved().first, stars > 0);
  }
  for (const k of t.list) t.earned(k, 3);
  assert.equal(t.count(), 36);
  assert(h.saved().perfect);
});

test('昨日连跳被记住，普通跳马、对手走法和将军不会冒领回忆', () => {
  const { Chronicle, MatchCues } = load();
  const skill = {
    kind: 'jump',
    path: [
      [1, 5],
      [3, 5],
      [4, 3],
    ],
    name: '借子连跳 2 次',
  };
  const move = { piece: 'H', side: 'black', skill, label: '馬2进5' };
  const { notes } = Chronicle.collect([{ ...move, side: 'red' }, move], 'black');
  assert.equal(notes['H:relay'].ply, 2);
  assert.equal(notes['H:relay'].count, 1);
  const director = MatchCues.create(new Map([['H:relay', { ...notes['H:relay'], day: 2 }]]));
  const d = { mine: false, awake: true, piece: 'H', ability: 'jump', skill: 'jump', depth: 2, ply: 9 };
  assert.notEqual(director.next({ ...d, depth: 1 }, 50)?.kind, 'memory');
  assert.equal(director.next({ ...d, check: true }, 50).kind, 'check');
  const cue = director.next(d, 50);
  assert.equal(cue.id, 'myBorrow');
  assert.equal(cue.memory.day, 2);
  director.mark(cue);
  assert.notEqual(director.next({ ...d, ply: 13 }, 50)?.kind, 'memory');
});

test('成就按执棋方和实际存活的将帅结算，低估值、认输和同归不能触发逆转', () => {
  const { Honors } = load();
  const b = engine.initBoard(),
    moves = [{ side: 'red' }, { side: 'black' }];
  const replay = {
    side: 'black',
    classic: true,
    moves,
    frames: [{ board: b }, { board: b, lastRedPct: 82 }, { board: b, lastRedPct: 0 }],
  };
  assert.equal(Object.keys(Honors.detect(replay, 1)).length, 0);
  b[9][4] = null;
  const result = Honors.detect(replay, 1);
  assert.equal(result.rally, 1);
  assert.equal(result.classic, 2);
  b[0][4] = null;
  assert.equal(Object.keys(Honors.detect(replay, 1)).length, 0);
});

test('兵卒连爆成就只记主动引爆的玩家，单轮不记', () => {
  const { Honors, MatchAlbum } = load();
  const b = engine.emptyBoard();
  for (const [x, y, type, owner = 'red'] of [
    [4, 9, 'K'],
    [5, 0, 'K', 'black'],
    [7, 1, 'P'],
    [6, 1, 'P', 'black'],
  ])
    b[y][x] = { owner, type, layer: 1, groups: [1], upgraded: true };
  const z = engine.genAll(b, 'red').find((z) => z.kind === 'explode');
  const play = () => {
    const after = engine.applyMove(b, z.srcCol, z.srcRow, z, true);
    const skill = MatchAlbum.skill(b, z, after.board, after.explosionRound);
    const moves = [{ piece: 'P', side: 'red', played: z, skill }];
    return { side: 'red', classic: false, moves, frames: [{ board: b }, { board: after.board }] };
  };
  const reel = play();
  assert.equal(Honors.detect(reel, 2).chain, 1);
  assert(!Honors.detect({ ...reel, side: 'black' }, 2).chain);
  b[1][6] = null;
  assert(!Honors.detect(play(), 2).chain);
});
