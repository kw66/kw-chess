const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'),
  path = require('node:path');
const game = require('../assets/engine.js');
const ref = require('../assets/referee.js');

function fixture() {
  const root = path.resolve(__dirname, '..');
  fs.mkdirSync(path.join(root, 'work'), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(root, 'work', 'limits-'));
  execFileSync('python', ['-m', 'zipfile', '-e', path.join(root, 'assets/ai-chess-challenge.zip'), tmp]);
  return {
    rules: require(path.join(tmp, 'assets/engine.js')),
    ref: require(path.join(tmp, 'assets/referee.js')),
  };
}
const zip = fixture();
const piece = (type, owner, layer = 1) => ({ type, owner, upgraded: true, layer, groups: [layer] });

test('将帅升至 16 层仍可移动、受伤和重放，游戏与挑战包逐步一致', () => {
  for (const side of ['red', 'black']) {
    const r = (y) => (side === 'red' ? y : 9 - y);
    const other = side === 'red' ? 'black' : 'red';
    function run(e, judge) {
      const b = e.emptyBoard();
      b[r(9)][4] = piece('K', side, 15);
      b[r(8)][4] = piece('C', other);
      b[r(8)][6] = piece('P', other);
      b[r(0)][4] = piece('K', other);
      const hit = { srcCol: 4, srcRow: r(9), col: 4, row: r(8), layers: 15, kind: 'eat' };
      const sim = e.applyMove(b, 4, r(9), hit);
      assert.deepEqual(sim.board[r(8)][4], piece('K', side, 16));
      const legal = e.genAll(sim.board, side);
      assert.ok(legal.length > 0 && legal.every((m) => m.layers === 16 && m.kind !== 'merge'));
      const to = legal.find((m) => m.row === r(8) && m.col === 5);
      const after = e.applyMove(sim.board, 4, r(8), to);
      assert.equal(after.board[r(8)][5].layer, 16);
      const blast = e.genAll(after.board, other).find((m) => m.kind === 'explode');
      const result = e.applyMove(after.board, 6, r(8), blast, true);
      assert.deepEqual(result.board[r(8)][5], piece('K', side, 15));
      assert.equal(result.kingCaptured, null);
      const match = judge.createMatch({ ...e, initBoard: () => b });
      if (side === 'red') {
        for (const z of [hit, { srcCol: 4, srcRow: 0, col: 4, row: 1, kind: 'move', layers: 1 }, to, blast]) {
          const index = judge.findMoveIndex(match.choices(), z);
          assert.ok(index >= 0);
          match.play(index);
        }
        assert.equal(match.result, null);
        assert.deepEqual(match.board[8][5], piece('K', 'red', 15));
        const copy = judge.createMatch({ ...e, initBoard: () => b });
        for (const m of match.moves) copy.play(judge.findMoveIndex(copy.choices(), m));
        assert.deepEqual(copy.board, match.board);
      }
      return { legal, sim, after, result };
    }
    assert.deepEqual(run(game(), ref), run(zip.rules(), zip.ref));
    const e = game(),
      ai = e.createAI();
    const hashes = [1, 8, 15, 16, 17].map((h) => {
      const b = e.emptyBoard();
      b[r(9)][4] = piece('K', side, h);
      b[r(0)][4] = piece('K', other);
      return ai._debugHashBoard(b, side);
    });
    assert.equal(new Set(hashes).size, hashes.length);
  }
});

test('标准初盘走完 199 手，第 200 手实际杀王优先，否则触顶判和', () => {
  const e = game();
  assert.equal(e.matchLimit, 200);
  assert.equal(game('', { priorSeason: true }).matchLimit, 160);
  assert.equal(game('', { legacyReplay: true }).matchLimit, 160);
  const m = ref.createMatch(e);
  let s = 2;
  for (let i = 0; i < 199; i++) {
    const list = m
      .choices()
      .filter(
        (z) =>
          ['move', 'stack', 'merge'].includes(z.kind) &&
          !['B', 'A'].includes(m.board[z.srcRow][z.srcCol].type),
      );
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    m.play(ref.findMoveIndex(m.choices(), list[s % list.length]));
    assert.equal(m.result, null);
  }
  for (const last of ['eat', 'move']) {
    const chosen = m
      .choices()
      .find((z) =>
        last === 'eat'
          ? e.applyMove(m.board, z.srcCol, z.srcRow, z).kingCaptured === 'red'
          : z.kind === 'move' && m.board[z.srcRow][z.srcCol].type === 'K',
      );
    assert.ok(chosen);
    for (const [engine, judge] of [
      [e, ref],
      [zip.rules(), zip.ref],
    ]) {
      const real = judge.createMatch(engine);
      for (const move of [...m.moves, chosen]) real.play(judge.findMoveIndex(real.choices(), move));
      assert.equal(real.moves.length, 200);
      assert.equal(real.result.winner, last === 'eat' ? 'black' : null);
      assert.equal(real.result.reason, last === 'eat' ? '吃将' : '达到手数上限');
    }
  }
});
