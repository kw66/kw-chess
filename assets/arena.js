// Exhibition matches and read-only replay of local tournament files.
let exhibitionAssets;
function loadExhibitionAssets() {
  return exhibitionAssets ??= Promise.all(['search-data','search-core'].map(name=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='./assets/'+name+'.js?v=board51';
    script.onload=resolve;
    script.onerror=()=>{script.remove();reject(Error('棋手载入失败'))};
    document.head.append(script);
  })));
}
function showArena() {
  SceneSound.enter(null,true);
  const names = {search:'弈衡 · 均衡',attack:'赤锋 · 压阵',center:'守中 · 仕相'};
  const selector = (id,initial) => `<select aria-label="${id} 方棋手" id="${id}">${Object.entries(names).map(([key,name])=>`<option value="${key}" ${initial===key?'selected':''}>${name}</option>`).join('')}</select>`;
  app.innerHTML = `<main class="arena shell is-playing">
    <header class="mast"><button class="back" id="leave">${icon('back')}首页</button>
      <strong>AI 棋圣争霸赛</strong>${toolsBar(true)}</header>
    <div class="arena-grid">
      <div class="theater">
        <iframe title="比赛棋盘" tabindex="-1" src="./index-legacy.html?spectate&mode=kw&ui=light2"></iframe>
        <div class="transport">
          <button id="prev" aria-label="上一手">${icon('back')}上一手</button>
          <button id="playback" aria-label="自动复盘">播放</button>
          <input id="seek" type="range" aria-label="复盘进度" min="0" max="0" value="0">
          <button id="next" aria-label="下一手">${icon('next')}下一手</button>
        </div>
      </div>
      <aside>
        <div class="arena-heading">${icon('crown')}<span id="phase">双局表演赛</span><small id="mode">七魂全开</small></div>
        <div class="vs">${selector('A','search')}<b>对</b>${selector('B','attack')}</div>
        <div class="duel">
          <div class="seat"><b id="sideA"></b><span id="nameA"></span></div>
          <strong id="score" aria-label="比赛总分"></strong>
          <div class="seat"><b id="sideB"></b><span id="nameB"></span></div>
        </div>
        <div class="games"><button id="g0">第一局</button><button id="g1">第二局</button><span id="ply"></span></div>
        <div id="verdict" role="status"></div>
        <div class="commentary-box">
          <div class="match-note">${icon('arena')}<div><strong></strong><p></p></div></div>
          <ol id="moves" aria-label="最近着法"></ol>
        </div>
        <div class="contest-controls"><button class="action" id="run">开始比赛</button><button id="fresh">${icon('restart')}重新配对</button></div>
        <div class="contest-controls"><button id="save">${icon('load')}导出棋谱</button><button id="load">${icon('upload')}导入复盘</button>
          <input type="file" accept=".json" hidden></div>
        <a class="challenge-download" href="./assets/ai-chess-challenge.zip" download>${icon('load')}下载 AI 挑战包</a>
      </aside>
    </div>
  </main>`;
  const root=app.querySelector('.arena'), $=s=>root.querySelector(s);
  let engine, matches, players, running=false, view=0, cursor=0, timer, version=0, replay=false;
  let playing=false,replayInfo=null;
  const frame=$('iframe');
  const workers=new Map();
  function closeWorkers(){
    for(const w of workers.values())w.terminate();
    workers.clear();
  }
  const rate=addReplayRate($('.games'),null);
  const live=()=>matches[matches.length-1];
  function stop(){
    version++;
    running=playing=false;
    clearTimeout(timer);
    closeWorkers();
  }
  function init(){
    stop();
    engine=createXiangqi('?mode=kw');
    $('#mode').textContent='七魂全开';
    matches=[createMatch(engine)];
    players=['A','B'].map(id=>names[$('#'+id).value].split(' ')[0]);
    if(players[0]===players[1]) players=players.map((name,i)=>name+' '+(i?'B':'A'));
    replay=false;replayInfo=null;
    view=cursor=0;
    draw();
  }
  function record(){
    const games=matches.map((m,i)=>m.record(i,1-i));
    return {format:'kw-duel-1',rules:engine.rulesVersion,mode:engine._MODE,players,games,scores:matchScores(games),...replayInfo};
  }
  function recordedTime(ply){
    if (!ply || !replayInfo) return '';
    const skip=replayInfo.openingPlies||0;
    if(ply<=skip)return '预置着法';
    const ms=replayInfo.clocks?.[view]?.[ply-skip-1];
    return ms==null?'':(ms<1000?Math.round(ms)+' 毫秒':(ms/1000).toFixed(2)+' 秒');
  }
  function boardAtCursor(duration=0){
    const m=matches[view], move=m.moves[cursor-1];
    const board=m.history[cursor]?.board || m.board;
    const lastMove=move?{fromCol:move.srcCol,fromRow:move.srcRow,toCol:move.kind==='charge'?move.col-move.dc:move.col,
      toRow:move.kind==='charge'?move.row-move.dr:move.row}:null;
    const trace=move&&BoardAssist.annotate(engine,m.history[cursor-1].board,move,board);
    BoardAssist.position(frame,board,lastMove,trace,m.history[cursor-1]?.board,
      !!(trace?.action||trace?.impact.length),duration);
  }
  frame.onload=()=>boardAtCursor();
  function draw(duration){
    boardAtCursor(duration);
    const m=matches[view], end=m.result;
    const {games}=record(), score=matchScores(games);
    const done=matches.length===2 && live().result;
    const started=replay||running||matches[0].moves.length>0;
    for(const [i,key] of ['A','B'].entries()){
      const name=$('#name'+key), side=$('#side'+key);
      const red=i===view;
      name.textContent=players[i];
      name.title=players[i];
      name.classList.toggle('long-name',players[i].length>5);
      side.textContent=red?'红':'黑';
      side.parentNode.classList.toggle('red-seat',red);
      side.parentNode.classList.toggle('on-turn',(!end||cursor<m.moves.length) && red===(cursor%2===0));
    }
    $('#score').textContent=score.join(' : ');
    $('#phase').textContent=replay?(engine.rulesVersion==='legacy'?'旧版复盘':'棋谱复盘'):done?'比赛结束':running?'正在比赛':started?'已暂停':'双局表演赛';
    $('#ply').textContent=cursor+' / '+m.moves.length+' 手';
    root.classList.toggle('live',running);
    $('.replay-rate').disabled = running || !m.moves.length;
    $('#seek').disabled = !m.moves.length;
    $('#seek').max=m.moves.length;
    $('#seek').value=cursor;
    buttonLabel($('#playback'),playing?'pause':'play',playing?'暂停':'播放');
    $('#playback').disabled=running||!m.moves.length;
    $('#prev').disabled=!cursor;
    $('#next').disabled=cursor===m.moves.length;
    $('#g1').disabled=matches.length===1;
    for(let i=0;i<2;i++) $('#g'+i).setAttribute('aria-pressed',view===i);
    for(const s of ['#A','#B']) $(s).disabled=started;
    $('.vs').hidden=replay;
    const turn=cursor%2===0?'红':'黑';
    const outcome=end ? ((end.winner ? (end.winner==='red'?'红':'黑')+'方胜':'和棋')+' · '+(end.explosionRound?`第 ${end.explosionRound} 轮`:'')+end.reason) : '';
    const leader=Number(score[1]>score[0]);
    const winner=players[leader].length>12||players[0]===players[1]?
      (leader===view?'本局执红的棋手':'本局执黑的棋手'):players[leader];
    const verdict=done ? (score[0]===score[1]?'总分战平':winner+'赢得比赛') : '';
    const currentTime=recordedTime(cursor);
    $('#verdict').textContent=cursor<m.moves.length?
      ['复盘 · 轮到'+turn+'方',currentTime].filter(Boolean).join('　'):
      end ? [outcome,verdict].filter(Boolean).join(' ｜ ') : turn+'方'+(cursor?'行棋':'先行');
    buttonLabel($('#run'),running?'pause':done||replay?'end':'play',
      running?'暂停比赛':done||replay?'跳到末手':started?'继续比赛':'开始比赛');
    $('#run').disabled=!!(done||replay) && cursor===m.moves.length;
    $('#save').disabled=!started;
    $('#moves').replaceChildren();
    $('.match-note').hidden = cursor>0;
    if(!cursor) {
      $('.match-note strong').textContent = started?'开局 · 红方先行':'两局换边';
      $('.match-note p').textContent = started?'点播放或拖动进度条回看。':'每方各执红一次，胜 1 分，和 0.5 分。';
    }
    for(let i=Math.max(0,cursor-5);i<cursor;i++){
      const move=m.moves[i], piece=m.history[i].board[move.srcRow][move.srcCol];
      const row=document.createElement('li');
      const pos=(c,r)=>'abcdefghi'[c]+(9-r);
      const type=(i%2 ? {H:'马',B:'象',R:'车',P:'卒',C:'炮',K:'将',A:'士'} : {H:'马',B:'相',R:'车',P:'兵',C:'炮',K:'帅',A:'仕'})[piece.type];
      const label={move:'走',eat:'吃',charge:'冲撞',stack:'叠层',explode:'自爆',merge:'合体'}[move.kind];
      row.className=i%2?'black-log':'red-log';
      if(recordedTime(i+1))row.title='第 '+(i+1)+' 手 · '+recordedTime(i+1);
      const dest=move.kind==='charge'?'推 '+pos(move.col,move.row):
        ['explode','merge'].includes(move.kind)?'原位':pos(move.col,move.row);
      const parts=[i+1,(i%2?'黑':'红')+type,pos(move.srcCol,move.srcRow)+' → '+dest,label+(move.layers>1?' ×'+move.layers:'')];
      for(const text of parts){
        const part=document.createElement('span');
        part.textContent=text;
        row.append(part);
      }
      $('#moves').append(row);
    }
  }
  async function step(){
    if(!running) return;
    if(live().result){
      if(matches.length===2){stop();draw();return;}
      closeWorkers();
      matches.push(createMatch(engine)); view=1; cursor=0; draw();
    }
    const m=live(), list=m.choices(), token=version;
    const id=m.turn==='red'?view:1-view;
    const style=$(id?'#B':'#A').value;
    function accept(index){
      if(token!==version||!running) return;
      m.play(index);
      cursor=m.moves.length;
      playStone(m.moves.at(-1)?.kind==='eat');
      if(m.result && view===1) stop();
      draw(m.result?740:290);
      if(running) timer=setTimeout(step,m.result?1350:320);
    }
    const failed=()=>{if(token===version){stop();draw();$('#verdict').textContent='棋手载入失败，请重新打开比赛。'}};
    const fallback=async()=>{
      try{
        await loadExhibitionAssets();
        if(token!==version)return;
        const move=await engine.createAI(style).bestMoveAsync(m.board,m.turn,350,m.history,()=>token===version,{matchLimit:engine.matchLimit});
        accept(findMoveIndex(list,move));
      }catch{failed()}
    };
    if(!window.Worker) fallback();
    else {
      let worker=workers.get(style);
      try {
        if(location.protocol==='file:')await loadExhibitionAssets();
        if(token!==version)return;
        if(!worker){
          worker=startSearchWorker('?mode=kw&exhibition='+style);
          workers.set(style,worker);
        }
      } catch { fallback();return; }
      worker.onerror=()=>{if (token!==version) return; worker.terminate();workers.delete(style); fallback()};
      worker.onmessage=e=>accept(findMoveIndex(list,e.data));
      worker.postMessage({board:m.board,turn:m.turn,time:350,history:m.history,matchLimit:engine.matchLimit});
    }
  }
  $('#run').onclick=()=>{
    if(running){stop();draw();return;}
    stop();
    if(!replay && !(matches.length===2 && live().result)) view=matches.length-1;
    cursor=matches[view].moves.length;
    if(replay||matches.length===2&&live().result){draw();return;}
    running=true;draw();step();
  };
  $('#leave').onclick=()=>{stop();renderHome()};
  $('#fresh').onclick=init;
  for(const key of ['#A','#B']) $(key).onchange=init;
  const seek=n=>{stop();cursor=Number(n);draw()};
  $('#playback').onclick=()=>{
    const paused=playing;
    stop();
    if(paused){draw();return}
    const moves=matches[view].moves;
    if(cursor===moves.length) cursor=0;
    playing=true;
    draw();
    function advance(){
      if(!playing) return;
      playStone(moves[cursor++].kind==='eat');
      playing=cursor<moves.length;
      draw(620/rate());
      if(playing) timer=setTimeout(advance,760/rate());
    }
    timer=setTimeout(advance,500/rate());
  };
  $('#prev').onclick=()=>seek(cursor-1);
  $('#next').onclick=()=>seek(cursor+1);
  $('#seek').oninput=e=>seek(e.target.value);
  for(let i=0;i<2;i++) $('#g'+i).onclick=()=>{view=i;seek(matches[i].moves.length)};
  $('#save').onclick=()=>{
    const a=document.createElement('a');
    a.download='kw-duel-'+Date.now()+'.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify(record(),null,2)],{type:'application/json'}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  };
  const file=$('input[type=file]');
  $('#load').onclick=()=>{stop();draw();file.click()};
  file.onchange=async()=>{
    try {
      const selected=file.files[0];
      if(!selected) return;
      if(selected.size>1048576) throw Error();
      const data=JSON.parse(await selected.text());
      if(data.format!=='kw-duel-1'||!['kw','classic'].includes(data.mode)||data.players?.length!==2||
        !data.players.every(s=>typeof s==='string'&&s.length<=48)||![1,2].includes(data.games?.length)) throw Error();
      const legacyReplay=data.rules===undefined || data.rules==='legacy';
      const rules=createXiangqi('?mode='+data.mode,{legacyReplay,priorSeason:data.rules==='skill-rounds-1'});
      if(!legacyReplay && data.rules!==rules.rulesVersion) throw Error();
      const loaded=data.games.map((g,i)=>{
        if(g.red!==i || g.black!==1-i || !Array.isArray(g.moves) || g.moves.length>rules.matchLimit) throw Error();
        const match=createMatch(rules);
        for(const move of g.moves){
          const index=findMoveIndex(match.choices(),move);
          if(index<0) throw Error();
          match.play(index);
        }
        if(!match.result && ['超时','非法着法','程序错误'].includes(g.result?.reason)) match.lose(g.result.reason);
        if((g.result?.winner??null)!==(match.result?.winner??null)||g.result?.reason!==match.result?.reason ||
           g.result?.explosionRound!==match.result?.explosionRound) throw Error();
        return match;
      });
      if(loaded.length===2&&!loaded[0].result) throw Error();
      const points=matchScores(loaded.map((m,i)=>m.record(i,1-i)));
      if(data.scores!==undefined&&(!Array.isArray(data.scores)||data.scores.length!==2||
        !data.scores.every((s,i)=>s===points[i])))throw Error();
      const extra={};
      if(data.timeout!==undefined){
        if(!Number.isSafeInteger(data.timeout)||data.timeout<1)throw Error();
        extra.timeout=data.timeout;
      }
      if(data.training===true)extra.training=true;
      if(data.openingPlies!==undefined){
        const n=data.openingPlies;
        if(!Number.isSafeInteger(n)||n<0||n%2||loaded.some(m=>m.moves.length<n||
          JSON.stringify(m.moves.slice(0,n))!==JSON.stringify(loaded[0].moves.slice(0,n))))throw Error();
        extra.openingPlies=n;
      }
      if(data.clocks!==undefined){
        const clocks=data.clocks;
        if(!Array.isArray(clocks)||clocks.length!==loaded.length||!extra.timeout)throw Error();
        for(const [i,a]of clocks.entries()){
          const m=loaded[i],reason=m.result?.reason;
          const fault=['超时','程序错误','非法着法'].includes(reason);
          if(!Array.isArray(a)||a.length!==m.moves.length-(extra.openingPlies||0)+Number(fault)||
            a.some((t,j)=>!Number.isFinite(t)||t<0||(t>extra.timeout&&!(reason==='超时'&&j===a.length-1))))throw Error();
        }
        extra.clocks=clocks;
      }
      stop(); replayInfo=extra;engine=rules; players=data.players; matches=loaded;
      view=cursor=0; replay=true; $('#mode').textContent=data.mode==='kw'?'七魂全开':'传统象棋'; draw();
    } catch { $('#verdict').textContent='无法读取，请选择有效的科王比赛棋谱。'; }
    file.value='';
  };
  init();
}
