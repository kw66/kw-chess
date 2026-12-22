// A read-only snapshot of one game. The live board stays mounted while reviewing.
function showReview({frames,moves,side,classic,over}) {
  const end=moves.length;
  if (!end || frames.length!==end+1 || app.querySelector('dialog[open]')) return;
  const values=frames.map(f=>side==='red'?f.lastRedPct:100-f.lastRedPct);
  const delta=i=>i ? values[i]-values[i-1] : 0;
  let swing=0;
  for(let i=1;i<=end;i++) if(Math.abs(delta(i))>Math.abs(delta(swing))) swing=i;
  const x=i=>i*300/end, y=i=>104-values[i];
  const points=values.map((_,i)=>x(i)+','+y(i)).join(' ');
  const sheet=openSheet('本局复盘',`<div class="replay">
    <iframe title="复盘棋盘" tabindex="-1" src="./index-legacy.html?spectate&mode=${classic?'classic':'kw'}&view=${side}"></iframe>
    <div class="replay-tools">
      <div class="replay-info"><span>${side==='red'?'我方执红':'我方执黑'}</span><span class="replay-index"></span></div>
      <h3 aria-live="polite"></h3>
      <div class="replay-loss"></div>
      <div class="replay-info"><span>我方局势估计</span><strong></strong></div>
      <svg viewBox="-5 0 310 108" preserveAspectRatio="none" aria-label="点击曲线跳到对应手数" class="replay-plot">
        <path d="M0 54H300" stroke="#b09166" stroke-dasharray="4 4"/>
        <polygon points="0,108 ${points} 300,108" fill="#a534171b"/>
        <polyline points="${points}" fill="none" stroke="#9f301d" stroke-width="2.25" stroke-linejoin="round"/>
        <line y1="4" y2="104" stroke="#802113"/>
        <circle r="4" stroke="white" fill="#9f301d"/>
      </svg>
      <input type="range" aria-label="复盘手数" min="0" max="${end}" value="${end}">
      <div class="replay-actions">
        <button data-step="0">开局</button><button data-skip="-1">上手</button>
        <button class="play">播放</button><button data-skip="1">下手</button><button data-step="${end}">最新</button>
      </div>
      ${swing?`<button class="swing" data-step="${swing}">跳到变化最大的一手 · 第 ${swing} 手</button>`:''}
      <small>${over?'本局结束。退出对局或重开后，复盘记录将清空。':'只显示打开时的局面，AI 会继续走棋。关闭复盘即可回到对局。'}</small>
    </div>
  </div>`);
  const get=q=>sheet.querySelector(q);
  const frame=get('iframe'), seek=get('input'), play=get('.play'), plot=get('svg.replay-plot');
  let cursor=end, timer=null;
  function position(){
    const {board,lastMove}=frames[cursor];
    frame.contentWindow?.postMessage({type:'game-command',command:'position',board,lastMove},'*');
  }
  function stop(){
    clearInterval(timer);
    timer=null;
    play.textContent=cursor===end?'重播':'播放';
  }
  function draw(i){
    cursor=Math.max(0,Math.min(end,i));
    const m=moves[cursor-1];
    seek.value=cursor;
    get('.replay-index').textContent=`第 ${cursor} / ${end} 手`;
    get('h3').textContent=m ? (m.side===side?'我方':'AI')+' · '+m.label : '开局 · 红方先行';
    get('.replay-loss').textContent=m ? (m.losses?'损失层数　'+m.losses:'双方均未损失棋子层数'):'用下方滑块查看每一步';
    get('.replay-tools strong').textContent=values[cursor]+'%'+(delta(cursor)?'  ('+(delta(cursor)>0?'+':'')+delta(cursor)+')':'');
    for(const a of ['x1','x2']) plot.querySelector('line').setAttribute(a,x(cursor));
    plot.querySelector('circle').setAttribute('cx',x(cursor));
    plot.querySelector('circle').setAttribute('cy',y(cursor));
    for(const btn of sheet.querySelectorAll('.replay-actions [data-step],.replay-actions [data-skip]')){
      btn.disabled=btn.dataset.step!==undefined ? +btn.dataset.step===cursor : +btn.dataset.skip<0?cursor===0:cursor===end;
    }
    if(cursor===end || !timer) stop();
    position();
  }
  frame.addEventListener('load',position);
  sheet.addEventListener('close',stop);
  sheet.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn) return;
    if(btn===play){
      if(timer) return stop();
      if(cursor===end) draw(0);
      play.textContent='暂停';
      timer=setInterval(()=>sheet.open?draw(cursor+1):stop(),1000);
    }else if(btn.dataset.step!==undefined || btn.dataset.skip){
      stop();
      draw(btn.dataset.skip?cursor+Number(btn.dataset.skip):Number(btn.dataset.step));
    }
  });
  seek.oninput=()=>{stop();draw(+seek.value)};
  plot.onclick=e=>{
    stop();
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(plot.getScreenCTM().inverse());
    draw(Math.round(end*pt.x/300));
  };
  draw(end);
}
