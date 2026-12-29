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
      removeItem:key=>saves.delete(key),
      setItem: (key, value) => saves.set(key, value),
    },
    createXiangqi: require('../assets/engine.js'),
  });
  for (const module of [
    'voice-book',
    'match-cues',
    'move-reader',
    'scene-sound',
    'players/roster',
    'referee',
    'hall',
    'training',
    'board-assist',
    'lessons',
    'album',
    'move-trace',
    'move-audio',
    'board-audio',
    'chronicle',
    'foley',
    'folio',
    'trials',
    'honors',
    'variation',
    'cinema',
    'story',
  ]) {
    const src = fs.readFileSync(require.resolve('../assets/' + module + '.js'), 'utf8');
    vm.runInContext(src, context, { filename: module + '.js' });
  }
  return (code) => vm.runInContext(code, context);
}

test('首页只留一个自由对弈入口，快棋参考与棋手名单、对局总数一致', () => {
  const run = storySession();
  const home = run('renderHome(); app.innerHTML');
  assert.equal(home.match(/data-action="practice"/g).length, 1);
  assert.doesNotMatch(home, /data-action="training"/);
  assert.match(home, /人机对弈 · 换手练习/);
  const rows = run('ChessRoster.arena.map(p => quickResults[p.id])');
  assert.equal(rows.length, 5);
  for (const [wins, draws, losses] of rows) assert.equal(wins + draws + losses, 16);
  assert.equal(rows.reduce((sum,[w,d]) => sum+w+d/2, 0), 40);
  assert.equal(rows.reduce((sum,[w,,l]) => sum+w-l, 0), 0);
  const table = run("strengthGuide('kw','astra')");
  assert.match(table, /class="picked"><th scope="row">GPT/);
  assert.match(table, /0\.5 秒/);
  assert.doesNotMatch(run("strengthGuide('classic','story')"), /<table|快棋|GPT/);
});

test('首页同步序章段数、练习游标和人机手数，互不覆盖', () => {
  const run = storySession();
  const home = () => run('renderHome(); app.innerHTML');
  assert.match(home(), /从八冠王到棋魂觉醒/);
  run('state.storyLine = 2');
  assert.match(home(), /继续剧情[\s\S]*八冠王 · 第 3 \/ 5 段/);
  run(`
    const drill = TrainingRoom.create();
    const key = 'kw.training.v1';
    const { line, engine } = drill;
    const saveDrill = () => localStorage.setItem(key, JSON.stringify({mode:'kw', ...line.save()}));
    const walk = () => line.play(engine.genAll(line.board, line.turn)[0], 'human');
    saveDrill();
  `);
  assert.match(home(), /人机对弈 · 换手练习/);
  run('walk(); walk(); saveDrill()');
  assert.match(home(), /换手练习 · 第 2 手待续/);
  run(`practice = { mode:'kw',side:'red' };
    const reel = MatchAlbum.encode([{board:line.before(0),played:line.moves[0]}], 36);
    GameSeat.set(PRACTICE_MATCH_SCENE, {line:reel,opening:50})`);
  assert.match(home(), /人机 1 手 · 练习 2 手/);
  run('line.seek(1); saveDrill()');
  assert.match(home(), /人机 1 手 · 练习 1 手/);
  run(`localStorage.setItem(key,'bad data')`);
  assert.match(home(), /人机对弈 · 第 1 手待续/);
  assert.equal(run('localStorage.getItem(key)'), 'bad data');
  assert.equal(run('GameSeat.free().line'), run('reel'));
  assert.equal(run('practiceProgress(null, {line:{moves:[{}],cursor:1,result:{winner:null}}})'), '换手练习 · 1 手已结束');
});

test('点按预演沿用原有开关，合体教学的步数来自演练本身', () => {
  const run = storySession();
  assert.match(run('BoardAssist.previewSwitch()'), /aria-pressed="false"/);
  run(`const button = {closest: s => s === '.free-setup', setAttribute(k,v){ this[k]=v; }};
    BoardAssist.toggle(button);`);
  assert.equal(run("localStorage.getItem('kw_preview')"), 'on');
  assert.match(run('BoardAssist.controls()'), /aria-pressed="true"/);
  run('BoardAssist.toggle(button)');
  assert.equal(run('BoardAssist.enabled()'), false);
  run("localStorage.setItem = () => { throw Error('full'); }; BoardAssist.toggle(button)");
  assert.equal(run('BoardAssist.enabled()'), true);
  assert.equal(run("button['aria-pressed']"), 'true');
  assert.match(run("stackGuide('R', 1)"), /合体 <small>第 2 \/ 3 步/);
  assert.match(run("stackGuide('P', 1)"), /拆分 <small>第 2 \/ 2 步/);
  assert.match(run("stackGuide('P', 2)"), /练成了/);
});

