// The exercises use a 7 × 5 window on the real board. The red palace is
// visible in the king exercise, at columns 3–5 and rows 7–9 of the full game.
const drills = {
  rook:    { layout:'02R 22P 62p', target:'22', kind:'charge',
    goal:'点友兵，把它推到黑卒的位置。', result:'车停在兵原位的左边一格。兵撞掉黑卒，占住了卒的位置。' },
  horse:   { layout:'03H 23P 42p', target:'42', kind:'eat',
    goal:'借兵再跳一次。直接点黑卒。', result:'马借兵起跳，吃掉黑卒。兵仍在原位。' },
  cannon:  { layout:'02C 22P 32B 62p', target:'62', kind:'eat',
    goal:'越过紧挨的兵和相，点右侧黑卒。', result:'两枚友子合做炮架，炮越过去吃卒，炮架留在原位。' },
  pawn:    { layout:'22P 11R 32p 43b', target:'22', kind:'explode',
    goal:'点「爆」，试试连爆能否炸到黑象。', result:'第 1 轮，红兵炸掉友车。第 2 轮，黑卒连爆，炸掉黑象。' },
  advisor: { layout:'23A 21p 43b', target:'32', kind:'move',
    goal:'斜走至金圈，让光波同时打到卒和象。', result:'仕从落点打出四道斜波，卒和象各掉一层，同时离盘。' },
  bishop:  { layout:'14B 31p 42b 23P', target:'32', kind:'move',
    goal:'越过挡眼的兵，跳到金圈震掉两子。', result:'相跃过兵，震掉正上方的卒和右侧的象。友兵不受伤。' },
  king:    { layout:'33K 42p', target:'42', kind:'eat',
    goal:'在九宫里斜走一步，吃掉黑卒。', result:'帅吃卒后长到两层。右下角的数字就是它现在的层数。' }
};

