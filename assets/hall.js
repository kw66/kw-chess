let atHome = true;
let featured = 'horse';
let practiceFromStory = false;
let practice = { mode: 'kw', side: 'red' };
let soundOn = localStorage.getItem('kw_sound') !== 'off';
let audioContext;
// Pentatonic accents stay below the dry wood sound of a move.
function playAccent(skill,round=1) {
  if(!soundOn || !SceneSound.levels.effects || !audioContext || audioContext.state!=='running')return;
  const tones={arrival:[392,494,587,784],jump:[392,587],charge:[196,294],explode:[165,131],
    stack:[330,392],merge:[392,494,659],grow:[294,392,587],wave:[494,392],shoot:[247,165]};
  if(!Object.hasOwn(tones,skill))return;
  const ctx=audioContext;
  for(const [i,hz] of tones[skill].entries()){
    const at=ctx.currentTime+i*(skill==='arrival'?.126:.052);
    const osc=ctx.createOscillator(),volume=ctx.createGain();
    const duration=skill==='arrival'?.45:.14;
    osc.type=skill==='explode'||skill==='charge'?'triangle':'sine';
    osc.frequency.value=hz*(round>1?1.25:1);
    volume.gain.setValueAtTime(.0001,at);
    volume.gain.exponentialRampToValueAtTime(.038*SceneSound.levels.effects/100,at+.012);
    volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
    osc.connect(volume).connect(ctx.destination);
    osc.start(at);osc.stop(at+duration+.02);
  }
}
function playStone(capture = false) {
  if (!soundOn || !window.AudioContext || !SceneSound.levels.effects) return;
  audioContext ??= new AudioContext();
  const ctx = audioContext;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const t = ctx.currentTime;
  for (const hz of capture ? [290,650,1260] : [430,950,1750]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(hz,t);
    osc.frequency.exponentialRampToValueAtTime(hz * .65,t+.05);
    gain.gain.setValueAtTime(.065*SceneSound.levels.effects/100,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.095);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t+.1);
  }
}

