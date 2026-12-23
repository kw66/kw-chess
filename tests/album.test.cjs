'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const game = require('../assets/engine.js');
const album = require('../assets/album.js');

function record(steps, mode = 'kw') {
  const rules = game('?mode=' + mode),
    history = [];
  let turn = 'red',
    board = rules.initBoard();
  for (const [from, to, kind, layers = 1] of steps) {
    const played = rules
      .genAll(board, turn)
      .find(
        (m) =>
          m.srcCol * 10 + m.srcRow === from &&
          m.col * 10 + m.row === to &&
          m.kind === kind &&
          m.layers === layers,
      );
    assert.ok(played, JSON.stringify({ from, to, kind, layers }));
    // This is what the single-tap board sends for a merge: the current top
    // group is selected, and the referee combines the whole stack.
    history.push({
      board,
      played: kind === 'merge' ? { ...played, layers: 1 } : played,
      lastRedPct: 50 + history.length,
    });
    board = rules.applyMove(board, played.srcCol, played.srcRow, played).board;
    turn = rules.enemy(turn);
  }
  const line = album.encode(history, 83);
  return { line, history, board, rules };
}

test('剧情棋谱按原规则重建叠层、合体、拆层、冲撞和自爆，未合体的上层不记成拆层', () => {
  const { line, history, board, rules } = record([
    [77, 17, 'stack'],
    [12, 72, 'stack'],
    [17, 17, 'merge', 2],
    [72, 73, 'move'],
    [17, 16, 'move'],
    [73, 74, 'move'],
    [9, 6, 'charge'],
    [80, 83, 'charge'],
    [26, 26, 'explode'],
  ]);
  const { moves, frames, highlight } = album.rebuild(rules, line, 'black', 'R');
  assert.equal(line.length, history.length * 8);
  assert.equal(highlight.ply, 8);
  assert.equal(highlight.skill.kind, 'charge');
  assert.equal(moves[1].label, '砲2平8 · 叠层');
  assert.equal(moves[2].played.layers, 2);
  assert.equal(moves[2].label, '炮八合体');
  assert.match(moves[3].label, /移上层/);
  assert.equal(moves[4].label, '炮八进一 · 拆1层');
  assert.equal(moves[6].label, '车九进二 · 冲撞');
  assert.equal(moves[8].label, '兵七自爆');
  assert.equal(frames[8].lastMove.toRow, 2);
  assert.equal(frames.at(-1).lastRedPct, 83);
  for (const [i, h] of history.entries()) {
    assert.equal(frames[i].lastRedPct, h.lastRedPct);
    assert.deepEqual(frames[i].board, h.board);
  }
  assert.deepEqual(frames.at(-1).board, board);
  assert.equal(album.encode(history, 83), line);
});

test('未启用新魂时，不把普通走法说成技能；错用模式或损坏记录不展示复盘', () => {
  const { line, rules } = record(
    [
      [6, 5, 'move'],
      [3, 4, 'move'],
    ],
    'classic',
  );
  const classic = album.rebuild(rules, line, 'red', 'H');
  assert.equal(classic.highlight.own, false);
  assert.equal(classic.highlight.skill, null);
  assert.equal(classic.moves[0].label, '兵九进一');
  const special = record([[6, 6, 'explode']]).line;
  for (const bad of [
    undefined,
    '',
    special,
    line.slice(0, -1),
    line + '?',
    line.replace('m1', 'm2'),
    line.replace('m1', 'n1'),
    line.slice(0, -2) + 'zz',
    line.slice(8),
  ]) {
    assert.equal(album.rebuild(rules, bad, 'red', 'P'), null);
  }
});

test('连跳高亮来自可走的踏点，只有真正结算的连爆才写进棋谱', () => {
  const rules = game(),
    b = rules.emptyBoard();
  const p = (type, owner = 'red') => ({ type, owner, layer: 1, groups: [1], upgraded: true });
  b[9][4] = p('K');
  b[0][4] = p('K', 'black');
  b[5][1] = p('H');
  b[5][3] = p('R');
  b[3][4] = p('B');
  const h = rules.genAll(b, 'red').find((z) => z.srcCol === 1 && z.row === 1 && z.col === 4);
  const a = rules.applyMove(b, 1, 5, h);
  const jump = album.skill(b, h, a.board);
  assert.equal(jump.kind, 'jump');
  assert.deepEqual(jump.path, [
    [1, 5],
    [3, 5],
    [4, 3],
    [4, 1],
  ]);
  b[1][4] = p('P');
  b[2][4] = p('P');
  const z = { srcCol: 4, srcRow: 1, col: 4, row: 1, kind: 'explode', layers: 1 };
  const run = () => {
    const a = rules.applyMove(b, 4, 1, z);
    return album.skill(b, z, a.board, a.explosionRound);
  };
  assert.equal(run().name, '点燃爆竹');
  b[0][4] = null;
  b[0][5] = null;
  b[0][6] = p('K', 'black');
  assert.equal(run().name, '连爆 2 轮');
});
