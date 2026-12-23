'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../assets/engine.js')('?mode=kw');
const trace = require('../assets/move-trace.js');
const album = require('../assets/album.js');

function setup(input) {
  const b = rules.emptyBoard();
  for (const [x, y, p, n] of input.split(' ')) {
    const type = p.toUpperCase(),
      layer = Number(n) || 1;
    assert.equal(b[y][x], null);
    b[y][x] = { type, layer, owner: p === type ? 'red' : 'black', groups: [layer], upgraded: true };
  }
  return b;
}
const cells = (list) => list.map((p) => p.col + '' + p.row);
function inspect(b, src, kind, dst = src, layers) {
  const [x, y] = [...src].map(Number);
  const z = rules
    .genAll(b, b[y][x].owner)
    .find(
      (m) =>
        m.srcCol === x &&
        m.srcRow === y &&
        m.kind === kind &&
        m.col + '' + m.row === dst &&
        (layers == null || layers === m.layers),
    );
  assert.ok(z, src + ' ' + kind + ' ' + dst + ' ' + layers);
  const out = rules.applyMove(b, x, y, z, true);
  const inputs = structuredClone({ b, z, out });
  const f = trace.inspect(b, z, out);
  assert.deepEqual({ b, z, out }, inputs);
  assert.deepEqual(
    f.changes.slice().sort(),
    album.lostLayers(b, out.board).split('　').filter(Boolean).sort(),
  );
  return [f, out.board];
}

test('冲撞的落点区分车和乘客，兵合体，其他同类只叠层', () => {
  for (const type of ['P', 'H', 'A', 'B', 'C']) {
    const [f, next] = inspect(setup('49K 40k 07R 27' + type + ' 67' + type), '07', 'charge', '27');
    assert.deepEqual(cells(f.path), ['07', '17']);
    assert.deepEqual(cells(f.push), ['37', '47', '57', '67']);
    assert.equal(f.join, type);
    assert.match(f.text, type === 'P' ? /自动合体/ : /合体另用一手/);
    if (type !== 'P') {
      const [g, merged] = inspect(next, '67', 'merge');
      assert.equal(g.action, 'merge');
      assert.deepEqual(merged[7][6].groups, [2]);
      assert.equal(g.path.length, 0);
    }
  }
  const [f] = inspect(setup('49K 40k 07R 27P 67C'), '07', 'charge', '27');
  assert.deepEqual(cells(f.push), ['37', '47', '57']);
  assert.equal(f.join, undefined);
});

test('车的上组移动，未合体的乘客只推底组，撞厚子不能报吃子成功', () => {
  const b = setup('49K 40k 07R2 27H2 67p3');
  b[7][0].groups = b[7][2].groups = [1, 1];
  const [f, after] = inspect(b, '07', 'charge', '27', 1);
  assert.equal(f.left, 1);
  assert.equal(f.passenger.layers, 1);
  assert.deepEqual(cells(f.impact), ['67', '67']);
  assert.deepEqual(f.changes, ['红马 −1', '黑卒 −1']);
  assert.ok(f.impact.some((h) => h.moving));
  assert.deepEqual(after[7][2].groups, [1]);
  assert.deepEqual(after[7][6].groups, [2]);
});

test('冲撞以真实王层数和觉醒状态标注失将、受损或成长', () => {
  for (const [spec, win, growth] of [
    ['04R 24K 74k2', 'loss', undefined],
    ['04R 24K 74k', 'win', 2],
    ['49K 04R 24P 74k2', undefined, undefined],
  ]) {
    const [f] = inspect(setup(spec), '04', 'charge', '24');
    assert.equal(f.result, win);
    assert.equal(f.growth, growth);
  }
  const b = setup('04R 24K 74k');
  b[4][2].upgraded = false;
  const [f] = inspect(b, '04', 'charge', '24');
  assert.equal(f.growth, undefined);
  const king = setup('49K 48p 40k');
  king[9][4].layer = 17;
  king[9][4].groups = [17];
  const [g] = inspect(king, '49', 'eat', '48');
  assert.equal(g.growth, 18);
  assert.equal(g.left, undefined);
});

test('马按最短可达路径逐个借力，连跳叠层也保留路径', () => {
  for (const [piece, kind] of [
    ['p', 'eat'],
    ['H', 'stack'],
  ]) {
    const [f] = inspect(setup('49K 40k 06H 26P 46C 66' + piece), '06', kind, '66');
    assert.deepEqual(cells(f.path), ['06', '26', '46', '66']);
    assert.deepEqual(
      f.links.map((x) => x.glyph),
      ['兵', '炮'],
    );
    if (kind === 'stack') assert.equal(f.join, 'H');
  }
});

test('炮架按经过顺序显示，只记录途中棋子', () => {
  const b = setup('49K 40k 17C 37P 47p 57H 77h');
  const [f] = inspect(b, '17', 'eat', '77');
  assert.deepEqual(cells(f.screens), ['37', '47', '57']);
  assert.deepEqual(
    f.links.map((t) => t.owner),
    ['red', 'black', 'red'],
  );
  assert.deepEqual(f.changes, ['黑馬 −1']);
  assert.equal(f.action, 'shoot');
});

