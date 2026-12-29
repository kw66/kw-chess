const endgameStudies = {
  rook: {
    title: '御驾亲征',
    team: '一车一帅',
    goal: '二十七手擒将',
    task: '用车把帅推出九宫',
    men: [
      [0, 6, 'R'],
      [4, 9, 'K'],
    ],
    example: [10, 0, 3, 0, 18, 0, 2, 0, 7, 0, 12, 2, 0, 1, 1, 0, 2, 1, 19, 1, 2, 0, 0, 1, 18, 2, 3],
  },
  bishop: {
    title: '移相换路',
    team: '兑车留相',
    goal: '十三手擒将',
    task: '兑车后用单相取胜',
    men: [
      [4, 8, 'K'],
      [2, 9, 'B'],
      [4, 9, 'R'],
      [3, 0, 'R', 1, 'black'],
    ],
    example: [14, 11, 6, 0, 0, 0, 1, 2, 1, 4, 4, 0, 3],
  },
  advisor: {
    title: '双仕锁宫',
    team: '两路斜线',
    goal: '九手擒将',
    task: '让两枚仕封住不同的退路',
    men: [
      [2, 3, 'A'],
      [8, 6, 'A'],
      [4, 9, 'K'],
    ],
    example: [5, 0, 7, 0, 7, 0, 5, 2, 5],
  },
  pawn: {
    title: '合兵破宫',
    team: '双兵渡河',
    goal: '九手擒将',
    task: '用兵突破九宫',
    men: [
      [2, 5, 'P'],
      [3, 5, 'P'],
      [4, 9, 'K'],
    ],
    example: [0, 0, 6, 0, 6, 0, 6, 0, 8],
  },
  horse: {
    title: '双马分兵',
    team: '双马夹击',
    goal: '五手擒将',
    task: '让两匹马分头封路',
    men: [
      [2, 4, 'H', 2],
      [4, 9, 'K'],
    ],
    example: [11, 0, 22, 2, 23],
  },
};

