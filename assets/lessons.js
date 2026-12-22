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
const drillName = {K:'帅',R:'车',H:'马',C:'炮',A:'仕',B:'相',P:'兵',p:'卒',b:'象'};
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
function trialBoard(key,choice='') {
  const {config,board,source,col,row,moves}=drillPosition(key);
  const coord=m=>String(m.col-1)+String(m.row-5);
  const action=moves.find(m=>coord(m)===choice);
  const after=action ? drillEngine.applyMove(board,col,row,{...action,layers:1}).board : board;
  const win=action && action.kind===config.kind && choice===config.target;
  const pos=n=>20+40*Number(n);
  const paths=Array.from({length:7},(_,i)=>'M'+pos(i)+' 20v160'+(i<5?'M20 '+pos(i)+'h240':'')).join('');
  const route=config.path?.split(' ').map(([x,y])=>pos(x)+','+pos(y)).join(' ');
  const axis=key==='king'?'<path d="M100 100l80 80m0-80-80 80" stroke="#9e6435" stroke-width="1.5"/>':'';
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
    const cls=[arrived?'arrived':'',p?.owner||'empty',source===at&&!action?'origin':'',playable?'can':'',target&&playable?'goal':'',action&&board[y+5][x+1]&&!p?'gone':''].join(' ');
    const label=(p?(p.owner==='red'?'红':'黑')+glyph:'空位')+(target&&playable?'，目标':'')+'，第'+(x+1)+'列第'+(y+1)+'行';
    buttons+=`<button type="button" class="try-cell ${cls}" data-at="${at}" aria-label="${label}" ${playable?'':'disabled'}>${p?`<span>${glyph}${p.layer>1?'<small>'+p.layer+'</small>':''}</span>`:''}</button>`;
  }
  const feedback=!action?config.goal:win?config.result:'这一步可以走，但没完成目标。点「再试一次」后试试金圈。';
  return `<div class="trial ${action?'resolved':''}" data-drill="${key}">
    <div class="trial-top"><b>${action?(win?'演练完成':'换个落点'):'试走一手'}</b>
      ${action?'<button type="button" data-at="">再试一次</button>':key==='pawn'?'<button class="blast" type="button" data-at="22">爆</button>':'<small>棋子已选中</small>'}
    </div>
    <div class="trial-grid">
      <svg viewBox="0 0 280 200" aria-hidden="true"><path d="${paths}" fill="none" stroke="#a67e4e"/>${axis}${action&&!win?'':zones+path}</svg>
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