const drillEngine = createXiangqi('?mode=kw');
const drillName = {K:'帅',R:'车',H:'马',C:'炮',A:'仕',B:'相',P:'兵',p:'卒',b:'象',h:'马'};
function drillPosition(key) {
  const config=drills[key], cells=config.layout.split(' ');
  const board=drillEngine.emptyBoard();
  for (const [x,y,t] of cells) {
    board[5+Number(y)][1+Number(x)]={owner:t===t.toUpperCase()?'red':'black', type:t.toUpperCase(),layer:1,groups:[1],upgraded:true};
  }
  const source=cells[0].slice(0,2);
  const col=1+Number(source[0]), row=5+Number(source[1]);
  const moves=drillEngine.generateMoves(board,col,row).filter(m=>m.col>=1&&m.col<=7&&m.row>=5);
  return {config,board,source,col,row,moves};
}
function practiceGrid(key){
  const lines=Array.from({length:7},(_,i)=>'M'+(20+40*i)+' 20v160'+(i<5?'M20 '+(20+40*i)+'h240':'')).join('');
  const palace=key==='king'?'<path d="M100 100l80 80m0-80-80 80" stroke="#9e6435" stroke-width="1.5"/>':'';
  return '<path d="'+lines+'" fill="none" stroke="#a67e4e"/>'+palace;
}
function resolveDrill(key,choice) {
 const info=drillPosition(key);
 const {board,col,row,moves,config}=info;
 const coord=m=>String(m.col-1)+String(m.row-5);
 const hint=moves.find(m=>coord(m)===config.target&&m.kind===config.kind);
 const action=moves.find(m=>coord(m)===choice);
 const move={...action||hint,srcCol:col,srcRow:row,layers:1};
 const out=drillEngine.applyMove(board,col,row,move,true);
 const trace=MoveTrace.inspect(board,move,out);
 return {...info,coord,action,trace,win:!!action&&action===hint,after:action?out.board:board};
}
function trialBoard(key,choice='') {
  const {config,board,source,moves,coord,action,win,after,trace}=resolveDrill(key,choice);
  const x=p=>20+40*(p.col-1),y=p=>20+40*(p.row-5);
  const points=trace.kind==='charge'?[...trace.path,trace.target,...trace.push]:trace.path;
  const route=points.map(p=>x(p)+','+y(p)).join(' ');
  const zones=[...trace.wave,...trace.sources].map((p,i)=>{
    const s=p.radius?40*p.radius+16:18;
    return `<rect x="${x(p)-s}" y="${y(p)-s}" width="${s*2}" height="${s*2}" rx="4" fill="#bf311516" stroke="#b8492e" stroke-dasharray="4 3" style="animation-delay:${i*90}ms"/>`;
  }).join('');
  const path=route ? `<polyline points="${route}" fill="none" stroke="#207467" stroke-width="2.5" stroke-dasharray="5 4" />` : '';
  let buttons='';
  for(let y=0;y<5;y++) for(let x=0;x<7;x++) {
    const p=after[y+5][x+1], at=String(x)+String(y);
    const glyph=p?MatchAlbum.glyph(p):'';
    const playable=!action && moves.some(m=>coord(m)===at);
    const target=at===config.target;
    const arrived=action && p && (!board[y+5][x+1] || p.owner!==board[y+5][x+1].owner);
    const movedAway = at===source || (action?.kind==='charge' && at===choice);
    const removed = action && board[y+5][x+1] && !p && (action.kind==='explode'||!movedAway);
    const hit=removed&&trace.hits.find(h=>coord(h)===at);
    const ghost=hit?`<i class="drill-echo" data-team="${hit.owner}" data-round="${hit.round}" aria-hidden="true">${hit.name}<b>${hit.round||'−'+hit.lost}</b></i>`:'';
    const cls=[arrived?'arrived':'',p?.owner||'empty',source===at&&!action?'origin':'',playable?'can':'',target&&playable?'goal':'',removed?'gone':''].join(' ');
    const label=(p?(p.owner==='red'?'红':'黑')+glyph:hit?hit.name+(hit.round?'第 '+hit.round+' 轮':'已')+'离盘':'空位')+(target&&playable?'，目标':'')+'，第'+(x+1)+'列第'+(y+1)+'行';
    buttons+=`<button type="button" class="try-cell ${cls}" data-at="${at}" aria-label="${label}" ${playable?'':'disabled'}>${p?`<span>${glyph}${p.layer>1?'<small>'+p.layer+'</small>':''}</span>`:ghost}</button>`;
  }
  const hints={
    rook:'车自己走，兵就留在原地了。试着点一下友兵。',
    horse:'借兵再跳一次才够远。再试时，直接点黑卒。',
    cannon:'炮能一次越过两枚紧挨的棋子。瞄准右边的黑卒。',
    pawn:'要让黑卒跟着炸，得先点「爆」。',
    king:'帅得亲自吃子才会长一层。试试斜前方的黑卒。',
    advisor:'想一次打到两枚，试试两条斜线的交点。',
    bishop:'想一次震到两枚，试试黑卒正下方的落点。'
  };
  const feedback=!action?config.goal:win?config.result:hints[key];
  // Keep enough lines below the board for this drill's own longest instruction.
  const reserve = [config.goal, config.result, hints[key]].sort((a,b) => b.length - a.length)[0];
  return `<div class="trial ${action?'resolved':''}${win?' solved':''}" data-drill="${key}" data-step-at="${choice}">
    <div class="trial-top"><b>${action?(win?'演练完成':'换个落点'):'试走一手'}</b>
      ${action?`<button type="button" class="drill-replay" aria-label="重看动作" title="重看动作">${icon('play')}</button><button type="button" data-at="">${icon('restart')}再试一次</button>`:key==='pawn'?'<button class="blast" type="button" data-at="22">爆</button>':'<small>棋子已选中</small>'}
    </div>
    <div class="trial-grid">
      <svg viewBox="0 0 280 200" aria-hidden="true">${practiceGrid(key)}${action&&!win?'':zones+path}</svg>
      ${buttons}
    </div>
    <div class="trial-result" role="status" data-reserve="${reserve}"><span>${feedback}</span></div>
  </div>`;
}
function lesson(piece) {
  const [title,move,skill]=movesGuide[piece.key];
  return `<section class="lesson hands-on" aria-label="${piece.title}演练">
    ${trialBoard(piece.key)}
    <div class="technique"><div class="tech-head"><img src="${piece.image}" alt=""><h3>${piece.title} · ${title}</h3></div>
      <p>${move}</p><p>${skill}</p><div class="drill-key"><i></i>起点<i></i>可走<i></i>目标</div></div>
  </section>`;
}
// Transform a disposable copy of the starting pieces. The real controls
// already reflect the final board, even if the player immediately retries.
function runDrillMotion(root,choice) {
  if(!root.isConnected)return;
  const info=resolveDrill(root.dataset.drill,choice);
  if(!info.action)return;
  const grid=root.querySelector('.trial-grid'),f=info.trace;
  if(SoulStage.reduced()||!Element.prototype.animate)return BoardAudio.drill(f);
  grid.querySelector('.drill-flight')?.remove();
  const flight=document.createElement('div');
  flight.className='drill-flight';
  flight.setAttribute('aria-hidden','true');
  grid.append(flight);
  grid.classList.add('demonstrating');
  const tokens=new Map(),frames=[];
  const id=p=>p.row*9+p.col;
  const put=(name,c,r)=>{
    const el=document.createElement('div');el.className=name;
    el.style.gridArea=(r-4)+'/'+c;flight.append(el);return el;
  };
  for(let r=5;r<10;r++)for(let c=1;c<8;c++){
    const p=info.board[r][c];if(!p)continue;
    const el=put('drill-actor '+p.owner,c,r);
    const token=document.createElement('i');token.textContent=MatchAlbum.glyph(p);
    el.append(token);tokens.set(r*9+c,el);
  }
  const travel=(list,ms,lift,delay=0)=>{
    const p=list[0],actor=tokens.get(id(p)),keys=[];
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i];
      for(let j=i===1?0:1;j<=12;j++){
        const t=j/12,u=t<.5?2*t*t:1-2*(1-t)**2,h=4*t*(1-t)*lift;
        const x=(a.col-p.col+(b.col-a.col)*u)*100;
        const y=(a.row-p.row+(b.row-a.row)*u)*100-h;
        keys.push({transform:`translate(${x}%,${y}%) scale(${1+h*.005})`});
      }
    }
    actor.style.zIndex=3;
    frames.push(actor.animate(keys,{duration:ms,fill:'both',delay}));
  };
  const pulse=(p,delay,size=1,color='#08705b')=>{
    const el=put('drill-pulse',p.col,p.row);
    el.style.color=color;
    frames.push(el.animate([{transform:'scale(.44)',opacity:0},
      {opacity:.96,offset:.26},{transform:'scale('+size+')',opacity:0}],
      {duration:450,delay,fill:'both',easing:'ease-out'}));
  };
  let arrive=450;
  if(f.kind==='explode'){
    for(const s of f.sources)pulse(s,130+(s.round-1)*520,2*s.radius+1,'#cc4c1a');
  }else if(f.kind==='charge'){
    travel(f.path,275,0);pulse(f.target,260,1.2,'#ab4c1e');
    if(f.push.length)travel([f.target,f.push.at(-1)],423,12,367);
    arrive=790;
  }else{
    if(f.origin==='H'){
      arrive=335*(f.path.length-1);
      f.path.slice(1,-1).forEach((p,i)=>pulse(p,335*(i+1)-65,1.35));
    }
    travel(f.path,arrive,f.origin==='H'?42:f.screens.length?44:f.origin==='B'?30:0);
    f.screens.forEach((p,i)=>pulse(p,55+120*i,1.22,'#a5301c'));
    if(f.wave.length)for(const p of f.wave){
      const ring=put('drill-wave',p.col,p.row);
      ring.style.color=f.origin==='B'?'#215e88':'#863666';
      const x=(f.to.col-p.col)*100,y=(f.to.row-p.row)*100;
      frames.push(ring.animate([{transform:`translate(${x}%,${y}%) scale(.22)`,opacity:0},
       {opacity:.95,offset:.34},{opacity:0,transform:'translate(0,0) scale(.93)'}],
       {duration:411,delay:arrive-20,fill:'both'}));
    }
    pulse(f.to,arrive-75,1.18,f.growth?'#ae6311':'#006050');
  }
  for(const h of f.impact){
    const token=tokens.get(id(h));if(!token)continue;
    const delay=h.round?140+(h.round-1)*520:arrive+((h.row!==f.to.row||h.col!==f.to.col)&&f.wave.length?154:-55);
    frames.push(token.animate([{scale:'1',opacity:1},{scale:'1.09',opacity:.92,offset:.35},{scale:'.6',opacity:0}],
      {duration:250,delay,fill:'forwards'}));
  }
  BoardAudio.drill(f,flight,arrive);
  const restore=()=>{
    if(!flight.isConnected)return;
    grid.classList.remove('demonstrating');flight.remove();
  };
  Promise.all(frames.map(a=>a.finished)).then(restore,restore);
}
document.addEventListener('click',event=>{
  const again=event.target.closest('.drill-replay');
  if(again){
    const root=again.closest('.trial');
    runDrillMotion(root,root.dataset.stepAt);
    return;
  }
  const button=event.target.closest('.trial button[data-at]');
  if (!button || button.disabled) return;
  const old=button.closest('.trial'), key=old.dataset.drill;
  const focus=button.matches(':focus-visible');
  const lesson = old.closest('.lesson');
  lesson.classList.toggle('tried',!!button.dataset.at);
  lesson.querySelector('.next-drill')?.remove();
  const node=document.createElement('template');
  node.innerHTML=trialBoard(key,button.dataset.at);
  const next=node.content.firstElementChild;
  old.replaceWith(next);
  if(button.dataset.at)runDrillMotion(next,button.dataset.at);
  if (next.classList.contains('solved')) {
    const done = readDrills();
    done.add(key);
    try { localStorage.setItem(DRILL_KEY, JSON.stringify([...done])); } catch {}
    const guide = next.closest('.lessons');
    if (guide) {
      updateDrillMarks(guide, done);
      const more = nextDrill(done, key);
      const label = more ? '下一招 · '+PIECE_BY_KEY[more].name : '七招集齐';
      lesson.querySelector('.lesson-actions').insertAdjacentHTML('beforeend',
        `<button class="next-drill" data-action="guide" data-piece="${more||'base'}">${label}${icon(more?'arrow':'medal')}</button>`);
    }
  }
  if(focus) next.querySelector('button:not(:disabled)').focus({preventScroll:true});
  if(!button.dataset.at)playStone();
});

