// Controls outside the board. No arithmetic here changes a position.
const BoardAssist = (() => {
  let unsavedPreview = null;
  function enabled() {
    if (unsavedPreview !== null) return unsavedPreview;
    try {
      return localStorage.getItem('kw_preview') === 'on';
    } catch {
      return false;
    }
  }
  const prompt = () => (enabled() ? '再点同一处，确认落子。' : '悬停或长按落点看效果。');
  function previewSwitch() {
    return `<button type="button" class="preview-toggle" data-action="preview-mode" aria-pressed="${enabled()}" title="开启后先看路线，再点同一处确认落子"><span>点按预演</span><i aria-hidden="true"></i></button>`;
  }
  function savePreference(button, active) {
    try {
      localStorage.setItem('kw_preview', active ? 'on' : 'off');
      unsavedPreview = null;
    } catch {
      // Keep the board usable even when the browser cannot persist a preference.
      unsavedPreview = active;
    }
    button.setAttribute('aria-pressed', String(active));
  }
  function controls() {
    return `<div class="move-help">
      <span class="move-help-copy">${prompt()}</span>
      ${previewSwitch()}
    </div>`;
  }
  function template() {
    return `<div class="move-call" hidden><div class="strike-image"><img alt=""></div>
      <div class="strike-copy"><small></small><strong></strong><p></p></div></div>
      <div class="trace-hint" hidden>
      <div class="trace-heading"><strong></strong><span></span></div>
      <div class="trace-path"></div>
      <div class="trace-explain"></div>
      <div class="trace-impact"></div>
    </div>`;
  }
  function bar() {
    return `<div class="trace-buttons" hidden>
      <button type="button" class="nav-btn secondary compact" data-game-command="cancel-preview">取消</button>
      <div class="pin-info"><b></b><small></small></div>
      <button type="button" class="nav-btn primary compact" data-game-command="confirm-move">${icon('check')}落子</button>
    </div>`;
  }
  function focusBoard() {
    const content = app.querySelector('.story-panel.is-playing .story-content');
    if (content && content.scrollTop > 0) content.scrollTop = 0;
  }
  function toggle(button) {
    if (button.disabled) return;
    if (button.closest('.free-setup')) return savePreference(button, !enabled());
    const frame = app.querySelector('[data-story-game-frame]');
    if (!frame) return;
    frame.inert = true;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    postGameCommand('preview-mode', { enabled: !enabled() });
  }
  function ready(active) {
    const button = app.querySelector('.preview-toggle'),
      frame = app.querySelector('[data-story-game-frame]');
    if (!frame || !button) return;
    savePreference(button, active);
    button.previousElementSibling.textContent = prompt();
    button.removeAttribute('aria-busy');
    button.disabled = false;
    frame.inert = false;
    focusBoard();
  }
  function preview(trace) {
    const el = app.querySelector('.trace-hint');
    if (!el) return;
    const side = el.closest('.story-game-side');
    side.classList.toggle('inspecting', !!trace);
    el.hidden = !trace;
    const bar = app.querySelector('.trace-buttons');
    bar.hidden = !trace?.pinned;
    if (!trace) return;
    if (trace.pinned) {
      bar.querySelector('b').textContent = trace.verdict || trace.title;
      bar.querySelector('small').textContent = trace.changes.join('　') || trace.text || trace.label;
      bar.dataset.risk = trace.result || trace.danger;
      focusBoard();
    }
    const path = el.querySelector('.trace-path');
    path.replaceChildren();
    const kind =
      trace.origin === 'H' ? '借力' : trace.origin === 'C' ? '炮架' : trace.origin === 'R' ? '乘客' : '波及';
    if (trace.links?.length) {
      const name = document.createElement('small');
      name.textContent = kind;
      path.append(name);
      for (const [i, link] of trace.links.entries()) {
        const chip = document.createElement('b');
        chip.textContent = link.glyph;
        chip.dataset.side = link.owner;
        if (i && kind === '借力') path.insertAdjacentHTML('beforeend', icon('next'));
        path.append(chip);
      }
    }
    const area = el.querySelector('.trace-impact');
    area.replaceChildren();
    for (const change of trace.changes) {
      const chip = document.createElement('span');
      chip.textContent = change;
      chip.dataset.side = change.startsWith('红') ? 'red' : 'black';
      area.append(chip);
    }
    el.querySelector('strong').textContent = trace.title;
    const badge = el.querySelector('.trace-heading span');
    badge.textContent = trace.verdict || '落点预演';
    badge.dataset.risk = trace.result || trace.danger;
    el.querySelector('.trace-explain').textContent = [trace.label, trace.text].filter(Boolean).join('　');
  }
  function rounds(tray, rows) {
    const el = document.createElement('div');
    el.className = 'blast-rounds';
    const label = document.createElement('small');
    label.textContent = '爆炸轮次';
    el.append(label);
    const summary = document.createElement('span');
    summary.hidden = true;
    summary.setAttribute('aria-live', 'polite');
    for (let i = 0; i <= rows.length; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = i || '全部';
      b.dataset.round = i;
      b.setAttribute('aria-label', i ? '预演第 ' + i + ' 轮' : '预演全部轮次');
      b.setAttribute('aria-pressed', String(!i));
      b.onclick = () => {
        for (const item of el.querySelectorAll('button'))
          item.setAttribute('aria-pressed', String(item === b));
        summary.textContent = rows[i - 1] || '';
        summary.hidden = !i;
        postGameCommand('blast-round', { round: i });
      };
      el.append(b);
    }
    el.append(summary);
    tray.append(el);
  }
  const tints = {
    H: '#0b7162',
    R: '#ab4c1e',
    P: '#ad4a15',
    C: '#9d3621',
    B: '#215e88',
    A: '#863666',
    K: '#955b0f',
  };
  function cutin(data) {
    const box = app.querySelector('.move-call');
    if (!box) return;
    const side = box.closest('.story-game-side');
    const key = TYPE_TO_PIECE_KEY[data?.piece];
    const piece = PIECE_BY_KEY[key];
    const special =
      data?.skill && (data.signature || data.skill === 'shoot' || (data.skill === 'wave' && data.capture));
    box.hidden = !(piece && data.awake && special);
    if (box.hidden) return;
    const caption = side.querySelector('.hint-caption');
    caption.innerHTML = icon('spark') + '棋魂出招';
    const actor = side.dataset.side === data.owner ? '我方' : '对方';
    const debut = side.dataset.soul === key && actor === '我方' && !side.dataset.seen;
    if (debut) side.dataset.seen = '1';
    box.classList.toggle('debut', debut);
    box.style.setProperty('--accent', tints[data.piece]);
    const portrait = box.querySelector('img');
    portrait.src = piece.image;
    const voice = side.querySelector('.soul-voice img');
    const duplicate = voice?.src === portrait.src;
    portrait.parentElement.classList.toggle('coin', duplicate);
    portrait.parentElement.dataset.glyph = MatchAlbum.glyph({ owner: data.owner, type: data.piece });
    portrait.parentElement.dataset.owner = data.owner;
    box.querySelector('small').textContent = '上一手 · ' + actor + piece.title;
    box.querySelector('strong').textContent = debut ? piece.actTitle : data.title;
    const impact = data.changes?.map((s) => s.replaceAll(' ', '\u00a0')).join('　');
    const extra = data.skill === 'wave' && data.range
      ? '范围 ' + data.range + ' 格 · 每枚 ' + data.range + ' 层' + (impact ? '　' + impact : '')
      : impact || data.text || data.title;
    const round =
      data.skill === 'explode' && data.rounds > 1 ? '第 ' + data.round + ' / ' + data.rounds + ' 轮' : '';
    const brief = debut && extra !== data.title ? data.title + '　' + extra : extra;
    const info = box.querySelector('p');
    const chips =
      round && data.round < data.rounds
        ? [round, '连爆结算中']
        : (round
            ? round + '　' + extra
            : brief === data.title && !debut
              ? '第 ' + data.ply + ' 手'
              : brief
          ).split('　');
    info.replaceChildren();
    for (const chip of chips) {
      const entry = document.createElement('span');
      entry.textContent = chip;
      info.append(entry);
    }
    if (SoulStage.reduced()) return;
    box.getAnimations().forEach((a) => a.cancel());
    portrait.getAnimations().forEach((a) => a.cancel());
    box.animate(
      [
        { clipPath: 'inset(0 95% 0 0)', opacity: 0.4 },
        { clipPath: 'inset(0)', opacity: 1 },
      ],
      { duration: debut ? 330 : 178, easing: 'cubic-bezier(.17,.8,.25,1)' },
    );
    portrait.animate(
      [
        { transform: 'translateY(13%) scale(.77)' },
        { transform: 'translateY(-2%) scale(1.03)', offset: 0.67 },
        { transform: 'none' },
      ],
      { duration: debut ? 580 : 360, easing: 'ease-out' },
    );
  }
  function recent(row, move, playerSide) {
    row.hidden = !move;
    if (!move) return;
    const who = move.side === playerSide ? '我' : 'AI';
    row.dataset.ply = move.ply;
    row.dataset.side = move.side;
    row.querySelector('small').textContent = who;
    const label = row.querySelector('b');
    const [base, ...extras] = move.label.split(' · ');
    label.textContent = base;
    const extra = extras.at(-1);
    if (extra) {
      const tag = document.createElement('em');
      tag.textContent = extra === '冲撞' ? '推' : extra === '叠层' ? '叠' : extra === '移上层' ? '移' : '拆';
      label.append(tag);
    }
    row.title = '回看第 ' + move.ply + ' 手 · ' + move.label + (move.skill ? ' · ' + move.brief : '');
    row.setAttribute('aria-label', row.title);
  }
  function annotate(rules, before, move, after) {
    if (!move || !before || !after || !before[move.srcRow]?.[move.srcCol]) return null;
    const out = rules.applyMove(before, move.srcCol, move.srcRow, move, move.kind === 'explode');
    const trace = MoveTrace.inspect(before, move, { ...out, board: after });
    if (trace.kind === 'explode') trace.slices = out.explosionRounds;
    return trace;
  }
  function position(frame, board, lastMove, trace, before, marks, duration) {
    const animateMs = trace && before && duration && !SoulStage.reduced() ? duration : 0;
    frame.contentWindow?.postMessage(
      {
        type: 'game-command',
        command: 'position',
        board,
        lastMove,
        trace,
        marks,
        audible: !!(trace && before && duration),
        previous: animateMs ? before : null,
        animateMs,
      },
      '*',
    );
  }
  return {
    enabled,
    previewSwitch,
    controls,
    template,
    bar,
    focusBoard,
    toggle,
    ready,
    preview,
    rounds,
    cutin,
    recent,
    annotate,
    position,
  };
})();
