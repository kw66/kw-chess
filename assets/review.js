// Playback, spectating and practice all show a position between two plies.
function setReplayCursor(input, cursor, length) {
  input.disabled = !length;
  input.max = length;
  input.value = cursor;
  input.style.setProperty('--filled', (cursor / (length || 1)) * 100 + '%');
  input.setAttribute('aria-valuetext', cursor ? `第 ${cursor} 手，共 ${length} 手` : '开局');
}

// Playback rate affects recorded moves only. Engine search time stays independent.
function addReplayRate(container, before, onChange) {
  const rates = [1, 1.5, 2, .5];
  const button = document.createElement('button');
  button.className = 'replay-rate';
  button.type = 'button';
  let index = 0;
  function update() {
    button.textContent=rates[index]+'×';
    button.title = `回放速度 ${rates[index]} 倍，点击切换`;
    button.setAttribute('aria-label',button.title);
  }
  button.onclick=()=>{
    index=(index+1)%rates.length;
    update();
    onChange?.();
  };
  update();
  container.insertBefore(button,before);
  return ()=>rates[index];
}

document.addEventListener('keydown', event=>{
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey ||
      event.target.matches('input, select, textarea, [contenteditable=true]')) return;
  const modal = app.querySelector('dialog[open]');
  const root = modal ? modal.querySelector('.replay') : app.querySelector('.arena.started:not([hidden])');
  if (!root || root.hidden) return;
  const input = root.querySelector('input[type=range]');
  const pos = Number(input.value), end=Number(input.max);
  const target = {ArrowLeft:pos-1,ArrowRight:pos+1,Home:0,End:end}[event.key];
  if (!Number.isFinite(target) || end===0) return;
  event.preventDefault();
  input.value=Math.min(end,Math.max(0,target));
  input.dispatchEvent(new Event('input'));
});

