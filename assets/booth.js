// The analyst sees only completed positions. Both seats use the same neutral
// engine, regardless of the contestant, the clock, or whether a game was imported.
const ArenaDesk = (() => {
  function at(match, n) {
    return match.history[n]?.board || match.board;
  }
  function label(board, z) {
    return MatchAlbum.caption(board[z.srcRow][z.srcCol], MatchAlbum.endpoints(z), z.kind, z.layers);
  }
  function scores(engine, ai) {
    const cache = new WeakMap();
    function read(match, n) {
      if (!cache.has(match)) cache.set(match, { values: [], reports: [], studied: new Set(), next: 0 });
      const entry = cache.get(match);
      const count = match.moves.length;
      const toRead = (n) => {
        if (n < 0 || n > count || entry.reports[n]) return;
        const terminal = n === count ? match.result : null;
        const estimate = PositionMeter.measure(
          ai,
          at(match, n),
          n % 2 ? 'black' : 'red',
          engine._CLASSIC,
          !n,
          terminal,
          { history: match.history.slice(0, n), limit: engine.matchLimit, mode: engine._MODE },
        );
        entry.values[n] = estimate.redPct;
        entry.reports[n] = estimate;
      };
      toRead(n);
      toRead(n - 1);
      while (entry.reports[entry.next]) entry.next++;
      entry.complete = entry.next > count;
      return entry;
    }
    return read;
  }
  function studyText(match, n, row, replyShown = false) {
    const before = at(match, n - 1),
      after = at(match, n);
    const a = row.reports[n - 1],
      b = row.reports[n];
    const red = !!(n % 2),
      side = red ? '红方' : '黑方',
      opp = red ? '黑方' : '红方';
    const pct = (t) => (red ? t.redPct : 100 - t.redPct);
    const chosen = match.moves[n - 1];
    const same = ['srcCol', 'srcRow', 'col', 'row', 'kind', 'layers'].every((k) => a.best[k] === chosen[k]);
    const hint = same ? '实战与首选一致' : '另可比较「' + label(before, a.best) + '」';
    const reply = label(after, b.best);
    const response = red ? -b.score : b.score;
    const note =
      b.distance === 0
        ? '，残局库显示双方均可守和'
        : b.distance
          ? '，残局库显示' + (b.score > 0 ? '红' : '黑') + '方最快可在 ' + b.distance + ' 手内取胜'
          : response >= 29999
            ? '，可直接取胜'
            : response >= 29000
              ? '，有连续杀棋机会'
              : '';
    const summary = '深算 · ' + side + '得分率 ' + pct(a) + '% → ' + pct(b) + '%　' + hint;
    if (replyShown && !note) return summary + '。';
    return summary + '。实战落子后，' + opp + '可走「' + reply + '」' + note + '。';
  }
  function swing(values, ended, reports = []) {
    let index = 0,
      amplitude = 0;
    // Prefer the move where a forced line first becomes visible. A large
    // opening correction from an even starting bar can otherwise mask it.
    for (let i = 1; i < values.length - (ended ? 1 : 0); i++) {
      if (Math.abs(reports[i]?.score) >= 29000 && Math.abs(reports[i - 1]?.score) < 29000) return i;
    }
    // The final ruling is not a tactical change, particularly for a timeout or draw.
    for (let i = 1; i < values.length - (ended ? 1 : 0); i++) {
      const size = Math.abs(values[i] - values[i - 1]);
      if (size > amplitude) {
        index = i;
        amplitude = size;
      }
    }
    return index;
  }
  function traceAt(engine, match, n) {
    if (!n) return null;
    const before = at(match, n - 1),
      move = match.moves[n - 1];
    return BoardAssist.annotate(engine, before, move, at(match, n));
  }
  // Confirm an immediate win by actually resolving it. A simultaneous royal
  // explosion is a draw, and an attacked multi-layer king can survive damage.
  function immediate(engine, board, side) {
    const target = engine.enemy(side);
    if (engine.assessKingDanger(board, target, true) !== 'fatal') return;
    for (const z of engine.genAll(board, side)) {
      if (engine.applyMove(board, z.srcCol, z.srcRow, z).kingCaptured === target) return label(board, z);
    }
  }
  const seat = (side) => (side === 'red' ? '红方' : '黑方');
  // Explain a tactical swing with the neutral engine's candidate. The
  // recapture is a legal example, not a prediction of the player's move.
  function counterplay(engine, match, n, report) {
    const z = report?.best;
    if (!z || z.kind !== 'eat' || n + 1 >= engine.matchLimit || Math.abs(report.score) >= 29000) return '';
    const board = at(match, n);
    const side = n % 2 ? 'black' : 'red',
      other = engine.enemy(side);
    const victim = board[z.row][z.col];
    if (victim?.owner !== other || board[z.srcRow][z.srcCol]?.owner !== side) return '';
    const hit = engine.applyMove(board, z.srcCol, z.srcRow, z);
    if (
      hit.kingCaptured ||
      hit.board[z.row][z.col]?.owner !== side ||
      engine.wouldLeaveOwnerUnsafe(hit.board, side)
    )
      return '';
    // A full capture changes the material count, so this position cannot
    // be the third occurrence of an earlier position.
    const check = engine.assessKingDanger(hit.board, other, true) === 'fatal';
    const back = engine.genAll(hit.board, other).find((m) => {
      if (m.kind !== 'eat' || m.col !== z.col || m.row !== z.row) return false;
      const next = engine.applyMove(hit.board, m.srcCol, m.srcRow, m);
      return (
        !next.kingCaptured &&
        next.board[z.row][z.col]?.owner === other &&
        !engine.wouldLeaveOwnerUnsafe(next.board, other)
      );
    });
    const move = label(board, z);
    const threat =
      (side === 'black' ? '黑' : '红') +
      '可「' +
      move +
      '」吃' +
      MatchAlbum.glyph(victim) +
      (check ? '将军' : '');
    return (
      threat +
      (back ? '，' + (other === 'red' ? '红' : '黑') + '可「' + label(hit.board, back) + '」吃回' : '')
    );
  }
  function outlook(a, b) {
    if (a <= 40 && b >= 60) return 'liveRedPass';
    if (a >= 60 && b <= 40) return 'liveBlackPass';
    if (Math.abs(b - 50) <= 6 && Math.abs(a - 50) >= 19) return 'liveEven';
    if (b - a >= 13) {
      if (a >= 60) return 'liveRedGain';
      if (b >= 64) return 'liveRed';
      if (a <= 32) return 'liveRedBack';
    }
    if (a - b >= 13) {
      if (a <= 40) return 'liveBlackGain';
      if (b <= 36) return 'liveBlack';
      if (a >= 68) return 'liveBlackBack';
    }
  }
  function summary(f) {
    const targets = f.impact.filter((h) => h.owner !== f.owner);
    const removed = targets.filter((h) => h.gone);
    const facts = [];
    if (f.path.length > 2)
      facts.push('借 ' + (f.path.length - 2) + ' 枚友子连跳 ' + (f.path.length - 1) + ' 次');
    else if (f.kind === 'charge')
      facts.push('推' + f.passenger.name + (f.push.length ? '前进 ' + f.push.length + ' 格' : '，前路被挡'));
    else if (f.kind === 'explode') facts.push(f.rounds + ' 轮爆炸');
    else if (f.wave.length) facts.push((f.origin === 'A' ? '斜线' : '十字') + '波范围 ' + f.range + ' 格');
    else if (f.screens.length) facts.push('越过 ' + f.screens.length + ' 枚炮架');
    else if (f.ability?.kind === 'jump') facts.push(f.ability.name);
    if (f.join) facts.push(f.join === 'P' ? '叠兵后立即合体' : '合体还需一手');
    if (f.kind === 'merge') facts.push('合为一组，消耗本手');
    if (f.left) facts.push('原位留 ' + f.left + ' 层');
    if (f.growth) facts.push(f.name + '长至 ' + f.growth + ' 层');
    if (removed.length)
      facts.push(
        '拿下' +
          removed
            .slice(0, 3)
            .map((h) => h.name)
            .join('、') +
          (removed.length > 3 ? '等 ' + removed.length + ' 枚' : ''),
      );
    const damaged = targets.filter((h) => !h.gone);
    if (damaged.length)
      facts.push(
        damaged
          .slice(0, 3)
          .map((h) => h.name + '掉 ' + h.lost + ' 层')
          .join('、') + (damaged.length > 3 ? '等 ' + damaged.length + ' 枚受伤' : ''),
      );
    if (f.kind === 'explode') {
      const own = f.impact.filter((h) => h.owner === f.owner && h.gone).length;
      if (own) facts.push('己方损失 ' + own + ' 枚');
    }
    if (f.impact.some((h) => h.moving)) facts.push('攻子被吃');
    return facts.join('，');
  }
  function ruling(result) {
    if (result.winner) return result.winner === 'red' ? 'judgeRed' : 'judgeBlack';
    return (
      { 三次重复: 'liveRepeat', 达到手数上限: 'liveLimit', 双王同归: 'liveBoth' }[result.reason] ||
      'judgeDraw'
    );
  }
  function event(f, last, red, board, delta) {
    const victims = f.impact.filter((h) => h.owner !== f.owner);
    const taken = victims.filter((h) => h.gone);
    if (f.kind === 'explode') {
      if (f.rounds > 1) return 'liveBlast';
      if (f.impact.some((h) => h.owner === f.owner && (h.col !== f.from.col || h.row !== f.from.row)))
        return 'liveFriendly';
    }
    if (taken.length === 1 && f.impact.filter((h) => h.gone && h.owner === f.owner).length === 1)
      return 'liveExchange';
    if (taken.length > 2) return 'liveMany';
    if (taken.length === 2) return 'liveDouble';
    if (f.join) return f.join === 'P' ? 'liveJoin' : 'liveStack';
    if (f.kind === 'merge') return 'liveMerge';
    if (f.growth) return 'liveGrow';
    if (f.path.length > 2) return taken.length ? 'liveJumpTake' : 'liveHop';
    if (!taken.length && victims.length === 1 && victims[0].lost === 1) {
      const h = victims[0];
      return board[h.row][h.col]?.layer === 1 ? 'liveLast' : 'liveChip';
    }
    if (
      f.kind === 'charge' &&
      f.push.length &&
      !f.impact.some((h) => h.moving) &&
      delta != null &&
      (red ? delta : -delta) >= 0
    )
      return 'liveCharge';
    if (f.left) return 'liveSplit';
    if (f.ability?.leg) return 'liveLeg';
    if (f.ability?.kind === 'jump' && f.from.row === f.to.row) return 'liveStraight';
    if (f.ability?.kind === 'side') return 'liveSide';
    if (f.ability?.kind === 'back') return 'liveBack';
    if (f.ability?.kind === 'cross') return 'liveCross';
    if (f.ability?.kind === 'leave') return 'liveLeave';
    if (f.ability?.kind === 'wave')
      return f.origin === 'A' ? 'liveSlash' : f.range === 2 ? 'liveWide' : 'liveWave';
    if (
      taken.length === 1 &&
      last?.kind === 'eat' &&
      f.kind === 'eat' &&
      last.to.col === f.to.col &&
      last.to.row === f.to.row &&
      last.impact.filter((h) => h.gone).length === 1 &&
      last.impact[0]?.owner !== last.owner
    ) {
      return 'liveReturn';
    }
    if (
      f.screens.length === 2 &&
      Math.abs(f.screens[0].col - f.screens[1].col) + Math.abs(f.screens[0].row - f.screens[1].row) === 1
    )
      return 'liveScreen';
    if (f.screens.length > 2 && taken.length) return 'liveBarrage';
    if (taken.length === 1) {
      if (/[馬马]/.test(taken[0].name)) return red ? 'liveRedHorse' : 'liveBlackHorse';
      if (/[炮砲]/.test(taken[0].name)) return red ? 'liveRedC' : 'liveBlackC';
      if (f.screens.length === 1) return 'liveShot';
    }
  }
  function inspect(engine, match, n, values, gameIndex, f = traceAt(engine, match, n)) {
    const end = n === match.moves.length && match.result;
    const turn = n % 2 ? 'black' : 'red',
      red = turn === 'black';
    const now = values[n],
      previous = values[n - 1];
    const delta = now == null || previous == null ? null : now - previous;
    const title = f ? seat(f.owner) + ' · ' + f.label : '第' + (gameIndex ? '二' : '一') + '局 · 红方先行';
    let line = null,
      detail = f ? summary(f) : '';
    if (end) {
      line = ruling(end);
      detail = [end.reason, detail].filter(Boolean).join(' · ');
    } else if (!n) {
      line = gameIndex ? 'liveSwap' : 'liveStart';
      detail = gameIndex ? '交换先后手，按两局总分决胜。' : '每方各执红一次。胜 1 分，和 0.5 分。';
    } else if (engine.rulesVersion === 'skill-rounds-2') {
      const board = at(match, n),
        before = at(match, n - 1);
      const win = immediate(engine, board, turn);
      const danger = win || n + 1 >= engine.matchLimit ? null : immediate(engine, board, f.owner);
      const prior = engine.assessKingDanger(before, f.owner, true) === 'fatal';
      // On the first move Black hasn't played yet. Call the move or the
      // immediate threat, not a comeback from a hypothetical opening line.
      const change = n === 1 || now == null || previous == null ? null : outlook(previous, now);
      if (win) {
        line = prior ? (red ? 'liveBlackMate' : 'liveRedMate') : red ? 'liveRedRisk' : 'liveBlackRisk';
        detail = [detail, seat(turn) + '可走「' + win + '」直接取胜'].filter(Boolean).join('。');
      } else if (danger) {
        line =
          f.kind === 'eat' || f.kind === 'charge' ? 'liveCheck' : red ? 'liveRedCheck' : 'liveBlackCheck';
        detail = [detail, '若不应对，' + seat(f.owner) + '可走「' + danger + '」取胜']
          .filter(Boolean)
          .join('。');
      } else {
        const skill = event(f, n > 1 ? traceAt(engine, match, n - 1) : null, red, board, delta);
        const reversal = change && ['liveRedPass', 'liveBlackPass', 'liveEven'].includes(change);
        line = reversal ? change : skill || (prior ? 'liveEscape' : change);
        if (!detail && change) detail = '红方估计从 ' + previous + '% 变为 ' + now + '%。';
      }
    }
    const quote = line ? VoiceBook[line][1] : title.replace(' · ', '，') + '。';
    return { line, title, detail, delta, quote, now, turn, label: f?.label };
  }
  return { at, label, scores, traceAt, inspect, swing, outlook, studyText, counterplay };
})();
