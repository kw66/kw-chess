// Season 2 · Doubao · browser worker entry
function kwDoubaoS2(createXiangqi) {
'use strict';
const engine = createXiangqi('?mode=kw');
const INF = 1e9;
const MATE = 1e7;
const VALUES = { K: 0, R: 125, C: 52, H: 48, B: 30, A: 27, P: 22 };
const LAYER = { K: 18, R: 42, C: 25, H: 24, B: 17, A: 16, P: 15 };
let deadline = 0;
let nodes = 0;
let stopped = false;
let tt = new Map();
let historyTable = new Int32Array(81 * 81);
let killers = [];
let repCounts = new Map();

function checkTime() {
  if ((nodes & 31) === 0 && Date.now() >= deadline) stopped = true;
}

function positionHash(b, turn) {
  let h1 = turn === 'red' ? 0x12345678 : 0x9e3779b9;
  let h2 = turn === 'red' ? 0x85ebca6b : 0xc2b2ae35;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (!p) continue;
      let v = p.type.charCodeAt(0) * 131 + (p.owner === 'red' ? 17 : 29);
      v = v * 67 + (p.upgraded === false ? 3 : 7) + p.layer * 11;
      if (p.groups) for (let i = 0; i < p.groups.length; i++) v = v * 31 + p.groups[i];
      const cell = r * 9 + c + 1;
      h1 = Math.imul(h1 ^ (v + Math.imul(cell, 0x9e3779b1)), 0x85ebca6b);
      h1 ^= h1 >>> 13;
      h2 = Math.imul(h2 + Math.imul(v ^ cell, 0xc2b2ae35), 0x27d4eb2f);
      h2 ^= h2 >>> 15;
    }
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

function historyCounts(history) {
  const counts = new Map();
  try {
    let b = engine.initBoard();
    let turn = 'red';
    const add = () => {
      const key = positionHash(b, turn);
      counts.set(key, (counts.get(key) || 0) + 1);
    };
    add();
    for (const m of history || []) {
      const out = engine.applyMove(b, m.srcCol, m.srcRow, m);
      b = out.board;
      turn = turn === 'red' ? 'black' : 'red';
      add();
    }
  } catch {
    counts.clear();
  }
  return counts;
}

function evaluate(b, turn) {
  let red = 0, black = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = b[r][c];
      if (!p) continue;
      const own = p.owner === 'red';
      const forward = own ? 9 - r : r;
      const advance = own ? 6 - r : r - 3;
      const center = 4 - Math.abs(c - 4);
      let v = VALUES[p.type] + LAYER[p.type] * (p.layer - 1);
      if (p.type === 'P') {
        v += Math.max(0, advance) * 3.2 + center * 0.7;
        if ((own && r <= 4) || (!own && r >= 5)) v += 10;
      } else if (p.type === 'H') {
        v += center * 1.1 + Math.max(0, forward - 2) * 0.8;
      } else if (p.type === 'R') {
        v += center * 0.8 + Math.max(0, forward - 3) * 0.55;
      } else if (p.type === 'C') {
        v += center * 1.0 + Math.max(0, forward - 3) * 0.45;
      } else if (p.type === 'B' || p.type === 'A') {
        v += Math.max(0, forward - 3) * (p.type === 'B' ? 1.1 : 0.8) + center * 0.35;
      } else if (p.type === 'K') {
        v += p.layer * 12 + center * 1.5;
        const homeRow = own ? 9 : 0;
        if (r !== homeRow) v -= 10;
      }
      if (p.groups && p.groups.length > 1) v -= 1.5 * (p.groups.length - 1);
      if (own) red += v; else black += v;
    }
  }
  return turn === 'red' ? red - black : black - red;
}

function sameMove(a, b) {
  return a && b && a.srcCol === b.srcCol && a.srcRow === b.srcRow &&
    a.col === b.col && a.row === b.row && a.kind === b.kind && a.layers === b.layers;
}