const icons = {
  medal:'M8 14l-2 8 6-3 6 3-2-8M19 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-7-3 1 2 2 .4-1.5 1.5.3 2.1-1.8-1-1.8 1 .3-2.1L9 8.4l2-.4z',
  external:'M13 4h7v7m0-7L10 14m0-9H4v15h15v-6',
  scroll:'M6 20h12a2 2 0 1 0 0-4H8a2 2 0 0 0 0 4M6 18V5a2 2 0 1 0-2 2h2M4 3h12a2 2 0 0 1 2 2v11m-8-8h4m-4 4h4',
  eye:'M2 12q10-16 20 0-10 16-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  spark:'M12 2c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10C9 11 11 9 12 2Z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2',
  warning:'M12 3 2 21h20L12 3Zm0 6v5m0 3v.3',
  user:'M17 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM3 21c0-9 18-9 18 0',
  stats:'M3 4v16h18M8 16v-5m5 5V5m5 11V9',
  arrow:'M3 12h17m-7-7 7 7-7 7',
  previous:'M21 12H4m7 7-7-7 7-7',
  list:'M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  check:'m4 12 5 5L20 6',
  up:'m6 15 6-6 6 6',
  down:'m6 9 6 6 6-6',
  restart:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  undo:'M9 4 3 10l6 6M3 10h11a7 7 0 0 1 7 7v2',
  flag:'M5 21V4c6-5 9 4 15 0v10c-6 4-9-5-15 0',
  review:'M12 3a9 9 0 1 1-8.5 6M3 3v6h6m3-2v6l3 2',
  save:'M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6',
  load:'M4 18v3h16v-3M12 3v13m-5-5 5 5 5-5',
  upload:'M4 18v3h16v-3M12 16V3M7 8l5-5 5 5',
  play:'M7 4v16l13-8z',
  pause:'M8 5v14M16 5v14',
  end:'M5 5v14l10-7zM19 5v14',
  home:'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
  crown:'M4 16 2 6l6 4 4-7 4 7 6-4-2 10zM5 20h14',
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
// Use fixed, local symbols. Player-provided names are always rendered as text.
function buttonLabel(button,key,label) {
  if (button.dataset.symbol===key && button.textContent===label) return;
  button.dataset.symbol=key;
  button.innerHTML=icon(key);
  button.append(document.createTextNode(label));
}
function toolsBar(match=false) {
  return `<nav class="tools">
    <button data-action="audio" aria-label="切换全部声音" title="${soundOn?'关闭全部声音':'打开全部声音'}" aria-pressed="${soundOn}">${icon(soundOn?'sound':'mute')}</button>
    <button data-action="guide" aria-label="棋魂图鉴" title="棋魂图鉴">${icon('book')}<span>棋魂图鉴</span></button>
    ${match?'':`<button data-action="toggle-info" aria-label="设置" title="设置">${icon('settings')}<span>设置</span></button>`}
  </nav>`;
}
function masthead(title,match=false) {
  return `<header class="mast"><button class="back" data-action="${match?'exit-match':'home'}">${icon('back')}${match && (state.activeMatch !== 'practice-match' || practiceFromStory)?'剧情':'首页'}</button><strong>${title}</strong>${toolsBar(match)}</header>`;
}
function renderHome() {
  SceneSound.enter();
  const soul = PIECE_BY_KEY[featured];
  const scene = buildScenes()[state.currentScene];
  const continued = state.maxScene > 0 || state.activeMatch;
  const entries = [
    ['story',continued?'继续剧情':'剧情模式',continued ? scene.act+' · '+scene.title:'从八冠王到棋魂觉醒'],
    ['practice','自由对弈','传统象棋 · 七魂全开'],
    ['arena','AI 棋圣争霸赛','双 AI 对决 · 观战复盘']
  ];
  app.innerHTML = `<main class="hall">
    <div class="hero"><img src="${soul.image}" alt="${soul.imageAlt}"></div>
    <div class="embers" aria-hidden="true">${Array.from({length:32},(_,i)=>`<i style="left:${(i*37)%99}%;top:${(i*19)%97}%;animation-delay:-${i*.7}s"></i>`).join('')}</div>
    <header class="mast"><div class="mark"><b>王</b> KW CHESS</div>${toolsBar()}</header>
    <div class="hall-content">
      <div class="hall-title"><h1>科王象棋</h1><span>觉醒</span></div>
      <p class="motto">楚河汉界 · 七魂觉醒</p>
      <nav class="modes">${entries.map(([action,title,desc])=>`<button data-action="${action}"><i class="mode-mark">${icon(action)}</i><span><strong>${title}</strong><small>${desc}</small></span>${icon('arrow')}</button>`).join('')}</nav>
    </div>
    <div class="showcase">
      <button class="soul-name" aria-live="polite" title="打开这枚棋魂的试走棋盘" data-action="guide" data-piece="${soul.key}">${soul.title} <span>·</span> ${soul.actTitle} <em>试走${icon('next')}</em></button>
      <div class="soul-list" aria-label="切换棋魂">${PIECES.map(p=>`<button aria-label="${p.title}" aria-pressed="${p.key===featured}" data-action="feature" data-piece="${p.key}">${p.name}</button>`).join('')}</div>
    </div>
  </main>`;
  bindEvents();
}

function openSheet(title,html) {
  const el=document.createElement('dialog');
  el.className='sheet';
  el.setAttribute('aria-label',title);
  el.innerHTML=`<div class="sheet-head"><h2>${title}</h2><button aria-label="关闭" data-action="close-sheet">${icon('close')}</button></div>${html}`;
  app.append(el);
  el.onclose=()=>el.remove();
  el.addEventListener('click',e=>{
    if(e.target!==el) return;
    const r=el.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) el.close();
  });
  el.showModal();
  return el;
}
function setupPractice() {
  const row = (label,key,values)=>`<fieldset class="pick-${key}"><legend>${label}</legend>
    ${values.map(([value,name,detail])=>`<label>
      <input type="radio" name="${key}" value="${value}" ${practice[key]===value?'checked':''}>
      <span>${key==='side'?`<b aria-hidden="true">${value==='red'?'帅':'将'}</b>`:key==='mode'?icon(value==='kw'?'spark':'practice'):''}
      <strong>${name}</strong>${detail?`<small>${detail}</small>`:''}</span>
    </label>`).join('')}</fieldset>`;
  const guests=window.Worker?reviewedContestants():[];
  const picker=guests.length?`<label class="guest-choice">对弈棋手<select name="guest">
    <option value="">弈衡</option>
    ${guests.map(g=>`<option value="${escapeAttr(g.id)}">${escapeHtml(g.name)}</option>`).join('')}
  </select></label>`:'';
  const el=openSheet('自由对弈',`<form class="setup">
    ${row('棋局规则','mode',[['kw','七魂全开'],['classic','传统象棋']])}
    ${row('我的执子','side',[['red','红方先行'],['black','黑方后手']])}
    ${picker}<p>${icon('undo')}可以随时悔棋或重开，不影响剧情。</p>
    <button class="action" type="submit">开始对弈${icon('arrow')}</button></form>`);
  const select=el.querySelector('.guest-choice select');
  if(select){
    const form=el.querySelector('form');
    const sync=()=>{select.parentNode.hidden=select.disabled=form.elements.mode.value!=='kw'};
    select.value=practice.guest||'';
    form.onchange=sync;
    sync();
  }
  el.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    practice=Object.fromEntries(new FormData(e.target));
    PRACTICE_MATCH_SCENE.matchTitle=practice.mode==='kw'?'七魂全开':'传统象棋';
    el.close();
    practiceFromStory=!atHome;
    atHome=false;
    startPracticeMatch();
  };
}