// A read-only snapshot of one game. The live board stays mounted while reviewing.
function showReview({frames,moves,side,classic,over,archived=false,highlight,day,startPly,keepsake,guest,practiceGame}) {
  const oldGame=practiceGame&&guest===true;
  const player=practiceGame&&(oldGame?{name:'旧局对手',avatar:'./assets/story-art/q-jade-rook.webp'}:
    (!classic && ChessRoster.get(guest)) || ChessRoster.story);
  const end=moves.length;
  if (!end || frames.length!==end+1 || app.querySelector('dialog[open]')) return;
  const values=frames.map(f=>side==='red'?f.lastRedPct:100-f.lastRedPct);
  const critical=Variation.target(moves,values,side);
  const delta=i=>i ? values[i]-values[i-1] : 0;
  let swing=0;
  for(let i=1;i<=end;i++) if(Math.abs(delta(i))>Math.abs(delta(swing))) swing=i;
  const x=i=>i*300/end, y=i=>104-values[i];
  const points=values.map((_,i)=>x(i)+','+y(i)).join(' ');
  const sheet=openSheet(keepsake?'成就 · '+keepsake:oldGame?'旧局复盘':archived&&day?'第 '+day+' 局 · 棋谱':'本局复盘',`<div class="replay">
    <iframe data-sound-board title="复盘棋盘" tabindex="-1" src="./index-legacy.html?spectate&mode=${classic?'classic':'kw'}&view=${side}&ui=training1"></iframe>
    <div class="replay-tools">
      <div class="replay-turn">
        <img src="./assets/story-art/q-champion.webp" alt="">
        <div><div class="replay-info"><span>${side==='red'?'我方执红':'我方执黑'}</span><span class="replay-index"></span></div>
          <h3 aria-live="polite"></h3></div>
        <button class="review-read" aria-label="听这手棋谱" title="听这手棋谱">${icon('sound')}</button>
      </div>
      <div class="replay-loss"></div>
      <div class="review-beat">
        <button class="review-trace" aria-pressed="true" title="切换棋盘上的走法标记">${icon('eye')}<span></span></button>
        <button class="review-again" aria-label="重看这手的动作">${icon('restart')}重看这手</button>
      </div>
      <div class="replay-info"><span>我方局势估计</span><strong></strong></div>
      <svg viewBox="-5 0 310 108" preserveAspectRatio="none" aria-label="点击曲线跳到对应手数" class="replay-plot">
        <defs><linearGradient id="plot-fill" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="#eab750" stop-opacity=".53"/><stop offset="1" stop-color="#eab750" stop-opacity=".06"/>
        </linearGradient></defs>
        <path d="M0 29H300M0 79H300M75 0V108M150 0V108M225 0V108" stroke="#ba9c6c" stroke-opacity=".28" stroke-width=".6"/>
        <path d="M0 54H300" stroke="#b09166" stroke-dasharray="4 4"/>
        <polygon points="0,108 ${points} 300,108" fill="url(#plot-fill)"/>
        <polyline points="${points}" fill="none" stroke="#9f301d" stroke-width="2.25" stroke-linejoin="round"/>
        ${swing?`<path d="M${x(swing)} 4V104" stroke="#226a57" stroke-dasharray="3 2"/><path d="M${x(swing)} ${y(swing)-4}l4 4-4 4-4-4z" fill="#226a57"/>`:''}
        <line y1="4" y2="104" stroke="#802113"/>
        <circle r="4" stroke="white" fill="#9f301d"/>
      </svg>
      <input type="range" aria-label="复盘手数" min="0" max="${end}" value="${end}">
      <div class="replay-actions">
        <button data-step="0">开局</button><button data-skip="-1" aria-label="上一手">${icon('back')}上手</button>
        <button class="play">播放</button><button data-skip="1" aria-label="下一手">下手${icon('next')}</button><button data-step="${end}">${over?'末手':'最新'}</button>
      </div>
      <div class="replay-extra">
      ${swing?`<button class="swing" data-step="${swing}">${icon('stats')}最大变化 · 第 ${swing} 手　${delta(swing)>0?'+':''}${delta(swing)} 点</button>`:''}
      ${highlight?`<button class="revisit" data-step="${highlight.ply}">${icon('spark')}第 ${highlight.ply} 手 · ${highlight.skill?.name||highlight.move.label}</button>`:''}
      </div>
      <div class="rewrite-row">
        ${critical?`<button type="button" class="try-critical">${icon('spark')}试走转折 · 第 ${critical} 手</button>`:''}
        <button type="button" class="try-current"></button>
      </div>
      <small>${keepsake?'这是第一次达成这项成就的棋谱。关闭即可返回收藏。':oldGame?'这盘棋已封存。回看和试走都不会改动原谱。':archived?'棋谱随剧情进度保存，改写路线会清除之后的棋谱。':over?'本局结束。退出对局或重开后，复盘记录将清空。':'只显示打开时的局面，AI 会继续走棋。关闭复盘即可回到对局。'}</small>
    </div>
  </div>`);
  const get=q=>sheet.querySelector(q);
  const frame=get('iframe'), seek=get('input'), play=get('.play'), plot=get('svg.replay-plot');
  const rules=createXiangqi('?mode='+(classic?'classic':frames[0].board.some(r=>r.some(p=>p&&!p.upgraded))?'mixed':'kw'));
  let cursor=end,timer=null,showTrace=true;
  const rate = addReplayRate(get('.sheet-head'),get('[data-action=close-sheet]'),()=>{
    if (timer) start();
  });
  function start() {
    clearInterval(timer);
    buttonLabel(play,'pause','暂停');
    timer=setInterval(()=>sheet.open?draw(cursor+1,'play'):stop(),1000/rate());
  }
  function position(motion){
    const {board,lastMove}=frames[cursor];
    const prev=frames[cursor-1],move=moves[cursor-1]?.played;
    const trace=move&&BoardAssist.annotate(rules,prev?.board,move,board);
    const show=get('.review-trace');
    show.disabled=!trace;
    const again=get('.review-again');
    again.disabled=!trace;
    again.hidden=SoulStage.reduced();
    show.setAttribute('aria-pressed',String(showTrace));
    show.querySelector('span').textContent=!trace?'走法标记':trace.title;
    show.setAttribute('aria-label',!trace?'走法标记':(showTrace?'隐藏走法 · ':'显示走法 · ')+trace.title);
    const phases=trace?Math.max(1,trace.path.length-1,trace.rounds,trace.wave.length||trace.passenger?2:1):1;
    const ms=motion==='play'?Math.min(833,395*phases)/rate():motion==='single'?Math.min(3400,540+350*phases)/rate():0;
    BoardAssist.position(frame,board,lastMove,trace,prev?.board,showTrace,ms);
  }
  function stop(){
    clearInterval(timer);
    timer=null;
    buttonLabel(play,cursor===end?'restart':'play',cursor===end?'重播':'播放');
  }
  const reader=get('.review-read');
  const rewrite=get('.try-current');
  function tryAt(ply){
    stop();MoveReader.stop();
    Variation.open(sheet,{frames,moves,classic,side,ply},()=>draw(ply));
  }
  if(critical)get('.try-critical').onclick=()=>tryAt(critical);
  rewrite.onclick=()=>tryAt(Number(rewrite.dataset.tryAt));
  function draw(i,motion){
    MoveReader.stop();
    cursor=Math.max(0,Math.min(end,i));
    const m=moves[cursor-1];
    const nearby=cursor===0 ? moves.findIndex(z=>z.side===side)+1 : m.side===side?cursor:
      cursor<end&&moves[cursor].side===side?cursor+1:cursor-1;
    rewrite.hidden=nearby===critical||nearby<1||moves[nearby-1]?.side!==side||!moves[nearby-1]?.played;
    rewrite.dataset.tryAt=nearby;
    rewrite.textContent='试走第 '+nearby+' 手';
    get('.rewrite-row').hidden=rewrite.hidden&&!critical;
    reader.hidden=!m||!soundOn||!SceneSound.levels.voice;
    setReplayCursor(seek,cursor,end);
    get('.replay-index').textContent=`第 ${cursor} / ${end} 手`;
    const opponent = m && m.side!==side;
    const portrait = get('.replay-turn img');
    const src = opponent ? player?.avatar || './assets/story-art/q-ai.webp' : './assets/story-art/q-champion.webp';
    if (portrait.getAttribute('src')!==src) portrait.src=src;
    get('.replay-turn').classList.toggle('by-ai',!!opponent);
    get('h3').textContent=m ? (m.side===side?'我方':player?.name||'AI')+' · '+m.label : '开局 · 红方先行';
    get('.replay-loss').textContent=!m ? '用下方滑块查看每一步' :
      classic ? (m.losses ? '吃掉' + m.losses.replace(/ −1/g,'') : '移子') :
      m.losses ? '损失层数　'+m.losses : '双方均未损失棋子层数';
    const estimate = get('.replay-tools strong'), swingBy = delta(cursor);
    estimate.textContent = values[cursor] + '%';
    if (swingBy) {
      const before = document.createElement('span'), change = document.createElement('span');
      before.className = 'estimate-before';
      before.textContent = values[cursor - 1] + '% → ';
      change.className = 'estimate-delta';
      change.textContent = ' ' + (swingBy > 0 ? '+' : '−') + Math.abs(swingBy) + ' 点';
      estimate.prepend(before);
      estimate.append(change);
    }
    for(const a of ['x1','x2']) plot.querySelector('line').setAttribute(a,x(cursor));
    plot.querySelector('circle').setAttribute('cx',x(cursor));
    plot.querySelector('circle').setAttribute('cy',y(cursor));
    if (highlight) get('.revisit').classList.toggle('here',cursor===highlight.ply);
    if (swing) get('.swing').classList.toggle('here',cursor===swing);
    for(const btn of sheet.querySelectorAll('.replay-actions [data-step],.replay-actions [data-skip]')){
      btn.disabled=btn.dataset.step!==undefined ? +btn.dataset.step===cursor : +btn.dataset.skip<0?cursor===0:cursor===end;
    }
    if(cursor===end || !timer) stop();
    position(motion);
  }
  frame.addEventListener('load',()=>position(startPly?'single':''));
  sheet.addEventListener('close',()=>{stop();MoveReader.stop()});
  sheet.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn) return;
    if(btn===reader){stop();SceneSound.readMove(moves[cursor-1]?.label,reader);return}
    if(btn.classList.contains('review-again')){stop();position('single');return}
    if(btn.classList.contains('review-trace')){showTrace=!showTrace;position();return}
    if(btn===play){
      if(timer) return stop();
      if(cursor===end) draw(0);
      start();
    }else if(btn.dataset.step!==undefined || btn.dataset.skip){
      stop();
      draw(btn.dataset.skip?cursor+Number(btn.dataset.skip):Number(btn.dataset.step),
        btn.dataset.skip==='1'?'play':btn.classList.contains('revisit')?'single':'');
    }
  });
  seek.oninput=()=>{stop();draw(+seek.value)};
  plot.onclick=e=>{
    stop();
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(plot.getScreenCTM().inverse());
    draw(Math.round(end*pt.x/300));
  };
  draw(startPly??highlight?.ply??end);
  return sheet;
}
