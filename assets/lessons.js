// The exercises use a 7 × 5 window on the real board. The red palace is
// visible in the king exercise, at columns 3–5 and rows 7–9 of the full game.
const drills = {
  rook:    { layout:'02R 22P 62p', target:'22', kind:'charge', path:'02 12 22 62',
    goal:'点友兵，把它推到黑卒的位置。', result:'车停在兵的身后。兵撞掉黑卒，直达右边界。' },
  horse:   { layout:'03H 23P 42p', target:'42', kind:'eat', path:'03 23 42',
    goal:'借兵再跳一次。直接点黑卒。', result:'马借兵起跳，吃掉黑卒。兵仍在原位。' },
  cannon:  { layout:'02C 22P 32B 62p', target:'62', kind:'eat', path:'02 62',
    goal:'越过紧挨的兵和相，点右侧黑卒。', result:'两枚友子合做炮架，炮越过去吃卒，炮架留在原位。' },
  pawn:    { layout:'22P 11R 32p 43b', target:'22', kind:'explode', zones:['22','32'],
    goal:'点「爆」，试试连爆能否炸到黑象。', result:'黑卒引发第二次爆炸，波及黑象。友车也被第一波炸掉了。' },
  advisor: { layout:'23A 21p 43b', target:'32', kind:'move', path:'23 32', zones:['21','41','23','43'],
    goal:'斜走至金圈，让光波同时打到卒和象。', result:'仕从落点打出四道斜波，卒和象各掉一层，同时离盘。' },
  bishop:  { layout:'14B 31p 42b 23P', target:'32', kind:'move', path:'14 32', zones:['31','33','22','42'],
    goal:'越过挡眼的兵，跳到金圈震掉两子。', result:'相跃过兵，震掉正上方的卒和右侧的象。友兵不受伤。' },
  king:    { layout:'33K 42p', target:'42', kind:'eat', path:'33 42',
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
function trialBoard(key,choice='') {
  const {config,board,source,col,row,moves}=drillPosition(key);
  const coord=m=>String(m.col-1)+String(m.row-5);
  const action=moves.find(m=>coord(m)===choice);
  const after=action ? drillEngine.applyMove(board,col,row,{...action,layers:1}).board : board;
  const win=action && action.kind===config.kind && choice===config.target;
  const pos=n=>20+40*Number(n);
  const route=config.path?.split(' ').map(([x,y])=>pos(x)+','+pos(y)).join(' ');
  const zones=(config.zones||[]).map(([x,y],i)=>{
    const s=key==='pawn'?56:18;
    return `<rect x="${pos(x)-s}" y="${pos(y)-s}" width="${s*2}" height="${s*2}" rx="3" fill="#bf311518" stroke="#b8492e" stroke-dasharray="4 3" style="animation-delay:${i*90}ms"/>`;
  }).join('');
  const path=route ? `<polyline points="${route}" fill="none" stroke="#207467" stroke-width="2.5" stroke-dasharray="5 4" />` : '';
  let buttons='';
  for(let y=0;y<5;y++) for(let x=0;x<7;x++) {
    const p=after[y+5][x+1], at=String(x)+String(y);
    const glyph=p?drillName[p.owner==='red'?p.type:p.type.toLowerCase()]:'';
    const playable=!action && moves.some(m=>coord(m)===at);
    const target=at===config.target;
    const arrived=action && p && (!board[y+5][x+1] || p.owner!==board[y+5][x+1].owner);
    const movedAway = at===source || (action?.kind==='charge' && at===choice);
    const removed = action && board[y+5][x+1] && !p && (action.kind==='explode'||!movedAway);
    const cls=[arrived?'arrived':'',p?.owner||'empty',source===at&&!action?'origin':'',playable?'can':'',target&&playable?'goal':'',removed?'gone':''].join(' ');
    const label=(p?(p.owner==='red'?'红':'黑')+glyph:'空位')+(target&&playable?'，目标':'')+'，第'+(x+1)+'列第'+(y+1)+'行';
    buttons+=`<button type="button" class="try-cell ${cls}" data-at="${at}" aria-label="${label}" ${playable?'':'disabled'}>${p?`<span>${glyph}${p.layer>1?'<small>'+p.layer+'</small>':''}</span>`:''}</button>`;
  }
  const feedback=!action?config.goal:win?config.result:'这一步可以走，但没完成目标。点「再试一次」后试试金圈。';
  return `<div class="trial ${action?'resolved':''}${win?' solved':''}" data-drill="${key}">
    <div class="trial-top"><b>${action?(win?'演练完成':'换个落点'):'试走一手'}</b>
      ${action?`<button type="button" data-at="">${icon('restart')}再试一次</button>`:key==='pawn'?'<button class="blast" type="button" data-at="22">爆</button>':'<small>棋子已选中</small>'}
    </div>
    <div class="trial-grid">
      <svg viewBox="0 0 280 200" aria-hidden="true">${practiceGrid(key)}${action&&!win?'':zones+path}</svg>
      ${buttons}
    </div>
    <div class="trial-result" role="status">${feedback}</div>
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
document.addEventListener('click',event=>{
  const button=event.target.closest('.trial button[data-at]');
  if (!button || button.disabled) return;
  const old=button.closest('.trial'), key=old.dataset.drill;
  const focus=button.matches(':focus-visible');
  old.closest('.lesson').classList.toggle('tried',!!button.dataset.at);
  const node=document.createElement('template');
  node.innerHTML=trialBoard(key,button.dataset.at);
  const next=node.content.firstElementChild;
  old.replaceWith(next);
  if (next.classList.contains('solved')) {
    const done = readDrills();
    done.add(key);
    try { localStorage.setItem(DRILL_KEY, JSON.stringify([...done])); } catch {}
    const guide = next.closest('.lessons');
    if (guide) {
      updateDrillMarks(guide, done);
      const more = nextDrill(done, key);
      const label = more ? '下一招 · '+PIECE_BY_KEY[more].name : '七招集齐';
      next.querySelector('.trial-result').insertAdjacentHTML('beforeend',
        `<button class="next-drill" data-action="guide" data-piece="${more||'base'}">${label}${icon(more?'arrow':'medal')}</button>`);
    }
  }
  if(focus) next.querySelector('button:not(:disabled)').focus({preventScroll:true});
  playStone(!!button.dataset.at);
});

// Numeric chips here use the same top-first order as the live board.
function stackGuide() {
  const chip=nums=>`<span class="mini-stone">车<span>${nums.map(n=>'<b>'+n+'</b>').join('')}</span></span>`;
  return `<div class="stack-guide" aria-label="两枚车从散叠到合体，再拆开">
    <div>${chip([1,1])}<strong>叠在一起</strong>默认走上层</div><em>合</em>
    <div>${chip([2])}<strong>合成两层</strong>可以一起走</div><em>拆 1</em>
    <div><span class="split-example">${chip([])}${chip([])}</span><strong>拆出一层</strong>原位留一层</div>
  </div>`;
}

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
  for (const b of guide.querySelectorAll('.chapters [data-piece]')) {
    const passed = done.has(b.dataset.piece);
    b.classList.toggle('learned',passed);
    b.setAttribute('aria-label',b.textContent+(passed?'，已完成':''));
  }
}

function basics(done) {
  const key = nextDrill(done) || 'horse';
  const piece = PIECE_BY_KEY[key];
  const rules = [
    ['车','横竖走直线，不能越子。'],
    ['马','走日字，马腿被挡就不能跳。'],
    ['炮','走直线，吃子须隔一枚棋子。'],
    ['相','走田字，不能过河或塞象眼。'],
    ['仕','在九宫内斜走一格。'],
    ['兵','向前一格，过河后也可横走。'],
    ['帅','在九宫内横竖走一格。将帅照面时，可直接吃掉对面未觉醒的将帅。']
  ];
  return `<div class="guide-body">
    <div class="guide-lead">
      <img src="${piece.image}" alt="">
      <div><h3>红方先走，先失将的一方负</h3>
        <p>先点己方棋子，再点落点。红点也能走。将军或没有安全落点都不会提前判负。</p></div>
    </div>
    <div class="legend intro-key"><span>可走</span><span>将帅掉层</span><span>可能失将</span><span>叠层</span></div>
    <div class="basic-moves">${rules.map(([glyph,text])=>`<div><b>${glyph}</b><span>${text}</span></div>`).join('')}</div>
    <div class="guide-start"><div><h3>棋子带星，就有新招</h3>
      <p>进入棋魂篇后，每天觉醒一种棋魂，次日 AI 也会学会。车冲撞、仕相波动、兵卒爆炸都能杀王。</p></div>
      <button class="action" data-action="guide" data-piece="${key}">${done.size===7?'再练':'试走'}${piece.title}${icon('arrow')}</button>
    </div></div>`;
}

function guide(key='base') {
  const el = app.querySelector('dialog.sheet[open]:has(.lessons)') || openSheet('棋魂图鉴','<div class="lessons"></div>');
  const content = el.querySelector('.lessons');
  const tabs = [['base','入门'],['stack','叠层'],...PIECES.map(p=>[p.key,p.name])];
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
      <p>把觉醒棋子走到己方同类上。分开的数字表示还没合体，点一下只走最上面一组。双击或点「特殊操作」，选「合」花一手合体。兵会自动合体。</p>
      <h3>合体后，可以分开走吗？</h3>
      <p>点一下整叠移动，也可以选「拆」带走几层，其余留在原位。将帅不能拆分。</p>
      <h3>吃子看这一步带了几层</h3>
      <p>进攻层数不低于守方，吃掉对手，自己不减层。反过来，进攻部分消失，守方扣掉相应层数。一层车吃两层炮，车没了，炮还剩一层。</p>
      <h3>兵卒连爆</h3>
      <p>自爆算第一轮。被炸到的觉醒兵卒下一轮一起爆，每枚只爆一次。未觉醒兵卒和其他棋子每中一次掉一层，友军也会受伤。每轮结算后，双王同轮阵亡判和，只有一方失将就立即判负。</p>
    </div>` : lesson(PIECE_BY_KEY[key]);
  if (focus) content.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  el.scrollTop = 0;
  page.scrollTop = 0;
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
  const pane=openSheet('一马两兵 · AI 来信',`<div class="letter">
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
      <div><b>AI 棋手</b><p role="status"></p></div>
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
      playAccent('explode');
    }else{
      heading.textContent='黑方应手';
      paint(after.board,{mark:dest(m)});
      playStone(true);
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
        if(blastReply)playAccent('explode');
        else playStone(true);
      }else{
        heading.textContent='第二轮 · 守住了！';
        paint(after.board,{area:rounds[1].cells,sources:rounds[1].sources});
        playAccent('explode',2);
        say('借我的卒，炸我的马！这招我记下了。豆浆还热吗？','smile');
      }
      if(keyboard)again.focus({preventScroll:true});
    },SoulStage.reduced()?0:950);
  }
  again.addEventListener('click',()=>{
    const keyboard=again.matches(':focus-visible');
    reset();playStone();
    if(keyboard)cells.get(square(5,6)).focus({preventScroll:true});
  });
  pane.addEventListener('close',()=>clearTimeout(scheduled),{once:true});
  reset();
}
