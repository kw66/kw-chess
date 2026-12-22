// Exhibition matches and read-only replay of local tournament files.
function showArena() {
  const names = {search:'弈衡 · 搜索',attack:'赤锋 · 进攻',center:'守中 · 控线'};
  const selector = (id,initial) => `<select aria-label="${id} 方棋手" id="${id}">${Object.entries(names).map(([key,name])=>`<option value="${key}" ${initial===key?'selected':''}>${name}</option>`).join('')}</select>`;
  app.innerHTML = `<main class="arena shell is-playing">
    <header class="mast"><button class="back" id="leave">${icon('back')}首页</button>
      <strong>AI 棋圣大赛</strong>${toolsBar(true)}</header>
    <div class="arena-grid">
      <div class="theater">
        <iframe title="比赛棋盘" tabindex="-1" src="./index-legacy.html?spectate&mode=kw"></iframe>
        <div class="transport">
          <button id="prev" aria-label="上一手">上一手</button>
          <button id="playback" aria-label="自动复盘">播放</button>
          <input id="seek" type="range" aria-label="复盘进度" min="0" max="0" value="0">
          <button id="next" aria-label="下一手">下一手</button>
        </div>
      </div>
      <aside>
        <div class="arena-heading"><span id="phase">双局表演赛</span><select id="mode" aria-label="比赛规则"><option value="kw">七魂全开</option><option value="classic">传统象棋</option></select></div>
        <div class="vs">${selector('A','search')}<b>对</b>${selector('B','attack')}</div>
        <div class="duel"><span id="nameA"></span><strong id="score"></strong><span id="nameB"></span></div>
        <div class="games"><button id="g0">第一局</button><button id="g1">第二局</button><span id="ply"></span></div>
        <div id="verdict" role="status"></div>
        <ol id="moves"></ol>
        <div class="contest-controls"><button class="action" id="run">开始比赛</button><button id="fresh">重新配对</button></div>
        <div class="contest-controls"><button id="save">导出棋谱</button><button id="load">导入复盘</button>
          <input type="file" accept=".json" hidden></div>
        <p class="note">双方各执红一次，胜得 1 分，和得 0.5 分。相同局面出现三次或满 160 手判和。内置棋手供试赛，外部 AI 可用本地裁判接入。</p>
      </aside>
    </div>
  </main>`;
  const root=app.querySelector('.arena'), $=s=>root.querySelector(s);
  let engine, matches, players, running=false, view=0, cursor=0, timer, worker, version=0, replay=false;
  let playing=false;
  const frame=$('iframe');
  const live=()=>matches[matches.length-1];
  function stop(){
    version++;
    running=playing=false;
    clearTimeout(timer);
    worker?.terminate();
    worker=null;
  }
  function init(){
    stop();
    engine=createXiangqi('?mode='+$('#mode').value);
    matches=[createMatch(engine)];
    players=['A','B'].map(id=>names[$('#'+id).value].split(' ')[0]);
    if(players[0]===players[1]) players=players.map((name,i)=>name+' '+(i?'B':'A'));
    replay=false;
    view=cursor=0;
    draw();
  }
  function record(){
    return {format:'kw-duel-1',mode:engine._MODE,players, games:matches.map((m,i)=>m.record(i,1-i))};
  }
  function boardAtCursor(){
    const m=matches[view], move=m.moves[cursor-1];
    const board=m.history[cursor]?.board || m.board;
    const lastMove=move?{fromCol:move.srcCol,fromRow:move.srcRow,toCol:move.kind==='charge'?move.col-move.dc:move.col,
      toRow:move.kind==='charge'?move.row-move.dr:move.row}:null;
    frame.contentWindow.postMessage({type:'game-command',command:'position',board,lastMove},'*');
  }
  frame.onload=boardAtCursor;
  function draw(){
    boardAtCursor();
    const m=matches[view], end=m.result;
    const {games}=record(), score=matchScores(games);
    const done=matches.length===2 && live().result;
    const started=replay||running||matches[0].moves.length>0;
    $('#nameA').textContent=players[0]+' · '+(view?'黑':'红');
    $('#nameB').textContent=players[1]+' · '+(view?'红':'黑');
    $('#score').textContent=score.join(' : ');
    $('#phase').textContent=replay?'棋谱复盘':done?'比赛结束':running?'正在比赛':started?'已暂停':'双局表演赛';
    $('#ply').textContent=cursor+' / '+m.moves.length+' 手';
    $('#seek').max=m.moves.length;
    $('#seek').value=cursor;
    $('#playback').textContent=playing?'暂停':'播放';
    $('#playback').disabled=running||!m.moves.length;
    $('#prev').disabled=!cursor;
    $('#next').disabled=cursor===m.moves.length;
    $('#g1').disabled=matches.length===1;
    for(let i=0;i<2;i++) $('#g'+i).setAttribute('aria-pressed',view===i);
    for(const s of ['#A','#B','#mode']) $(s).disabled=started;
    $('.vs').hidden=replay;
    const turn=cursor%2===0?'红':'黑';
    const outcome=end ? ((end.winner ? (end.winner==='red'?'红':'黑')+'方胜':'和棋')+' · '+end.reason) : '';
    const verdict=done ? (score[0]===score[1]?'总分战平':players[Number(score[1]>score[0])]+' 赢得比赛') : '';
    $('#verdict').textContent=cursor<m.moves.length?'复盘 · 轮到'+turn+'方':end ? [outcome,verdict].filter(Boolean).join(' ｜ ') : turn+'方'+(cursor?'行棋':'先行');
    $('#run').textContent=running?'暂停比赛':done||replay?'跳到末手':started?'继续比赛':'开始比赛';
    $('#run').disabled=!!(done||replay) && cursor===m.moves.length;
    $('#save').disabled=!started;
    $('#moves').replaceChildren();
    for(let i=Math.max(0,cursor-5);i<cursor;i++){
      const move=m.moves[i], piece=m.history[i].board[move.srcRow][move.srcCol];
      const row=document.createElement('li');
      const pos=(c,r)=>'abcdefghi'[c]+(9-r);
      const type=(i%2 ? {H:'马',B:'象',R:'车',P:'卒',C:'炮',K:'将',A:'士'} : {H:'马',B:'相',R:'车',P:'兵',C:'炮',K:'帅',A:'仕'})[piece.type];
      const label={move:'走',eat:'吃',charge:'冲撞',stack:'叠层',explode:'自爆',merge:'合体'}[move.kind];
      row.textContent=(i+1)+'　'+(i%2?'黑':'红')+' · '+type+'　'+pos(move.srcCol,move.srcRow)+' → '+pos(move.col,move.row)+'　'+label+(move.layers>1?' ×'+move.layers:'');
      $('#moves').append(row);
    }
  }
  function step(){
    if(!running) return;
    if(live().result){
      if(matches.length===2){stop();draw();return;}
      worker?.terminate(); worker=null;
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
      draw();
      if(running) timer=setTimeout(step,m.result?1350:320);
    }
    const fallback=()=>engine.createAI().bestMoveAsync(m.board,m.turn,350,m.history,()=>token===version).then(move=>accept(findMoveIndex(list,move)));
    if(style!=='search') accept(chooseBaseline(engine,m.board,m.turn,list,style));
    else if(!window.Worker) fallback();
    else {
      try { worker??=startSearchWorker('?mode='+engine._MODE); } catch { fallback();return; }
      worker.onerror=()=>{if (token!==version) return; worker?.terminate();worker=null; fallback()};
      worker.onmessage=e=>accept(findMoveIndex(list,e.data));
      worker.postMessage({board:m.board,turn:m.turn,time:350,history:m.history});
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
  for(const key of ['#mode','#A','#B']) $(key).onchange=init;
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
      draw();
      if(playing) timer=setTimeout(advance,760);
    }
    timer=setTimeout(advance,500);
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
      const rules=createXiangqi('?mode='+data.mode);
      const loaded=data.games.map((g,i)=>{
        if(g.red!==i || g.black!==1-i || !Array.isArray(g.moves) || g.moves.length>160) throw Error();
        const match=createMatch(rules);
        for(const move of g.moves){
          const index=findMoveIndex(match.choices(),move);
          if(index<0) throw Error();
          match.play(index);
        }
        if(!match.result && ['超时','非法着法','程序错误'].includes(g.result?.reason)) match.lose(g.result.reason);
        if((g.result?.winner??null)!==(match.result?.winner??null)||g.result?.reason!==match.result?.reason) throw Error();
        return match;
      });
      if(loaded.length===2&&!loaded[0].result) throw Error();
      stop(); engine=rules; players=data.players; matches=loaded;
      view=cursor=0; replay=true; $('#mode').value=data.mode; draw();
    } catch { $('#verdict').textContent='无法读取，请选择有效的科王比赛棋谱。'; }
    file.value='';
  };
  init();
}
