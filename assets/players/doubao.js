// Browser entry. Each call starts a new search with only the supplied game history.
function chooseDoubao(position, rules) {
  'use strict';
  // Independent single-file tournament strategy.  The public rules module is
  // supplied beside this file by the referee.
  const e = rules;

  const INF = 1e8;
  const MATE = 5e7;
  const VALUES = { R: 1050, C: 560, H: 500, B: 330, A: 310, P: 175, K: 0 };
  const DIRS4 = [[1,0],[-1,0],[0,1],[0,-1]];
  const DIAGS = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const DIRS8 = DIRS4.concat(DIAGS);
  let deadline = 0;
  let nodes = 0;
  let stopped = false;
  let plyLimit = 200;
  let tt = new Map();
  let kingCache = new WeakMap();
  let killers = [];
  const TT_LIMIT = 180000;

  function clock() { return performance.now(); }
  function tick() {
    if ((nodes & 31) === 0 && clock() >= deadline) stopped = true;
  }

  function findKing(b, owner) {
    const cached = kingCache.get(b);
    if (cached && Object.prototype.hasOwnProperty.call(cached, owner)) return cached[owner];
    let found = null;
    for (let r = 0; r < 10 && !found; r++) for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (p && p.type === 'K' && p.owner === owner) { found = { c, r, p }; break; }
    }
    if (cached) cached[owner] = found;
    else kingCache.set(b, { [owner]: found });
    return found;
  }

  // Static evaluation in the perspective of the side to move.
  function evaluate(b, turn) {
    let red = 0, black = 0;
    let rk = null, bk = null;
    const wavePieces = [];
    const pawns = [];
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = b[r][c];
        if (!p) continue;
        const owner = p.owner;
        const layer = p.layer || 1;
        let v = (VALUES[p.type] || 0) * layer;
        const center = 4 - Math.abs(c - 4);
        if (p.type === 'P') {
          const adv = owner === 'red' ? 6 - r : r - 3;
          const crossed = owner === 'red' ? r <= 4 : r >= 5;
          v += Math.max(0, adv) * 18 + center * 5 + (crossed ? 55 : 0);
          if (layer >= 3) v += 35 * layer;
          pawns.push({ c, r, p });
        } else if (p.type === 'H') {
          v += center * 13 + (owner === 'red' ? 7 - r : r - 2) * 3;
        } else if (p.type === 'R') {
          v += center * 5;
        } else if (p.type === 'C') {
          v += center * 8;
        } else if (p.type === 'B' || p.type === 'A') {
          v += center * 4;
          wavePieces.push({ c, r, p, layer });
        } else if (p.type === 'K') {
          v += layer * 55;
          if (c >= 3 && c <= 5 && r >= (owner === 'red' ? 7 : 0) && r <= (owner === 'red' ? 9 : 2)) v += 35;
          if (owner === 'red') rk = { c, r, p }; else bk = { c, r, p };
        }
        if (owner === 'red') red += v; else black += v;
      }
    }
    for (const { c, r, p, layer } of wavePieces) {
      const k = p.owner === 'red' ? bk : rk;
      if (!k) continue;
      const dx = Math.abs(c - k.c), dy = Math.abs(r - k.r);
      const aligned = p.type === 'B' ? (!dx || !dy) : dx === dy;
      let v = 0;
      if (aligned) {
        const dist = Math.max(dx, dy);
        v = dist <= layer ? 45 + 20 * layer : Math.max(0, 24 - dist * 2);
      }
      // Approximate the next landing's wave coverage of the enemy king.
      if (Math.max(dx, dy) <= 8) {
        const step = p.type === 'B' ? 2 : 1;
        for (const [dc, dr] of DIAGS) {
          const nc = c + dc * step, nr = r + dr * step;
          if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
          if (b[nr][nc] && b[nr][nc].owner === p.owner) continue;
          const x = Math.abs(nc - k.c), y = Math.abs(nr - k.r);
          const line = p.type === 'B' ? (!x || !y) : x === y;
          if (line && Math.max(x, y) <= layer) v += layer >= k.p.layer ? 34 : 12;
        }
      }
      if (p.owner === 'red') red += v; else black += v;
    }
    // A pawn inside blast range is a direct threat to the opposing king.
    for (const { c, r, p } of pawns) {
      const k = p.owner === 'red' ? bk : rk;
      if (!k) continue;
      const dist = Math.max(Math.abs(c - k.c), Math.abs(r - k.r));
      if (dist <= p.layer) {
        const danger = 80 + 55 * p.layer + (p.layer >= k.p.layer ? 150 : 0);
        if (p.owner === 'red') black -= danger; else red -= danger;
      }
    }
    kingCache.set(b, { red: rk, black: bk });
    const score = red - black;
    return turn === 'red' ? score : -score;
  }

  function terminalScore(out, mover, ply) {
    const kc = out.kingCaptured;
    if (!kc) return null;
    if (kc === 'draw') return 0;
    if (kc === mover) return -MATE + ply;
    return MATE - ply;
  }

  function tactical(b, m, includeKing) {
    if (m.kind === 'eat' || m.kind === 'charge') return true;
    const p = b[m.srcRow][m.srcCol];
    if (!p) return false;
    if (m.kind === 'explode') {
      const rad = p.layer || 1;
      for (let r = Math.max(0, m.srcRow - rad); r <= Math.min(9, m.srcRow + rad); r++) {
        for (let c = Math.max(0, m.srcCol - rad); c <= Math.min(8, m.srcCol + rad); c++) {
          if (r === m.srcRow && c === m.srcCol) continue;
          const t = b[r][c];
          // An isolated blast that cannot hit anything or propagate is quiet.
          if (t && (t.owner !== p.owner || t.type === 'P')) return true;
        }
      }
      return false;
    }
    if (p.type === 'K') return includeKing;
    if (p.type !== 'B' && p.type !== 'A') return false;
    if (m.kind === 'stack') return false;
    // Only wave moves with a plausible line to the enemy king enter quiescence.
    const k = findKing(b, p.owner === 'red' ? 'black' : 'red');
    if (!k) return false;
    const dx = Math.abs(m.col - k.c), dy = Math.abs(m.row - k.r);
    return (p.type === 'B' ? (!dx || !dy) : dx === dy) && Math.max(dx, dy) <= p.layer;
  }

  function moveOrder(b, m) {
    let s = 0;
    const victim = b[m.row] && b[m.row][m.col];
    const attacker = b[m.srcRow][m.srcCol];
    if (victim && m.kind === 'eat') {
      if (victim.type === 'K') s += 1e9;
      s += (VALUES[victim.type] || 0) * 12 * (victim.layer || 1);
      s -= (VALUES[attacker.type] || 0) * (attacker.layer || 1) * 0.7;
    }
    if (m.kind === 'explode') {
      let hit = 0, own = 0;
      const rad = attacker.layer || 1;
      for (let r = Math.max(0, m.srcRow - rad); r <= Math.min(9, m.srcRow + rad); r++) {
        for (let c = Math.max(0, m.srcCol - rad); c <= Math.min(8, m.srcCol + rad); c++) {
          const p = b[r][c];
          if (!p || (r === m.srcRow && c === m.srcCol)) continue;
          if (p.owner === attacker.owner) own += VALUES[p.type] || 0;
          else hit += (VALUES[p.type] || 0) * (p.type === 'K' ? 100 : 1);
        }
      }
      s += 250 + hit * 0.18 - own * 0.12;
    }
    if (m.kind === 'charge') s += 180;
    if (m.kind === 'merge') s += 55;
    if (m.kind === 'stack') s += 30;
    if (attacker && (attacker.type === 'B' || attacker.type === 'A') && m.kind !== 'stack') {
      const k = attacker.owner === 'red' ? findKing(b, 'black') : findKing(b, 'red');
      if (k) {
        const dx = Math.abs(m.col - k.c), dy = Math.abs(m.row - k.r);
        if (attacker.type === 'B' ? (!dx || !dy) : dx === dy) s += 240;
      }
    }
    s += (m.col - m.srcCol) * 2 + (m.row - m.srcRow) * 2;
    return s;
  }

  function orderedMoves(b, turn, wantsTactical, first, killer1, killer2, includeKing = false) {
    let ms = e.genAll(b, turn);
    if (wantsTactical) ms = ms.filter(m => tactical(b, m, includeKing));
    const scored = ms.map(m => {
      let bonus = sameMove(m, first) ? 1e9 : 0;
      if (!first) {
        if (sameMove(m, killer1)) bonus += 200000;
        else if (sameMove(m, killer2)) bonus += 150000;
      }
      return [moveOrder(b, m) + bonus, m];
    });
    scored.sort((a, z) => z[0] - a[0]);
    return scored.map(x => x[1]);
  }

  function positionKey(b, turn) {
    let s = turn === 'red' ? 'r' : 'b';
    for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (!p) continue;
      s += ';' + r + c + (p.owner === 'red' ? 'r' : 'b') + p.type + p.layer +
        (p.upgraded === false ? 'u0' : 'u1') + (p.groups ? '/' + p.groups.join('.') : '');
    }
    return s;
  }

  function historyRepetition(input) {
    if (!Array.isArray(input.history) || !input.history.length) return null;
    try {
      let b = e.initBoard(), turn = 'red';
      const counts = new Map();
      const add = () => {
        const k = positionKey(b, turn);
        counts.set(k, (counts.get(k) || 0) + 1);
      };
      add();
      for (const m of input.history) {
        const out = e.applyMove(b, m.srcCol, m.srcRow, m);
        if (out.kingCaptured) return null;
        b = out.board;
        turn = turn === 'red' ? 'black' : 'red';
        add();
      }
      if (positionKey(b, turn) !== positionKey(input.board, input.turn)) return null;
      return counts;
    } catch {
      return null;
    }
  }

  function ttToStored(score, ply) {
    if (score > MATE / 2) return score + ply;
    if (score < -MATE / 2) return score - ply;
    return score;
  }
  function ttFromStored(score, ply) {
    if (score > MATE / 2) return score - ply;
    if (score < -MATE / 2) return score + ply;
    return score;
  }

  function qsearch(b, turn, qd, alpha, beta, ply) {
    nodes++;
    tick();
    if (stopped) return 0;
    if (ply >= plyLimit) return 0;
    if (ply >= plyLimit - 2) return evaluate(b, turn);
    const stand = evaluate(b, turn);
    if (qd >= 8) return stand;
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;

    const moves = orderedMoves(b, turn, true, null, null, null, qd <= 2);
    if (!moves.length) return 0;
    for (const m of moves) {
      const out = e.applyMove(b, m.srcCol, m.srcRow, m);
      const ts = terminalScore(out, turn, ply);
      let score;
      if (ts !== null) score = ts;
      else score = -qsearch(out.board, turn === 'red' ? 'black' : 'red', qd + 1, -beta, -alpha, ply + 1);
      if (stopped) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(b, turn, depth, alpha, beta, ply) {
    nodes++;
    tick();
    if (stopped) return 0;
    if (ply >= plyLimit) return 0;
    if (depth <= 0 || ply >= plyLimit - 2) return qsearch(b, turn, 0, alpha, beta, ply);
    const originalAlpha = alpha;
    const key = positionKey(b, turn);
    const old = tt.get(key);
    if (old && old.depth >= depth) {
      const score = ttFromStored(old.score, ply);
      if (old.flag === 0) return score;
      if (old.flag === 1 && score >= beta) return score;
      if (old.flag === 2 && score <= alpha) return score;
    }
    const ks = killers[ply] || (killers[ply] = [null, null]);
    const moves = orderedMoves(b, turn, false, old && old.move, ks[0], ks[1]);
    if (!moves.length) return 0;
    let best = -INF, bestMove = moves[0];
    let didReduce = false;
    const other = turn === 'red' ? 'black' : 'red';
    for (let mi = 0; mi < moves.length; mi++) {
      const m = moves[mi];
      const attacker = b[m.srcRow][m.srcCol];
      const out = e.applyMove(b, m.srcCol, m.srcRow, m);
      const ts = terminalScore(out, turn, ply);
      let score;
      if (ts !== null) score = ts;
      else {
        let childDepth = depth - 1;
        const quiet = m.kind === 'stack' || m.kind === 'merge' ||
          (m.kind === 'move' && attacker.type !== 'B' && attacker.type !== 'A' && attacker.type !== 'K');
        if (depth >= 3 && mi >= 8 && quiet) {
          childDepth = depth - 2;
          didReduce = true;
        }
        // Principal-variation search: prove ordinary moves with a null window.
        if (mi === 0) {
          score = -negamax(out.board, other, depth - 1, -beta, -alpha, ply + 1);
        } else {
          score = -negamax(out.board, other, childDepth, -alpha - 1, -alpha, ply + 1);
          if (!stopped && childDepth < depth - 1 && score > alpha)
            score = -negamax(out.board, other, depth - 1, -alpha - 1, -alpha, ply + 1);
          if (!stopped && score > alpha && score < beta)
            score = -negamax(out.board, other, depth - 1, -beta, -alpha, ply + 1);
        }
      }
      if (stopped) return 0;
      if (score > best) { best = score; bestMove = m; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (m.kind !== 'eat' && m.kind !== 'explode' && !sameMove(m, ks[0])) {
          ks[1] = ks[0];
          ks[0] = m;
        }
        break;
      }
    }
    if (!stopped && !didReduce && tt.size < TT_LIMIT) {
      const flag = best <= originalAlpha ? 2 : best >= beta ? 1 : 0;
      tt.set(key, { depth, score: ttToStored(best, ply), flag, move: bestMove });
    }
    return best;
  }

  function sameMove(a, b) {
    return a && b && a.srcCol === b.srcCol && a.srcRow === b.srcRow &&
      a.col === b.col && a.row === b.row && a.kind === b.kind &&
      (a.layers === undefined || b.layers === undefined || a.layers === b.layers);
  }

  function choose(input) {
    const choices = input.choices;
    if (!choices || !choices.length) throw Error('没有候选着法');
    const started = clock();
    const nowMs = Date.now();
    let remain = Number(input.timeout) || 1000;
    if (Number.isFinite(input.deadline)) remain = Math.min(remain, input.deadline - nowMs);
    // Leave ample time for process shutdown and a loaded Windows host.  The
    // absolute deadline already accounts for startup before choose() runs.
    const reserve = Number.isFinite(input.deadline)
      ? Math.min(160, Math.max(70, remain * 0.18))
      : 2;
    const budget = Math.max(1, remain - reserve);
    deadline = started + budget;
    nodes = 0;
    stopped = false;
    tt = new Map();
    kingCache = new WeakMap();
    killers = Array.from({ length: 256 }, () => [null, null]);
    plyLimit = Math.min(200, 200 - (Array.isArray(input.history) ? input.history.length : 0));
    const rep = historyRepetition(input);
    const rootEval = evaluate(input.board, input.turn);
    const drawRoot = -Math.max(-120, Math.min(120, rootEval * 0.25)) - 3;

    let bestIndex = 0;
    let bestMove = choices[0];
    let completed = 0;
    const danger = new Int8Array(choices.length).fill(-1);

    // Always retain a fully evaluated one-ply fallback.  For promising root
    // moves, the exact public danger test also catches an immediate reply that
    // captures our king, even if the first iterative iteration cannot finish.
    try {
      const other0 = input.turn === 'red' ? 'black' : 'red';
      const ranked = [];
      for (let i = 0; i < choices.length; i++) {
        const m = choices[i];
        const out = e.applyMove(input.board, m.srcCol, m.srcRow, m);
        const ts = terminalScore(out, input.turn, 0);
        const score = ts !== null ? ts : -evaluate(out.board, other0);
        ranked.push({ i, m, score, ts, out });
      }
      if (budget >= 60) {
        ranked.sort((a, z) => z.score - a.score);
        const safetyEnd = started + Math.min(budget * 0.25, Math.max(1, budget - 20));
        for (const item of ranked) {
          if (item.ts !== null) continue;
          if (clock() >= safetyEnd) break;
          const fatal = e.assessKingDanger(item.out.board, input.turn, true) === 'fatal';
          danger[item.i] = fatal ? 1 : 0;
          if (fatal) item.score = -MATE + 2;
        }
      }
      let fallbackScore = -Infinity;
      for (const item of ranked) {
        if (item.score > fallbackScore) {
          fallbackScore = item.score;
          bestIndex = item.i;
          bestMove = item.m;
        }
      }
      completed = 1;
    } catch { /* The legal referee index 0 remains the final fallback. */ }

    const maxDepth = 12;
    for (let depth = 1; depth <= maxDepth; depth++) {
      let iterationBest = -INF, iterationIndex = bestIndex, iterationMove = bestMove;
      let alpha = -INF, beta = INF;
      const rootMoves = choices.map((m, i) => ({ m, i }));
      rootMoves.sort((a, z) => moveOrder(input.board, z.m) - moveOrder(input.board, a.m));
      // Try the previous iteration's move first.
      rootMoves.sort((a, z) => (sameMove(z.m, bestMove) ? 1 : 0) - (sameMove(a.m, bestMove) ? 1 : 0));
      let ok = true;
      for (const { m, i } of rootMoves) {
        if (clock() >= deadline) { stopped = true; break; }
        const out = e.applyMove(input.board, m.srcCol, m.srcRow, m);
        const ts = terminalScore(out, input.turn, 0);
        const other = input.turn === 'red' ? 'black' : 'red';
        const prior = rep && !out.kingCaptured ? (rep.get(positionKey(out.board, other)) || 0) : 0;
        let score;
        if (ts !== null) score = ts;
        else if (danger[i] === 1) score = -MATE + 2;
        else if (prior >= 2) score = drawRoot;
        else {
          const first = iterationBest === -INF;
          if (first) score = -negamax(out.board, other, depth - 1, -beta, -alpha, 1);
          else {
            score = -negamax(out.board, other, depth - 1, -alpha - 1, -alpha, 1);
            if (!stopped && score > alpha && score < beta)
              score = -negamax(out.board, other, depth - 1, -beta, -alpha, 1);
          }
        }
        if (stopped) { ok = false; break; }
        if (prior === 1 && ts === null) score -= 3 + Math.max(0, rootEval) * 0.02;
        if (score > iterationBest) {
          iterationBest = score;
          iterationIndex = i;
          iterationMove = m;
        }
        if (score > alpha) alpha = score;
        // A forced king capture at the root cannot be improved.
        if (score >= MATE - 100) break;
      }
      if (!ok) break;
      bestIndex = iterationIndex;
      bestMove = iterationMove;
      completed = depth;
      if (iterationBest >= MATE - 100) break;
      if (clock() >= deadline - 5) break;
    }
    choose.stats = { nodes, depth: completed, budget, choice: bestIndex };
    return { index: bestIndex };
  }
  return choose(position);
}