// Optional exercises in the guide. The normal referee resolves every move.
// Their ply targets and the agreed rook trade apply only to the exercises.
function showConvoy(options = {}) {
  const series = !!options.series;
  const entry = series ? options.entry : app.querySelector('dialog[open] .study-entry');
  if (!entry) return;
  const sheet = entry.closest('dialog');
  if (sheet.querySelector('.convoy')) return;
  const title = sheet.querySelector('h2');
  const kind = entry.dataset.study;
  const problem = series ? Trials.problem(kind) : endgameStudies[kind];
  const extra = !!problem.art,
    art = problem.art || kind;
  if (series) sheet.querySelector('.trial-atlas').hidden = true;
  let assisted = false,
    watched = false;
  // The line doubles as a guided example for browsers without deflate-raw.
  const example = problem.example,
    limit = example.length,
    allowance = limit + (series ? 4 : 0);
  const trade = kind === 'bishop',
    horse = kind === 'horse',
    advisor = kind === 'advisor',
    pawn = kind === 'pawn';
  let compare = false;
  const savedTitle = title.textContent;
  title.textContent = problem.title;
  const back = document.createElement('button');
  back.className = 'convoy-back';
  buttonLabel(back, 'back', series ? '关卡' : PIECE_BY_KEY[kind].title);
  title.before(back);
  const study = document.createElement('section');
  study.className = 'convoy study-' + art;
  study.innerHTML = `
    <div class="convoy-board">
      <iframe tabindex="-1" data-sound-board title="${title.textContent}棋盘" src="./index-legacy.html?spectate&mode=kw&ui=training1"></iframe>
      <div class="convoy-targets" role="group" aria-label="选择红子或落点"></div>
    </div>
    <div class="convoy-coach">
      <div class="convoy-hero"><span>七魂全开 · 红先</span><h3>${problem.team}</h3><b>${problem.goal}</b></div>
      <div class="convoy-info"><strong>准备棋盘</strong><span></span></div>
      <div class="convoy-track" aria-hidden="true">${'<i></i>'.repeat(limit)}</div>
      <p role="status">正在摆棋…</p>
      <div class="convoy-skills" hidden></div>
      <div class="convoy-moves"></div>
      <div class="convoy-award" hidden></div>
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
  get('.convoy-hero').style.setProperty(
    '--art',
    'url("' + new URL('./assets/story-art/q-jade-' + art + '.webp', document.baseURI).href + '")',
  );
  if (series) sheet.scrollTop = 0;
  const start = () => {
    const b = e.emptyBoard();
    for (const [x, y, type, layer = 1, owner = 'red'] of problem.men)
      b[y][x] = { type, owner, layer, groups: [layer], upgraded: true };
    const [kx, ky] = problem.black || [4, 0];
    b[ky][kx] = { type: 'K', owner: 'black', layer: 1, groups: [1], upgraded: true };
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
  let layers = 1;
  const active = () => sheet.open && study.isConnected;
  function leave() {
    clearTimeout(timer);
    sheet.removeEventListener('close', leave);
    study.remove();
    back.remove();
    title.textContent = savedTitle;
    sheet.setAttribute('aria-label', savedTitle);
    if (!sheet.open) return;
    if (series) {
      Trials.menu(sheet);
      sheet.querySelector('[data-study="' + kind + '"]').focus();
    } else entry.focus({ preventScroll: true });
  }
  function board(ms = 0) {
    if (compare) {
      const sibling = start();
      sibling[6][7] = sibling[6][8];
      sibling[6][8] = null;
      BoardAssist.position(frame, sibling, null, null, null, false, 0);
      return;
    }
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
    if (playing && seq.every((index, i) => example[i] === index) && moves[example[seq.length]])
      return { z: moves[example[seq.length]] };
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
    if (compare) return '右仕的起点往左挪了一格。两枚仕现在都只能走青圈，黑将在菱形标记之间就能守和。';
    if (m.result) {
      if (m.result.winner === 'red') {
        if (extra)
          return (
            '第 ' +
            n +
            ' 手，红方擒将！' +
            (seq.every((index, i) => example[i] === index) ? problem.finish : '这条路也能赢。')
          );
        const ending = advisor
          ? m.result.reason === '波动杀王'
            ? '一枚仕封住退路，另一枚仕落地，斜线光波击中黑将。'
            : '一枚仕封路，另一枚仕捉住了黑将。'
          : horse
            ? '两匹马分头封路，黑将没能逃出去。'
            : pawn
              ? m.result.reason === '爆炸杀王'
                ? '两层兵能炸到两格外，刚好够到黑将。'
                : '红兵进了九宫，擒住黑将。'
              : trade
                ? m.result.reason === '波动杀王'
                  ? '相落在九宫中心，十字波正好击中黑将。'
                  : '相飞进九宫，捉住了黑将。'
                : '车和帅封住了黑将的退路。';
        return '第 ' + n + ' 手，红方擒将！' + ending;
      }
      if (m.result.winner === 'black') return '红帅失守。悔一步，先避开黑将的攻击。';
      return (
        (m.result.reason === '三次重复'
          ? '相同局面出现了三次。'
          : m.result.reason === '双王同归'
            ? '两军同归。'
            : '已满 ' + allowance + ' 手，黑将还在。') + '悔棋再试，或从头看解法。'
      );
    }
    if (extra) {
      if (hint)
        return hint.kind === 'explode'
          ? '爆炸可以接力。点「自爆」，看第二轮能波及哪里。'
          : '试试「' +
              ArenaDesk.label(m.board, hint) +
              '」。' +
              (hint.kind === 'merge' ? '点「合体」。' : '金圈标出了落点。');
      if (!playing && !pending && m.turn === 'black') return '推演已暂停。点「黑方应手」继续。';
      if (!n) return problem.clue;
      if (missed()) return '按这条路线走，黑将有机会拖过目标手数。可以继续挑战，或悔棋换招。';
      if (playing || responding()) return problem.task + '。';
      if (selected !== null) return '看清黑将还能往哪儿逃，再点落点。';
      return (
        '轮到红方了。' +
        (suggestion.distance > 0 ? '黑方全力防守时，还需 ' + suggestion.distance + ' 手取胜。' : problem.clue)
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
      if (advisor && !n) return '先动右仕。它离九宫更远，左仕留在原处就能封路。';
      if (horse && !n) return '先拆一层。金圈里的落点能让两匹马分守两路。';
      if (pawn && !n) return '点金圈里的友兵。两兵立刻合体，下一手就能一起过河。';
      if (hint.kind === 'explode') return '黑将已经进入爆炸范围。点「自爆」，让爆炸波及黑将。';
      if (hint.kind === 'merge') return '先点「合体」，再决定要不要拆开。';
      if (horse || pawn || advisor) return '试试「' + ArenaDesk.label(m.board, hint) + '」。金圈标出了落点。';
      if (!n) return '先退车。把车和帅摆在同一条底线上，中间留出空位。';
      if (trade && !missed() && m.board[hint.srcRow][hint.srcCol].type === 'K')
        return '相先别动。走一步帅，把行棋权交给黑将，等它自己走进相的攻击范围。';
      if (hint.kind === 'charge') return '点带「推」的帅。车会停在它身后，把帅送到另一头。';
      return '试试「' + ArenaDesk.label(m.board, hint) + '」。金圈标出了落点。';
    }
    if (selected !== null) {
      const unit = m.board[Math.floor(selected / 9)][selected % 9];
      if (unit.type === 'A') return '选中的仕只走自己这一路，光波也落在同一路。看九宫里的标记，哪边还缺人？';
      if (unit.type === 'H') {
        if (unit.layer === 2 && unit.groups.length === 1)
          return layers === 2
            ? '两匹马还在一起。整叠走，还是先拆开？'
            : '现在只走一匹马，另一匹留在原地，可以相互接应。';
        return '留意另一匹马能跳到哪儿。两匹马分守不同的落点，更容易困住黑将。';
      }
      if (unit.type === 'P') {
        if (unit.layer > 1) return '两层兵的爆炸能波及两格。拆开以后，每个兵只能炸到一格。';
        return '绿点可以走，蓝圈可以合兵。兵走到友兵头上会立即合体。';
      }
      if (moves.some((z) => z.srcRow * 9 + z.srcCol === selected && z.kind === 'charge'))
        return '点帅就能发动冲撞。想改走帅，先点车取消选择。';
      if (trade && m.board[Math.floor(selected / e.COLS)][selected % e.COLS].type === 'B')
        return '相每次斜跳两格。瞄准九宫正中，落地的十字波也能杀将。';
      return m.board[Math.floor(selected / e.COLS)][selected % e.COLS].type === 'K'
        ? '帅在九宫里能斜走。出宫以后，每步只能横走或直走一格。'
        : '绿点可以落车。让车和帅站在同一行或同一列，试试冲撞。';
    }
    if (!playing && !pending && m.turn === 'black') return '推演已暂停。点「黑方应手」看对方如何防守。';
    if (!n && advisor) return '左仕能走到九宫里的青圈，右仕能走到菱形。要把退路都封住，先动哪一枚？';
    if (!n && horse) return '两匹马已经合体。点红马，想想怎样在五手内擒将。';
    if (!n && pawn) return '河边的两个兵能在九手内拿下黑将。先动哪一枚？';
    if (!n) return '你执红，黑将会尽量拖延。点红车或红帅，试着在 27 手内拿下这盘棋。';
    const d = suggestion.distance;
    if (trade && n <= 4)
      return m.moves[0].kind === 'move'
        ? '平车后，相还在原路，怎么跳也到不了九宫中心，黑方能守和。悔棋试试冲撞。'
        : '相被推到了角上，终于能飞到黑方九宫的正中央。现在轮到它主攻了。';
    if (missed()) {
      if (advisor && n <= 2) return '左仕已经够近了。悔一步，让右仕先往九宫赶。';
      if (horse && n <= 2 && m.moves[0].layers === 2)
        return '整叠走慢了一步。悔棋后选「拆一层」，留一匹马接应。';
      if (pawn && n <= 2 && m.moves[0].kind !== 'stack')
        return '分开进兵赶不及。点「悔棋」，试着把一个兵叠到另一个兵上。';
      return '黑方能撑到第 ' + limit + ' 手。悔一步，换条路线试试。';
    }
    if (advisor) {
      if (n <= 4) return '右仕往九宫靠，左仕先别动。黑将能走到另一组斜线上，仕却不能换路。';
      if (n <= 6) return '两枚仕各守一路。光波还能多打斜前方一格，留意黑将的退路。';
      return '看清黑将站在哪一组斜线上。直接吃将和斜线光波都能取胜。';
    }
    if (horse) {
      if (n <= 2) return '同一个落点，只走上面的一层，就能在原位再留一匹马。';
      return '一匹马看住退路，另一匹马等黑将靠近。';
    }
    if (pawn) {
      if (n <= 2) return '兵一叠上就自动合体。两层一起过河，爆炸能波及两格。';
      if (n >= 7) return '从兵的位置横竖各数两格。黑将落在这个方框里，自爆就能命中。';
      return '两层兵一起过河。黑将每走一步，能躲开爆炸的位置就更少。';
    }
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
  function previewBlast(z) {
    targets.querySelector('.blast-field')?.remove();
    if (!z) return;
    // Use the same round-by-round resolution as the actual move.
    const outcome = e.applyMove(m.board, z.srcCol, z.srcRow, z, true);
    const area = document.createElement('div');
    area.className = 'blast-field';
    area.setAttribute('aria-hidden', 'true');
    for (const round of outcome.explosionRounds)
      for (const point of round.sources) {
        const radius = point.radius;
        const left = Math.max(0, point.col - radius),
          right = Math.min(e.COLS - 1, point.col + radius);
        const top = Math.max(0, point.row - radius),
          bottom = Math.min(e.ROWS - 1, point.row + radius);
        const rect = document.createElement('i');
        rect.style.left = ((e.PAD + e.CELL * (left - 0.45)) * 100) / e.W + '%';
        rect.style.top = ((e.PAD + e.CELL * (top - 0.45)) * 100) / e.H + '%';
        rect.style.width = (e.CELL * (right - left + 0.9) * 100) / e.W + '%';
        rect.style.height = (e.CELL * (bottom - top + 0.9) * 100) / e.H + '%';
        area.append(rect);
      }
    targets.prepend(area);
  }
  function skills(blocked) {
    const box = get('.convoy-skills');
    box.replaceChildren();
    box.hidden = true;
    if (blocked || responding() || (selected === null && !(advisor && !seq.length))) return;
    const actions = moves.filter((z) => z.srcRow * 9 + z.srcCol === selected);
    const button = (label, on, callback) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = callback;
      if (on != null) b.setAttribute('aria-pressed', String(on));
      box.append(b);
      box.hidden = false;
      return b;
    };
    const canChoose =
      actions.some((z) => z.layers === 2 && z.kind !== 'merge' && z.kind !== 'explode') &&
      actions.some((z) => z.layers === 1);
    if (advisor && !seq.length) {
      button(compare ? '回到原题' : '对照摆法 · 右仕左移一格', compare, () => {
        compare = !compare;
        selected = hint = null;
        board();
        paint();
        box.firstElementChild.focus({ preventScroll: true });
      });
      return;
    }
    if (canChoose)
      for (const n of [2, 1])
        button(n === 2 ? '整叠走' : '拆一层', layers === n, () => {
          layers = n;
          hint = null;
          paint();
          box.children[2 - n].focus({ preventScroll: true });
        });
    for (const z of actions)
      if (z.kind === 'explode' || z.kind === 'merge') {
        const label = z.kind === 'merge' ? '合体' : canChoose && layers === 1 ? '整叠自爆' : '自爆';
        const b = button(label, null, () => go(z));
        b.className = z.kind + (hint === z ? ' indicated' : '');
        if (z.kind === 'explode') {
          if (hint === z) previewBlast(z);
          b.onmouseenter = b.onfocus = () => previewBlast(z);
          b.onmouseleave = b.onblur = () => {
            if (hint !== z && !b.matches(':focus-visible')) previewBlast(null);
          };
        }
      }
  }
  // A diagonal step and its wave both preserve (file + rank) parity.
  // Only the king may cross between these two sets of palace squares.
  function routes() {
    const focus = selected !== null && m.board[(selected / 9) | 0][selected % 9]?.type === 'A';
    for (let y = 0; y < 3; y++)
      for (let x = 3; x < 6; x++) {
        if (m.board[y][x]) continue;
        const even = !((x + y) & 1);
        if (focus && ((x + y) & 1) !== (selected & 1)) continue;
        const mark = document.createElement('i');
        mark.className = even ? 'diagonal diamond' : 'diagonal ring';
        mark.setAttribute('aria-hidden', 'true');
        mark.style.left = ((e.PAD + x * e.CELL) * 100) / e.W + '%';
        mark.style.top = ((e.PAD + y * e.CELL) * 100) / e.H + '%';
        targets.append(mark);
      }
  }
  function starNote(button, text) {
    const note = document.createElement('span');
    note.className = 'star-note';
    note.textContent = text;
    button.append(note);
  }
  function controls() {
    targets.replaceChildren();
    const blocked = !ready || playing || pending || !!m.result;
    if (advisor && !blocked) routes();
    skills(blocked);
    ctl('hint').disabled = blocked || compare;
    ctl('undo').disabled = !seq.length;
    ctl('reset').disabled = !ready;
    ctl('play').disabled = !ready || compare;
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
    // Only the twelve scored challenges use stars. Letting Black respond never counts as help.
    if (series) {
      buttonLabel(ctl('reset'), 'restart', watched ? '重来可摘星' : '重来');
      if (!ctl('hint').disabled && !responding() && !watched) {
        const ceiling = Trials.score(seq.length + 1, limit, true, false);
        starNote(ctl('hint'), ['本次无星', '最多一星', '最多两星'][ceiling]);
      }
      if (!ctl('play').disabled && !playing && !watched) starNote(ctl('play'), '本次无星');
    }
    if (blocked || compare) return;
    if (responding()) return;
    const used = new Set();
    for (const z of moves) {
      if (z.srcRow * 9 + z.srcCol !== selected || (setup() && !isChoice(z))) continue;
      if (z.kind === 'merge' || z.kind === 'explode' || z.layers !== layers) continue;
      const at = z.row * 9 + z.col;
      used.add(at);
      const type =
        z.kind === 'charge' ? 'push' : z.kind === 'eat' ? 'take' : z.kind === 'stack' ? 'stack' : 'landing';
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
          layers = e.getDefaultMoveLayers(p);
          hint = null;
          playStone();
          paint();
        });
      }
  }
  function award() {
    const box = get('.convoy-award');
    box.hidden = !series || m.result?.winner !== 'red';
    if (box.hidden) return;
    const stars = Trials.score(seq.length, limit, assisted, watched);
    const next = Trials.list[Trials.list.indexOf(kind) + 1];
    if (stars) Trials.earned(kind, stars);
    box.innerHTML = `<span>${stars ? Trials.badges(stars) + (stars === 3 ? '独立破局' : stars === 2 ? '借助提示' : '加时破局') : '看过推演 · 重来可摘星'}</span>
    <button type="button">${!stars ? '自己试试' : next ? '下一关' : '返回关卡'}${icon('next')}</button>`;
    box.querySelector('button').onclick = () => {
      if (!stars) return ctl('reset').click();
      leave();
      if (next) sheet.querySelector('[data-study="' + next + '"]').click();
    };
  }
  function paint() {
    const n = seq.length;
    controls();
    award();
    get('.convoy-info strong').textContent = compare
      ? '摆棋对照 · 黑可守和'
      : m.result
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
    get('.convoy-info span').textContent =
      (n > limit ? '加时 ' : '') + n + ' / ' + (n > limit ? allowance : limit) + ' 手';
    Array.from(get('.convoy-track').children).forEach(
      (s, i) => (s.className = i >= n ? '' : i % 2 ? 'dark' : 'lit'),
    );
    note.textContent = moveText();
    get('.convoy-moves').textContent = compare
      ? '只改变初始摆法，仕仍然只能斜走。'
      : m.moves
          .slice(-2)
          .map((z, i) => {
            const j = Math.max(0, n - 2) + i;
            return j + 1 + '　' + ArenaDesk.label(m.history[j].board, z);
          })
          .join('　') || '目标　' + problem.task;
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
    compare = false;
    playing = pending = false;
    selected = hint = null;
    seq = line;
    layers = 1;
    if (trade && !seq.length) selected = 9 * e.COLS + 4;
    m = createMatch({ ...e, initBoard: start }, allowance);
    for (const index of seq) m.play(index);
    suggestion = plan();
    board();
    paint();
  }
  ctl('reset').onclick = () => {
    watched = assisted = false;
    reset();
  };
  ctl('undo').onclick = () =>
    reset(trade && seq.length <= 4 ? [] : seq.slice(0, seq.length - (seq.length % 2 ? 1 : 2)));
  ctl('hint').onclick = () => {
    if (responding()) return go(suggestion.z);
    assisted = true;
    hint = suggestion.z;
    selected = hint.srcRow * 9 + hint.srcCol;
    layers = hint.kind === 'merge' ? 1 : hint.layers;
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
    watched = playing = true;
    suggestion = plan();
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
  loadSearchAssets(e._MODE)
    .then(async () => {
      if (!active()) return;
      ai = e.createAI();
      await ai.prepareEndgames(start(), 'red', Date.now() + 2000);
      if (!active()) return;
      ready = true;
      reset();
    })
    .catch(() => {
      if (active()) note.textContent = '棋手载入失败。请返回图鉴再试。';
    });
}
document.addEventListener('DOMContentLoaded', () => {
  if (location.hash === '#trials') return Trials.open();
  const kind = {
    '#convoy': 'rook',
    '#bishop': 'bishop',
    '#pawn': 'pawn',
    '#advisor': 'advisor',
    '#horse': 'horse',
  }[location.hash];
  if (kind) {
    guide(kind);
    showConvoy();
  }
});