test('从人机对弈复制棋谱时保留玩家执色和对手，不改动原局', () => {
  const run=storySession();
  run(`
    const frame = {contentWindow:{}};
    document.querySelector=selector=>selector==='[data-story-game-frame]' ? frame : null;
    app.querySelector=selector=>selector==='main.shell.is-playing' ? {} : null;
    let copy;
    TrainingRoom.open = opts => { copy = opts; };
    const message={source:frame.contentWindow,data:{type:'practice-copy',moves:[{}]}};
    practice={mode:'kw',side:'black',guest:'astra'};
    handleGameMessage(message);
  `);
  assert.equal(run('copy'),undefined);
  run('state.activeMatch=PRACTICE_MATCH_SCENE.id;handleGameMessage(message)');
  assert.equal(run('copy.players.join()'),'GPT,玩家');
  assert.equal(run('copy.view'),'black');
  assert.equal(run('copy.cursor'),1);
  assert.equal(run('copy.fromMatch'),true);
  assert.equal(run('state.activeMatch===PRACTICE_MATCH_SCENE.id'),true);
  run("practice={mode:'classic',side:'red'};handleGameMessage(message)");
  assert.equal(run('copy.players.join()'),'玩家,大肥鱼');
  assert.equal(run('copy.mode'),'classic');
});

test('工具栏只保留声音、图鉴和设置，每次打开设置先显示作者', () => {
  const run = storySession();
  assert.equal(run('Array.from(toolsBar().matchAll(/data-action="([^"]+)"/g), m=>m[1]).join()'), 'audio,guide,toggle-info');
  assert.equal(run('state.gameInfoTab'), 'author');
  run(`
    document.createElement = () => ({setAttribute(){},showModal(){},close(){}});
    app.append = () => {};
    toggleGameInfoPanel(true);
    setGameInfoTab('save');
  `);
  assert.equal(run('state.gameInfoTab'), 'save');
  run('toggleGameInfoPanel(false); toggleGameInfoPanel(true)');
  assert.equal(run('state.gameInfoTab'), 'author');
});

test('存读档、声音动效、当前剧情和网站访问数据各有独立页面', () => {
  const run = storySession();
  run(`
    const SoulStage={prefers:()=>false,reduced:()=>false};
    restoreProgress({selected:['rook'],completedDays:[1],
      matchResults:{'match-1':{win:false,outcome:'loss',plies:1,reel:'7747m11e'}}});
    state.globalStats={totalPv:148,todayPv:9,totalUv:75,todayUv:4};
    localStorage.setItem(DRILL_KEY,'["rook"]');
  `);
  assert.equal(run('infoTabs.map(t=>t[1]).join()'),'作者,存档,设置,剧情,统计');
  const save=run('renderInfoSavePage()');
  assert.match(save,/manual-save[\s\S]*manual-load[\s\S]*通关存档/);
  assert.doesNotMatch(save,/data-volume|data-action="(?:motion|audio)"|图鉴演练|访问次数/);
  const settings=run('renderInfoSettingsPage()');
  assert.match(settings,/data-volume="music"[\s\S]*data-match-audio[\s\S]*data-action="motion"/);
  assert.doesNotMatch(settings,/存档|读档|重开|manual-save|觉醒顺序|访客/);
  const record=run('renderInfoRecordPage()');
  assert.match(record,/0 胜\s+0 和\s+1 负[\s\S]*棋谱册[\s\S]*觉醒顺序/);
  assert.doesNotMatch(record,/访问|访客|图鉴演练|让魂|handicap|data-volume/);
  const visits=run('renderInfoStatsPage()');
  assert.match(visits,/访问次数[\s\S]*148[\s\S]*访客人数[\s\S]*75/);
  assert.doesNotMatch(visits,/胜|负|战绩|大肥鱼|觉醒|棋谱|演练/);
  assert.match(run('basics(readDrills())'),/图鉴演练[\s\S]*试走车魂，已完成/);
  assert.doesNotMatch(run('basics(readDrills(),true)'),/图鉴演练|觉醒|合体/);
  run('saveManualProgress()');
  assert.doesNotMatch(run('JSON.stringify(loadManualSave())'),/globalStats|kw_vol_|gameInfoTab|totalPv/);
});

