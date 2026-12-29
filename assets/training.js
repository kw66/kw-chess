// Old local games, branches and imported practice records can still refer to the former built-in seat.
const trainingSeatId = (id) => (id === 'house' ? 'story' : id);

// A line belongs to the practice room. Only moves, never a board or a
// worker result, can enter it. Seeking does not erase the continuation.
function createTrainingLine(rules, data = {}) {
  function rebuild(moves) {
    if (!Array.isArray(moves) || moves.length > rules.matchLimit) throw Error('棋谱手数无效');
    const m = createMatch(rules);
    for (const z of moves) {
      const i = findMoveIndex(m.choices(), z);
      if (i < 0) throw Error('无法还原这一步');
      m.play(i);
    }
    return m;
  }
  const names = (ids, n) =>
    Array.from({ length: n }, (_, i) => (typeof ids?.[i] === 'string' ? trainingSeatId(ids[i]) : ''));
  let game = rebuild(data.moves ?? []);
  let playedBy = names(data.playedBy, game.moves.length);
  let cursor = Number.isInteger(data.cursor)
    ? Math.max(0, Math.min(game.moves.length, data.cursor))
    : game.moves.length;
  // The one-step recovery belongs only to this board. Never include it in save() or export().
  let source = null, discarded = null;
  if (data.source) {
    const original = rebuild(data.source.moves);
    source = {
      moves: original.moves,
      playedBy: names(data.source.playedBy, original.moves.length),
      cursor: Math.max(
        0,
        Math.min(original.moves.length, Number.isInteger(data.source.cursor) ? data.source.cursor : 0),
      ),
    };
  }
  const current = () => game.history[cursor] || game;
  const atEnd = () => cursor === game.moves.length;
  const record = () => ({ moves: game.moves.slice(), playedBy: playedBy.slice(), cursor });
  function play(z, player) {
    if (atEnd() && game.result) return false;
    const { board, turn } = current();
    const index = findMoveIndex(rules.genAll(board, turn), z);
    if (index < 0) return false;
    if (atEnd() || findMoveIndex([game.moves[cursor]], z) < 0) {
      if (!atEnd()) {
        source ??= record();
        game = rebuild(game.moves.slice(0, cursor));
        playedBy.length = cursor;
      }
      game.play(index);
    }
    discarded = null;
    playedBy[cursor++] = player;
    return true;
  }
  return {
    get board() {
      return current().board;
    },
    get turn() {
      return current().turn;
    },
    get result() {
      return atEnd() ? game.result : null;
    },
    get cursor() {
      return cursor;
    },
    get moves() {
      return game.moves;
    },
    get playedBy() {
      return playedBy;
    },
    get history() {
      return game.history.slice(0, cursor);
    },
    get hasSource() {
      return !!source;
    },
    get canUndoRestore() {
      return !!discarded;
    },
    // Compare moves, not their printed names. Continuations can share a label.
    get originalAtFork() {
      const i = cursor - 1;
      if (!source?.moves[i] || findMoveIndex([source.moves[i]], game.moves[i]) >= 0) return null;
      for (let j = 0; j < i; j++) {
        if (findMoveIndex([source.moves[j]], game.moves[j]) < 0) return null;
      }
      return source.moves[i];
    },
    before(index) {
      return game.history[index].board;
    },
    seek(n) {
      if (Number.isInteger(n)) cursor = Math.max(0, Math.min(n, game.moves.length));
    },
    play,
    restore() {
      if (!source) return;
      const original = rebuild(source.moves);
      discarded = { game, playedBy, cursor, source };
      game = original;
      playedBy = source.playedBy;
      cursor = source.cursor;
      source = null;
    },
    undoRestore() {
      if (!discarded) return;
      ({ game, playedBy, cursor, source } = discarded);
      discarded = null;
    },
    save() {
      return { ...record(), source };
    },
    export(players, controllers, view = 'red') {
      const games = [game.record(0, 1)];
      return {
        format: 'kw-duel-1',
        mode: rules._MODE,
        rules: rules.rulesVersion,
        players,
        games,
        scores: matchScores(games),
        training: true,
        practice: { cursor, view, controllers: { ...controllers }, playedBy: playedBy.slice() },
      };
    },
  };
}

