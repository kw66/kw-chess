const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Load the same browser scripts as index.html. No real saves, network or timing dependencies.
function storySession() {
  const saves = new Map();
  const app = {
    addEventListener() {},
    querySelector() {
      return null;
    },
  };
  const context = vm.createContext({
    clearTimeout,
    setTimeout,
    window: { location: { hostname: '', protocol: 'file:' }, addEventListener() {} },
    document: { querySelector: (selector) => (selector === '#app' ? app : null), addEventListener() {} },
    localStorage: {
      getItem: (key) => saves.get(key) ?? null,
      setItem: (key, value) => saves.set(key, value),
    },
    createXiangqi: require('../assets/engine.js'),
  });
  for (const module of ['voice-book', 'scene-sound', 'hall', 'lessons', 'story']) {
    const src = fs.readFileSync(require.resolve('../assets/' + module + '.js'), 'utf8');
    vm.runInContext(src, context, { filename: module + '.js' });
  }
  return (code) => vm.runInContext(code, context);
}

test('试走与选牌分开，初始练习不改变觉醒顺序', () => {
  const run = storySession();
  const markup = run(`
    state.completedDays=[1];
    const choice = buildScenes().find(s=>s.id==='choice-2');
    renderChoice(choice)
  `);
  assert.match(markup, /data-drill="horse"/);
  assert.equal(run('getChoicePreviewKey(0)'), null);
  assert.equal(run('state.selected.length'), 0);
  assert.match(run('renderSceneActions(choice)'), /data-action="complete" disabled/);
});

test('旧档可以读，赛后手数取双方落子，重赛失利保留原胜局', () => {
  const run = storySession();
  run(`
    restoreProgress({selected:['horse'],completedDays:[1]});
    const match = buildScenes().find(s=>s.id==='match-2');
    completeMatchFromGame(match,{win:true,outcome:'win',totalMoves:9,plies:18})
  `);
  assert.match(run('renderAfterMatch(match)'), /共 18 手/);
  run("completeMatchFromGame(match,{win:false,outcome:'loss',totalMoves:5,plies:9})");
  assert.equal(run('getMatchResultForDay(2).plies'), 18);
  assert.equal(run('loadState().matchResults["match-2"].win'), true);
  assert.equal(run('getScore().playerWins'), 1);
  run('delete state.matchResults["match-2"].plies');
  assert.doesNotMatch(run('renderAfterMatch(match)'), /共 9 手/);
});

test('换让魂组合时显示新挑战，已解锁的结局和最佳分数保留', () => {
  const run = storySession();
  run(`
    state.selected=[...ALL_PIECE_KEYS];
    state.completedDays=[1,2,3,4,5,6,7,8,9];
    state.handicapDisabled=['rook-left','rook-right'];
    const match = buildScenes().find(s=>s.id==='match-handicap');
    completeMatchFromGame(match,{win:true,plies:51})
  `);
  const best = run('getBestHandicapScore()');
  assert.ok(best > 0);
  assert.equal(run('state.handicapDisabled.reverse();isMatchCompleted(match)'), true);
  assert.equal(run("state.handicapDisabled=['pawn-1'];isMatchCompleted(match)"), false);
  assert.equal(run('getPrimaryActionLabel(match)'), '开始对局');
  assert.equal(run('buildScenes().at(-1).id'), 'handicap-ending');
  assert.equal(run('getBestHandicapScore()'), best);
});

test('演练只计七种有效棋魂，同一招只点亮一次', () => {
  const run = storySession();
  run(`localStorage.setItem(DRILL_KEY, JSON.stringify(['horse','horse','unknown','rook']))`);
  assert.equal(run('readDrills().size'), 2);
  assert.equal(run("nextDrill(readDrills(),'horse')"), 'cannon');
  run('restoreProgress({})');
  assert.equal(run('readDrills().size'), 2);
});

test('首局认输、实战落子、和棋分别衔接后续故事，不预设下过二十三手', () => {
  const run = storySession();
  run("state.completedDays=[1];state.matchResults={'match-1':{win:false,outcome:'loss',plies:0}}");
  assert.match(run("buildScenes().find(s=>s.id==='after-loss').title"), /没落下/);
  run("Object.assign(state.matchResults['match-1'],{outcome:'draw',plies:5,playerLabel:'炮二平五'})");
  assert.match(run("buildScenes().find(s=>s.id==='after-loss').quote"), /炮二平五/);
  assert.equal(run('getScore().aiWins'), 0);
  assert.equal(run('getScoreAfterDay(2).aiWins'), 0);
  assert.match(run("buildScenes().find(s=>s.id==='match-1').resultText"), /和/);
});

test('尾声残局只有一手能解围，其他七种都有实际杀王应手', () => {
  const run = storySession();
  run(`const letter=letterProblem(); const defenses=letter.moves.map(m=>letter.answer(m))`);
  assert.equal(run("drillEngine.assessKingDanger(letter.board,'red')"), 'fatal');
  assert.equal(run('defenses.length'), 8);
  assert.equal(run("defenses.filter(d=>d.result?.kingCaptured==='red').length"), 7);
  assert.equal(run('letter.moves[defenses.findIndex(d=>!d.reply)].kind'), 'explode');
  assert.equal(run('defenses.find(d=>!d.reply).after.explosionRound'), 2);
  assert.equal(
    run("defenses.find(d=>!d.reply).after.board.flat().filter(Boolean).map(p=>p.type).join('')"),
    'KK',
  );
});