test('剧情记录区分未对局与和棋，只计算当前路线，挑战成绩单列', () => {
  const run=storySession();
  assert.match(run('renderInfoRecordPage()'),/尚未对局/);
  run(`restoreProgress({completedDays:[1],matchResults:{'match-1':{outcome:'draw',win:false}}})`);
  assert.match(run('renderInfoRecordPage()'),/0 胜\s+1 和\s+0 负/);
  run(`state.completedDays=[1,2,3,4,5,6,7,8,9,10];state.achievements.handicapBestScore=53`);
  assert.match(run('renderInfoRecordPage()'),/8 胜\s+1 和\s+0 负[\s\S]*历史最佳 53 分/);
  run("restoreProgress({completedDays:[1],matchResults:{'match-1':{outcome:'win',win:true}}})");
  assert.match(run('renderInfoRecordPage()'),/1 胜\s+0 和\s+0 负/);
  assert.doesNotMatch(run('renderInfoRecordPage()'),/让魂挑战/);
});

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
  assert.match(run('resultCaption(match)'), /共 18 手/);
  run("completeMatchFromGame(match,{win:false,outcome:'loss',totalMoves:5,plies:9})");
  assert.equal(run('getMatchResultForDay(2).plies'), 18);
  assert.equal(run('loadState().matchResults["match-2"].win'), true);
  assert.equal(run('getScore().playerWins'), 1);
  run('delete state.matchResults["match-2"].plies');
  assert.doesNotMatch(run('resultCaption(match)'), /共 9 手/);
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

