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
    const mode = SceneSound.setting;
    if (mode === 'off' || mode === 'all' || (scene.practice && practice.mode==='kw' && practice.guest)) return '';
    return `<div class="soul-voice">
      ${SceneSound.face('裁','smile')}<div aria-live="polite"><b>对局开始</b><span>红方先行</span></div>
      <button type="button" hidden data-action="repeat-voice" aria-label="重听对白">${icon('sound')}</button></div>`;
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
    const roster=`<button class="soul-roster" data-action="soul-roster">${icon('spark')}<b>${label}</b><span>棋魂对照</span>${icon('next')}</button>`;
    if(!scene.pieceKey)return roster;
    return `<div class="soul-tutor">${roster}<button class="lesson-example" data-game-command="lesson-example" disabled title="在当前棋盘预演一招，不会自动落子">${icon('eye')}看招式</button></div>`;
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
    playAccent();
    setTimeout(() => finish(intro), 2250);
  }
  function voice(data) {
    const side = document.querySelector('.story-game-side');
    if (side) SceneSound.respond(data, data.owner === side.dataset.side);
  }
  function resetVoice() {
    const side = document.querySelector('.story-game-side');
    if (!side) return;
    const scene = state.activeMatch === PRACTICE_MATCH_SCENE.id ? PRACTICE_MATCH_SCENE : buildScenes()[state.currentScene];
    side.querySelector('.soul-voice')?.remove();
    if (scene?.kind !== 'match') return;
    side.querySelector('.recent-plies').insertAdjacentHTML('beforebegin',stageLine(scene));
    const card=side.querySelector('.soul-voice');
    if (card && !side.querySelector('.recent-plies').hidden) {
      card.querySelector('b').textContent = '对弈中';
      card.querySelector('span').textContent = '静候落子';
    }
  }
  // Keep the chapter arrows predictable. Long pages get a separate reading
  // control which scrolls this panel only, never changes progress or starts a game.
  let pageSize;
  function readingControl(content) {
    const panel = content.parentElement;
    const actions = panel.nextElementSibling;
    if (
      !actions?.matches('.scene-actions') ||
      !content.querySelector('.record-detail')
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
    const panel = document.querySelector('.story-panel:not(.is-playing) .story-content');
    if (!panel) return;
    readingControl(panel);
    if (reduced()) return;
    for (const [i, el] of [
      ...panel.querySelectorAll('blockquote,.soul-button'),
    ].entries()) {
      el.animate(
        [
          { opacity: 0.22, translate: '0 6px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 310, delay: Math.min(6, i) * 45, fill: 'backwards', easing: 'ease-out' },
      );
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
