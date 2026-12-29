let atHome = true;
let featured = 'horse';
let practice = { mode: 'kw', side: 'red' };
let soundOn = localStorage.getItem('kw_sound') !== 'off';
let audioContext;
// Keep the existing entrance accent separate from the board sounds.
function playAccent() {
  if(!soundOn || !SceneSound.levels.effects || audioContext?.state!=='running')return;
  const ctx=audioContext;
  for(const [i,hz] of [392,494,587,784].entries()){
    const at=ctx.currentTime+i*.126;
    const osc=ctx.createOscillator(),volume=ctx.createGain();
    osc.frequency.value=hz;
    volume.gain.setValueAtTime(.0001,at);
    volume.gain.exponentialRampToValueAtTime(.038*SceneSound.levels.effects/100,at+.012);
    volume.gain.exponentialRampToValueAtTime(.0001,at+.45);
    osc.connect(volume).connect(ctx.destination);
    osc.start(at);osc.stop(at+.47);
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
  training:'M2 12h20M17 7l5 5-5 5M7 7l-5 5 5 5M9 4h6m-6 16h6',
  swap:'M3 8h17l-4-4M21 16H4l4 4',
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
  const inClassic = !atHome && (state.activeMatch === 'match-1' || (state.activeMatch === PRACTICE_MATCH_SCENE.id && practice.mode === 'classic'));
  const guideLabel=inClassic?'走法规则':'棋魂图鉴';
  return `<nav class="tools">
    <button data-action="audio" aria-label="切换全部声音" title="${soundOn?'关闭全部声音':'打开全部声音'}" aria-pressed="${soundOn}">${icon(soundOn?'sound':'mute')}</button>
    <button data-action="guide" aria-label="${guideLabel}" title="${guideLabel}">${icon('book')}<span>${guideLabel}</span></button>
    ${match?'':`<button data-action="toggle-info" aria-label="设置" title="设置">${icon('settings')}<span>设置</span></button>`}
  </nav>`;
}
function masthead(title,match=false) {
  return `<header class="mast"><button class="back" data-action="${match?'exit-match':'home'}">${icon('back')}首页</button><strong>${title}</strong>${toolsBar(match)}</header>`;
}
// Keep a compact line, never a serialized board. Story lines follow the
// save slot. Free play has a separate slot and survives a campaign reset.
function practiceGuest(value) {
  return value?.mode === 'kw' && value.guest && typeof ChessRoster !== 'undefined'
    ? ChessRoster.get(value.guest) : undefined;
}
const GameSeat=(()=>{
  const freeKey='kw.practice.v1';
  const valid=x=>x && typeof x.line==='string' && x.line.length>0 && x.line.length<=64000 &&
    x.line.length%8===0 && /^[0-9a-z]+$/.test(x.line) && Number.isInteger(x.opening) && x.opening>=0&&x.opening<=100;
  // Leave a retired opponent's original slot untouched, even if storage is full.
  const readSlot=k=>JSON.parse(localStorage.getItem(k)||'null');
  function liveKey(){
    try{
      const v=readSlot(freeKey);
      if(!v?.guest || (v.season===2 && practiceGuest(v)))return freeKey;
    }catch{}
    return 'kw.practice.v2';
  }
  const practiceLine=v=>valid(v)&&['classic','kw'].includes(v.mode)&&['red','black'].includes(v.side);
  function free(){
    try{
      const v=readSlot(liveKey());
      if(practiceLine(v)&&(!v.guest||(v.season===2&&practiceGuest(v))))return v;
    }catch{}
  }
  function archive(){
    try{
      const v=readSlot(freeKey);
      if(practiceLine(v)&&v.mode==='kw'&&v.guest&&v.season!==2)return v;
    }catch{}
  }
  function oldReplay(){
    const v=archive();
    if(!v)return;
    const replay=MatchAlbum.rebuild(createXiangqi('?mode=kw'),v.line,v.side);
    if(!replay)return;
    replay.frames[0].lastRedPct=v.opening;
    return {...replay,guest:true,practiceGame:true,startPly:replay.moves.length};
  }
  const key=scene=>{
    const cfg=getMatchConfig(scene);
    // An unhandicapped extra game has always used this save key. Preserve
    // the key while the board uses the full evaluator.
    if (scene.day===10 && !scene.practice && cfg.mode==='kw') cfg.mode='mixed';
    const guest=scene.practice && practiceGuest(practice);
    return gameRuleParams(cfg).toString()+'|'+cfg.playerSide+'|'+(guest?'s2-'+guest.id:scene.practice?'':scene.pieceKey||'');
  };
  function get(scene) {
    if(scene?.kind!=='match')return;
    const v=scene.practice?free():state.pendingGames[scene.id];
    if(valid(v)&&v.key===key(scene)) return v;
  }
  function set(scene, data){
    if(!scene||scene.kind!=='match')return;
    const item=data?.line ? {key:key(scene),line:data.line,opening:data.opening??50}:null;
    if(item&&!valid(item))return;
    if (item && data.wdl) {
      const meter=[data.wdl.red,data.wdl.draw,data.wdl.black,data.depth||0,data.signal].join(',');
      if (MatchAlbum.resumeMeter(meter,parseInt(item.line.slice(-2),36))) item.meter=meter;
    }
    try{
      if(scene.practice){
        const slot=liveKey();
        const player=practiceGuest(practice);
        if(item)localStorage.setItem(slot,JSON.stringify({...item,mode:practice.mode,side:practice.side,
          ...(player?{guest:player.id,season:2}:{})}));
        else localStorage.removeItem(slot);
      }else{
        if(item)state.pendingGames[scene.id]=item;
        else delete state.pendingGames[scene.id];
        saveState();
      }
    }catch{
      const note=app.querySelector('#story-live-hint');
      if(note)note.textContent='浏览器暂时无法保存，离开后可能会丢失这盘棋。';
    }
  }
  function label(v) {
    const guest=v.season===2&&practiceGuest(v);
    return (guest?guest.name:v.mode==='kw'?'七魂全开':'传统象棋')+' · 执'+(v.side==='red'?'红':'黑')+' · '+v.line.length/8+' 手';
  }
  return {get,free,set,label,archive,oldReplay};
})();

function practiceProgress(free, drill) {
  const played = drill?.line.moves.length;
  const match = free && free.line.length / 8;
  if (!played) return free ? '人机对弈 · 第 ' + match + ' 手待续' : '人机对弈 · 换手练习';
  const { cursor, result } = drill.line;
  const position = cursor ? cursor + ' 手' : '开局';
  if (free) return '人机 ' + match + ' 手 · 练习 ' + position;
  return '换手练习 · ' + (result ? position + '已结束' : (cursor ? '第 ' : '') + position + '待续');
}

function renderHome() {
  SceneSound.enter();
  const soul = PIECE_BY_KEY[featured];
  const scene = buildScenes()[state.currentScene];
  const saved = GameSeat.get(scene), free = GameSeat.free();
  const continued = state.storyLine > 0 || state.maxScene > 0 || state.activeMatch;
  const story = saved ? scene.title + ' · ' + saved.line.length / 8 + ' 手' :
    continued ? Cinema.progress(scene) || scene.act + ' · ' + scene.title : '从八冠王到棋魂觉醒';
  const entries = [
    ['story', saved ? '继续对局' : continued ? '继续剧情' : '剧情模式', story],
    ['practice', '自由对弈', practiceProgress(free, TrainingRoom.savedGame())],
    ['arena','AI 棋圣争霸赛','自选对阵 · 现场解说']
  ];
  app.innerHTML = `<main class="hall">
    <div class="hero"><img src="${soul.image}" alt="${soul.imageAlt}"></div>
    <div class="embers" aria-hidden="true">${Array.from({length:32},(_,i)=>`<i style="left:${(i*37)%99}%;top:${(i*19)%97}%;animation-delay:-${i*.7}s"></i>`).join('')}</div>
    <header class="mast"><div class="mark"><b>王</b> KW CHESS</div>${toolsBar()}</header>
    <div class="hall-content">
      <div class="hall-title"><h1>科王象棋</h1><span>觉醒</span></div>
      <p class="motto">楚河汉界 · 七魂觉醒</p>
      <nav class="modes">${entries.map(([action,title,desc])=>`<button data-action="${action}"><i class="mode-mark">${icon(action)}</i><span><strong>${title}</strong><small>${desc}</small></span>${icon('arrow')}</button>`).join('')}</nav>
      <div class="hall-extra"><button data-action="trials">${icon('scroll')}残局挑战<small data-trial-total>★ ${Trials.count()} / 36</small></button>
      <button data-action="honors">${icon('medal')}成就收藏<small data-honor-total>${Honors.count()}</small></button></div>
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
// Wins, draws and losses from the local seven-soul round robin in docs/balance.md.
const quickResults = {
  story: [16, 0, 0, '大肥鱼本轮全胜。和你对弈时，她还会趁你思考预判下一手。'],
  astra: [10, 0, 6, 'GPT 和 Claude 并列第二。对付 GPT，先看清马能借哪些棋子连跳。'],
  opus: [10, 0, 6, 'Claude 和 GPT 并列第二。王旁有兵时，留意对方能否引发连爆。'],
  deepseek: [1, 3, 12, '初次尝试七魂全开，可以先挑战 DeepSeek。留意车的冲撞路线。'],
  doubao: [0, 3, 13, '想熟悉棋魂技能，可以从豆包开始。小心九宫附近的合体兵自爆。'],
};

function strengthGuide(mode, selected) {
  const classic = mode === 'classic';
  const current = selected && quickResults[selected];
  const summary = classic ? '大肥鱼 · 传统象棋' : current
    ? `快棋 ${current[0]}胜 ${current[1]}和 ${current[2]}负`
    : '五位 AI 快棋战绩';
  const hint = classic
    ? '大肥鱼有开局库和残局库。先守住中路，兑子前想好残局怎么下。'
    : current?.[3];
  const points = ([w,d]) => w + d / 2;
  const board = classic ? '' : ChessRoster.arena.slice()
    .sort((a,b)=>points(quickResults[b.id])-points(quickResults[a.id]))
    .map(p=>{
      const row=quickResults[p.id];
      return `<tr${p.id===selected?' class="picked"':''}><th scope="row">${p.name}</th>
        <td>${row[0]}</td><td>${row[1]}</td><td>${row[2]}</td><td>${points(row)}</td></tr>`;
    }).join('');
  return `<details class="ai-guide">
    <summary>${icon('stats')}<span>AI 棋力参考</span><b>${summary}</b>${icon('down')}</summary>
    <div>${classic
      ? '传统象棋只有大肥鱼参战。她会在你思考时预判下一手。想慢慢推演，可在换手练习中点「提示一步」。'
      : `<table aria-label="七魂全开快棋成绩"><thead><tr><th scope="col">棋手</th><th>胜</th><th>和</th><th>负</th><th>积分</th></tr></thead><tbody>${board}</tbody></table>
        七魂全开快棋，每手 0.5 秒。每对棋手用两种开局换边下 4 盘。胜 1 分，和 0.5 分。人机对弈每手最多 3 秒，表现可能不同。`}</div>
  </details>${hint ? `<div class="opponent-tip">${hint}</div>` : ''}`;
}

function revealStrength(event) {
  const guide=event.target;
  if (guide.open && guide.matches('.ai-guide') && guide.isConnected) {
    guide.scrollIntoView({block:'nearest'});
  }
}

function setupPractice() {
  const row = (label,key,values)=>`<fieldset class="pick-${key}"><legend>${label}</legend>
    ${values.map(([value,name])=>`<label>
      <input type="radio" name="${key}" value="${value}" ${practice[key]===value?'checked':''}>
      <span>${key==='side'?`<b aria-hidden="true">${value==='red'?'帅':'将'}</b>`:icon(value==='kw'?'spark':'practice')}
      <strong>${name}</strong></span>
    </label>`).join('')}</fieldset>`;
  const saved=GameSeat.free(), archive=GameSeat.archive(), drill=TrainingRoom.savedGame();
  const picker=window.Worker?`<fieldset class="pick-player"><legend>选择对手</legend>
    ${[ChessRoster.story,...ChessRoster.list].map(p=>`<label>
      <input type="radio" name="guest" value="${p===ChessRoster.story?'':p.id}" ${(practiceGuest(practice)||ChessRoster.story)===p?'checked':''}>
      <span title="${p.edition}">${ChessRoster.face(p)}<strong>${p.name}</strong></span>
    </label>`).join('')}</fieldset>`:'';
  const resume=(kind,detail)=>`<button type="button" class="resume-seat" data-resume="${kind}">${icon('review')}<span>${kind==='match'?'继续对弈':drill.line.result?'回看练习':'继续练习'}<small>${detail}</small></span>${icon('arrow')}</button>`;
  const el=openSheet('自由对弈',`<form class="setup free-setup">
    <div class="play-ways" role="group" aria-label="对弈方式">
      <button type="button" data-way="match" aria-pressed="true">${icon('practice')}人机对弈</button>
      <button type="button" data-way="study" aria-pressed="false">${icon('training')}换手练习</button>
    </div>
    <div class="way-note"><span></span>${BoardAssist.previewSwitch()}</div>
    ${saved?resume('match',GameSeat.label(saved)):''}
    ${drill?resume('study',(drill.mode==='kw'?'七魂全开':'传统象棋')+' · '+(drill.line.cursor?'第 '+drill.line.cursor+' 手':'开局')):''}
    ${row('棋局规则','mode',[['kw','七魂全开'],['classic','传统象棋']])}
    <section data-pane="match">
      ${row('我的执子','side',[['red','红方先行'],['black','黑方后手']])}
      ${picker}
      ${archive?'<button type="button" class="resume-seat old-score">'+icon('review')+'<span>回看旧局<small>'+GameSeat.label(archive)+' · 仅复盘</small></span>'+icon('arrow')+'</button>':''}
    </section>
    <section data-pane="study" hidden>
      <div class="pick-seats">
        <button type="button" data-pick="red"></button>
        <button type="button" class="flip-seats" aria-label="交换红黑棋手">${icon('swap')}</button>
        <button type="button" data-pick="black"></button>
      </div>
    </section>
    <div class="free-guide"></div>
    <div data-pane="match">${SceneSound.picker(false)}</div>
    <button class="action" type="submit"></button></form>`);
  el.addEventListener('toggle',revealStrength,true);
  const form=el.querySelector('form'), seats=form.querySelector('.pick-player');
  let study=false;
  const pair={red:'human',black:'human'};
  const mode=()=>form.elements.mode.value;
  function sync(){
    for(const b of form.querySelectorAll('[data-way]')) b.setAttribute('aria-pressed',String(study===(b.dataset.way==='study')));
    for(const b of form.querySelectorAll('[data-pane],[data-resume]')) b.hidden=study!==((b.dataset.pane||b.dataset.resume)==='study');
    form.querySelector('.way-note > span').textContent=study
      ? '点头像换人，可双人轮流下或让 AI 自弈。'
      : 'AI 每手最多 3 秒，可悔棋和复盘。';
    if(seats) seats.hidden=seats.disabled=study||mode()!=='kw';
    const guest=seats && !seats.hidden && form.elements.guest.value;
    const audio=form.querySelector('.match-audio');
    if(!study && !!guest!==audio.querySelector('select').hasAttribute('data-guest-voice'))
      audio.outerHTML=SceneSound.picker(!!guest);
    if(study){
      const list=TrainingRoom.roster(mode());
      for(const b of form.querySelectorAll('[data-pick]')){
        const side=b.dataset.pick, label=side==='red'?'红方':'黑方';
        const p=list.find(p=>p.id===pair[side])||list[0];
        pair[side]=p.id;
        b.setAttribute('aria-label',label+'棋手 · '+p.name+'，点击换人');
        b.innerHTML=ChessRoster.face(p)+`<span><small>${label}</small><b>${p.name}</b></span>`+icon('down');
      }
    }
    const guide=form.querySelector('.free-guide');
    const key=mode()+':'+(study?'study':guest||'story');
    if(guide.dataset.key!==key){
      const expanded=!!guide.querySelector('details[open]');
      guide.dataset.key=key;
      guide.innerHTML=strengthGuide(mode(),study?null:guest||'story');
      if(expanded) guide.querySelector('details').open=true;
    }
    form.querySelector('[type=submit]').innerHTML=(study?'开始练习':'开始对弈')+icon('arrow');
  }
  for(const b of form.querySelectorAll('[data-way]')) b.onclick=()=>{
    study=b.dataset.way==='study';
    sync();
  };
  for(const b of form.querySelectorAll('[data-pick]')) b.onclick=()=>{
    const side=b.dataset.pick;
    TrainingRoom.pickSeat(mode(),side,pair[side],id=>{pair[side]=id;sync();});
  };
  form.querySelector('.flip-seats').onclick=()=>{
    [pair.red,pair.black]=[pair.black,pair.red];
    sync();
  };
  form.addEventListener('change',sync);
  sync();
  function start(value) {
    practice=value;
    PRACTICE_MATCH_SCENE.matchTitle=practice.mode==='kw'?'七魂全开':'传统象棋';
    el.close();
    atHome=false;
    startPracticeMatch();
  }
  if(saved)form.querySelector('[data-resume=match]').onclick=()=>start({mode:saved.mode,side:saved.side,guest:saved.guest});
  if(drill)form.querySelector('[data-resume=study]').onclick=()=>{el.close();TrainingRoom.open();};
  if(archive)el.querySelector('.old-score').onclick=event=>{
    const replay=GameSeat.oldReplay();
    if(!replay){
      event.currentTarget.querySelector('small').textContent='棋谱无法还原，已保留原记录。';
      return;
    }
    el.close();
    const review=showReview(replay);
    review?.addEventListener('close',()=>setupPractice(),{once:true});
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(study){
      const options={mode:mode(),controllers:{...pair},view:pair.red!=='human'&&pair.black==='human'?'black':'red'};
      const begin=()=>{el.close();TrainingRoom.open({start:options});};
      if(drill===undefined || (drill && !drill.line.moves.length && !drill.line.hasSource)) return begin();
      return askInGame('重新练习？','新局会替换上次的换手练习，保留人机对弈和剧情进度。','开始练习',begin);
    }
    const selected={mode:mode(),side:form.elements.side.value,guest:seats&&!seats.disabled?form.elements.guest.value:''};
    if(!saved)return start(selected);
    askInGame('另开一盘？','这会替换人机对弈中未下完的 '+saved.line.length/8+' 手棋，保留换手练习和剧情进度。','另开一盘',()=>{
      GameSeat.set(PRACTICE_MATCH_SCENE,null);
      start(selected);
    });
  };
}

const movesGuide = {
  rook:['直线冲撞','车照常横竖走。与己方非车棋子之间有空位时，点那枚友子就能把它推出去。','车停在友子前一格。散叠只推最底组。撞到己方同类就叠层，兵卒自动合体，其他棋子觉醒后可另花一手合体。遇其他友子停在它前面，撞敌按层数交战，也能杀王。'],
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
    case 'trials':Trials.open();break;
    case 'honors':Honors.open();break;
    case 'audio':
      soundOn=!soundOn;
      SceneSound.sync();
      Cinema.soundChanged();
      localStorage.setItem('kw_sound',soundOn?'on':'off');
      for (const control of app.querySelectorAll('[data-action=audio]')) {
        control.setAttribute('aria-pressed',soundOn);
        control.title = soundOn?'关闭全部声音':'打开全部声音';
        control.innerHTML=icon(soundOn?'sound':'mute');
      }
      break;
    case 'home': atHome=true; render(); break;
    case 'feature':
      switchFeatured(piece);
      app.querySelector('.soul-list [aria-pressed=true]').focus({preventScroll:true});
      break;
    case 'story': {const scene=buildScenes()[state.currentScene];if(GameSeat.get(scene))state.activeMatch=scene.id;atHome=false; playStone(); render(); return true;}
    case 'guide':
      if (!piece && app.querySelector('.story-game-side[data-classic="true"],.training[data-mode="classic"]')) openSheet('传统象棋 · 走法与规则',basics(readDrills(),true));
      else guide(piece);
      break;
    case 'last-letter': showLetter(); break;
    case 'practice': setupPractice(); break;
    case 'arena': showArena(); break;
    case 'close-sheet': button.closest('dialog').close(); break;
    default: return false;
  }
  playStone();
  return true;
}