function orderMoves(moves, b, ttMove, ply) {
  const ks = killers[ply];
  for (const m of moves) {
    const p = b[m.srcRow][m.srcCol];
    const t = b[m.row][m.col];
    const quiet = m.kind !== 'eat' && m.kind !== 'explode' && m.kind !== 'charge';
    let s = 0;
    if (sameMove(m, ttMove)) s = 2e9;
    else if (m.kind === 'eat' && t) s = 10000 + VALUES[t.type] * 12 + LAYER[t.type] * t.layer * 2 - VALUES[p.type] * 2;
    else if (m.kind === 'charge') s = 3500;
    else if (m.kind === 'explode') s = 2600 + p.layer * 120;
    else if (m.kind === 'stack') s = 700 + p.layer * 12;
    else if (m.kind === 'merge') s = 450;
    if (quiet) {
      const from = m.srcRow * 9 + m.srcCol, to = m.row * 9 + m.col;
      s += historyTable[from * 81 + to] || 0;
      if (ks && sameMove(m, ks[0])) s += 1.8e6;
      else if (ks && sameMove(m, ks[1])) s += 1.6e6;
    }
    if (p.type === 'P') s += 8;
    m._score = s;
  }
  moves.sort((a, b) => b._score - a._score);
}

function terminalScore(out, mover, ply) {
  const k = out.kingCaptured;
  if (!k) return null;
  if (k === 'draw') return 0;
  if (k === mover) return -MATE + ply;
  return MATE - ply;
}

function tacticalMove(m) {
  return m.kind === 'eat' || m.kind === 'charge' || m.kind === 'explode';
}

