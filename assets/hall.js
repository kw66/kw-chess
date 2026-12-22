let atHome = true;
let featured = 'horse';
let practice = { mode: 'kw', time: 1200, side: 'red' };
let soundOn = localStorage.getItem('kw_sound') !== 'off';
let audioContext;
function playStone(capture = false) {
  if (!soundOn || !window.AudioContext) return;
  audioContext ??= new AudioContext();
  const ctx = audioContext;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const t = ctx.currentTime;
  for (const hz of capture ? [290,650,1260] : [430,950,1750]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(hz * .65,t+.05);
    gain.gain.setValueAtTime(.072,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.095);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t+.1);
  }
}

const icons = {
  story:'M5 4h14v15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 0v15m4-11h5m-5 4h4M5 19v2h15',
  practice:'M4 4h16v16H4zM4 9h16M4 15h16M9 4v16m6-16v16M4 4l5 5m6 6 5 5M15 9l5-5M4 20l5-5',
  arena:'M3 3l4 1 12 13-2 2L4 7zM14 20l6-6m-2 4 3 3M14 8l4-4 3-1-1 4-4 4m-6 5-5 5M4 14l6 6',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12',
  mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  next:'M8 5l7 7-7 7', back:'M15 5l-7 7 7 7', close:'M5 5l14 14M19 5 5 19'
};
function icon(key) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
}
function toolsBar(match=false) {
  return `<nav class="tools">
    <button data-action="audio" aria-label="切换音效" aria-pressed="${soundOn}">${icon(soundOn?'sound':'mute')}</button>
    <button data-action="guide">${icon('book')}棋魂图鉴</button>
    ${match?'':`<button data-action="toggle-info">${icon('settings')}设置</button>`}
  </nav>`;
}
function masthead(title,match=false) {
  return `<header class="mast"><button class="back" data-action="${match?'exit-match':'home'}">${icon('back')}${match && state.activeMatch !== 'practice-match'?'剧情':'首页'}</button><strong>${title}</strong>${toolsBar(match)}</header>`;
}
function renderHome() {
  const soul = PIECE_BY_KEY[featured];
  const scene = buildScenes()[state.currentScene];
  const continued = state.maxScene > 0 || state.activeMatch;
  const entries = [
    ['story',continued?'继续剧情':'剧情模式',continued ? scene.act+' · '+scene.title:'从八冠王到棋魂觉醒'],
    ['practice','自由对弈','传统象棋 · 七魂全开'],
    ['arena','AI 棋圣大赛','双 AI 对决 · 观战复盘']
  ];
  app.innerHTML = `<main class="hall">
    <div class="hero"><img src="${soul.image}" alt="${soul.imageAlt}"></div>
    <div class="embers" aria-hidden="true">${Array.from({length:32},(_,i)=>`<i style="left:${(i*37)%99}%;top:${(i*19)%97}%;animation-delay:-${i*.7}s"></i>`).join('')}</div>
    <header class="mast"><div class="mark"><b>王</b> KW CHESS</div>${toolsBar()}</header>
    <div class="hall-content">
      <div class="hall-title"><h1>科王象棋</h1><span>觉醒</span></div>
      <p class="motto">楚河汉界 · 七魂觉醒</p>
      <nav class="modes">${entries.map(([action,title,desc])=>`<button data-action="${action}">${icon(action)}<span><strong>${title}</strong><small>${desc}</small></span>${icon('next')}</button>`).join('')}</nav>
    </div>
    <div class="showcase">
      <button class="soul-name" data-action="guide" data-piece="${soul.key}">${soul.title} <span>·</span> ${soul.actTitle} ${icon('next')}</button>
      <div class="soul-list" aria-label="切换棋魂">${PIECES.map(p=>`<button aria-label="${p.title}" aria-pressed="${p.key===featured}" data-action="feature" data-piece="${p.key}">${p.name}</button>`).join('')}</div>
    </div>
    ${renderGameInfoPanel()}
  </main>`;
  bindEvents();
}

function openSheet(title,html) {
  const el=document.createElement('dialog');
  el.className='sheet';
  el.innerHTML=`<div class="sheet-head"><h2>${title}</h2><button aria-label="关闭" data-action="close-sheet">${icon('close')}</button></div>${html}`;
  app.append(el);
  el.onclose=()=>el.remove();
  el.onclick=e=>{ if(e.target===el && !el.matches(':hover')) el.close(); };
  el.showModal();
  return el;
}
function setupPractice() {
  const row=(label,key,values)=>`<fieldset><legend>${label}</legend>${values.map(([value,name])=>`<label><input type="radio" name="${key}" value="${value}" ${practice[key]===value?'checked':''}><span>${name}</span></label>`).join('')}</fieldset>`;
  const el=openSheet('自由对弈',`<form class="setup">
    ${row('棋局规则','mode',[['kw','七魂全开'],['classic','传统象棋']])}
    ${row('我的执子','side',[['red','红方先行'],['black','黑方后手']])}
    ${row('AI 每步思考时间','time',[[300,'快棋 · 0.3 秒'],[1200,'标准 · 1.2 秒'],[5000,'深思 · 5 秒']])}
    <p>可随时悔棋、重开。本局不计入剧情。</p>
    <button class="action">开始对弈</button></form>`);
  el.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    practice=Object.fromEntries(new FormData(e.target));
    practice.time=Number(practice.time);
    PRACTICE_MATCH_SCENE.matchTitle=practice.mode==='kw'?'七魂全开':'传统象棋';
    el.close();
    atHome=false;
    startPracticeMatch();
  };
}