test('合体吃子保持合体，仕相只在站稳后发波，友子免伤', () => {
  const [f, b] = inspect(setup('49K 38A2 47p 25k3 65B 36c 56h2'), '38', 'eat', '47', 2);
  assert.equal(f.range, 2);
  assert.deepEqual(b[7][4].groups, [2]);
  assert.deepEqual(cells(f.impact).sort(), ['25', '36', '47', '56']);
  assert.deepEqual(b[5][6].groups, [1]);
  assert.equal(b[5][2].layer, 1);
  assert.equal(f.result, undefined);
  const [split] = inspect(setup('49K 38A2 25k3'), '38', 'move', '47', 1);
  assert.equal(split.range, 1);
  assert.equal(split.left, 1);
  for (const [p, kind] of [
    ['p2', 'eat'],
    ['B', 'stack'],
  ]) {
    const [g] = inspect(setup('49K 29B 46k 47' + p), '29', kind, '47');
    assert.equal(g.wave.length, 0);
    assert.equal(g.result, undefined);
  }
  const [g] = inspect(setup('49K 29B 46k'), '29', 'move', '47');
  assert.equal(g.result, 'win');
  assert.equal(g.action, 'wave');
});

test('连爆同轮合并损伤，未觉醒兵不续爆，终局后没有虚构的下一轮', () => {
  const b = setup('24K 34P 44P 54p 64k 74p 43h3');
  const [f] = inspect(b, '44', 'explode');
  assert.equal(f.result, 'draw');
  assert.equal(f.rounds, 2);
  assert.deepEqual(
    f.sources.map((t) => t.round),
    [1, 2, 2],
  );
  assert.equal(f.impact.find((h) => h.name === '馬').lost, 3);
  assert.equal(f.impact.filter((h) => h.name === '馬').length, 1);
  assert.equal(
    f.sources.some((t) => t.col === 7),
    false,
  );
  b[4][5].upgraded = false;
  const [g] = inspect(b, '44', 'explode');
  assert.equal(g.result, 'loss');
  assert.equal(g.rounds, 2);
  assert.deepEqual(cells(g.sources), ['44', '34']);
  assert.equal(g.impact.find((h) => h.name === '卒').round, 1);
});

test('受威胁的将帅只在实际命中轮次计损，连爆后续轮次不冒领', () => {
  const b = setup('24K3 34p 44P 54P 80k');
  const before = structuredClone(b);
  const d = rules.assessKingDanger(b, 'red');
  assert.equal(d, 'hurt');
  const lines = trace.threats(rules, b, 'red', d);
  const hit = lines.find((r) => r.trace.kind === 'explode');
  assert.equal(hit.trace.rounds, 3);
  assert.deepEqual(hit.rounds, [1]);
  assert.equal(hit.rest, 2);
  assert.match(hit.detail, /3 → 2/);
  assert.match(hit.label, /第 1 轮/);
  assert.deepEqual(b, before);
});

test('看威胁的借力、炮架和实际伤害来自同一次合法推演', () => {
  const b = setup('49K 40k 25h 45p 47p 85P 26B');
  const [t] = trace.threats(rules, b, 'red', rules.assessKingDanger(b, 'red'));
  assert.deepEqual(cells(t.trace.path), ['25', '45', '47', '49']);
  assert.equal(t.rest, 0);
  const thick = setup('47K 40k 17c 27p 37h');
  const [shot] = trace.threats(rules, thick, 'red', 'fatal').filter((v) => v.trace.origin === 'C');
  assert.deepEqual(cells(shot.trace.screens), ['27', '37']);
  assert.deepEqual(trace.threats(rules, setup('33K 44p 55k'), 'red', 'safe'), []);
});

test('合体、自爆预告实际应手，标签区分伤王、杀王和已结束的对局', () => {
  const m = require('../assets/referee.js').createMatch(rules);
  const play = (kind, x, y, col, row) => {
    const i = m
      .choices()
      .findIndex(
        (z) => z.kind === kind && z.srcCol === x && z.srcRow === y && z.col === col && z.row === row,
      );
    assert.ok(i >= 0);
    m.play(i);
  };
  play('stack', 1, 7, 7, 7);
  play('eat', 7, 2, 7, 9);
  const before = structuredClone(m.board);
  const z = m.choices().find((v) => v.kind === 'merge');
  const sim = rules.applyMove(m.board, 7, 7, z);
  const warning = trace.specialRisk(rules, sim, 'red');
  assert.equal(warning.danger, 'fatal');
  assert.match(warning.note, /黑砲.*帅/);
  assert.deepEqual(m.board, before);
  play('merge', 7, 7, 7, 7);
  assert.equal(m.result, null);
  play('eat', 7, 9, 4, 9);
  assert.equal(m.result.winner, 'black');

  for (const [position, expected] of [
    ['49K2 40k 46P 44r', 'hurt'],
    ['49K 40k 46P 44r', 'fatal'],
    ['49K 40k 46P 04r', null],
    ['45K 40k 46P 44r', null],
    ['49K 45k 46P 44r', null],
    ['45K 47k 46P', null],
  ]) {
    const b = setup(position);
    const blast = rules.genAll(b, 'red').find((v) => v.kind === 'explode');
    const sim = rules.applyMove(b, 4, 6, blast, true);
    const risk = trace.specialRisk(rules, sim, 'red');
    assert.equal(risk?.danger ?? null, expected);
    if (risk) assert.equal(risk.loss, 1);
  }
});