// These are the player's turns in a small practice position. The opponent passes
// between them. genAll supplies the actual actions, including the split amount.
function stackSteps(type) {
  let board = drillEngine.emptyBoard();
  for (const col of [3,4]) board[6][col]={owner:'red',type,layer:1,groups:[1],upgraded:true};
  const steps=[{board}];
  function play(kind, src, dest) {
    const move=drillEngine.genAll(board,'red').find(m=>m.row===6&&m.col===dest&&m.srcCol===src&&
      m.kind===kind&&(kind!=='move'||m.layers===1));
    const out=drillEngine.applyMove(board,src,6,move);
    steps.push({board:out.board,trace:MoveTrace.inspect(board,move,out)});
    board=out.board;
  }
  play('stack',3,4);
  if (drillEngine.canMergePiece(board[6][4])) play('merge',4,4);
  play('move',4,5);
  return steps;
}
function stackGuide(type='R', step=0) {
  const pawn=type==='P', name=pawn?'兵':'车', moves=stackSteps(type);
  const phase=pawn&&step ? step+1 : step;
  const {board}=moves[step], done=phase===3;
  const prompts=[
    '左边的'+name+'已选中。点蓝圈里的同伴，把两枚'+name+'叠在一起。',
    '两个数字分开，默认只走上面的车。现在又轮到你了，点「合为一体」，这手就用完了。',
    (pawn?'兵卒叠上去就合体，省了一手。':'双车已经合体，可以一起走了。')+'试试只动一层。',
    '拆出的一层到了右边，另一层留在原位。'+(pawn?'兵卒叠上就合，其他棋子还要再花一手。':'再试试兵卒，看看哪一步省掉了。')
  ];
  const cell=col=>{
    const p=board[6][col], target=phase===0&&col===4;
    const chips=p?.layer>1 ? p.groups.map(n=>`<i>${n}</i>`).join('') : '';
    const glyph=p ? `<span class="lab-stone">${name}<b>${chips}</b></span>` : '';
    return target ? `<button type="button" class="lab-cell lab-target" aria-label="叠到右边的${name}上" data-stack-step="1">${glyph}</button>` :
      `<div class="lab-cell${phase===0&&col===3?' lab-from':''}">${glyph}</div>`;
  };
  const commands=['点蓝圈叠子','合为一体','拆出 1 层，向右走','再试一次'];
  return `<section class="join-lab" data-kind="${type}" data-step="${step}" aria-label="叠子与合体试走">
    <div class="lab-head"><b>${done?'练成了':['叠子','合体','拆分'][phase]+' <small>第 '+(step+1)+' / '+(moves.length-1)+' 步</small>'}</b>
    <div>${['R','P'].map(t=>`<button type="button" data-stack-kind="${t}" aria-pressed="${t===type}">${t==='P'?'兵卒':'双车'}</button>`).join('')}</div></div>
    <div class="lab-track">${[3,4,5].map(cell).join('')}</div>
    <div class="lab-copy"><p aria-live="polite">${prompts[phase]}</p>
    ${phase ? `<button type="button" class="nav-btn compact primary" data-stack-step="${done?0:step+1}">${commands[phase]}</button>` : ''}
    </div></section>`;
}
document.addEventListener('click',event=>{
  const control=event.target.closest('.join-lab button');
  if(!control) return;
  const root=control.closest('.join-lab');
  const type=control.dataset.stackKind||root.dataset.kind, step=Number(control.dataset.stackStep||0);
  const keyboard=control.matches(':focus-visible');
  const template=document.createElement('template');
  template.innerHTML=stackGuide(type,step);
  const next=template.content.firstElementChild;
  root.replaceWith(next);
  if (keyboard) next.querySelector('[data-stack-step]')?.focus({preventScroll:true});
  if (!step) return;
  const trace=stackSteps(type)[step].trace;
  BoardAudio.drill(trace);
  if (!SoulStage.reduced()) {
    const stone=next.querySelectorAll('.lab-stone');
    const sliding=trace.kind!=='merge';
    const width=next.querySelector('.lab-cell').offsetWidth;
    stone[stone.length-1].animate([
      { transform:sliding?'translateX(-'+width+'px)':'scale(.82)', opacity:.72 },
      { transform:'scale(1.12)', offset:.76, filter:'brightness(1.2)'},
      { transform:'scale(1)' }
    ],{duration:420,easing:'ease-out'});
  }
  if (step===stackSteps(type).length-1) {
    try {localStorage.setItem('kw_stack_'+type,'done');} catch {}
    document.querySelector('.join-tip')?.classList.toggle('learned',stackLearned());
    updateDrillMarks(next.closest('.lessons'),readDrills());
  }
});
function stackLearned() {
  return ['R','P'].every(type=>localStorage.getItem('kw_stack_'+type)==='done');
}