const TrainingRoom = (() => {
  const human = {
    id: 'human',
    name: '玩家',
    edition: '亲自落子',
    avatar: './assets/story-art/q-champion.webp',
  };
  const sideName = (side) => (side === 'red' ? '红方' : '黑方');
  const modeName = (mode) => (mode === 'classic' ? '传统象棋' : '七魂全开');
  const roster = (mode) => [
    human,
    ChessRoster.story,
    ...(mode === 'kw' ? ChessRoster.list : []),
  ];
  const identify = (mode, name) =>
    roster(mode).find((p) => p.name === name || (p.replayAlias && p.replayAlias === name))?.id;
  const storage = 'kw.training.v1',
    copySlot = 'kw.training.arena.v1',
    matchSlot = 'kw.training.match.v1';
  // Only local roster IDs belong in practice annotations. A downloaded
  // replay may cross between the two screens without losing seat changes.
  function recordDetails(mode, length, info) {
    const ids = new Set(roster(mode).map((p) => p.id));
    const known = (id) => {
      const key = trainingSeatId(id);
      return ids.has(key) ? key : '';
    };
    const seat = (id) => known(id) || 'human';
    if (
      !Number.isInteger(info.cursor) ||
      info.cursor < 0 ||
      info.cursor > length ||
      !Array.isArray(info.playedBy) ||
      info.playedBy.length !== length
    )
      throw Error('练习记录不完整');
    return {
      cursor: info.cursor,
      view: info.view === 'black' ? 'black' : 'red',
      controllers: { red: seat(info.controllers?.red), black: seat(info.controllers?.black) },
      playedBy: info.playedBy.map(known),
    };
  }
  function fromGame(mode, moves, players, cursor, metadata) {
    const ids = players.map((name) => identify(mode, name));
    const playedBy = moves.map((_, i) => metadata?.playedBy?.[i] || ids[i % 2] || '');
    const target = Number.isInteger(cursor) ? cursor : moves.length;
    const controllers =
      metadata?.controllers ||
      (cursor === undefined
        ? { red: 'human', black: 'human' }
        : {
            red: target % 2 ? ids[0] || 'human' : 'human',
            black: target % 2 ? 'human' : ids[1] || 'human',
          });
    return { mode, moves, playedBy, cursor: target, controllers, view: metadata?.view };
  }
  function create(data = {}) {
    const mode = data.mode === 'classic' ? 'classic' : 'kw';
    if (data.mode && data.mode !== mode) throw Error('不支持的棋规');
    const engine = createXiangqi('?mode=' + mode);
    const list = roster(mode);
    const player = (id) => list.find((p) => p.id === id);
    const seat = (id) => player(trainingSeatId(id))?.id || 'human';
    const controllers = { red: seat(data.controllers?.red), black: seat(data.controllers?.black) };
    const line = createTrainingLine(engine, data);
    return { mode, engine, list, player, controllers, line, view: data.view === 'black' ? 'black' : 'red' };
  }

  // The setup dialog and mid-game seat picker use exactly the same roster.
  function pickSeat(mode, side, selected, choose, show = openSheet) {
    const choices = roster(mode).map(p => `
      <button type="button" data-choose="${p.id}" aria-pressed="${selected === p.id}"
        ${!window.Worker && p.id !== 'human' ? 'disabled' : ''}>
        ${ChessRoster.face(p)}
        <span><b>${p.name}</b><small>${p.id === 'story' ? '剧情 AI' : p.edition}</small></span>
        ${selected === p.id ? icon('check') : ''}
      </button>`).join('');
    const popup = show(sideName(side) + '换人', `
      <div class="tr-choice" data-side="${side}">${choices}</div>
      <p class="tr-foot">${mode === 'classic' ? '参赛棋手只下七魂全开。' : '红黑双方可选同一棋手。'}换人保留局面。</p>
      ${strengthGuide(mode)}`);
    popup.classList.add('tr-sheet');
    popup.addEventListener('toggle', revealStrength, true);
    for (const button of popup.querySelectorAll('[data-choose]')) {
      button.onclick = () => {
        popup.close();
        choose(button.dataset.choose);
      };
    }
    popup.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
  }

  function savedGame() {
    try {
      const raw = localStorage.getItem(storage);
      if (raw) return create(JSON.parse(raw));
    } catch {
      // Keep an unreadable slot untouched until a new game is explicitly requested.
      return null;
    }
  }

  function open(options) {
    if (app.querySelector('.training')) return;
    const origin = options?.origin;
    const fromMatch = !!options?.fromMatch;
    const slot = fromMatch ? matchSlot : origin ? copySlot : storage;
    let session,
      message = '';
    if (origin) {
      session = create(
        fromGame(options.mode, options.moves, options.players, options.cursor, options.practice),
      );
      session.controllers[session.line.turn] = 'human';
      if (fromMatch) session.view = options.view;
    } else if (options?.start) {
      session = create(options.start);
    } else {
      const saved = savedGame();
      if (saved === null) message = '上次练习无法还原，已打开新棋盘。';
      session = saved || create();
    }
    SceneSound.enter(null, true);
    if (origin) {
      origin.hidden = true;
      origin.inert = true;
    } else app.replaceChildren();
    const root = document.createElement('main');
    root.className = 'training';
    root.innerHTML =
      '<header class="mast"><button class="back" data-tr="leave">' +
      icon('back') +
      (fromMatch ? '回原局' : origin ? '返回观战' : '首页') +
      '</button>' +
      '<strong>换手练习</strong><button data-tr="new" class="tr-mode"></button>' +
      toolsBar(true) +
      '</header>' +
      '<div class="tr-layout">' +
      '<section class="tr-stage">' +
      '<div class="tr-port"><iframe data-sound-board title="练习棋盘"></iframe><div class="tr-loading">正在布棋</div></div>' +
      '<div class="tr-nav"><button data-tr="prev" title="退一手">' +
      icon('undo') +
      '退一手</button>' +
      '<div><input type="range" aria-label="练习进度" min="0" max="0" value="0"><small></small></div>' +
      '<button data-tr="next" title="沿棋谱前进一手">下一手' +
      icon('next') +
      '</button></div>' +
      '</section>' +
      '<aside class="tr-console">' +
      '<div class="tr-pair"><button class="tr-seat" data-seat="red"></button>' +
      '<button data-tr="swap" aria-label="交换红黑棋手" title="交换红黑棋手">' +
      icon('swap') +
      '</button>' +
      '<button class="tr-seat" data-seat="black"></button></div>' +
      '<div class="tr-turn"><div><small class="tr-turn-tag"></small><strong role="status"></strong></div>' +
      '<button data-tr="take"></button></div>' +
      '<div class="tr-controls"><button data-tr="pause"></button><button data-tr="one"></button></div>' +
      '<div class="tr-tips"><div class="tr-tip"></div><div class="tr-options"></div></div>' +
      '<section class="tr-meter" aria-label="局势估计"><div><b>红胜 <span>—</span></b><b>和棋 <span>—</span></b><b><span>—</span> 黑胜</b></div>' +
      '<div class="tr-bar"><i></i><em></em></div></section>' +
      '<section class="tr-book"><div class="tr-heading"><b>' +
      icon('scroll') +
      '棋谱</b><small class="tr-notice"></small>' +
      '<button data-tr="source" hidden>还原原谱</button><button data-tr="end">到末手</button></div>' +
      '<div class="tr-list"></div></section>' +
      '<div class="tr-bottom"><button data-tr="flip">' +
      icon('review') +
      '翻转棋盘</button>' +
      '<button data-tr="files">' +
      icon('book') +
      '棋谱管理</button><button data-tr="restart">' +
      icon('restart') +
      '新局</button></div>' +
      '</aside>' +
      '</div>';
    app.prepend(root);
    const $ = (selector) => root.querySelector(selector),
      btn = (k) => $('[data-tr="' + k + '"]');
    const frame = $('iframe'),
      slider = $('input'),
      list = $('.tr-list');
    const current = () => session.controllers[session.line.turn];
    const manual = () => current() === 'human' && !session.line.result;
    const alive = () => root.isConnected;
    let paused = !options?.start && !manual(),
      ready = false,
      pendingBoard = 0,
      boardTicket = 0;
    let selected = null,
      preview = null,
      tip = null,
      error = '',
      storageError = false;
    let thinking = '',
      timer = 0,
      watchdog = 0,
      job = 0,
      activeWorker = null;
    let meterTimer = 0,
      meterId = 0,
      meter = null;
    const workers = new Map(),
      prepared = new Map(),
      reports = new WeakMap();
    const input = new AbortController();
    const listen = (el, name, fn) => el.addEventListener(name, fn, { signal: input.signal });
    const command = (command, arg = {}) =>
      frame.contentWindow?.postMessage({ type: 'game-command', command, ticket: boardTicket, ...arg }, '*');
    const moveTitle = (b, z) =>
      MatchAlbum.caption(b[z.srcRow][z.srcCol], MatchAlbum.endpoints(z), z.kind, z.layers);
    const zname = (index) => moveTitle(session.line.before(index), session.line.moves[index]);
    function persist() {
      const { mode, controllers, line, view } = session;
      try {
        localStorage.setItem(slot, JSON.stringify({ mode, controllers, view, ...line.save() }));
        storageError = false;
      } catch {
        storageError = true;
      }
    }
    function cancel(all = false) {
      job++;
      clearTimeout(timer);
      clearTimeout(watchdog);
      if (activeWorker) {
        activeWorker.terminate();
        for (const [k, w] of workers) if (w === activeWorker) workers.delete(k);
      }
      activeWorker = null;
      thinking = '';
      if (all) {
        for (const w of workers.values()) w.terminate();
        workers.clear();
      }
    }
    function close() {
      cancel(true);
      clearTimeout(meterTimer);
      clearTimeout(pendingBoard);
      input.abort();
      BoardAudio.stop();
      SceneSound.stop();
      root.remove();
      if (origin) {
        origin.hidden = false;
        origin.inert = false;
        options.back();
      } else {
        renderHome();
        app.querySelector('[data-action=practice]')?.focus({ preventScroll: true });
      }
    }

    function verdict(result) {
      return (result.winner ? sideName(result.winner) + '胜' : '和棋') + ' · ' + result.reason;
    }
    function showSeats() {
      const { line, controllers, player, mode } = session;
      root.dataset.mode = mode;
      const guideButton = $('[data-action=guide]');
      const title = mode === 'classic' ? '走法规则' : '棋魂图鉴';
      guideButton.setAttribute('aria-label', title);
      guideButton.title = title;
      guideButton.querySelector('span').textContent = title;
      btn('new').innerHTML = modeName(mode) + icon('down');
      btn('new').title = '选择棋规，另开一局';
      for (const b of root.querySelectorAll('[data-seat]')) {
        const side = b.dataset.seat,
          p = player(controllers[side]);
        b.classList.toggle('moving', side === line.turn && !line.result);
        if (b.dataset.player === p.id) continue;
        b.dataset.player = p.id;
        b.setAttribute('aria-label', sideName(side) + '棋手 · ' + p.name + '，点击换人');
        b.innerHTML =
          ChessRoster.face(p) +
          '<span><small>' +
          sideName(side) +
          '</small><b>' +
          p.name +
          '</b></span>' +
          icon('down');
      }
    }
    function option(text, fn, main = false) {
      const b = document.createElement('button');
      b.textContent = text;
      if (main) b.className = 'primary';
      b.onclick = fn;
      $('.tr-options').append(b);
      return b;
    }
    function traceText(trace) {
      return [trace.verdict, trace.title, trace.changes?.join('　') || trace.text]
        .filter(Boolean)
        .join(' · ');
    }
    let lastHit = 0,
      drawMove = null;
    function tips() {
      const { line, engine } = session;
      const wrap = $('.tr-tips');
      const hintBox = $('.tr-tip');
      const say = (t) => (hintBox.textContent = t);
      const original = line.originalAtFork;
      wrap.classList.toggle('alert', !!error || preview?.danger === 'fatal' || !!selected?.risk);
      $('.tr-options').replaceChildren();
      if (error) {
        say(error);
        option('重试', () => {
          error = '';
          paused = false;
          refresh();
        });
      } else if (line.result) {
        say('可以退回任意一步，换人再下。');
        option('退回上一步', () => seek(line.cursor - 1));
      } else if (tip) {
        say('建议走「' + moveTitle(line.board, tip) + '」' + (tip.traceText ? '　' + tip.traceText : ''));
        option('走这一步', () => commit(tip), true);
        option('自己走', () => {
          tip = null;
          showBoard();
          status();
        });
      } else if (preview) {
        say([preview.label, traceText(preview)].filter(Boolean).join('　'));
        if (preview.pinned) {
          option('确认落子', () => command('confirm-move'), true);
          option('取消预演', () => command('cancel-preview'));
        }
      } else if (selected?.menu?.length) {
        const explanation = selected.menu.some((s) => s.value === 'merge')
          ? '原地合体要用一手，之后可整叠移动或拆开走。'
          : '选定带走的层数，再点落点。';
        say([selected.risk?.note, selected.blast || explanation].filter(Boolean).join('　'));
        for (const item of selected.menu) {
          const merge = item.value === 'merge',
            blast = item.value === 'explode';
          option(
            merge ? '确认合体' : blast ? '确认自爆' : '带 ' + item.value + ' 层',
            () => command('choose-sector', { value: item.value }),
            merge || blast,
          );
        }
        option('取消', () => command('cancel-sector'));
        if (selected.rounds?.length > 1) {
          selected.rounds.forEach((s, i) =>
            option('第 ' + (i + 1) + ' 轮', () => {
              say(s);
              command('blast-round', { round: i + 1 });
            }),
          );
          option('全部范围', () => {
            command('blast-round', { round: 0 });
            tips();
          });
        }
      } else if (selected?.pieceType) {
        const hint = selected.hint.split('\n').filter(Boolean);
        say((selected.upgraded ? hint[1] : hint[0]) || '点标记落子。');
        if (selected.specials?.length) option('特殊操作', () => command('special'), true);
      } else if (message) {
        say(message);
      } else if (original) {
        const i = line.cursor - 1;
        const pair = document.createElement('span');
        pair.className = 'tr-fork';
        pair.innerHTML = '<span></span><span>原谱 <b></b></span><span>试走 <b></b></span>';
        pair.firstElementChild.textContent = '第 ' + line.cursor + ' 手';
        const [was, now] = pair.querySelectorAll('b');
        was.textContent = moveTitle(line.before(i), original);
        now.textContent = zname(i);
        hintBox.replaceChildren(pair);
      } else if (line.cursor < line.moves.length) {
        say('原谱下一手「' + zname(line.cursor) + '」。换个走法可以另开变化。');
      } else if (line.cursor === 0) {
        say('点头像换人。双方都选玩家，即可轮流落子。');
      } else {
        const prior = line.before(line.cursor - 1),
          last = line.moves[line.cursor - 1];
        const f = BoardAssist.annotate(engine, prior, last, line.board);
        const detail = f.action || f.changes.length ? traceText(f) : '';
        const idle = line.cursor - lastHit;
        say(
          [
            zname(line.cursor - 1),
            detail ||
              (idle >= 20
                ? '连续 ' + idle + ' 手未掉层'
                : manual()
                  ? (BoardAssist.enabled() ? '点落点预演，再点一次确认。' : '悬停或长按落点看效果。')
                  : '可随时接手当前一方。'),
          ]
            .filter(Boolean)
            .join('　'),
        );
      }
      if (drawMove && manual() && !tip && !preview && !selected && !error) {
        option('可和 · ' + moveTitle(line.board, drawMove), () =>
          previewTip(drawMove, '裁判会判三次重复，双方和棋。'),
        );
      }
    }
    function status() {
      const { line, player, controllers } = session;
      const name = player(current()).name;
      const over = line.result,
        side = sideName(line.turn);
      const auto = Object.values(controllers).some((k) => k !== 'human');
      const danger = over ? 'safe' : session.engine.assessKingDanger(line.board, line.turn);
      root.dataset.turn = line.turn;
      root.dataset.thinking = thinking;
      $('.tr-turn-tag').textContent = over
        ? '第 ' + line.cursor + ' 手'
        : side +
          '行棋' +
          (danger === 'fatal'
            ? ' · 被将军'
            : danger === 'hurt'
              ? ' · 将帅受威胁'
              : paused && auto
                ? ' · AI 已暂停'
                : '');
      $('.tr-turn strong').textContent = over
        ? verdict(over)
        : !ready
          ? '正在布棋'
          : thinking === 'hint'
            ? '正在找好棋'
            : manual()
              ? '轮到你了'
              : thinking
                ? '正在思考 · ' + name
                : paused
                  ? '等待 ' + name
                  : name + ' 准备落子';
      const button = btn('take');
      button.disabled = !ready || !!(over && !line.cursor);
      if (over) buttonLabel(button, 'restart', '再来一局');
      else if (!manual()) buttonLabel(button, 'user', '我来下');
      else if (thinking === 'hint') buttonLabel(button, 'pause', '取消提示');
      else buttonLabel(button, 'spark', '提示一步');
      $('.tr-controls').hidden = !!over || !auto;
      buttonLabel(btn('pause'), paused ? 'play' : 'pause', paused ? '继续自动走棋' : '暂停自动走棋');
      btn('one').disabled = !ready || manual() || (!!thinking && paused);
      buttonLabel(btn('one'), 'next', thinking === 'ai' && !paused ? '走完这手暂停' : '只走一手');
      $('.tr-notice').textContent = storageError
        ? '未能自动保存'
        : line.hasSource
          ? '试走中'
          : line.canUndoRestore
            ? '已还原原谱'
            : origin ? '练习副本' : '';
      const sourceButton = btn('source');
      sourceButton.hidden = !line.hasSource && !line.canUndoRestore;
      sourceButton.classList.toggle('undo-restore', line.canUndoRestore);
      sourceButton.textContent = line.canUndoRestore ? '撤回还原' : '还原原谱';
      sourceButton.title = line.canUndoRestore ? '下次落子或离开本盘前可撤回一次' : '回到改走前的棋谱';
      tips();
    }
    function book() {
      const { line, player } = session;
      setReplayCursor(slider, line.cursor, line.moves.length);
      $('.tr-nav small').textContent = line.cursor + ' / ' + line.moves.length + ' 手';
      btn('prev').disabled = !line.cursor;
      btn('next').disabled = btn('end').disabled = line.cursor === line.moves.length;
      if (!line.moves.length) {
        list.replaceChildren();
        const empty = document.createElement('div');
        empty.className = 'tr-empty';
        empty.textContent = '落子后可点棋谱，从任意一手续下。';
        list.append(empty);
        return;
      }
      if (list.firstElementChild?.classList.contains('tr-empty')) list.replaceChildren();
      while (list.children.length > line.moves.length) list.lastElementChild.remove();
      for (let i = 0; i < line.moves.length; i++) {
        let row = list.children[i];
        if (!row) {
          row = document.createElement('button');
          row.innerHTML = '<small></small><b></b><span></span><small></small>';
          row.children[0].textContent = i + 1;
          row.onclick = () => seek(i + 1);
          list.append(row);
        }
        const z = line.moves[i],
          seat = line.playedBy[i];
        if (row.move !== z || row.seat !== seat) {
          row.move = z;
          row.seat = seat;
          row.dataset.side = i % 2 ? 'black' : 'red';
          row.children[1].textContent = i % 2 ? '黑' : '红';
          row.children[2].textContent = zname(i);
          row.children[3].textContent = player(seat)?.name || '原谱';
        }
        row.classList.toggle('later', i >= line.cursor);
        if (i + 1 === line.cursor) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
      }
      const here = list.children[line.cursor - 1];
      const above = here?.offsetHeight ? Math.floor((list.clientHeight / here.offsetHeight - 1) / 2) : 0;
      list.scrollTop = here ? here.offsetTop - above * here.offsetHeight : 0;
    }
    function showBoard(duration = 0) {
      if (!ready) return;
      const { line, engine, view } = session;
      const n = line.cursor,
        move = n ? line.moves[n - 1] : null;
      const before = n ? line.before(n - 1) : null;
      const trace =
        tip?.previewTrace || (move ? BoardAssist.annotate(engine, before, move, line.board) : null);
      const animateMs = trace && !SoulStage.reduced() ? duration : 0;
      boardTicket++;
      selected = preview = null;
      command('position', {
        board: line.board,
        turn: line.turn,
        manual: manual(),
        view,
        lastMove: move && !tip ? MatchAlbum.endpoints(move) : null,
        hint: !!tip,
        trace,
        marks: !!(tip || trace?.action || trace?.impact.length),
        previous: animateMs ? before : null,
        animateMs,
        audible: !!duration,
      });
    }
    function measure() {
      const { engine, line, mode } = session;
      const stamp = ++meterId;
      clearTimeout(meterTimer);
      const labels = $('.tr-meter').querySelectorAll('span');
      const bar = $('.tr-bar');
      const show = (report) => {
        const w = report?.wdl;
        $('.tr-meter').title = report
          ? '按同等棋力估计。红方得分率 ' + report.redPct + '%，和棋计半。'
          : '正在估计局势';
        labels.forEach((s, i) => (s.textContent = w ? w[['red', 'draw', 'black'][i]] + '%' : '—'));
        bar.style.visibility = w ? 'visible' : 'hidden';
        if (w) {
          bar.firstElementChild.style.width = w.red + '%';
          bar.lastElementChild.style.width = w.draw + '%';
        }
      };
      // Every history entry has its own immutable board. A seat change at
      // the same ply should neither clear nor recalculate the estimate.
      if (reports.has(line.board)) return show(reports.get(line.board));
      show(null);
      meterTimer = setTimeout(async () => {
        try {
          const ai = await meter;
          if (!alive() || stamp !== meterId) return;
          if (!ai) throw Error();
          const report = PositionMeter.measure(
            ai,
            line.board,
            line.turn,
            engine._CLASSIC,
            !line.cursor,
            line.result,
            { mode, history: line.history, limit: engine.matchLimit },
          );
          reports.set(line.board, report);
          show(report);
        } catch {
          if (stamp === meterId) $('.tr-meter').title = '局势分析暂不可用';
        }
      }, 85);
    }

    function refresh(duration = 0) {
      const { engine, line } = session;
      selected = preview = tip = null;
      drawMove = manual() ? trainingDraw(engine, line) : null;
      lastHit = line.cursor;
      for (let i = line.cursor - 1; i >= 0; i--) {
        const after = i + 1 === line.cursor ? line.board : line.before(i + 1);
        if (MatchAlbum.lostLayers(line.before(i), after)) break;
        lastHit = i;
      }
      showBoard(duration);
      showSeats();
      status();
      book();
      measure();
      schedule(duration);
    }
    function commit(z) {
      const { line } = session;
      if (line.result) return;
      const actor = current();
      cancel();
      error = message = '';
      if (!line.play(z, actor)) {
        error = '这手棋已失效，请重新选择。';
        paused = true;
      } else persist();
      refresh(error ? 0 : 460);
    }
    function seek(n) {
      cancel(true);
      BoardAudio.stop();
      error = message = '';
      paused = true;
      session.line.seek(n);
      persist();
      refresh();
    }
    function assign(settings) {
      cancel(true);
      error = message = '';
      const old = current();
      Object.assign(session.controllers, settings);
      // Choosing an AI for the side to move explicitly starts it. A switch
      // on the other seat while reviewing must never advance the cursor.
      if (old !== current() || manual()) paused = false;
      persist();
      refresh();
    }
    function previewTip(z, text) {
      cancel();
      message = error = '';
      const { line, engine } = session;
      const out = engine.applyMove(line.board, z.srcCol, z.srcRow, z, z.kind === 'explode');
      const trace = MoveTrace.inspect(line.board, z, out);
      tip = { ...z, traceText: text || traceText(trace), previewTrace: trace };
      showBoard();
      status();
    }
    function schedule(delay = 0) {
      clearTimeout(timer);
      if (
        !alive() ||
        !ready ||
        manual() ||
        session.line.result ||
        paused ||
        thinking ||
        document.hidden ||
        error
      )
        return;
      const id = job;
      timer = setTimeout(
        () => {
          if (
            id === job &&
            !document.hidden &&
            alive() &&
            !paused &&
            !manual() &&
            !app.querySelector('dialog[open]')
          )
            compute(false);
        },
        Math.max(260, delay + 70),
      );
    }
    function prepare(who, mode) {
      if (ChessRoster.get(who)) return ChessRoster.prepare(who);
      if (location.protocol !== 'file:') return Promise.resolve();
      const key = mode + (who === 'hint' ? '-analysis' : '-play');
      if (!prepared.has(key)) {
        prepared.set(
          key,
          Promise.all([loadSearchAssets(mode), who === 'hint' ? null : loadCampaignParts(mode)]).catch(
            (err) => {
              prepared.delete(key);
              throw err;
            },
          ),
        );
      }
      return prepared.get(key);
    }
    async function compute(hint) {
      if (!alive() || !ready || session.line.result || manual() !== hint) return;
      cancel();
      const { engine, mode, line } = session;
      const who = hint ? 'hint' : current(),
        side = line.turn,
        cursor = line.cursor;
      const guest = ChessRoster.get(who),
        time = hint ? 1100 : 3000;
      const id = job,
        kind = hint ? 'analyze' : 'play';
      const valid = () =>
        alive() &&
        job === id &&
        session.line === line &&
        line.cursor === cursor &&
        line.turn === side &&
        (hint ? manual() : current() === who);
      thinking = hint ? 'hint' : 'ai';
      error = message = '';
      status();
      const fail = () => {
        if (!valid()) return;
        cancel();
        paused = true;
        error = hint
          ? '提示暂时不可用，可以直接落子。'
          : session.player(who).name + ' 暂时不能落子，可以换人或自己下。';
        status();
      };
      watchdog = setTimeout(fail, 15000);
      try {
        await prepare(who, mode);
        if (!valid()) return;
        clearTimeout(watchdog);
        const key = hint ? 'hint' : side;
        let worker = workers.get(key);
        if (!worker) {
          worker = guest
            ? ChessRoster.worker(who)
            : startSearchWorker('?mode=' + mode + (hint ? '&exhibition=coach' : '&aiStrength=story'));
          workers.set(key, worker);
        }
        activeWorker = worker;
        worker.onerror = fail;
        worker.onmessageerror = fail;
        worker.onmessage = ({ data }) => {
          if (!valid() || data?.id !== id || data.kind === 'iteration') return;
          if (data.kind !== kind || (guest && data.stats?.player !== who)) return fail();
          const choices = engine.genAll(line.board, line.turn),
            move = choices[findMoveIndex(choices, data.move)];
          if (!move) return fail();
          activeWorker = null;
          if (hint) previewTip(move);
          else commit(move);
        };
        watchdog = setTimeout(fail, time + 5000);
        worker.postMessage({
          id,
          kind,
          time,
          until: Date.now() + time - (guest ? 0 : 65),
          board: line.board,
          turn: side,
          ...(guest
            ? { played: line.moves.slice(0, cursor) }
            : { history: line.history, matchLimit: engine.matchLimit }),
        });
      } catch {
        fail();
      }
    }

    function sheet(title, content) {
      cancel();
      status();
      const modal = openSheet(title, content);
      modal.classList.add('tr-sheet');
      modal.addEventListener(
        'close',
        () => {
          if (alive() && !app.querySelector('dialog[open]')) schedule();
        },
        { once: true },
      );
      return modal;
    }
    function chooseSeat(side) {
      pickSeat(session.mode, side, session.controllers[side], (id) => assign({ [side]: id }), sheet);
    }
    function load(data) {
      const next = create(data);
      cancel(true);
      error = message = '';
      session = next;
      paused = !manual();
      persist();
      mountBoard();
    }
    function newGame() {
      const popup = sheet(
        '开新局',
        '<div class="tr-rules">' +
          ['kw', 'classic']
            .map(
              (m) =>
                '<button data-rules="' +
                m +
                '" aria-pressed="' +
                (session.mode === m) +
                '">' +
                icon(m === 'kw' ? 'spark' : 'practice') +
                modeName(m) +
                '</button>',
            )
            .join('') +
          '</div><p class="tr-foot"></p>' +
          '<div class="tr-start"><button data-action="close-sheet">取消</button><button class="primary">开始新局</button></div>',
      );
      let mode = session.mode;
      const set = (chosen) => {
        mode = chosen;
        for (const b of popup.querySelectorAll('[data-rules]'))
          b.setAttribute('aria-pressed', String(b.dataset.rules === mode));
        popup.querySelector('.tr-foot').textContent =
          (mode === 'classic'
            ? '传统象棋只支持玩家和大肥鱼。原参赛棋手席位将改由玩家控制。'
            : '红方先行，保留当前棋手和棋盘方向。') +
          (session.line.moves.length ? ' 新局将替换这份练习。' : '');
      };
      set(mode);
      for (const b of popup.querySelectorAll('[data-rules]')) b.onclick = () => set(b.dataset.rules);
      popup.querySelector('.primary').onclick = () => {
        popup.close();
        load({ mode, controllers: session.controllers, view: session.view });
      };
    }
    function download() {
      const { controllers, line, player } = session;
      const players = ['red', 'black'].map((side, i) => {
        const ids = new Set(line.playedBy.filter((_, j) => j % 2 === i));
        return ids.size > 1
          ? sideName(side) + '练习'
          : player(ids.size ? [...ids][0] : controllers[side])?.name || sideName(side) + '原谱';
      });
      const blob = new Blob([JSON.stringify(line.export(players, controllers, session.view), null, 2)], {
        type: 'application/json',
      });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'kw-training-' + Date.now() + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    function files() {
      const modal = sheet(
        '棋谱管理',
        '<div class="tr-files"><button data-export>' +
          icon('load') +
          '导出练习棋谱</button>' +
          '<button data-import>' +
          icon('upload') +
          '导入棋谱</button><input type="file" accept=".json,application/json" hidden>' +
          '<div class="tr-imports"></div></div><p class="tr-foot" role="status"></p>',
      );
      const find = (s) => modal.querySelector(s),
        file = find('input'),
        box = find('.tr-imports'),
        note = find('.tr-foot');
      find('[data-export]').disabled = !session.line.moves.length;
      find('[data-export]').onclick = download;
      note.textContent = '可导入争霸赛或换手练习的棋谱。选定一局会替换当前练习，原文件不变。';
      function offer(title, data) {
        const b = document.createElement('button');
        b.textContent = title;
        b.onclick = () => {
          try {
            load(data);
            modal.close();
          } catch {
            note.textContent = '这盘棋无法还原，当前练习已保留。';
          }
        };
        box.append(b);
      }
      if (!origin) {
        for (const [key, label] of [[copySlot, '观战'], [matchSlot, '人机对弈']]) {
          try {
            const stored = JSON.parse(localStorage.getItem(key));
            if (stored?.moves?.length) offer('上次从' + label + '带来的练习 · 第 ' + stored.cursor + ' 手', stored);
          } catch {}
        }
      }
      const saved = GameSeat.free();
      if (saved && saved.line.length <= 1600) {
        const copy = MatchAlbum.rebuild(createXiangqi('?mode=' + saved.mode), saved.line, saved.side);
        if (copy) {
          const rival = practiceGuest(saved) || ChessRoster.story;
          const names = saved.side === 'red' ? [human.name, rival.name] : [rival.name, human.name];
          const data = fromGame(
            saved.mode,
            copy.moves.map((r) => r.played),
            names,
            copy.moves.length,
          );
          offer('复制自由对弈 · ' + modeName(saved.mode) + ' · ' + copy.moves.length + ' 手', {
            ...data,
            view: saved.side,
          });
        }
      }
      find('[data-import]').onclick = () => file.click();
      file.onchange = async () => {
        const selected = file.files[0];
        if (!selected) return;
        try {
          if (selected.size > 1048576) throw Error();
          const raw = JSON.parse(await selected.text());
          if (!modal.open || !alive()) return;
          const { rules, loaded, extra, players } = readDuelRecord(raw);
          if (rules.rulesVersion !== 'skill-rounds-2') {
            note.textContent = '旧棋规的记录请到争霸赛回看，当前练习已保留。';
            return;
          }
          box.replaceChildren();
          const meta = extra.practice;
          loaded.forEach((m, i) => {
            const names = [players[i], players[1 - i]];
            offer(
              '第' + (i ? '二' : '一') + '局 · ' + names.join(' 对 ') + ' · ' + m.moves.length + ' 手',
              fromGame(raw.mode, m.moves, names, meta?.cursor, meta),
            );
          });
          note.textContent = '选择要练习的对局。落子前可退回任意一手。';
        } catch {
          note.textContent = '棋谱无效，当前练习已保留。';
        } finally {
          file.value = '';
        }
      };
    }

    function mountBoard() {
      ready = false;
      clearTimeout(pendingBoard);
      const { engine, mode } = session;
      $('.tr-loading').hidden = false;
      $('.tr-loading').textContent = '正在布棋';
      frame.src =
        './index-legacy.html?spectate&training&mode=' +
        mode +
        '&ui=guide4&preview=' +
        (BoardAssist.enabled() ? '1' : '0');
      pendingBoard = setTimeout(() => {
        if (ready || !alive()) return;
        $('.tr-loading').textContent = '棋盘加载中断，点此重试';
        $('.tr-loading').onclick = mountBoard;
      }, 15000);
      meter = loadSearchAssets(mode, true)
        .then(async () => {
          const ai = engine.createAI();
          await ai.prepareAnalysis();
          return ai;
        })
        .catch(() => null);
      refresh();
    }
    function receive(event) {
      if (!alive() || event.source !== frame.contentWindow || !event.data) return;
      const data = event.data;
      if (data.type === 'game-ready' && data.mode === session.mode) {
        ready = true;
        clearTimeout(pendingBoard);
        $('.tr-loading').hidden = true;
        $('.tr-loading').onclick = null;
        refresh();
        return;
      }
      if (!ready || data.ticket !== boardTicket || !manual()) return;
      if (data.type === 'training-move') {
        commit(data.move);
      } else if (data.type === 'piece-selected') {
        if (thinking === 'hint') cancel();
        tip = null;
        message = error = '';
        selected = data.pieceType ? data : null;
        preview = null;
        status();
      } else if (data.type === 'move-preview') {
        preview = data.preview;
        tips();
      }
    }
    listen(window, 'message', receive);
    listen(document, 'keydown', (event) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        app.querySelector('dialog[open]') ||
        event.target.matches('input,textarea,select')
      )
        return;
      const target = {
        ArrowLeft: session.line.cursor - 1,
        ArrowRight: session.line.cursor + 1,
        Home: 0,
        End: session.line.moves.length,
      }[event.key];
      if (!Number.isFinite(target)) return;
      event.preventDefault();
      seek(target);
    });
    listen(document, 'visibilitychange', () => {
      if (document.hidden) cancel(true);
      else {
        status();
        schedule();
      }
    });
    listen(window, 'pagehide', () => cancel(true));
    listen(window, 'pageshow', () => {
      status();
      schedule();
    });
    // A reference sheet must not let the AI finish a turn behind the dialog.
    // Run after the app's delegated click handler has created the guide.
    listen(app, 'click', (event) => {
      if (event.target.closest('[data-action=guide]') !== $('[data-action=guide]')) return;
      cancel();
      status();
      const modal = app.querySelector('dialog[open]');
      if (modal) modal.addEventListener('close', () => schedule(), { once: true });
      else schedule();
    });
    for (const b of root.querySelectorAll('[data-seat]')) b.onclick = () => chooseSeat(b.dataset.seat);
    btn('swap').onclick = () => assign({ red: session.controllers.black, black: session.controllers.red });
    btn('take').onclick = () => {
      if (session.line.result) return newGame();
      if (!manual()) return assign({ [session.line.turn]: 'human' });
      if (thinking === 'hint') {
        cancel();
        status();
        return;
      }
      tip = null;
      showBoard();
      compute(true);
    };
    btn('pause').onclick = () => {
      cancel();
      paused = !paused;
      error = message = '';
      status();
      schedule();
    };
    btn('one').onclick = () => {
      paused = true;
      if (thinking === 'ai') status();
      else compute(false);
    };
    btn('source').onclick = () => {
      cancel(true);
      if (session.line.canUndoRestore) session.line.undoRestore();
      else session.line.restore();
      seek(session.line.cursor);
    };
    btn('flip').onclick = () => {
      session.view = session.engine.enemy(session.view);
      tip = null;
      persist();
      showBoard();
      status();
    };
    btn('prev').onclick = () => seek(session.line.cursor - 1);
    btn('next').onclick = () => seek(session.line.cursor + 1);
    btn('end').onclick = () => seek(session.line.moves.length);
    btn('leave').onclick = close;
    btn('files').onclick = files;
    btn('new').onclick = btn('restart').onclick = newGame;
    slider.oninput = () => seek(Number(slider.value));
    if (origin || options?.start) persist();
    mountBoard();
  }
  return { open, create, fromGame, recordDetails, roster, pickSeat, savedGame };
})();

// A suggestion only. The match referee still decides the result after play.
function trainingDraw(engine, line) {
  if (line.cursor < 7 || line.result) return;
  const key = (b) =>
    JSON.stringify(b.map((row) => row.map((p) => p && [p.owner, p.type, p.upgraded, p.layer, p.groups])));
  const once = new Set(),
    twice = new Set();
  for (const { board, turn } of line.history) {
    if (turn === line.turn) continue;
    const k = key(board);
    if (once.has(k)) twice.add(k);
    once.add(k);
  }
  if (!twice.size) return;
  for (const z of engine.genAll(line.board, line.turn)) {
    const out = engine.applyMove(line.board, z.srcCol, z.srcRow, z);
    if (!out.kingCaptured && twice.has(key(out.board))) return z;
  }
}
