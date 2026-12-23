// Optional exercises in the guide. The normal referee resolves every move.
// Their ply targets and the agreed rook trade apply only to the exercises.
function showConvoy() {
  const entry = app.querySelector('dialog[open] .study-entry');
  if (!entry) return;
  const sheet = entry.closest('dialog');
  if (sheet.querySelector('.convoy')) return;
  const title = sheet.querySelector('h2');
  const trade = entry.dataset.study === 'bishop';
  const limit = trade ? 13 : 27;
  const savedTitle = title.textContent;
  title.textContent = trade ? '移相换路' : '御驾亲征';
  const back = document.createElement('button');
  back.className = 'convoy-back';
  buttonLabel(back, 'back', trade ? '相魂' : '车魂');
  title.before(back);
  const study = document.createElement('section');
  study.className = trade ? 'convoy exchange' : 'convoy';
  study.innerHTML = `
    <div class="convoy-board">
      <iframe tabindex="-1" data-sound-board title="${title.textContent}棋盘" src="./index-legacy.html?spectate&mode=kw&ui=game6"></iframe>
      <div class="convoy-targets" role="group" aria-label="选择红子或落点"></div>
    </div>
    <div class="convoy-coach">
      <div class="convoy-hero"><span>七魂全开 · 红先</span><h3>${trade ? '兑车留相' : '一车一帅'}</h3><b>${trade ? '十三手擒将' : '二十七手擒将'}</b></div>
      <div class="convoy-info"><strong>准备棋盘</strong><span></span></div>
      <div class="convoy-track" aria-hidden="true">${'<i></i>'.repeat(limit)}</div>
      <p role="status">正在摆棋…</p>
      <div class="convoy-moves"></div>
      <div class="convoy-controls">
        <button data-do="undo" disabled>${icon('undo')}悔棋</button>
        <button data-do="hint" disabled>${icon('spark')}提示一步</button>
        <button data-do="reset" disabled>${icon('restart')}重来</button>
        <button data-do="play" disabled>${icon('play')}看解法</button>
      </div>
      <small>${trade ? '本题约定黑车吃车，红帅回吃。' : '双方各走一步算两手，可随时暂停推演。'}</small>
    </div>`;
  const get = (s) => study.querySelector(s);
  const ctl = (name) => get('[data-do="' + name + '"]');
  const note = get('p'),
    frame = get('iframe'),
    targets = get('.convoy-targets');
  const e = drillEngine;
  const start = () => {
    const b = e.emptyBoard();
    const pieces = trade
      ? [
          [4, 8, 'red', 'K'],
          [2, 9, 'red', 'B'],
          [4, 9, 'red', 'R'],
          [3, 0, 'black', 'R'],
        ]
      : [
          [0, 6, 'red', 'R'],
          [4, 9, 'red', 'K'],
        ];
    pieces.push([4, 0, 'black', 'K']);
    for (const [x, y, owner, type] of pieces)
      b[y][x] = { type, owner, layer: 1, groups: [1], upgraded: true };
    return b;
  };
  let m,
    ai,
    timer,
    selected,
    hint,
    suggestion,
    playing = false,
    pending = false,
    ready = false;
  let moves = [],
    seq = [];
  // A checked example for browsers without deflate-raw. Never apply it
  // after the player has diverged from the example.
  const example = trade
    ? [14, 11, 6, 0, 0, 0, 1, 2, 1, 4, 4, 0, 3]
    : [10, 0, 3, 0, 18, 0, 2, 0, 7, 0, 12, 2, 0, 1, 1, 0, 2, 1, 19, 1, 2, 0, 0, 1, 18, 2, 3];
  const active = () => sheet.open && study.isConnected;
  function leave() {
    clearTimeout(timer);
    sheet.removeEventListener('close', leave);
    study.remove();
    back.remove();
    title.textContent = savedTitle;
    sheet.setAttribute('aria-label', savedTitle);
    if (sheet.open) entry.focus({ preventScroll: true });
  }
  function board(ms = 0) {
    const n = seq.length,
      z = m.moves[n - 1];
    BoardAssist.position(
      frame,
      m.board,
      z && MatchAlbum.endpoints(z),
      ArenaDesk.traceAt(e, m, n),
      m.history[n - 1]?.board,
      false,
      ms,
    );
  }
  // In the second exercise both rook moves end on d0. Hold the two
  // exchange replies fixed so that only the bishop's square changes.
  const setup = () => trade && seq.length < 3;
  const isChoice = (z) =>
    z.srcCol === 4 &&
    z.srcRow === 9 &&
    z.row === 9 &&
    ((z.col === 3 && z.kind === 'move') || (z.col === 2 && z.kind === 'charge'));
  const responding = () => m.turn === 'black' || (trade && seq.length === 2);
  function plan() {
    moves = m.choices();
    if (!moves.length) return null;
    if (setup()) {
      const z = !seq.length
        ? moves.find((z) => isChoice(z) && z.kind === 'charge')
        : moves.find(
            (z) =>
              z.srcRow === (seq.length === 1 ? 0 : 8) &&
              z.srcCol === (seq.length === 1 ? 3 : 4) &&
              z.col === 3 &&
              z.row === 9 &&
              z.kind === 'eat',
          );
      return { z };
    }
    const preferred = ai.bestMove(m.board, m.turn, 50, [], { nodes: 2048, analyze: true });
    const z = moves[findMoveIndex(moves, preferred)];
    const { reason, score } = ai.searchStats();
    if (['endgame', 'forced-loss', 'capture', 'hold'].includes(reason)) {
      const distance = reason === 'hold' ? 0 : Math.sign(score) * (30000 - Math.abs(score));
      return { z, distance };
    }
    if (seq.every((index, i) => example[i] === index) && moves[example[seq.length]])
      return { z: moves[example[seq.length]] };
    return { z };
  }
  function missed() {
    const d = suggestion?.distance;
    return d !== undefined && ((m.turn === 'red' ? d : -d) <= 0 || seq.length + Math.abs(d) > limit);
  }
  function moveText() {
    const n = seq.length;
    if (m.result) {
      if (m.result.winner === 'red') {
        const ending = trade
          ? m.result.reason === '波动杀王'
            ? '相落在九宫中心，十字波正好击中黑将。'
            : '相飞进九宫，捉住了黑将。'
          : '车和帅封住了黑将的退路。';
        return '第 ' + n + ' 手，红方擒将！' + ending;
      }
      if (m.result.winner === 'black') return '红帅失守。悔一步，先避开黑将的攻击。';
      return (
        (m.result.reason === '三次重复' ? '相同局面出现了三次。' : '已满 ' + limit + ' 手，黑将还在。') +
        '悔棋再试，或从头看解法。'
      );
    }
    if (setup()) {
      if (!n)
        return hint
          ? '点红相，先把它推到左下角。车停在六路，恰好能跟黑车交换。'
          : '红车已选中。点绿点平车，或点红相冲撞。两种走法都能兑车，哪一种能赢？';
      if (!playing && !pending) return '推演已暂停。点「继续兑车」看下一步。';
      return n === 1
        ? '红车停在六路。按题目约定，黑车接下来会吃掉红车。'
        : '红帅回吃黑车，长到两层。留心红相现在的位置。';
    }
    if (hint) {
      if (!n) return '先退车。把车和帅摆在同一条底线上，中间留出空位。';
      if (trade && !missed() && m.board[hint.srcRow][hint.srcCol].type === 'K')
        return '相先别动。走一步帅，把行棋权交给黑将，等它自己走进相的攻击范围。';
      if (hint.kind === 'charge') return '点带「推」的帅。车会停在它身后，把帅送到另一头。';
      return '试试「' + ArenaDesk.label(m.board, hint) + '」。金圈标出了落点。';
    }
    if (selected !== null) {
      if (moves.some((z) => z.srcRow * 9 + z.srcCol === selected && z.kind === 'charge'))
        return '点帅就能发动冲撞。想改走帅，先点车取消选择。';
      if (trade && m.board[Math.floor(selected / e.COLS)][selected % e.COLS].type === 'B')
        return '相每次斜跳两格。瞄准九宫正中，落地的十字波也能杀将。';
      return m.board[Math.floor(selected / e.COLS)][selected % e.COLS].type === 'K'
        ? '帅在九宫里能斜走。出宫以后，每步只能横走或直走一格。'
        : '绿点可以落车。让车和帅站在同一行或同一列，试试冲撞。';
    }
    if (!playing && !pending && m.turn === 'black') return '推演已暂停。点「黑方应手」看对方如何防守。';
    if (!n) return '你执红，黑将会尽量拖延。点红车或红帅，试着在 27 手内拿下这盘棋。';
    const d = suggestion.distance;
    if (trade && n <= 4)
      return m.moves[0].kind === 'move'
        ? '平车后，相还在原路，怎么跳也到不了九宫中心，黑方能守和。悔棋试试冲撞。'
        : '相被推到了角上，终于能飞到黑方九宫的正中央。现在轮到它主攻了。';
    if (missed()) return '黑方能撑到第 ' + limit + ' 手。悔一步，换条路线试试。';
    if (trade && (playing || m.turn === 'black')) {
      if (n < 9) return '相沿着新的路线过河。它落在九宫中心时，连上下左右四格也能打到。';
      return '不必急着飞相。有时横走一步帅，就能等到黑将离开角落。';
    }
    if (m.moves[n - 1].kind === 'charge') return '车停在帅原位旁边，帅借力冲到了棋盘边。';
    if (playing || m.turn === 'black') {
      if (n < 4) return '先把帅横着送到边线。车在后面，等着再推一程。';
      if (n < 11) return '帅沿边线前进两步，车再跟到它身后。中间那一格空位很关键。';
      if (n < 17) return '帅已经到了对岸。贴近黑将的九宫，逐个封住它的落点。';
      return '车守住一条线，帅从侧面靠近，留给黑将的空位就越来越少。';
    }
    return d === undefined
      ? '轮到红方了。先看一看黑将还剩几条退路。'
      : '黑方全力防守时，红方还需 ' + d + ' 手取胜。';
  }
  function target(x, y, style, label, click) {
    const b = document.createElement('button');
    b.className = style;
    b.dataset.square = 'abcdefghi'[x] + (9 - y);
    b.style.left = ((e.PAD + x * e.CELL) * 100) / e.W + '%';
    b.style.top = ((e.PAD + y * e.CELL) * 100) / e.H + '%';
    b.setAttribute('aria-label', label + '，' + b.dataset.square);
    b.onclick = click;
    targets.append(b);
  }
  function controls() {
    targets.replaceChildren();
    const blocked = !ready || playing || pending || !!m.result;
    ctl('hint').disabled = blocked;
    ctl('undo').disabled = !seq.length;
    ctl('reset').disabled = ctl('play').disabled = !ready;
    buttonLabel(
      ctl('hint'),
      'spark',
      responding() && !blocked ? (setup() ? '继续兑车' : '黑方应手') : '提示一步',
    );
    buttonLabel(
      ctl('play'),
      playing ? 'pause' : 'play',
      playing ? '暂停' : m.result || !seq.length ? '看解法' : missed() ? '从头看解法' : '自动推演',
    );
    if (blocked) return;
    if (responding()) return;
    const used = new Set();
    for (const z of moves) {
      if (z.srcRow * 9 + z.srcCol !== selected || (setup() && !isChoice(z))) continue;
      const at = z.row * 9 + z.col;
      used.add(at);
      const type = z.kind === 'charge' ? 'push' : z.kind === 'eat' ? 'take' : 'landing';
      target(z.col, z.row, type + (z === hint ? ' indicated' : ''), ArenaDesk.label(m.board, z), () => go(z));
    }
    if (setup()) {
      const origin = document.createElement('span');
      origin.className = 'origin';
      origin.style.left = ((e.PAD + 4 * e.CELL) * 100) / e.W + '%';
      origin.style.top = ((e.PAD + 9 * e.CELL) * 100) / e.H + '%';
      targets.append(origin);
      return;
    }
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 9; x++) {
        const p = m.board[y][x],
          at = y * 9 + x;
        if (p?.owner !== 'red' || used.has(at)) continue;
        target(x, y, selected === at ? 'chosen' : 'own', '选择红' + MatchAlbum.glyph(p), () => {
          selected = selected === at ? null : at;
          hint = null;
          playStone();
          paint();
        });
      }
  }
  function paint() {
    const n = seq.length;
    controls();
    get('.convoy-info strong').textContent = m.result
      ? m.result.winner === 'red'
        ? '擒将成功'
        : m.result.winner
          ? '红帅失守'
          : '和棋'
      : playing
        ? '推演中'
        : m.turn === 'black'
          ? '黑方应手'
          : '红方走棋';
    get('.convoy-info span').textContent = n + ' / ' + limit + ' 手';
    Array.from(get('.convoy-track').children).forEach(
      (s, i) => (s.className = i >= n ? '' : i % 2 ? 'dark' : 'lit'),
    );
    note.textContent = moveText();
    get('.convoy-moves').textContent =
      m.moves
        .slice(-2)
        .map((z, i) => {
          const j = Math.max(0, n - 2) + i;
          return j + 1 + '　' + ArenaDesk.label(m.history[j].board, z);
        })
        .join('　') || (trade ? '目标　兑车后用单相取胜' : '目标　用车把帅推出九宫');
  }
  function go(z) {
    if (!active() || m.result) return;
    const k = findMoveIndex(moves, z);
    if (k < 0) return;
    clearTimeout(timer);
    m.play(k);
    seq.push(k);
    selected = hint = null;
    suggestion = plan();
    if (m.result) playing = false;
    const ms = z.kind === 'charge' ? 900 : 380;
    pending = !m.result;
    board(ms);
    paint();
    if (pending)
      timer = setTimeout(
        () => {
          pending = false;
          if (!active()) return;
          if (playing || responding()) go(suggestion.z);
          else paint();
        },
        playing ? ms + 820 : responding() ? ms + 350 : SoulStage.reduced() ? 0 : ms,
      );
  }
  function reset(line = []) {
    clearTimeout(timer);
    playing = pending = false;
    selected = hint = null;
    seq = line;
    if (trade && !seq.length) selected = 9 * e.COLS + 4;
    m = createMatch({ ...e, initBoard: start }, limit);
    for (const index of seq) m.play(index);
    suggestion = plan();
    board();
    paint();
  }
  ctl('reset').onclick = () => reset();
  ctl('undo').onclick = () =>
    reset(trade && seq.length <= 4 ? [] : seq.slice(0, seq.length - (seq.length % 2 ? 1 : 2)));
  ctl('hint').onclick = () => {
    if (responding()) return go(suggestion.z);
    hint = suggestion.z;
    selected = hint.srcRow * 9 + hint.srcCol;
    paint();
  };
  ctl('play').onclick = () => {
    if (playing) {
      clearTimeout(timer);
      pending = playing = false;
      paint();
      return;
    }
    if (m.result || missed()) reset();
    playing = true;
    paint();
    if (!pending) go(suggestion.z);
  };
  frame.onload = () => {
    if (m && active()) board();
  };
  back.onclick = leave;
  sheet.setAttribute('aria-label', title.textContent);
  sheet.addEventListener('close', leave);
  sheet.append(study);
  back.focus({ preventScroll: true });
  loadExhibitionAssets()
    .then(async () => {
      if (!active()) return;
      ai = e.createAI();
      await ai.prepareEndgames(start(), 'red', Date.now() + 2000);
      if (!active()) return;
      ready = true;
      reset();
    })
    .catch(() => {
      if (active()) note.textContent = '棋手载入失败。请返回车魂页再试。';
    });
}
document.addEventListener('DOMContentLoaded', () => {
  if (['#convoy', '#bishop'].includes(location.hash)) {
    guide(location.hash === '#bishop' ? 'bishop' : 'rook');
    showConvoy();
  }
});