// Compare damage on the same two targets. A preview always uses the real
// resolution, including the top group left on the landing square.
function rangeExample(type, layers) {
  const board=drillEngine.emptyBoard();
  const put=(x,y,p,owner='black',n=2)=>{
    board[y][x]={owner,type:p,upgraded:true,layer:n,groups:[n]};
  };
  const [x,y]=type==='P'?[4,4]:type==='A'?[3,5]:[2,6];
  put(x,y,type,'red',layers);
  const step=type==='A'?1:0;
  put(4+step,3,'C');
  put(4+2*step,2,'H');
  const move=drillEngine.genAll(board,'red').find(m=>m.srcCol===x&&m.srcRow===y&&m.col===4&&m.row===4&&
    m.layers===layers&&m.kind===(type==='P'?'explode':'move'));
  const outcome=drillEngine.applyMove(board,x,y,move,true);
  const trace=MoveTrace.inspect(board,move,outcome);
  const cells=type==='P'?outcome.explosionRounds[0].cells:trace.wave;
  return {board,cells,trace};
}
function rangeGuide(type='B', layers=2){
  const {board,cells,trace}=rangeExample(type,layers);
  const hits=trace.impact.filter(h=>h.owner==='black');
  let diagram='';
  for(let y=2;y<=6;y++) for(let x=2;x<=6;x++){
    const at=p=>p.col===x&&p.row===y;
    const target=board[y][x]?.owner==='black'?board[y][x]:null;
    const hit=hits.find(at);
    let glyph=target?MatchAlbum.glyph(target):'';
    if(x===4&&y===4) glyph=drillName[type];
    diagram+=`<div class="${cells.some(at)?'reached':''}">${glyph?`<b class="${target?'enemy':''}">${glyph}</b>`:''}
      ${hit?`<i>−${hit.lost}</i>`:''}</div>`;
  }
  const buttons=(pairs,active,attr)=>pairs.map(([v,label])=>
    `<button type="button" data-${attr}="${v}" aria-pressed="${active===v}">${label}</button>`).join('');
  const label={B:'十字地震',A:'斜线光波',P:'自爆'}[type];
  const text=layers===1?'旁边的黑炮掉一层。两格外的黑马没被打到。':
    type==='P'?'黑炮和黑马各剩一层。再中一次爆炸才会出局。':'黑炮和黑马都在范围内，各掉两层，同时出局。';
  return `<section class="range-lab" data-type="${type}" data-layers="${layers}" aria-label="试算范围与伤害">
    <div class="range-map" aria-hidden="true">${diagram}</div>
    <div><div class="range-picks">${buttons([['B','相'],['A','仕'],['P','兵']],type,'power-piece')}
      ${buttons([[1,'一层'],[2,'两层']],layers,'power-layers')}</div>
      <p>假设黑炮、黑马各有两层。</p>
      <div aria-live="polite"><strong>${label} · ${layers} 格 · 每枚扣 ${hits[0].lost} 层</strong>
        <p>${text}</p></div>
    </div>
  </section>`;
}
document.addEventListener('click',event=>{
  const btn=event.target.closest('.range-picks button');
  if(!btn||btn.getAttribute('aria-pressed')==='true')return;
  const old=btn.closest('.range-lab');
  const type=btn.dataset.powerPiece||old.dataset.type, layers=Number(btn.dataset.powerLayers||old.dataset.layers);
  const focus=btn.matches(':focus-visible');
  const template=document.createElement('template');
  template.innerHTML=rangeGuide(type,layers);
  const next=template.content.firstElementChild;
  old.replaceWith(next);
  if(focus) next.querySelector(btn.dataset.powerPiece?'[data-power-piece][aria-pressed=true]':'[data-power-layers][aria-pressed=true]').focus({preventScroll:true});
  if (!SoulStage.reduced()) {
    for (const cell of next.querySelectorAll('.reached')) {
      cell.animate([{opacity:.28},{opacity:1}],{duration:310});
    }
  }
  BoardAudio.drill(rangeExample(type,layers).trace);
});

