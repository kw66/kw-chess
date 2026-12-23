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
    URLSearchParams,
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
  for (const module of [
    'voice-book',
    'scene-sound',
    'hall',
    'lessons',
    'album',
    'move-trace',
    'move-audio',
    'board-audio',
    'chronicle',
    'foley',
    'cinema',
    'story',
  ]) {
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

test('连播会停在开局与选魂前，结尾保留残局图，浏览不写进度', () => {
  const run = storySession();
  run(`const initial=buildScenes(),snapshot=JSON.stringify(state);
        const intro=Cinema.program(initial,0)`);
  assert.equal(run('initial[intro.next].id'), 'match-1');
  assert.equal(run('JSON.stringify(state)'), run('snapshot'));
  run(`state.completedDays=[1,2,3,4,5,6,7,8,9];
       state.matchResults={'match-1':{win:false,outcome:'loss',plies:0}};
       state.selected=[...ALL_PIECE_KEYS];
       const all=buildScenes(), start=id=>all.findIndex(s=>s.id===id);
       const show=id=>Cinema.program(all,start(id));
       const to=id=>all[show(id).next].id;`);
  assert.equal(run("to('match-1')"), 'choice-2');
  assert.equal(run("to('match-8')"), 'match-9');
  assert.equal(run("show('match-9').letter"), true);
  assert.equal(run("to('match-9')"), 'ending');
  assert.equal(run("to('handicap-intro')"), 'handicap-choice');
  for (let day = 2; day <= 8; day++) {
    assert.equal(run(`to('awakening-${day}')`), 'match-' + day);
    if (day < 8) assert.equal(run(`to('match-${day}')`), 'choice-' + (day + 1));
    assert.equal(
      run(`show('awakening-${day}').parts[0].beats[0].words`),
      run(`VoiceBook[SceneSound.lines(all[start('awakening-${day}')])[0]][1]`),
    );
  }
  assert.doesNotMatch(run("getMatchBody(all[start('match-1')]).join('')"), /借.*棋谱|带回去/);
  assert.equal(
    run(
      "new Set(all.filter(s=>s.kind==='match'&&s.day>=2&&s.day<=9).map(s=>Chronicle.art(s.day).name)).size",
    ),
    8,
  );
});

test('重载时返回赛后剧情；重新赢下首局可回到原路线，改选后只移除后续棋谱', () => {
  const run = storySession();
  run(`restoreProgress({selected:['horse','pawn'],completedDays:[1,2],maxScene:13,
      matchResults:{'match-1':{outcome:'loss',win:false,plies:1,reel:'7747m11e'},
                    'match-2':{win:true,plies:2,reel:'7747m11e0304m11e'}}});
      const opener=buildScenes().find(s=>s.id==='match-1');
      state.activeMatch='match-1';
      saveState()`);
  assert.equal(run('loadState().activeMatch'), null);
  assert.equal(run('Chronicle.read(1).highlight.move.label'), '炮二平五');
  assert.equal(run('Chronicle.read(2).highlight.own'), false);
  assert.match(run('Chronicle.card(2)'), /马魂这次没出手/);
  run("completeMatchFromGame(opener,{win:true,outcome:'win',plies:1,reel:'0605m11e'})");
  assert.equal(run('buildScenes().at(-1).id'), 'first-win-ending');
  assert.equal(run('Chronicle.days().join()'), '1');
  assert.equal(run('getScore().playerWins'), 1);
  run('moveToScene=i=>state.currentScene=i; resumeRoute()');
  assert.equal(run('Chronicle.days().join()'), '1,2');
  assert.equal(run('state.currentScene'), 13);
  assert.equal(run('getMatchResultForDay(1).playerLabel'), undefined);
  assert.equal(run('Chronicle.read(1).highlight.move.label'), '炮二平五');
  run("state.pendingChoice={0:'bishop'};confirmSoulChoice(0,true)");
  assert.equal(run('Chronicle.days().join()'), '1');
  assert.equal(run('getMatchResultForDay(2)'), null);
});

test('让魂复盘保留当时的逐枚觉醒状态；旧档和损坏棋谱都能继续看剧情', () => {
  const run = storySession();
  run(`restoreProgress({selected:ALL_PIECE_KEYS,completedDays:[1,2,3,4,5,6,7,8,9,10],
     handicapDisabled:['rook-left'],matchResults:{'match-handicap':{win:true,handicapDisabled:['horse-left'],reel:'0605m11e',plies:1}}});
     const first=Chronicle.read(10).frames[0].board;`);
  assert.equal(run('first[9][0].upgraded'), true);
  assert.equal(run('first[9][1].upgraded'), false);
  assert.equal(run('first[9][7].upgraded'), true);
  assert.equal(run('Chronicle.card(3)'), '');
  assert.equal(run("getMatchResultForDay(10).reel='baddata1';Chronicle.card(10)"), '');
  assert.match(run("renderAfterMatch(buildScenes().find(s=>s.day===3&&s.kind==='match'))"), /粉笔/);
});

test('遍历七魂的全部唤醒顺序，末两夜、先后手和对手已学棋魂随所选路线变化', () => {
  const run = storySession();
  const result = run(`
    const configs=new Set(),ends=new Set();
    let routes=0;
    state.completedDays=[1,2,3,4,5,6,7,8,9];
    function visit(order){
      if(order.length<7){
        for (const key of ALL_PIECE_KEYS) if(!order.includes(key))visit(order.concat(key));
        return;
      }
      state.selected=order;
      state.matchResults={'match-1':{win:false,outcome:routes++%2?'draw':'loss'}};
      const scenes=buildScenes(),find=id=>scenes.find(s=>s.id===id);
      const last=PIECE_BY_KEY[order[6]];
      if(!find('match-7').body.at(-1).includes('没醒的'+last.name)||
         !find('match-8').body[1].includes(last.title)||!find('before-final').body[1].includes(last.title))throw Error(order.join());
      for(let i=0;i<7;i++){
        const d=i+2,selected=order[i];
        const config=getMatchConfig(find('match-'+d));
        const own=d%2?config.redUpgrades:config.blackUpgrades;
        const other=d%2?config.blackUpgrades:config.redUpgrades;
        if(own.join()!==order.slice(0,i+1).join()||other.join()!==order.slice(0,i).join())throw Error(d+' '+order.join());
        configs.add(other.slice().sort().join()+'|'+selected);
      }
      ends.add(find('match-9').resultText);
    }
    visit([]);
    [routes,configs.size,ends.size]
  `);
  assert.deepEqual(Array.from(result), [5040, 448, 2]);
});

test('图鉴七个练习的线路从真实落点生成，试走和其他可选走法都能单独重放', () => {
  const run = storySession();
  const lines = run(`Object.entries(drills).map(([key,d])=>{
   const x=resolveDrill(key,d.target);
   if(!x.win)throw Error('目标 '+key);
   const labels=[];
   for(const m of x.moves){
     const loc=x.coord(m);
     const a=trialBoard(key,loc);
     if(a.includes('NaN')||a.includes('undefined')||!a.includes('drill-replay')||a.includes('演练完成')!==(loc===d.target))throw Error(key+loc);
     labels.push(loc);
   }
   return [key,x.trace.kind,x.trace.path.length,x.trace.sources.length,x.trace.wave.length,x.trace.screens.length,labels.length];
 })`);
  const drill = Object.fromEntries(Array.from(lines, (a) => [a[0], Array.from(a.slice(1))]));
  assert.equal(Object.keys(drill).length, 7);
  assert.equal(drill.horse[1], 3);
  assert.equal(drill.pawn[2], 2);
  assert.equal(drill.advisor[3], 4);
  assert.equal(drill.bishop[3], 4);
  assert.equal(drill.cannon[4], 2);
  assert.equal(drill.rook[0], 'charge');
  assert.equal(drill.king[0], 'eat');
});

test('首章按场次发声，七魂出场各有旁白，短结局不重复接话', () => {
  const run = storySession();
  const cues = run('Cinema.program(buildScenes(),0).parts.flatMap(p=>p.beats.map(b=>b.cue))');
  assert.ok(cues.every(Boolean));
  assert.ok(cues.includes('judgeSign'));
  assert.equal(cues.at(-1), 'judgeStart');
  run("state.completedDays=[1]; state.matchResults={'match-1':{outcome:'win',win:true,plies:3}}");
  const short = run(
    'Cinema.program(buildScenes(),5).parts.flatMap(p=>p.beats.map(b=>b.cue).filter(Boolean))',
  );
  assert.deepEqual(Array.from(short), ['short', 'again', 'tomorrow', 'nap']);
  run(
    "state.matchResults['match-1']={outcome:'loss',win:false,plies:3};state.selected=ALL_PIECE_KEYS;state.completedDays=[1,2,3,4,5,6,7,8,9]",
  );
  const cast = run(`const route=buildScenes();
    route.map((scene,i)=>scene.kind==='awakening'?Cinema.program(route,i).parts[0].beats[1].cue:null).filter(Boolean)`);
  assert.equal(new Set(cast).size, 7);
  assert.ok(cast.every((cue) => cue.startsWith('see')));
  assert.equal(run('SceneSound.verdict(getPlayerSideForDay(2))'), 'judgeBlack');
  assert.equal(run('SceneSound.verdict(getAiSideForDay(2))'), 'judgeRed');
  assert.equal(run('SceneSound.verdict(getPlayerSideForDay(10))'), 'judgeRed');
  assert.equal(run("SceneSound.verdict('draw')"), 'judgeDraw');
});

test('七种演练的拟音与实走阶段一致，连爆按轮次，弱动效不连发', () => {
  const run = storySession();
  const score = run(`((key,compact)=>{
    const f=resolveDrill(key,drills[key].target).trace;
    const keys=[];
    const track=MoveAudio.track(f,x=>keys.push(x.key),compact);
    track.start();
    if(f.kind==='charge')track.ram();
    if(f.origin==='H')f.path.slice(1,-1).forEach((_,i)=>track.hop(i+1));
    if(f.wave.length)track.wave();
    if(f.rounds){
      track.ignite();
      for(let i=1;i<=f.rounds;i++)track.blast(i-1,f.sources.filter(p=>p.round===i));
    }
    track.end();
    track.end();
    return keys.join();
  })`);
  const expected = {
    rook: 'dash,ram,take',
    horse: 'hoof,take',
    cannon: 'fire,take',
    pawn: 'fuse,blast,blast',
    advisor: 'wood,blade',
    bishop: 'wood,quake',
    king: 'take,rise',
  };
  for (const [key, order] of Object.entries(expected)) assert.equal(score(key, false), order, key);
  assert.equal(score('pawn', true), 'blast');
  assert.equal(score('advisor', true), 'blade');
  assert.equal(score('bishop', true), 'quake');
  const result = run(`const echoes=[];
    const seq=MoveAudio.track({kind:'explode',from:{col:3},to:{col:3},screens:[],push:[],wave:[]},
       cue=>echoes.push(cue));
    seq.blast(1,[{col:2},{col:6}]);echoes;`);
  assert.equal(result.length, 1);
  assert.equal(result[0].col, 4);
});