const movesGuide = {
  rook:['直线冲撞','车照常横竖走。与己方非车棋子之间有空位时，点那枚友子就能把它推出去。','车停在友子前一格。被推的棋子沿直线滑到边缘，遇同类叠层，遇其他友子停下，遇敌按层数交战。撞到敌将时被推的棋子会消失，不能靠冲撞吃将。散叠只推最底下一组。'],
  horse:['借子连跳','走日字，也能横竖跳两格。马腿被堵照样能走。','落点上有友子，就能借它再跳，连续借力也行。点最终落点即可。遇友马还可选择叠层，吃到敌子后本手结束。'],
  cannon:['连珠炮架','炮沿空线直走。吃子时可以越过一枚棋子，也能一次越过紧挨着的几枚。','炮架不分敌我，越过后可停在空位，或吃遇到的第一个敌子。两枚棋子之间若有空位，就不能一起当炮架。'],
  pawn:['连环自爆','兵没过河也能前后左右走一格。兵叠兵自动合体，最多五层。','选兵后点「特殊操作」，再点「爆」。也可以双击兵打开菜单。一层炸周围八格，层数越高，正方形范围越大。范围内的兵卒接着爆，其他棋子每次掉一层，友军也会受伤。'],
  advisor:['斜线光波','斜走一格，可以离开九宫、越过河界。','移动或成功吃子后，从落点沿四条斜线伤敌。带几层就打几格，每格扣几层。叠层时不发波。'],
  bishop:['十字地震','斜跳两格，无视象眼，也能过河。','移动或成功吃子后，从落点向上下左右伤敌。带几层就打几格，每格扣几层。叠层时不发波。'],
  king:['吃子成长','在九宫里可朝八个方向走一格。每吃掉一枚敌子，自己就多一层。小心，攻击比自己厚的棋子会丢掉将帅。','不能主动出宫。被车推出宫后，只能横竖走一格。与未觉醒的敌将同列且中间无子时，可以直接飞将。']
};
function guide(key='base') {
  const el=app.querySelector('dialog.sheet[open]:has(.lessons)') || openSheet('棋魂图鉴','<div class="lessons"></div>');
  const content=el.querySelector('.lessons');
  content.innerHTML=`<div class="chapters">${[['base','入门'],['stack','叠层'],...PIECES.map(p=>[p.key,p.name])].map(([id,name])=>`<button data-action="guide" data-piece="${id}" aria-pressed="${key===id}">${name}</button>`).join('')}</div>`+
  (key==='base'?`<div class="legend intro-key"><span>可走</span><span>将帅掉层</span><span>可能失将</span><span>可以叠层</span></div>
    <h3>先吃掉对方的将或帅</h3>
    <p>红方先走，每次走一枚。点击己方棋子，再点目标。红色危险点仍能落子，但对手下一手可能直接吃掉你的将帅。</p>
    <p>车走直线，马走日，炮隔一子吃。相走田、不过河，仕在九宫走斜线。将帅在九宫横竖走一步，照面可飞将。兵向前一步，过河后还能横走。</p>
    <h3>金星标记已觉醒的棋子</h3><p>剧情首局按传统走法。首局落败或认输后，每天选一种棋魂，次日 AI 也能用上它。点上方的棋子，可以在小棋盘上试走一手。自由对弈可以直接体验全觉醒。</p>
    <p>波动和爆炸最多把将帅削到一层。要赢，还得吃掉它。</p>`:key==='stack'?`${stackGuide()}<h3>两枚叠在一起，怎么走？</h3>
    <p>把觉醒棋子走到己方同类上。分开的数字表示还没合体，单击只走最上面一组，点「特殊操作」或双击棋子，选「合」花一手合体。兵会自动合体。</p>
    <h3>合体后能一起走，也能拆开</h3><p>单击整叠移动。双击选择带走几层，其余留在原位。将帅不能拆分。</p>
    <h3>吃子看这一步带了几层</h3><p>攻击层数不低于防守层数，吃掉对方，自己不减层。反过来，进攻棋子消失，守方扣掉相应层数。例如一层车吃两层炮，车没了，炮还剩一层。</p>`:lesson(PIECE_BY_KEY[key]));
}
function handleHallAction(button) {
  const {action,piece} = button.dataset;
  switch(action) {
    case 'audio':
      soundOn=!soundOn;
      localStorage.setItem('kw_sound',soundOn?'on':'off');
      button.setAttribute('aria-pressed',soundOn);
      button.innerHTML=icon(soundOn?'sound':'mute');
      break;
    case 'home': atHome=true; render(); break;
    case 'feature':
      featured=piece;
      renderHome();
      app.querySelector('.soul-list [aria-pressed=true]').focus({preventScroll:true});
      break;
    case 'story': atHome=false; render(); if(state.activeMatch) resetMatchPanel(); break;
    case 'guide': guide(piece); break;
    case 'practice': setupPractice(); break;
    case 'arena': showArena(); break;
    case 'close-sheet': button.closest('dialog').close(); break;
    default: return false;
  }
  playStone();
  return true;
}