// Lessons belong to the player on this device, independently of a story route.
const DRILL_KEY = 'kw_chess_drills_v1';

function readDrills() {
  try {
    const keys = JSON.parse(localStorage.getItem(DRILL_KEY));
    if (Array.isArray(keys)) return new Set(keys.filter(k=>Object.hasOwn(drills,k)));
  } catch {}
  return new Set();
}

function nextDrill(done, key) {
  const order = ['horse','rook','cannon','pawn','advisor','bishop','king'];
  const i = order.indexOf(key)+1;
  return order.slice(i).concat(order.slice(0,i)).find(k=>!done.has(k));
}

function updateDrillMarks(guide, done) {
  const stamp = guide.closest('.sheet').querySelector('.practice-count');
  stamp.textContent = done.size===PIECES.length ? '七招集齐' : `已练 ${done.size} / ${PIECES.length}`;
  if(guide.querySelector('.chapters [data-piece="stack"][aria-pressed="true"]')) {
    const count=['R','P'].filter(type=>localStorage.getItem('kw_stack_'+type)==='done').length;
    stamp.textContent='已练 '+count+' / 2 套';
  }
  for (const b of guide.querySelectorAll('.chapters [data-piece]')) {
    const passed = b.dataset.piece==='stack'?stackLearned():done.has(b.dataset.piece);
    b.classList.toggle('learned',passed);
    b.setAttribute('aria-label',b.textContent+(passed?'，已完成':''));
  }
}