function quiesce(b, turn, alpha, beta, ply, qleft) {
  nodes++;
  checkTime();
  if (stopped) return 0;
  const stand = evaluate(b, turn);
  if (qleft <= 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const all = engine.genAll(b, turn);
  const moves = all.filter(tacticalMove);
  orderMoves(moves, b, null, ply);
  const next = turn === 'red' ? 'black' : 'red';
  for (const m of moves) {
    if (Date.now() >= deadline) { stopped = true; return 0; }
    const out = engine.applyMove(b, m.srcCol, m.srcRow, m);
    const terminal = terminalScore(out, turn, ply);
    const score = terminal !== null ? terminal :
      -quiesce(out.board, next, -beta, -alpha, ply + 1, qleft - (m.kind === 'explode' ? 2 : 1));
    if (stopped) return 0;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return alpha;
}

function search(b, turn, depth, alpha, beta, ply, qleft) {
  nodes++;
  checkTime();
  if (stopped) return 0;
  if (depth <= 0) return qleft > 0 ? quiesce(b, turn, alpha, beta, ply, qleft) : evaluate(b, turn);
  const key = depth >= 2 && ply > 1 ? positionHash(b, turn) : null;
  const old = key ? tt.get(key) : null;
  if (old && old.d >= depth && Math.abs(old.s) < MATE - 1000) {
    if (old.f === 0) return old.s;
    if (old.f === 1 && old.s >= beta) return old.s;
    if (old.f === 2 && old.s <= alpha) return old.s;
  }
  const alpha0 = alpha;
  const moves = engine.genAll(b, turn);
  if (!moves.length) return 0;
  orderMoves(moves, b, old && old.m, ply);
  let best = -INF;
  let bestMove = null;
  const next = turn === 'red' ? 'black' : 'red';
  for (let mi = 0; mi < moves.length; mi++) {
    if (Date.now() >= deadline) { stopped = true; return 0; }
    const m = moves[mi];
    const out = engine.applyMove(b, m.srcCol, m.srcRow, m);
    const terminal = terminalScore(out, turn, ply);
    let score;
    if (terminal !== null) score = terminal;
    else {
      const childDepth = depth - 1;
      const childQ = tacticalMove(m) ? 2 : Math.max(0, (qleft || 0) - 1);
      let repKey = null, occurrence = 0;
      if (ply <= 1) {
        repKey = positionHash(out.board, next);
        occurrence = (repCounts.get(repKey) || 0) + 1;
        repCounts.set(repKey, occurrence);
      }
      if (occurrence >= 3) {
        score = -6;
      } else {
        if (mi === 0) {
          score = -search(out.board, next, childDepth, -beta, -alpha, ply + 1, childQ);
        } else {
          score = -search(out.board, next, childDepth, -alpha - 1, -alpha, ply + 1, childQ);
          if (!stopped && score > alpha && score < beta) {
            score = -search(out.board, next, childDepth, -beta, -alpha, ply + 1, childQ);
          }
        }
      }
      if (repKey) {
        if (occurrence <= 1) repCounts.delete(repKey);
        else repCounts.set(repKey, occurrence - 1);
      }
    }
    if (stopped) return 0;
    if (score > best) { best = score; bestMove = m; }
    if (score > alpha) alpha = score;
    if (alpha >= beta) {
      if (m.kind !== 'eat' && m.kind !== 'explode' && m.kind !== 'charge') {
        const from = m.srcRow * 9 + m.srcCol, to = m.row * 9 + m.col;
        historyTable[from * 81 + to] = Math.min(1e6, (historyTable[from * 81 + to] || 0) + depth * depth);
        if (!killers[ply]) killers[ply] = [null, null];
        if (!sameMove(m, killers[ply][0])) {
          killers[ply][1] = killers[ply][0];
          killers[ply][0] = { srcCol:m.srcCol, srcRow:m.srcRow, col:m.col, row:m.row, kind:m.kind, layers:m.layers };
        }
      }
      break;
    }
  }
  if (key && !stopped && Math.abs(best) < MATE - 1000) {
    const flag = best <= alpha0 ? 2 : best >= beta ? 1 : 0;
    if (!old || depth >= old.d) tt.set(key, { d: depth, s: best, f: flag, m: bestMove });
    if (tt.size > 250000) tt.clear();
  }
  return best;
}

function choose(input) {
  const started = Date.now();
  const timeout = Number(input.timeout) || 500;
  const reserve = timeout <= 50 ? 5 : Math.min(120, 45 + timeout * 0.015);
  const absolute = Number(input.deadline);
  deadline = Number.isFinite(absolute) && absolute > started ? absolute - reserve : started + timeout - reserve;
  nodes = 0;
  stopped = false;
  tt = new Map();
  historyTable = new Int32Array(81 * 81);
  killers = [];
  const choices = input.choices;
  if (!choices || !choices.length) throw Error('没有候选着法');
  repCounts = historyCounts(input.history);
  let bestIndex = 0;
  let bestScore = -INF;
  const rootMoves = choices.map((m, index) => ({ ...m, _index: index }));
  orderMoves(rootMoves, input.board);
  let completedDepth = 0;
  try {
    for (let depth = 1; depth <= 12; depth++) {
      let localBest = -INF, localIndex = bestIndex, completed = true;
      let alpha = -INF;
      const next = input.turn === 'red' ? 'black' : 'red';
      const previous = rootMoves.findIndex(m => m._index === bestIndex);
      if (previous > 0) rootMoves.unshift(rootMoves.splice(previous, 1)[0]);
      for (let mi = 0; mi < rootMoves.length; mi++) {
        const m = rootMoves[mi];
        if (Date.now() >= deadline) { stopped = true; break; }
        nodes++;
        const out = engine.applyMove(input.board, m.srcCol, m.srcRow, m);
        const terminal = terminalScore(out, input.turn, 0);
        let score;
        if (terminal !== null) score = terminal;
        else {
          const nextHash = positionHash(out.board, next);
          const occurrence = (repCounts.get(nextHash) || 0) + 1;
          if (occurrence >= 3) {
            score = -6;
          } else {
            repCounts.set(nextHash, occurrence);
            const rootQ = tacticalMove(m) ? 2 : 0;
            if (mi === 0) {
              score = -search(out.board, next, depth - 1, -INF, -alpha, 1, rootQ);
            } else {
              score = -search(out.board, next, depth - 1, -alpha - 1, -alpha, 1, rootQ);
              if (!stopped && score > alpha) {
                score = -search(out.board, next, depth - 1, -INF, INF, 1, rootQ);
              }
            }
            if (occurrence === 2) score -= 1.5;
            if (occurrence <= 1) repCounts.delete(nextHash);
            else repCounts.set(nextHash, occurrence - 1);
          }
        }
        if (stopped) { completed = false; break; }
        if (score > localBest) { localBest = score; localIndex = m._index; }
        if (localBest > alpha) alpha = localBest;
        if (score > MATE - 1000) break;
      }
      if (!completed) break;
      completedDepth = depth;
      bestIndex = localIndex;
      bestScore = localBest;
      if (bestScore > MATE - 1000 || bestScore < -MATE + 1000) break;
      if (Date.now() >= deadline) break;
    }
  } catch (e) {
    if (!stopped) throw e;
  }
  if (!Number.isInteger(bestIndex) || !choices[bestIndex]) bestIndex = 0;
  choose.last = { depth: completedDepth, nodes, score: bestScore, ms: Date.now() - started, tt: tt.size };
  return { index: bestIndex };
}
return choose;
}
