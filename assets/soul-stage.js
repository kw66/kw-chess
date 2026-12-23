// Story-only cues live outside the board. All timing and move results come from the game.
const SoulStage = (() => {
  const prefers = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const reduced = () => localStorage.getItem('kw_motion') === 'quiet' || !!prefers();
  const tint = {
    rook: '#b75229',
    horse: '#c46a19',
    cannon: '#b9482c',
    pawn: '#aa6416',
    bishop: '#326c9a',
    advisor: '#9a4b76',
    king: '#a86014',
  };
  const sayings = {
    rook: ['前排坐稳，咱们走！', '借你的力，送我一程。'],
    horse: ['再借一步！', '这回不用绕路了。'],
    cannon: ['捂好耳朵！', '排得越齐，打得越远。'],
    pawn: ['都退后，我来！', '听，第二声。'],
    advisor: ['斜角那边，交给我。', '这一步，刚好护住你。'],
    bishop: ['脚下站稳啦！', '隔着河，我也听见了。'],
    king: ['本帅亲自来。', '换顶大一号的冠。'],
  };
  function opening(scene) {
    if (scene.practice || !scene.pieceKey || reduced()) return '';
    const p = PIECE_BY_KEY[scene.pieceKey];
    return `<div class="soul-arrival" style="--spirit:${tint[p.key]}" data-soul="${p.key}">
      <div class="soul-light"></div>
      <div class="soul-emblem"><i></i><b>${p.name}</b><img src="${p.image}" alt="${p.imageAlt}"></div>
      <div class="soul-inscription"><small>第 ${scene.day} 局　·　${p.title}觉醒</small><strong>${p.actTitle}</strong>
        <span>${movesGuide[p.key][0]}</span></div>
      <button type="button" class="skip-entry" data-action="skip-entry">跳过 ${icon('next')}</button>
    </div>`;
  }
  function stageLine(scene) {
    if (scene.practice) return '';
    const p = PIECE_BY_KEY[scene.pieceKey];
    const lines = {
      rook: '都坐稳了，这就出发！',
      horse: '谁的肩膀借我踩一下？',
      cannon: '都捂好耳朵，我数到三。',
      pawn: '别看我小，记得离我远一点！',
      advisor: '九宫外面，我也能守。',
      bishop: '我过河的时候，水花可有点大。',
      king: '这回换我打头阵。',
    };
    let who = p?.title || '八冠王',
      phrase = p ? '「' + lines[p.key] + '」' : '「好久没人敢这么开局了。」';
    if (scene.day === 9) {
      who = 'AI';
      phrase = '「七种走法，我都学会了。请。」';
    }
    if (scene.day === 10) {
      who = '八冠王';
      phrase = '「少了几枚棋魂，还能赢吗？」';
    }
    const photo = p?.image || './assets/story-art/q-' + (scene.day === 9 ? 'ai' : 'champion') + '.webp';
    return `<div class="soul-voice" data-voice="${p?.key || ''}" data-intro="${escapeAttr(phrase)}">
       <picture class="cast-face"><img src="${photo}" alt=""></picture><div><b>${who}</b><span>${phrase}</span></div></div>`;
  }
  function rosterButton(scene) {
    if (scene.practice || scene.day < 2) return '';
    const config = getMatchConfig(scene);
    const label =
      scene.day === 10
        ? '我方让出 ' + config.redHandicapDisabled.length + ' 枚'
        : scene.day === 9
          ? '双方七魂全开'
          : '我方独有 · ' + PIECE_BY_KEY[scene.pieceKey].title;
    return `<button class="soul-roster" data-action="soul-roster">${icon('spark')}<b>${label}</b><span>棋魂对照</span>${icon('next')}</button>`;
  }
  function showRoster(scene) {
    const config = getMatchConfig(scene);
    const rows = PIECES.map((p) => {
      const disabled = config.redHandicapDisabled || [];
      const units = getHandicapPiecesByKey(p.key);
      const passed = units.filter((u) => disabled.includes(u.id)).length;
      const mine = config.playerUpgrades.includes(p.key),
        theirs = config.aiUpgrades.includes(p.key);
      const status = (on) => (on ? '觉醒' : '普通');
      const me = passed && mine ? units.length - passed + ' / ' + units.length : status(mine);
      return `<button class="soul-row${mine !== theirs || passed ? ' unmatched' : ''}" data-action="roster-guide" data-piece="${p.key}">
        <img src="${p.image}" alt=""><span><b>${p.title}</b><small>${movesGuide[p.key][0]}</small></span>
        <strong class="${mine ? 'on' : ''}">${me}</strong><strong class="${theirs ? 'on' : ''}">${status(theirs)}</strong>${icon('next')}</button>`;
    });
    const who = config.playerSide === 'red' ? ['红', '黑'] : ['黑', '红'];
    openSheet(
      '本局棋魂',
      `<div class="roster-list"><div class="soul-row roster-head"><b>开局配置</b><span>我 · ${who[0]}</span><span>AI · ${who[1]}</span></div>
      ${rows.join('')}<p>${scene.day === 10 ? '同类中只有一部分觉醒时，会显示觉醒数和总数。' : '带星的棋子已觉醒。'}点任意一行试走。</p></div>`,
    );
  }
  function finish(el = document.querySelector('.soul-arrival')) {
    if (!el?.isConnected) return;
    el.remove();
    postGameCommand('soul-ready');
  }
  function ready() {
    const intro = document.querySelector('.soul-arrival');
    if (!intro || intro.dataset.entered) return;
    intro.dataset.entered = '1';
    intro.classList.add('enter');
    playAccent('arrival');
    setTimeout(() => finish(intro), 2250);
  }
  function voice(data) {
    const card = document.querySelector('.soul-voice');
    if (!card) {
      if(data.awake&&data.skill)playAccent(data.skill,data.round);
      return;
    }
    const key = TYPE_TO_PIECE_KEY[data.piece],
      p = PIECE_BY_KEY[key];
    const mine = data.owner === document.querySelector('.story-game-side')?.dataset.side;
    const character = mine ? '八冠王' : 'AI';
    const skill = data.awake && p && data.skill && (data.signature||data.skill==='shoot'||(data.skill==='wave'&&data.capture));
    const actor = skill ? p.title : character;
    if (skill) playAccent(data.skill, data.round);
    if (SceneSound.respond(data, mine, key)) return;
    delete card.dataset.mood;
    delete card.dataset.mark;
    const img = skill ? p.image : './assets/story-art/q-' + (mine ? 'champion' : 'ai') + '.webp';
    let words;
    if (data.skill === 'explode')
      words = data.round > 1 ? '又响了一声！这是第' + data.round + '轮。' : '离远些，我要点火了！';
    else if (data.skill === 'merge') words = '合到一起，这回能并肩上了。';
    else if (data.skill === 'stack') words = key === 'pawn' ? '叠好了，一起走！' : '先守在一处，等机会合体。';
    else if (data.skill === 'grow') words = '本帅又长了一层。';
    else if (data.skill==='diagonal') words='九宫里的斜路，本帅也走得！';
    else if (data.skill==='back') words='往后一步，等个好机会。';
    else if (data.skill==='side') words='河还没过，我先往旁边挪挪。';
    else if (data.skill==='split') words='留个伴守家，我先走啦！';
    else if (data.skill==='jump'&&data.depth===1) words='蹩马腿？追上我再说！';
    else if (skill) words = sayings[key][data.ply % 3 === 0 ? 1 : 0];
    else if (data.check) words = mine ? '将军。轮到你想了。' : '这一步，你算到了吗？';
    else if (!mine && data.ply === 1)
      words = data.capture ? '先借你一枚子。该你了。' : '我先走。让我看看你今天的新招。';
    else if (data.capture) words = mine ? '这枚棋子，我收下了。' : '刚才那一手，留了空隙。';
    else return;
    if (skill) {
      card.querySelector('picture').className = 'cast-face';
      card.querySelector('img').src = img;
    } else
      SceneSound.setFace(
        card.querySelector('picture'),
        mine ? '我' : '机',
        data.check ? 'grit' : data.capture ? 'wry' : 'smile',
      );
    card.querySelector('b').textContent =
      actor +
      (skill ? ' · ' + (data.skill === 'merge' ? '合体' : data.skill === 'stack' ? '叠层' : p.actTitle) : '');
    card.querySelector('span').textContent = '「' + words + '」';
    if (!reduced()) {
      card.animate(
        [
          { opacity: 0.45, transform: 'translateX(6px)' },
          { opacity: 1, transform: 'translateX(0)' },
        ],
        { duration: 240 },
      );
      document
        .querySelector('.opponents [data-player="' + data.owner + '"] picture')
        ?.animate(
          [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }],
          { duration: 310 },
        );
    }
  }
  function resetVoice() {
    const card = document.querySelector('.soul-voice');
    if (!card) return;
    const scene = buildScenes()[state.currentScene];
    if (scene?.kind === 'match') card.outerHTML = stageLine(scene);
  }
  function atmosphere(panel, scene) {
    const photo = panel.querySelector('figure.story-visual:not(.contract) img');
    if (!photo) return;
    const stage = photo.parentElement;
    const rain = scene.id === 'after-loss',
      leaves = ['prologue', 'prologue-future', 'ending'].includes(scene.id);
    const overlay = document.createElement('div');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.className = 'scene-weather ' + (rain ? 'drizzle' : leaves ? 'ginkgo' : 'starlight');
    const count = rain ? 18 : leaves ? 7 : 12;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('i');
      dot.style.setProperty('--i', i);
      const x = rain ? 4 + ((i * 47) % 93) : (i % 2 ? 79 : 2) + ((i * 7) % 17);
      dot.style.left = x + '%';
      dot.style.top = rain ? '-12%' : leaves ? '-8%' : 14 + ((i * 13) % 82) + '%';
      dot.style.animationDelay = -(i * 0.771) + 's';
      dot.style.animationDuration =
        (rain ? 0.77 + (i % 3) * 0.17 : leaves ? 6 + (i % 5) : 2.1 + (i % 5) * 0.56) + 's';
      if (leaves)
        dot.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffa931" d="M11 17C1 17-1 10 2 5c1-2 4-3 7-3l3 7 1-7c5 0 8 2 9 6 1 5-3 9-10 10l2 5h-2Z"/><path fill="#ffe16e" d="M10 16 3 6q2-3 6-3l3 9 2-9 4 1-6 12Z"/></svg>';
      overlay.append(dot);
    }
    const place = () => {
      if (!photo.isConnected || !photo.naturalWidth || !photo.clientHeight) return;
      const w = Math.min(photo.clientWidth, (photo.clientHeight * photo.naturalWidth) / photo.naturalHeight);
      const h = Math.min(photo.clientHeight, (w * photo.naturalHeight) / photo.naturalWidth);
      Object.assign(overlay.style, {
        width: w + 'px',
        height: h + 'px',
        left: photo.offsetLeft + (photo.clientWidth - w) * 0.5 + 'px',
        top: photo.offsetTop + (photo.clientHeight - h) * 0.5 + 'px',
      });
    };
    stage.classList.add('illustrated');
    stage.append(overlay);
    photo.addEventListener('load', place, { once: true });
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(place);
      observer.observe(photo);
    }
    place();
  }
  // Keep the chapter arrows predictable. Long pages get a separate reading
  // control which scrolls this panel only, never changes progress or starts a game.
  let observer, pageSize;
  function readingControl(content) {
    const panel = content.parentElement;
    const actions = panel.nextElementSibling;
    if (
      !actions?.matches('.scene-actions') ||
      !content.querySelector('.story-text,.after-copy,.record-detail,.match-brief')
    )
      return;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'page-turn';
    more.innerHTML =
      '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" pathLength="100" /><path d="m10 11 6 5 6-5m-12 5 6 5 6-5"/></svg>';
    more.hidden = true;
    actions.querySelector('.primary').before(more);
    const sync = () => {
      const range = panel.scrollHeight - panel.clientHeight;
      const bottom = range - panel.scrollTop < 3;
      const over = range > 20;
      if (more.hidden === over) {
        more.hidden = !over;
        actions.classList.toggle('has-scroll', over);
      }
      panel.classList.toggle('below-fold', over && !bottom);
      if (!over) return;
      more.classList.toggle('go-top', bottom);
      more.title = bottom ? '回到本段开头' : '继续阅读本段';
      more.setAttribute('aria-label', more.title);
      more.style.setProperty('--amount', String(10 + 90 * Math.min(1, Math.max(0, panel.scrollTop / range))));
    };
    more.onclick = () => {
      const top = more.classList.contains('go-top')
        ? 0
        : panel.scrollTop + Math.max(110, panel.clientHeight - 68);
      panel.scrollTo({ top, behavior: reduced() ? 'instant' : 'smooth' });
    };
    panel.addEventListener('scroll', sync, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      pageSize = new ResizeObserver(sync);
      pageSize.observe(panel);
      pageSize.observe(content);
    }
    sync();
  }
  function transition(scene) {
    pageSize?.disconnect();
    observer?.disconnect();
    const panel = document.querySelector('.story-panel:not(.is-playing) .story-content');
    if (!panel) return;
    readingControl(panel);
    if (reduced()) return;
    atmosphere(panel, scene);
    for (const [i, el] of [
      ...panel.querySelectorAll('.story-visual,blockquote,.story-text>p,.soul-button'),
    ].entries()) {
      el.animate(
        [
          { opacity: 0.22, translate: '0 6px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 310, delay: Math.min(6, i) * 45, fill: 'backwards', easing: 'ease-out' },
      );
    }
    if (scene.kind === 'awakening') {
      const picture = panel.querySelector('.story-visual');
      picture?.classList.add('soul-reveal');
    }
  }
  function sync() {
    document.documentElement.classList.toggle('light-motion', reduced());
  }
  function toggle(btn) {
    localStorage.setItem('kw_motion', reduced() ? 'full' : 'quiet');
    sync();
    btn.setAttribute('aria-pressed', String(reduced()));
    btn.querySelector('b').textContent = reduced() ? '已开启' : '已关闭';
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.querySelector('.soul-arrival')) {
      e.preventDefault();
      finish();
    }
  });
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', sync);
  sync();
  return {
    opening,
    stageLine,
    ready,
    finish,
    voice,
    resetVoice,
    transition,
    sync,
    reduced,
    toggle,
    prefers,
    rosterButton,
    showRoster,
  };
})();