function basics(done,classic=false) {
  const key = nextDrill(done) || 'horse';
  const piece = PIECE_BY_KEY[key];
  const rules = [
    ['车','横竖走直线，不能越子。'],
    ['马','走日字，马腿被挡就不能跳。'],
    ['炮','走直线，吃子须隔一枚棋子。'],
    ['相','走田字，不能过河或塞象眼。'],
    ['仕','在九宫内斜走一格。'],
    ['兵','向前一格，过河后也可横走。'],
    ['帅',classic?'将帅在九宫内横竖走一格。两将照面，可直接吃掉对方将帅。':'在九宫内横竖走一格。将帅照面时，可直接吃掉对面未觉醒的将帅。']
  ];
  return `<div class="guide-body">
    <div class="guide-lead">
      <img src="${classic?'./assets/story-art/q-chief.webp':piece.image}" alt="">
      <div><h3>红方先走，先失将的一方负</h3>
        <p>先点己方棋子，再点落点。红点也能走。将军或没有安全落点都不会提前判负。</p></div>
    </div>
    ${classic ? '<div class="legend intro-key classic-key"><span>可走</span><span>可能失将</span></div>' :
      '<div class="legend intro-key"><span>可走</span><span>将帅掉层</span><span>可能失将</span><span>叠层</span></div>'}
    <div class="basic-moves">${rules.map(([glyph,text])=>`<div><b>${glyph}</b><span>${text}</span></div>`).join('')}</div>
    ${classic ? '' : `<div class="guide-start"><div><h3>棋子带星，就有新招</h3>
      <p>进入棋魂篇后，每天觉醒一种棋魂，次日 AI 也会学会。车冲撞、仕相波动、兵卒爆炸都能杀王。</p></div>
      <button class="action" data-action="guide" data-piece="${key}">${done.size===7?'再练':'试走'}${piece.title}${icon('arrow')}</button>
    </div>
    <section class="guide-collection">
      <h3>图鉴演练</h3>
      <div class="drill-collection">${PIECES.map(p=>`<figure class="${done.has(p.key)?'earned':''}">
        <button type="button" data-action="guide" data-piece="${p.key}" aria-label="试走${p.title}${done.has(p.key)?'，已完成':''}">
          <img src="${p.image}" alt="">
        </button><figcaption>${p.name}</figcaption></figure>`).join('')}</div>
      <p>${done.size===PIECES.length?'七招集齐。点棋魂可以再练一遍。':'点棋魂试走，完成后点亮它。'}</p>
    </section>`}</div>`;
}