test('连播衔接实战与选魂，奖杯后可选残局或番外，计算播放顺序不改进度', () => {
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
  assert.equal(run("to('match-9')"), 'handicap-intro');
  assert.equal(run("show('match-9').parts.at(-1).scene.id"), 'ending');
  assert.equal(run("to('handicap-intro')"), 'handicap-choice');
  for (let day = 2; day <= 8; day++) {
    assert.equal(run(`to('awakening-${day}')`), 'match-' + day);
    if (day < 8) assert.equal(run(`to('match-${day}')`), 'choice-' + (day + 1));
    assert.equal(
      run(`show('awakening-${day}').parts[0].beats[0].words`),
      run(`VoiceBook[PIECE_BY_KEY[state.selected[${day}-2]].memory][1]`),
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
  assert.doesNotMatch(run('renderInfoRecordPage()'), /觉醒顺序|让魂挑战/);
  run('moveToScene=i=>state.currentScene=i; resumeRoute()');
  assert.match(run('renderInfoRecordPage()'), /1 胜\s+0 和\s+1 负[\s\S]*觉醒顺序/);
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
  assert.match(run("Cinema.program(buildScenes(),buildScenes().findIndex(s=>s.id==='match-3')).parts[0].beats.map(b=>b.words).join('')"), /粉笔/);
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
         !find('match-8').body[1].includes(last.title)||!find('match-9').objective.includes(last.title))throw Error(order.join());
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

test('以第二人称叙述为主，主角的心声与对白、裁判开局、七魂旁白和短结局衔接正确', () => {
  const run = storySession();
  const cues = run('Cinema.program(buildScenes(),0).parts.flatMap(p=>p.beats.map(b=>b.cue))');
  assert.ok(cues.every(Boolean));
  assert.equal(cues[0], 'firstCup');
  assert.ok(cues.includes('clause'));
  const roles = run("Cinema.program(buildScenes(),0).parts.flatMap(p=>p.beats.map(b=>b.role))");
  assert.ok(roles.filter(r=>r==='旁').length / roles.length > .7);
  assert.ok(roles.includes('心') && roles.includes('我'));
  assert.match(run("VoiceBook.firstCup[1]"), /你第一次夺得全国冠军时/);
  assert.doesNotMatch(run('Cinema.frame()'), /dialog|看演出|全屏演出|图文阅读/);
  assert.equal(cues.at(-1), 'judgeStart');
  run("state.completedDays=[1]; state.matchResults={'match-1':{outcome:'win',win:true,plies:3}}");
  const short = run(
    'Cinema.program(buildScenes(),5).parts.flatMap(p=>p.beats.map(b=>b.cue).filter(Boolean))',
  );
  assert.deepEqual(Array.from(short), ['oldWin', 'awake', 'again']);
  run(
    "state.matchResults['match-1']={outcome:'loss',win:false,plies:3};state.selected=ALL_PIECE_KEYS;state.completedDays=[1,2,3,4,5,6,7,8,9]",
  );
  const cast = run(`const route=buildScenes();
    route.map((scene,i)=>scene.kind==='awakening'?Cinema.program(route,i).parts[0].beats[0].cue:null).filter(Boolean)`);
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


test('首局按真实赛果讲述，未落子不提棋风，和棋不说输棋，最终冠军呼应序章', () => {
  const run = storySession();
  run(`
    state.completedDays=[1,2,3,4,5,6,7,8,9];
    state.selected=[...ALL_PIECE_KEYS];
    const result=state.matchResults['match-1']={win:false,plies:0,outcome:'loss'};
    const play=id=>{
      const list=buildScenes();
      return Cinema.program(list,list.findIndex(s=>s.id===id)).parts.flatMap(p=>p.beats);
    };
    const prose=id=>play(id).map(b=>b.words).join(' ');
  `);
  assert.match(run("prose('match-1')"),/还没走出第一步/);
  assert.doesNotMatch(run("prose('match-1')"),/掌握了你的棋风|长考|过去的输棋/);
  run("Object.assign(result,{outcome:'draw',plies:70,playerLabel:'马二进三'})");
  assert.match(run("prose('match-1')"),/下成了和棋.*马二进三/);
  assert.doesNotMatch(run("prose('match-1')"),/过去的输棋|没走出第一步/);
  run("result.outcome='loss'");
  assert.match(run("prose('match-1')"),/掌握了你的棋风.*怀疑棋盘本身.*七次先机/);
  assert.match(run("prose('match-9')"),/第九座奖杯.*属于人类/);
  assert.match(run("prose('match-8')"),/只差一局.*没有被追上.*棋子一样了/);
  assert.equal(run("restoreProgress({storyLine:3});saveState();loadState().storyLine"),3);
  assert.equal(run("normalizeState({}).storyLine"),0);
});


test('让魂选择页确认相同组合会开新局，浏览旧赛果仍保留棋谱', () => {
  const run = storySession();
  run(`
    state.selected = [...ALL_PIECE_KEYS];
    state.completedDays = [1,2,3,4,5,6,7,8,9,10];
    state.handicapDisabled = ['horse-left'];
    state.matchResults['match-handicap'] = { win: true, handicapDisabled: ['horse-left'], plies: 44 };
    state.currentScene = buildScenes().findIndex(s => s.id === 'handicap-choice');
    let launched;
    startMatch = scene => launched = scene.id;
    completeCurrentScene();
  `);
  assert.equal(run('launched'), 'match-handicap');
  assert.equal(run('getMatchResultForDay(10).plies'), 44);
  assert.equal(run('isMatchCompleted(buildScenes()[state.currentScene])'), true);
});


test('断点随路线和手动槽恢复，自由对弈另存，错误盘面不会写进棋谱',()=>{
  const run=storySession();
  run(`restoreProgress({selected:['horse'],completedDays:[1],matchResults:{'match-1':{win:false}}});
    const day2=buildScenes().find(s=>s.id==='match-2');
    const e=createXiangqi('?'+gameRuleParams(getMatchConfig(day2)).toString());
    const b=e.initBoard(),step=e.genAll(b,'red')[0];
    const line=MatchAlbum.encode([{board:b,played:step}],36);
    GameSeat.set(day2,{line,opening:33});
    const snapshot=createSaveSnapshot();
    practice={mode:'kw',side:'black'};
    GameSeat.set(PRACTICE_MATCH_SCENE,{line,opening:47});`);
  assert.equal(run("loadState().pendingGames['match-2'].opening"),33);
  assert.equal(run("GameSeat.free().opening"),47);
  assert.equal(run("GameSeat.get(day2).line===line"),true);
  assert.equal(run("state.selected[0]='bishop';!GameSeat.get(day2)"),true);
  assert.equal(run("restoreProgress({});!!GameSeat.get(day2)"),false);
  assert.equal(run("restoreProgress(snapshot);GameSeat.get(day2).line===line"),true);
  assert.equal(run("GameSeat.set(day2,null);!GameSeat.get(day2)&&GameSeat.free().line===line"),true);
  assert.equal(run("GameSeat.set(day2,{line:'xxxxxxxx;'});GameSeat.get(day2)"),undefined);
  assert.equal(run("MatchAlbum.rebuild(e,'0099z1zz','red')"),null);
  assert.equal(run("GameSeat.set(PRACTICE_MATCH_SCENE,null);!!GameSeat.free()"),false);
});

test('转折试走只取玩家的回落手，忽略棋谱中缺少着法的记录',()=>{
 const run=storySession();
 run("const vv=['red','black','red','black'].map(side=>({side,played:{}}))");
 assert.equal(run("Variation.target(vv,[60,44,21,15,2],'red')"),1);
 assert.equal(run("Variation.target(vv,[60,44,21,15,2],'black')"),2);
 assert.equal(run("delete vv[0].played;Variation.target(vv,[60,44,21,15,2],'red')"),3);
 assert.equal(run("Variation.target(vv,[50,50,52,51,49],'red')"),0);
});

test('旧棋手存档保留原文，只读复盘与新存档互不覆盖，损坏棋谱不会执行',()=>{
  const run=storySession();
  run(`
    const rules=createXiangqi('?mode=kw'), board=rules.initBoard();
    const line=MatchAlbum.encode([{board,played:rules.genAll(board,'red')[0]}],63);
    const slot='kw.practice.v1';
    const old=JSON.stringify({line,mode:'kw',side:'black',guest:'retired',opening:52});
    localStorage.setItem(slot,old);
  `);
  assert.equal(run('GameSeat.free()'),undefined);
  assert.equal(run('GameSeat.oldReplay().moves.length'),1);
  assert.equal(run('GameSeat.oldReplay().frames[0].lastRedPct'),52);
  assert.equal(run('GameSeat.oldReplay().side'),'black');
  assert.equal(run('GameSeat.get(PRACTICE_MATCH_SCENE)'),undefined);
  run('GameSeat.set(PRACTICE_MATCH_SCENE,{line,opening:51})');
  assert.equal(run('GameSeat.get(PRACTICE_MATCH_SCENE).opening'),51);
  run('GameSeat.set(PRACTICE_MATCH_SCENE,null)');
  assert.equal(run('GameSeat.free()'),undefined);
  assert.equal(run('localStorage.getItem(slot)===old'),true);
  run("localStorage.setItem(slot,old.replace(line,'0099z1zz'))");
  assert.equal(run('GameSeat.oldReplay()'),undefined);
  assert.equal(run("localStorage.getItem(slot).includes('0099z1zz')"),true);
  run("localStorage.setItem(slot,'{');GameSeat.set(PRACTICE_MATCH_SCENE,{line,opening:45})");
  assert.equal(run("GameSeat.free().opening"),45);
  assert.equal(run("localStorage.getItem(slot)"),'{');
});

test('续局沿用最后一手的胜和负估计，旧档与异常读数回到实时估算', () => {
  const run=storySession();
  run(`
    practice={mode:'kw',side:'black',guest:'opus'};
    GameSeat.set(PRACTICE_MATCH_SCENE,{line:'7770e11q',opening:61,
      wdl:{red:39,draw:46,black:15},depth:5,signal:'search'});
  `);
  assert.equal(run('GameSeat.free().meter'),'39,46,15,5,search');
  assert.equal(run('MatchAlbum.resumeMeter(GameSeat.free().meter,62).wdl.draw'),46);
  assert.equal(run('MatchAlbum.resumeMeter(undefined,62)'),undefined);
  assert.equal(run('MatchAlbum.resumeMeter(GameSeat.free().meter,30)'),undefined);
  assert.equal(run("MatchAlbum.resumeMeter('39,50,15,5,search',62)"),undefined);
  assert.equal(run("MatchAlbum.resumeMeter('39,46,15,5,search&guest=other',62)"),undefined);
});

test('同名旧版棋手只供回看，新版续局不串人且不覆盖旧谱', () => {
  const run=storySession();
  run(`
    const line='7770e11q',slot='kw.practice.v1';
    const former=JSON.stringify({mode:'kw',side:'black',line,guest:'opus',opening:51});
    localStorage.setItem(slot,former);
    practice={mode:'kw',side:'black',guest:'opus'};
    GameSeat.set(PRACTICE_MATCH_SCENE,{line,opening:61});
  `);
  assert.equal(run('GameSeat.archive().opening'),51);
  assert.equal(run('GameSeat.free().season'),2);
  assert.equal(run('GameSeat.get(PRACTICE_MATCH_SCENE).guest'),'opus');
  assert.equal(run("practice.guest='astra';GameSeat.get(PRACTICE_MATCH_SCENE)"),undefined);
  assert.equal(run("practice.mode='classic';practiceGuest(practice)"),undefined);
  run('GameSeat.set(PRACTICE_MATCH_SCENE,null)');
  assert.equal(run('localStorage.getItem(slot)===former'),true);
  run("localStorage.removeItem(slot);practice={mode:'kw',side:'red',guest:'doubao'};GameSeat.set(PRACTICE_MATCH_SCENE,{line,opening:50})");
  assert.equal(run("GameSeat.free().guest"),'doubao');
  assert.equal(run("GameSeat.archive()"),undefined);
  assert.equal(run("GameSeat.get(PRACTICE_MATCH_SCENE).opening"),50);
});

test('加赛未让魂与第九局共用全开评估，逐枚让魂才进入混合模式，旧断点仍可续弈', () => {
  const run=storySession();
  const data=run(`
    const extra={kind:'match',day:10,id:'match-handicap',handicapDisabled:[]};
    const a=getMatchConfig(extra), b=getMatchConfig({day:9});
    const prev={...a,mode:'mixed'};
    const params=cfg=>'?' + gameRuleParams(cfg).toString();
    const e=createXiangqi(params(a)), old=createXiangqi(params(prev));
    const start=e.initBoard(), step=e.genAll(start,'red')[0];
    const line=MatchAlbum.encode([{board:start,played:step}],48);
    const key=gameRuleParams(prev).toString()+'|red|';
    state.pendingGames[extra.id]={line,key,opening:56};
    const saved=GameSeat.get(extra);
    const changes=HANDICAP_START_PIECES.map(z=>{
      const cfg=getMatchConfig({...extra,handicapDisabled:[z.id]});
      const rules=createXiangqi(params(cfg));
      return cfg.mode==='mixed'&&rules.initBoard().flat().filter(p=>p?.upgraded===false).length===1;
    });
    [a.mode,b.mode,JSON.stringify(old.initBoard())===JSON.stringify(start),saved?.line===line,
     saved?.opening,!!MatchAlbum.rebuild(e,line,'red'),changes.length,changes.every(Boolean),
     !!GameSeat.get({...extra,handicapDisabled:['horse-left']})]
  `);
  assert.deepEqual(Array.from(data), ['kw','kw',true,true,56,true,16,true,false]);
});


test('点开得分率看本手变化，黑方视角反向，刚开局和悔棋不显示虚构涨跌', () => {
  const run = storySession();
  const spec = { former: 53, redPct: 36, plies: 4, depth: 6, signal: 'search' };
  const explain = (opt, black=false) => Array.from(run('explainEstimate(' + JSON.stringify(opt) + ',' + black + ')'));
  assert.match(explain(spec)[0], /下降 17/);
  assert.match(explain(spec,true)[0], /上升 17/);
  assert.match(explain(spec)[1], /快算至 6 手/);
  assert.equal(explain({...spec, plies:0})[0], '当前局势');
  assert.equal(explain({...spec, former:undefined})[0], '当前局势');
  assert.match(explain({...spec, signal:'draw'})[1],/守和/);
  assert.match(explain({...spec, signal:'attack'})[1],/杀棋机会/);
  assert.match(explain({...spec, signal:'ending'})[1],/残局库/);
  assert.match(explain({...spec, redPct:99, signal:'ending', finishIn:25},true)[1],/红方.*25 手/);
  assert.match(explain({...spec, redPct:1, signal:'ending', finishIn:8})[1],/黑方.*8 手/);
  assert.match(explain({...spec, signal:'static',depth:0})[1],/暂按盘面/);
});