const movesGuide = {
  rook:['直线冲撞','车照常横竖走。与己方非车棋子之间有空位时，点那枚友子就能把它推出去。','车停在友子前一格。散叠只推最底组。撞到己方同类就叠层，兵卒自动合体，其他棋子合体另花一手。遇其他友子停在它前面，撞敌按层数交战，也能杀王。'],
  horse:['借子连跳','走日字，也能横竖跳两格。马腿被堵照样能走。','落点上有友子，就能借它再跳，连续借力也行。点最终落点即可。遇友马还可选择叠层，吃到敌子后本手结束。'],
  cannon:['连珠炮架','炮沿空线直走。吃子时可以越过一枚棋子，也能一次越过紧挨着的几枚。','炮架不分敌我，越过后可停在空位，或吃遇到的第一个敌子。两枚棋子之间若有空位，就不能一起当炮架。'],
  pawn:['连环自爆','兵没过河也能前后左右走一格。兵叠兵自动合体，最多五层。','选兵后点「特殊操作」，看清波及范围，再点「确认自爆」。也可以双击兵选「爆」。一层炸周围八格，层数越高，正方形范围越大。只有觉醒兵卒会在下一轮连爆，每枚只爆一次。未觉醒兵卒和其他棋子每中一次掉一层，敌我都算。双王同轮阵亡判和，否则先失将的一方负。'],
  advisor:['斜线光波','斜走一格，可以离开九宫、越过河界。','移动或成功吃子后，从落点沿四条斜线伤敌。带几层就打几格，每格扣几层，可以杀王。叠层时不发波。'],
  bishop:['十字地震','斜跳两格，无视象眼，也能过河。','移动或成功吃子后，从落点向上下左右伤敌。带几层就打几格，每格扣几层，可以杀王。叠层时不发波。'],
  king:['吃子成长','在九宫里可朝八个方向走一格。每吃掉一枚敌子，自己就多一层。小心，攻击比自己厚的棋子会丢掉将帅。','不能主动出宫。被车推出宫后，只能横竖走一格。与未觉醒的敌将同列且中间无子时，可以直接飞将。']
};
function switchFeatured(key) {
  const soul = PIECE_BY_KEY[key];
  if (!soul) return;
  const mark = app.querySelector('.soul-name');
  const picture = app.querySelector('.hero img');
  if (!mark || !picture) return;
  if (featured !== key) {
    featured = key;
    mark.dataset.piece = key;
    mark.innerHTML = `${soul.title} <span>·</span> ${soul.actTitle} <em>试走${icon('next')}</em>`;
    picture.src = soul.image;
    picture.alt = soul.imageAlt;
    if (!SoulStage.reduced()) {
      picture.animate([{opacity:.25,scale:'.96'},{opacity:1,scale:'1'}],{duration:260,easing:'ease-out'});
    }
  }
  for (const b of app.querySelectorAll('.soul-list button')) {
    b.setAttribute('aria-pressed',b.dataset.piece===key);
  }
}

function handleHallAction(button) {
  const {action,piece} = button.dataset;
  switch(action) {
    case 'audio':
      soundOn=!soundOn;
      SceneSound.sync();
      localStorage.setItem('kw_sound',soundOn?'on':'off');
      for (const control of app.querySelectorAll('[data-action=audio]')) {
        control.setAttribute('aria-pressed',soundOn);
        control.title = soundOn?'关闭全部声音':'打开全部声音';
        control.innerHTML=icon(soundOn?'sound':'mute');
      }
      break;
    case 'hear-line': SceneSound.replay(button);return true;
    case 'home': atHome=true; render(); break;
    case 'feature':
      switchFeatured(piece);
      app.querySelector('.soul-list [aria-pressed=true]').focus({preventScroll:true});
      break;
    case 'story': atHome=false; render(); if(state.activeMatch) resetMatchPanel(); break;
    case 'guide': guide(piece); break;
    case 'last-letter': showLetter(); break;
    case 'practice': setupPractice(); break;
    case 'arena': showArena(); break;
    case 'close-sheet': button.closest('dialog').close(); break;
    default: return false;
  }
  playStone();
  return true;
}