function guide(key='base') {
  const el = app.querySelector('dialog.sheet[open]:has(.lessons)') || openSheet('棋魂图鉴','<div class="lessons"></div>');
  const content = el.querySelector('.lessons');
  const tabs = [['base','入门'],['stack','合体'],...PIECES.map(p=>[p.key,p.name])];
  if (!content.children.length) {
    el.querySelector('.sheet-head h2').insertAdjacentHTML('afterend','<span class="practice-count" aria-live="polite"></span>');
    content.innerHTML = `<nav class="chapters" aria-label="选择练习">
      ${tabs.map(([id,name])=>`<button data-action="guide" data-piece="${id}">${name}</button>`).join('')}
    </nav><div class="guide-page"></div>`;
  }
  if (!tabs.some(([id])=>id===key)) key='base';
  const done = readDrills();
  for (const tab of content.querySelectorAll('.chapters button')) tab.setAttribute('aria-pressed',tab.dataset.piece===key);
  updateDrillMarks(content,done);
  const page = content.querySelector('.guide-page');
  const focus = page.contains(document.activeElement);
  page.innerHTML = key==='base' ? basics(done) : key==='stack' ? `${stackGuide()}
    <div class="stack-rules">
      <h3>叠在一起，先走谁？</h3>
      <p>觉醒棋子走到己方同类上，或被车推到同类上，就叠在了一起。数字分开时，单击只走最上面一组。下次轮到你，选中这叠子，点「特殊操作」再点「合为一体」，用一手合体。兵卒叠上就合。车推到一起的两枚未觉醒棋子只能分开走。</p>
      <h3>合体后，可以分开走吗？</h3>
      <p>单击整叠移动。想留子守家，就在「特殊操作」里选「拆出 1 层」再点落点。将帅不能拆分。</p>
      <h3>吃子看这一步带了几层</h3>
      <p>进攻层数不低于守方，吃掉对手，自己不减层。反过来，进攻部分消失，守方扣掉相应层数。一层车吃两层炮，车没了，炮还剩一层。</p>
      <h3>多一层，能打多远？</h3>
      <p>仕相走完才发波，原地合体和叠子时不发波。切换棋子和层数，看看两枚黑子各掉几层。</p>
      ${rangeGuide()}
      <h3>兵卒连爆</h3>
      <p>自爆算第一轮。被炸到的觉醒兵卒下一轮一起爆，每枚只爆一次。未觉醒兵卒和其他棋子每中一次掉一层，友军也会受伤。每轮结算后，双王同轮阵亡判和，只有一方失将就立即判负。</p>
    </div>` : lesson(PIECE_BY_KEY[key]);
  if (endgameStudies[key]) {
    const actions = document.createElement('div');
    actions.className = 'lesson-actions';
    const trial = document.createElement('button');
    trial.type = 'button';
    trial.className = 'study-entry';
    trial.dataset.study = key;
    trial.innerHTML = icon('crown')+'<span><span class="study-verb">挑战</span>残局 · '+endgameStudies[key].title+'</span>'+icon('next');
    trial.onclick = showConvoy;
    actions.append(trial);
    page.querySelector('.technique').append(actions);
  } else {
    page.querySelector('.drill-key')?.classList.add('lesson-actions');
  }
  if (focus) content.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  el.scrollTop = 0;
  page.scrollTop = 0;
  return el;
}

// The message in the epilogue. Only the lower board is visible. The black king
// remains on the full board for move generation and resolution.
function letterProblem() {
  const board=drillEngine.emptyBoard();
  for (const [x,y,t] of ['39K','40k','37h','56P','47p']) {
    board[y][x]={type:t.toUpperCase(),owner:t===t.toUpperCase()?'red':'black',layer:1,groups:[1],upgraded:true};
  }
  const moves=drillEngine.genAll(board,'red');
  const play=(board,m)=>drillEngine.applyMove(board,m.srcCol,m.srcRow,m,true);
  const answer=move=>{
    const after=play(board,move);
    for (const reply of drillEngine.genAll(after.board,'black')) {
      const result=play(after.board,reply);
      if(result.kingCaptured==='red')return {after,reply,result};
    }
    return {after};
  };
  return {board,moves,answer};
}

