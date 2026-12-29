// A branch always starts from a copy of a replay frame. It owns its search,
// does not send game-end messages and never writes story progress.
const Variation = (() => {
  function target(moves, values, side) {
    let pick = 0,
      worst = 0;
    for (let i = 0; i < moves.length; i++)
      if (moves[i].side === side && moves[i].played) {
        const loss = values[i] - values[i + 1];
        if (loss > worst) {
          worst = loss;
          pick = i + 1;
        }
      }
    return worst >= 4 ? pick : 0;
  }
  function describe(e, b, move) {
    if (!move) return '';
    const out = e.applyMove(b, move.srcCol, move.srcRow, move, move.kind === 'explode');
    const trace = MoveTrace.inspect(b, move, out),
      actor = b[move.srcRow][move.srcCol].owner;
    const impact = trace.impact.filter((h) => h.owner !== actor);
    const cost = trace.impact.filter((h) => h.owner === actor);
    const names = (rows) => rows.map((h) => h.name + (h.gone ? '' : '减' + h.lost + '层')).join('、');
    const notes = [];
    if (trace.verdict) notes.push(trace.verdict);
    else if (trace.action && trace.title !== trace.label) notes.push(trace.title);
    if (impact.length) notes.push('打到' + names(impact));
    if (cost.length) notes.push('己方损失' + names(cost));
    if (!notes.length && e.assessKingDanger(out.board, e.enemy(actor), true) === 'fatal')
      notes.push('形成将军');
    return notes.join('，');
  }
  const title = (b, z) =>
    MatchAlbum.caption(b[z.srcRow][z.srcCol], MatchAlbum.endpoints(z), z.kind, z.layers);
  function open(sheet, { moves, frames, side, classic, ply }, exit) {
    const initial = frames[ply - 1],
      played = moves[ply - 1]?.played;
    if (!initial || !played || moves[ply - 1].side !== side) return;
    const mixed = !classic && frames[0].board.some((row) => row.some((p) => p && !p.upgraded));
    const mode = classic ? 'classic' : mixed ? 'mixed' : 'kw';
    const e = createXiangqi('?mode=' + mode);
    const old = sheet.querySelector('.replay'),
      caption = sheet.querySelector('h2'),
      label = caption.textContent;
    const box = document.createElement('div');
    box.className = 'variation';
    old.hidden = true;
    caption.textContent = '试走 · 第 ' + ply + ' 手前';
    sheet.classList.add('studying');
    box.innerHTML = `<div class="var-board"><iframe title="复盘试走棋盘" tabindex="-1" data-sound-board src="./index-legacy.html?spectate&mode=${mode}&view=${side}&ui=training1"></iframe><div class="convoy-targets"></div></div>
    <section class="var-panel">
      <div class="var-original"></div>
      <div class="var-reply" aria-live="polite"></div>
      <div class="var-options"></div>
      <div class="var-ops">
        <button data-var="suggest">${icon('spark')}看建议</button><button data-var="undo">${icon('undo')}退回一轮</button>
        <button data-var="reset">${icon('restart')}从头试走</button><button data-var="back">${icon('back')}返回复盘</button>
      </div>
      <small>只在这里试走，不改变原局和存档。</small>
    </section>`;
    sheet.append(box);
    sheet.scrollTop = 0;
    const get = (s) => box.querySelector(s),
      btn = (k) => get('[data-var="' + k + '"]'),
      boardFrame = get('iframe');
    const start = { board: initial.board, turn: side, lastMove: initial.lastMove };
    let line = [start],
      selected = null,
      layer = 1,
      tip = null,
      busy = false,
      task = 0,
      ai,
      stepTimer;
    const cur = () => line.at(-1);
    const orient = (n, last) => (side === 'red' ? n : last - n);
    const active = () => sheet.open && box.isConnected;
    const say = (s) => (get('.var-reply').textContent = s);
    const engine = loadSearchAssets(e._MODE)
      .then(() => e.createAI())
      .catch(() => null);
    // Both lines use the same columns. Only the recorded line has an evaluated position.
    function turnRow(row, tag, mine, answer, notes) {
      row.innerHTML = '<span class="var-tag"></span><b></b><span class="var-answer"></span><div></div>';
      row.children[0].textContent = tag;
      row.children[1].textContent = mine;
      row.children[2].textContent = answer ? '对手 ' + answer : '';
      const lines = notes.filter(Boolean);
      lines.forEach((note, i) => {
        const clause = document.createElement('span');
        clause.textContent = note + (i < lines.length - 1 ? '。' : '');
        row.children[3].append(clause);
      });
    }
    const beforePct = side === 'red' ? initial.lastRedPct : 100 - initial.lastRedPct;
    const afterPct = side === 'red' ? frames[ply].lastRedPct : 100 - frames[ply].lastRedPct;
    const summary = '我方局势 ' + beforePct + '% → ' + afterPct + '%';
    const danger =
      e.findKing(frames[ply].board, side) && e.findKing(frames[ply].board, e.enemy(side))
        ? e.assessKingDanger(frames[ply].board, side, true)
        : 'safe';
    const loss = describe(e, initial.board, played);
    const reply = moves[ply]?.played;
    const winning =
      danger === 'fatal' &&
      e
        .genAll(frames[ply].board, e.enemy(side))
        .find((z) => e.applyMove(frames[ply].board, z.srcCol, z.srcRow, z).kingCaptured === side);
    const detail = reply ? describe(e, frames[ply].board, reply) : '';
    turnRow(get('.var-original'), '实战', title(initial.board, played),
      reply && title(frames[ply].board, reply), [
        summary, loss,
        detail && '对手' + detail,
        winning && '对手走「' + title(frames[ply].board, winning) + '」就能杀王',
      ]);
    function show(ms = 0) {
      const p = cur();
      BoardAssist.position(boardFrame, p.board, p.lastMove, p.trace, p.before, !!ms, ms);
    }
    function mark(x, y, kind, text, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = kind;
      b.style.left = ((e.PAD + e.CELL * orient(x, 8)) * 100) / e.W + '%';
      b.style.top = ((e.PAD + e.CELL * orient(y, 9)) * 100) / e.H + '%';
      b.setAttribute('aria-label', text);
      b.title = text;
      b.dataset.square = 'abcdefghi'[x] + (9 - y);
      b.onclick = fn;
      get('.convoy-targets').append(b);
    }
    function paint() {
      const p = cur(),
        opts = get('.var-options');
      opts.replaceChildren();
      get('.convoy-targets').replaceChildren();
      btn('undo').disabled = line.length <= 1;
      btn('suggest').disabled = busy || !!p.over || p.turn !== side;
      if (p.over || busy || p.turn !== side) return;
      const all = e.genAll(p.board, p.turn);
      const used = new Set(),
        action = (text, fn, on = false) => {
          const b = document.createElement('button');
          b.textContent = text;
          b.onclick = fn;
          b.classList.toggle('on', on);
          opts.append(b);
        };
      const from = all.filter((z) => z.srcRow * 9 + z.srcCol === selected);
      for (const z of from) {
        const t = title(p.board, z),
          guide = z === tip || (tip && findMoveIndex([z], tip) === 0);
        if (['merge', 'explode'].includes(z.kind)) {
          action(t, () => play(z), guide);
          continue;
        }
        if (z.layers !== layer) continue;
        used.add(9 * z.row + z.col);
        const style = { charge: 'push', stack: 'stack', eat: 'take' }[z.kind] || 'landing';
        mark(z.col, z.row, style + (guide ? ' indicated' : ''), t, () => play(z));
      }
      const choices = new Set(
        from.filter((z) => !['merge', 'explode'].includes(z.kind)).map((z) => z.layers),
      );
      if (choices.size > 1)
        for (const n of choices)
          action(
            '带 ' + n + ' 层',
            () => {
              tip = null;
              layer = n;
              paint();
            },
            layer === n,
          );
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 9; x++) {
          const u = p.board[y][x],
            s = y * 9 + x;
          if (!u || u.owner !== side || used.has(s)) continue;
          mark(x, y, s === selected ? 'chosen' : 'own', '选' + MatchAlbum.glyph(u), () => {
            tip = null;
            selected = s === selected ? null : s;
            layer = e.getDefaultMoveLayers(u);
            paint();
          });
        }
    }
    function clear() {
      task++;
      clearTimeout(stepTimer);
      busy = false;
      selected = tip = null;
      layer = 1;
    }
    function advance(z) {
      const before = cur().board,
        turn = cur().turn;
      const out = e.applyMove(before, z.srcCol, z.srcRow, z, z.kind === 'explode');
      const trace = BoardAssist.annotate(e, before, z, out.board);
      const over = out.kingCaptured || (!e.genAll(out.board, e.enemy(turn)).length ? 'draw' : null);
      line.push({
        board: out.board,
        lastMove: MatchAlbum.endpoints(z),
        label: title(before, z),
        detail: describe(e, before, z),
        turn: e.enemy(turn),
        trace,
        before,
        over,
      });
      show(460);
    }
    function showRound(status) {
      const replied = cur().turn === side;
      const mine = line.at(replied ? -2 : -1);
      const answer = replied ? cur() : null;
      const offset = line.length - (replied ? 3 : 2);
      // Later rounds are continuations of the trial, not the original recorded turn.
      turnRow(get('.var-reply'), offset ? '续走' : '试走', mine.label, answer?.label, [
        offset ? '第 ' + (ply + offset) + ' 手' : '',
        mine.detail, answer?.detail && '对手' + answer.detail, status,
      ]);
    }
    async function ask(id) {
      ai = await engine;
      if (!active() || id !== task || !ai) return;
      const hist = line.slice(0, -1).map(({ board, turn }) => ({ board, turn }));
      const p = cur(),
        z = await ai.bestMoveAsync(p.board, p.turn, 170, hist, () => active() && id === task, {
          analyze: true,
          nodes: 40000,
        });
      if (active() && id === task && z && findMoveIndex(e.genAll(p.board, p.turn), z) >= 0) return z;
    }
    const failed = () => {
      busy = false;
      say('暂时无法分析。可以退回一轮或返回原谱。');
      paint();
    };
    function conclude() {
      const p = cur();
      busy = false;
      const finish = p.over === 'draw' ? '和棋' : p.over === side ? '我方失将' : '我方获胜';
      showRound(p.over ? finish : '轮到你了');
      paint();
    }
    function play(z) {
      if (busy || cur().over) return;
      clear();
      busy = true;
      const id = task;
      advance(z);
      paint();
      if (cur().over) return conclude();
      showRound('对手正在应棋…');
      stepTimer = setTimeout(
        async () => {
          let reply;
          try {
            reply = await ask(id);
          } catch {}
          if (!active() || id !== task) return;
          if (!reply) return failed();
          advance(reply);
          stepTimer = setTimeout(
            () => {
              if (active() && id === task) conclude();
            },
            SoulStage.reduced() ? 0 : 460,
          );
        },
        SoulStage.reduced() ? 20 : 490,
      );
    }
    btn('suggest').onclick = async () => {
      const id = ++task;
      busy = true;
      paint();
      say('在当前局面比较着法…');
      let z;
      try {
        z = await ask(id);
      } catch {}
      if (!active() || id !== task) return;
      if (!z) return failed();
      busy = false;
      tip = z;
      selected = z.srcRow * 9 + z.srcCol;
      layer = z.layers;
      const detail = describe(e, cur().board, z);
      const same = line.length === 1 && findMoveIndex([played], z) === 0;
      const stats = ai.searchStats(),
        end =
          stats.reason === 'endgame' && stats.score > 0
            ? '可在 ' + (30000 - stats.score) + ' 手内擒将'
            : stats.reason === 'hold'
              ? '有机会守和'
              : '';
      say(
        [(same ? '实战也选了这手。' : '试试') + title(cur().board, z), detail, end]
          .filter(Boolean)
          .join('。') + '。',
      );
      paint();
    };
    function reset(back) {
      clear();
      if (back) line.splice(Math.max(1, line.length - (cur().turn === side ? 2 : 1)));
      else line = [start];
      show();
      paint();
      if (line.length > 1) showRound('轮到你了');
      else say('你执' + (side === 'red' ? '红' : '黑') + '。点棋子换一种走法，或先看建议。');
    }
    btn('undo').onclick = () => reset(true);
    btn('reset').onclick = () => reset(false);
    btn('back').onclick = () => {
      clear();
      box.remove();
      old.hidden = false;
      sheet.classList.remove('studying');
      caption.textContent = label;
      exit();
    };
    sheet.addEventListener('close', clear, { once: true });
    boardFrame.onload = () => show();
    reset(false);
  }
  return { open, target, describe };
})();