function showLetter() {
  const {board,moves,answer}=letterProblem();
  const pane=openSheet('一马两兵 · 大肥鱼的来信',`<div class="letter">
    <div class="trial">
      <div class="trial-top"><b>红方半场 · 七魂全开</b>
        <button type="button" class="blast" hidden>自爆</button>
        <button type="button" class="again" hidden>${icon('restart')}再摆一次</button>
      </div>
      <div class="trial-grid" aria-label="红方半场，黑将在对面九宫">
        <svg viewBox="0 0 280 200" aria-hidden="true">${practiceGrid('king')}</svg>
      </div>
    </div>
    <div class="letter-note">
      ${SceneSound.face('机','wonder')}
      <div><b>大肥鱼</b><p role="status"></p></div>
    </div></div>`);
  const grid=pane.querySelector('.trial-grid'),status=pane.querySelector('[role=status]');
  const heading=pane.querySelector('.trial-top b'),again=pane.querySelector('.again'),blast=pane.querySelector('.blast');
  const cells=new Map();
  let selected='',locked=false,scheduled;
  const square=(x,y)=>y*9+x;
  const dest=m=>square(m.col,m.row),src=m=>square(m.srcCol,m.srcRow);
  for(let y=5;y<=9;y++)for(let x=1;x<=7;x++){
    const btn=document.createElement('button');
    btn.className='try-cell';btn.type='button';
    const at=square(x,y);
    cells.set(at,btn);
    grid.append(btn);
    btn.addEventListener('click',()=>{
      if(locked)return;
      if(board[y][x]?.owner==='red'){
        selected=selected===at?'':at;
        playStone();
        paint(board);
        status.textContent=selected===''?'点红帅或红兵，救下被将军的帅。':board[y][x].type==='K'?'九宫里还有三个落点。哪个能躲过下一手？':'兵可以前后左右走一步，也可以自爆。';
        return;
      }
      attempt(moves.find(m=>src(m)===selected&&dest(m)===at));
    });
  }
  function paint(position,{mark,area=[],sources=[]}={}){
    grid.querySelectorAll('.letter-ring').forEach(node=>node.remove());
    for(const {col,row} of sources){
      const ring=document.createElement('i');
      ring.className='letter-ring';
      ring.setAttribute('aria-hidden','true');
      ring.style.left=(col-.5)*100/7+'%';
      ring.style.top=(row-4.5)*100/5+'%';
      grid.append(ring);
    }
    let fuse;
    for(const [at,btn] of cells){
      const x=at%9,y=Math.floor(at/9),p=position[y][x];
      const glyph=p?drillName[p.owner==='red'?p.type:p.type.toLowerCase()]:'';
      const option=!locked&&moves.find(m=>src(m)===selected&&dest(m)===at);
      const enabled=!locked&&(p?.owner==='red'||!!option);
      if(option?.kind==='explode')fuse=option;
      const hit=area.some(c=>square(c.col,c.row)===at);
      btn.className=['try-cell',p?.owner||'empty',enabled?'can':'',at===selected?'origin':'',at===mark?'arrived':'',hit?'hit':''].join(' ');
      btn.innerHTML=p?'<span>'+glyph+'</span>':'';
      const what=p?(p.owner==='red'?'红':'黑')+glyph:enabled?'落点':'空位';
      btn.setAttribute('aria-label',what+'，第'+x+'列第'+(y-4)+'行');
      btn.setAttribute('aria-pressed',String(at===selected));
      btn.disabled=!enabled;
    }
    blast.hidden=!fuse;
    blast.onclick=fuse?()=>attempt(fuse):null;
  }
  function say(text,mood){
    status.textContent=text;
    SceneSound.setFace(pane.querySelector('picture'),'机',mood);
  }
  function reset(){
    locked=false;selected='';again.hidden=true;
    heading.textContent='红方半场 · 七魂全开';
    say('红先。我的马正将军，你能护住帅吗？','wonder');
    paint(board);
  }
  function attempt(m){
    if(!m||locked)return;
    const keyboard=pane.querySelector(':focus-visible');
    const {after,reply,result}=answer(m);
    const rounds=after.explosionRounds;
    selected='';locked=true;
    if(rounds){
      heading.textContent='第一轮 · 红兵自爆';
      paint(rounds[0].board,{area:rounds[0].cells,sources:rounds[0].sources});
      say('咦？你的兵明明炸不到我的马……','shock');
      BoardAudio.play({key:'blast'});
    }else{
      heading.textContent='黑方应手';
      paint(after.board,{mark:dest(m)});
      BoardAudio.play({key:'take'});
      say('等一下。看看我能走哪一步？','grit');
    }
    scheduled=setTimeout(()=>{
      if(!pane.open)return;
      again.hidden=false;
      if(reply){
        const blastReply=reply.kind==='explode';
        heading.textContent='红帅失守';
        say(blastReply?'这格避开了马，却躲不开黑卒的自爆。':reply.srcCol===3?'我的马跳过来了！再想一想，怎么把它赶走？':'黑卒往前挪一步，就吃到帅啦。','wry');
        paint(result.board,{mark:dest(reply),area:result.explosionRounds?.[0].cells,sources:result.explosionRounds?.[0].sources});
        if(blastReply)BoardAudio.play({key:'blast'});
        else BoardAudio.play({key:'take'});
      }else{
        heading.textContent='第二轮 · 守住了！';
        paint(after.board,{area:rounds[1].cells,sources:rounds[1].sources});
        if(!SoulStage.reduced())BoardAudio.play({key:'blast',rate:1.09});
        say('原来你想借我的卒炸掉这匹马。上回送你的纸马还在吧？','smile');
      }
      if(keyboard)again.focus({preventScroll:true});
    },SoulStage.reduced()?0:950);
  }
  again.addEventListener('click',()=>{
    const keyboard=again.matches(':focus-visible');
    reset();playStone();
    if(keyboard)cells.get(square(5,6)).focus({preventScroll:true});
  });
  let introducing = true;
  const announce = (cue, next) => {
    if (!introducing || !pane.open) return;
    say(VoiceBook[cue][1], 'wonder');
    pane.querySelector('.letter-note b').textContent = SceneSound.byline(VoiceBook[cue][0]);
    pane.querySelector('picture').hidden = cue === 'note';
    if (!SceneSound.perform(cue, pane, next) && next) next();
  };
  function stopLetter() {
    introducing = false;
    if (['note','puzzle'].some(k => SceneSound.playhead(k) !== null)) SceneSound.stop();
    pane.querySelector('picture').hidden = false;
    pane.querySelector('.letter-note b').textContent = '大肥鱼';
  }
  pane.addEventListener('click', stopLetter, { capture: true, once: true });
  pane.addEventListener('close', () => {
    clearTimeout(scheduled);
    stopLetter();
  }, { once: true });
  reset();
  // Let the timeline suspend before speaking. A move always takes precedence.
  queueMicrotask(() => announce('note', () => announce('puzzle')));
}
