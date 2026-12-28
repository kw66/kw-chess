// Season 2 · DeepSeek · browser worker entry
function kwDeepSeekS2(createXiangqi) {
'use strict';
// 科王象棋 全觉醒 search player
const E = createXiangqi('?mode=kw');
const RED = 'red', BLACK = 'black';
const MATE = 10000000;
const INF = 100000000;
const VAL = { K: 50000, R: 960, C: 500, H: 480, B: 330, A: 330, P: 120 };
const LAYER_VAL = { K: 650, R: 960, C: 500, H: 480, B: 330, A: 330, P: 120 };
const A_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const B_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const B_MOVE = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
const KIND_CODE = { move: 0, stack: 1, eat: 2, charge: 3, explode: 4, merge: 5 };

function other(o) { return o === RED ? BLACK : RED; }
function pv(p, layer) { return (LAYER_VAL[p.type] || 100) * (layer === undefined ? p.layer : layer); }
function cheb(c1, r1, c2, r2) { const a = Math.abs(c1 - c2), b = Math.abs(r1 - r2); return a > b ? a : b; }

// Fast static evaluation from the viewpoint of `turn`.
function evalBoard(board, turn) {
  const opp = other(turn);
  let rkc = -1, rkr = -1, rkl = 0, bkc = -1, bkr = -1, bkl = 0;
  for (let r = 7; r <= 9 && rkc < 0; r++) for (let c = 3; c <= 5; c++) {
    const p = board[r][c];
    if (p && p.type === 'K' && p.owner === RED) { rkc = c; rkr = r; rkl = p.layer; break; }
  }
  for (let r = 0; r <= 2 && bkc < 0; r++) for (let c = 3; c <= 5; c++) {
    const p = board[r][c];
    if (p && p.type === 'K' && p.owner === BLACK) { bkc = c; bkr = r; bkl = p.layer; break; }
  }
  if (rkc < 0 || bkc < 0) {
    for (let r = 0; r < 10; r++) {
      const row = board[r];
      for (let c = 0; c < 9; c++) {
        const p = row[c];
        if (p && p.type === 'K') {
          if (p.owner === RED) { if (rkc < 0) { rkc = c; rkr = r; rkl = p.layer; } }
          else if (bkc < 0) { bkc = c; bkr = r; bkl = p.layer; }
        }
      }
    }
  }
  const mkc = turn === RED ? rkc : bkc, mkr = turn === RED ? rkr : bkr, mkl = turn === RED ? rkl : bkl;
  const ekc = turn === RED ? bkc : rkc, ekr = turn === RED ? bkr : rkr, ekl = turn === RED ? bkl : rkl;
  let score = 0;
  for (let r = 0; r < 10; r++) {
    const row = board[r];
    for (let c = 0; c < 9; c++) {
      const p = row[c];
      if (!p) continue;
      const own = p.owner === turn;
      const sgn = own ? 1 : -1;
      const type = p.type, gl = p.layer;
      let s = 0;
      if (type === 'K') {
        s += (gl - 1) * 1300;
        s += (4 - Math.abs(c - 4)) * 6;
        if (c < 3 || c > 5 || (p.owner === RED ? (r < 7 || r > 9) : (r < 0 || r > 2))) s -= 25;
      } else {
        const kc = own ? ekc : mkc, kr = own ? ekr : mkr, kl = own ? ekl : mkl;
        const base = LAYER_VAL[type] || 100;
        s += base * gl;
        const merged = p.groups && p.groups.length === 1 && gl > 1;
        const stacked = p.groups && p.groups.length > 1;
        if (type === 'A' || type === 'B') {
          if (merged) s += (gl - 1) * 200;
          else if (stacked) s += (gl - 1) * 55;
          const top = p.groups ? p.groups[0] : gl;
          if (kc >= 0) {
            const d = cheb(c, r, kc, kr);
            s += Math.max(0, 8 - d) * 9;
            if (d <= top + 2) {
              let mateThreat = false, hurtThreat = false;
              const ds = type === 'A' ? A_DIRS : B_MOVE;
              for (let k = 0; k < 4; k++) {
              const nc = c + ds[k][0], nr = r + ds[k][1];
              if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
              const t = board[nr][nc];
              if (t) {
                if (t.owner === p.owner) continue;
                if (t.layer > top) continue;
              }
              if (nc === kc && nr === kr) {
                if (top >= kl) mateThreat = true; else hurtThreat = true;
                continue;
              }
              const x = Math.abs(nc - kc), y = Math.abs(nr - kr);
              let aligned = false, dist = 0;
              if (type === 'A') {
                aligned = x === y && x > 0;
                dist = x;
              } else {
                aligned = (x === 0 || y === 0) && (x + y) > 0;
                dist = x > y ? x : y;
              }
              if (aligned && dist <= top) {
                if (top >= kl) mateThreat = true; else hurtThreat = true;
              }
              }
              if (mateThreat) s += 380;
              else if (hurtThreat) s += 110;
            }
          } else s += 25;
        } else if (type === 'P') {
          const top = p.groups ? p.groups[0] : gl;
          if (stacked) s += (gl - 1) * 8;
          else if (merged) s += (gl - 1) * 20;
          const adv = p.owner === RED ? (9 - r) : r;
          s += adv * 4;
          if (kc >= 0) {
            const d = cheb(c, r, kc, kr);
            const man = Math.abs(c - kc) + Math.abs(r - kr);
            s += Math.max(0, 7 - d) * (6 + gl * 7);
            if (d <= gl) {
              if (gl >= kl) s += 220; else s += 70;
            }
            if (man === 1) {
              if (top >= kl) s += 160; else s += 50;
            }
          }
          if (mkc >= 0 && cheb(c, r, mkc, mkr) <= 1) s += 15;
        } else if (type === 'R') {
          if (merged) s += (gl - 1) * 100;
          else if (stacked) s += (gl - 1) * 15;
          const adv = p.owner === RED ? (9 - r) : r;
          s += adv * 2;
          s += (4 - Math.abs(c - 4)) * 5;
          if (kc >= 0) {
            const d = cheb(c, r, kc, kr);
            s += Math.max(0, 7 - d) * 9;
            const top = p.groups ? p.groups[0] : gl;
            if (c === kc || r === kr) {
              let clear = true;
              if (c === kc) {
                const step = r < kr ? 1 : -1;
                for (let y = r + step; y !== kr; y += step) if (board[y][c]) { clear = false; break; }
              } else {
                const step = c < kc ? 1 : -1;
                for (let x = c + step; x !== kc; x += step) if (board[r][x]) { clear = false; break; }
              }
              if (clear) {
                if (top >= kl) s += 260; else s += 60;
              }
            }
          }
        } else if (type === 'H' || type === 'C') {
          if (merged && type === 'C') s += (gl - 1) * 60;
          else if (merged) s += (gl - 1) * 25;
          else if (stacked) s += (gl - 1) * 10;
          s += (4 - Math.abs(c - 4)) * 4;
          if (kc >= 0) {
            const d = cheb(c, r, kc, kr);
            s += Math.max(0, 7 - d) * 7;
            if (type === 'C') {
              const top = p.groups ? p.groups[0] : gl;
              if (top >= kl && (c === kc || r === kr) && cannonCanEatKing(board, c, r, kc, kr)) s += 220;
            }
          }
        }
      }
      score += sgn * s;
    }
  }
  return score;
}

function moveScore(board, turn, m, oppKing, ownKing) {
  const src = board[m.srcRow][m.srcCol];
  if (!src) return -1000;
  const opp = other(turn);
  let s = 0;
  const dst = (m.row >= 0 && m.row < 10 && m.col >= 0 && m.col < 9) ? board[m.row][m.col] : null;
  const ml = m.layers === undefined ? (src.groups ? src.groups[0] : src.layer) : m.layers;

  if (m.kind === 'eat' && dst) {
    if (dst.type === 'K') {
      if (ml >= dst.layer) return 9000000;
      return 100;
    }
    const tv = LAYER_VAL[dst.type] || 100;
    if (ml >= dst.layer) {
      s += 1200 + tv * dst.layer;
      if (dst.type === 'R' || dst.type === 'C' || dst.type === 'H') s += 300;
    } else {
      // we lose our top group, defender chips
      s += tv * ml * 0.35 - (LAYER_VAL[src.type] || 100) * ml * 0.7;
    }
    return s;
  }
  if (m.kind === 'explode') {
    const rad = src.layer;
    let ecnt = 0, val = 0;
    for (let r = Math.max(0, m.srcRow - rad); r <= Math.min(9, m.srcRow + rad); r++) {
      for (let c = Math.max(0, m.srcCol - rad); c <= Math.min(8, m.srcCol + rad); c++) {
        const q = board[r][c];
        if (!q || (c === m.srcCol && r === m.srcRow)) continue;
        if (q.owner === opp) { ecnt++; val += LAYER_VAL[q.type] || 100; }
        if (q.type === 'K') val += 8000;
      }
    }
    if (oppKing && cheb(m.srcCol, m.srcRow, oppKing.c, oppKing.r) <= rad) {
      if (src.layer >= (oppKing.p.layer || 1)) return 8000000;
      s += 3000;
    }
    return s + 80 + ecnt * 120 + val * src.layer * 0.25;
  }
  if (m.kind === 'charge') {
    // target friendly piece at (m.col,m.row), pushed along m.dc,m.dr
    const pushed = dst;
    if (!pushed) return 0;
    let pl = pushed.layer;
    if (pushed.groups && pushed.groups.length > 1) {
      const gs = pushed.groups;
      pl = gs[gs.length - 1];
    }
    const dc = m.dc, dr = m.dr;
    let c = m.col + dc, r = m.row + dr;
    let landed = null;
    while (c >= 0 && c < 9 && r >= 0 && r < 10) {
      const t = board[r][c];
      if (!t) { c += dc; r += dr; continue; }
      if (t.owner === pushed.owner) {
        if (t.type === pushed.type && t.type !== 'K') { landed = { c, r, t }; }
        else { landed = { c: c - dc, r: r - dr, t: board[r - dr] && board[r - dr][c - dc] }; }
      } else {
        landed = { c, r, t };
      }
      break;
    }
    if (!landed) landed = { c: c - dc, r: r - dr, t: null };
    if (landed.t && landed.t.owner !== pushed.owner) {
      if (landed.t.type === 'K' && pl >= landed.t.layer) return 8500000;
      if (pl >= landed.t.layer) s += 1100 + (LAYER_VAL[landed.t.type] || 100) * landed.t.layer;
      else s += (LAYER_VAL[landed.t.type] || 100) * pl * 0.3 - (LAYER_VAL[pushed.type] || 100) * pl * 0.5;
    }
    if (oppKing && dr === 0 && r === oppKing.r && ((dc > 0 && oppKing.c > m.col) || (dc < 0 && oppKing.c < m.col))) {
      if (pl >= oppKing.p.layer) s += 200000;
    }
    return s + 120 + (LAYER_VAL[pushed.type] || 100) * pl * 0.05;
  }
  if (m.kind === 'stack') {
    let b0 = 130 + (LAYER_VAL[src.type] || 100) * 0.08 * ml;
    if (src.type === 'A' || src.type === 'B') b0 += 300 + ml * 50;
    else if (src.type === 'R') b0 += 160 + ml * 40;
    else if (src.type === 'P') b0 += 60 * ml;
    return b0;
  }
  if (m.kind === 'merge') {
    let b0 = 160 + ml * 25;
    if (src.type === 'A' || src.type === 'B') b0 += 320 + ml * 60;
    else if (src.type === 'R') b0 += 180 + ml * 40;
    return b0;
  }
  // quiet move
  s += 20;
  const p = src;
  if (p.type === 'A' || p.type === 'B') {
    // wave at landing square
    const dmg = ml;
    let hits = 0, killVal = 0, hitKing = false;
    const dirs = p.type === 'A' ? A_DIRS : B_DIRS;
    for (let di = 0; di < 4; di++) {
      const dc = dirs[di][0], dr = dirs[di][1];
      for (let step = 1; step <= dmg; step++) {
        const cc = m.col + dc * step, rr = m.row + dr * step;
        if (cc < 0 || cc > 8 || rr < 0 || rr > 9) break;
        const t = board[rr][cc];
        if (!t) continue;
        if (t.owner === opp) {
          hits++;
          if (t.type === 'K') {
            hitKing = true;
            if (dmg >= t.layer) return 8200000 + dmg * 100;
          }
          const loss = Math.min(t.layer, dmg);
          killVal += (LAYER_VAL[t.type] || 100) * loss;
        }
      }
    }
    s += hits * 70 + killVal * 0.35;
    if (hitKing) s += 2500;
    if (oppKing) s += Math.max(0, 7 - cheb(m.col, m.row, oppKing.c, oppKing.r)) * 10;
    if (p.type === 'A') s += 35;
  } else if (p.type === 'P') {
    if (oppKing && Math.abs(m.col - oppKing.c) + Math.abs(m.row - oppKing.r) <= 1) s += 260;
    if (oppKing && cheb(m.col, m.row, oppKing.c, oppKing.r) <= 2) s += 60;
    s += (p.owner === RED ? m.row < m.srcRow : m.row > m.srcRow) ? 25 : 5;
    if (ownKing && cheb(m.col, m.row, ownKing.c, ownKing.r) <= 2) s += 15;
  } else if (p.type === 'R') {
    s += (4 - Math.abs(m.col - 4)) * 5;
    if (oppKing) s += Math.max(0, 6 - cheb(m.col, m.row, oppKing.c, oppKing.r)) * 8;
    if (oppKing && (m.col === oppKing.c || m.row === oppKing.r)) {
      let clear = true;
      if (m.col === oppKing.c) {
        const step = m.row < oppKing.r ? 1 : -1;
        for (let y = m.row + step; y !== oppKing.r; y += step) if (board[y][m.col]) { clear = false; break; }
      } else {
        const step = m.col < oppKing.c ? 1 : -1;
        for (let x = m.col + step; x !== oppKing.c; x += step) if (board[m.row][x]) { clear = false; break; }
      }
      if (clear) s += ml >= oppKing.p.layer ? 420 : 90;
    }
  } else if (p.type === 'H' || p.type === 'C') {
    if (oppKing) s += Math.max(0, 6 - cheb(m.col, m.row, oppKing.c, oppKing.r)) * 6;
    s += (4 - Math.abs(m.col - 4)) * 3;
  }
  return s;
}

function orderMoves(board, turn, moves, oppKing, ownKing, ply, ctx, ttMove) {
  const keys = ctx.killas[ply] || [];
  const scores = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    let s = moveScore(board, turn, m, oppKing, ownKing);
    if (ttMove && m.srcCol === ttMove.srcCol && m.srcRow === ttMove.srcRow && m.col === ttMove.col && m.row === ttMove.row && m.kind === ttMove.kind && m.layers === ttMove.layers) s += 900;
    if (ctx && keys.length) {
      const k0 = keys[0];
      if (k0 && m.srcCol === k0.srcCol && m.srcRow === k0.srcRow && m.col === k0.col && m.row === k0.row && m.kind === k0.kind && m.layers === k0.layers) s += 500;
      else {
        const k1 = keys[1];
        if (k1 && m.srcCol === k1.srcCol && m.srcRow === k1.srcRow && m.col === k1.col && m.row === k1.row && m.kind === k1.kind && m.layers === k1.layers) s += 350;
      }
    }
    const hk = (((m.srcRow * 9 + m.srcCol) * 90 + (m.row * 9 + m.col)) * 6 + KIND_CODE[m.kind]);
    if (ctx && ctx.hist[hk]) s += Math.min(180, ctx.hist[hk]);
    scores[i] = s;
  }
  // sort index by score descending
  const idx = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) idx[i] = i;
  idx.sort((a, b) => scores[b] - scores[a]);
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) out[i] = moves[idx[i]];
  return out;
}

function findKings(board) {
  let rk = null, bk = null;
  for (let r = 7; r <= 9 && !rk; r++) for (let c = 3; c <= 5; c++) {
    const p = board[r][c];
    if (p && p.type === 'K' && p.owner === RED) { rk = { c, r, p }; break; }
  }
  for (let r = 0; r <= 2 && !bk; r++) for (let c = 3; c <= 5; c++) {
    const p = board[r][c];
    if (p && p.type === 'K' && p.owner === BLACK) { bk = { c, r, p }; break; }
  }
  if (rk && bk) return { rk, bk };
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
    const p = board[r][c];
    if (p && p.type === 'K') { if (p.owner === RED && !rk) rk = { c, r, p }; else if (p.owner === BLACK && !bk) bk = { c, r, p }; }
  }
  return { rk, bk };
}

function boardKey(board, turn) {
  let s = turn === RED ? 'r|' : 'b|';
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p) s += '.';
      else s += (p.owner === RED ? 'r' : 'b') + p.type + (p.upgraded === false ? '0' : '1') + p.layer + ':' + (p.groups ? p.groups.join(',') : '') + '|';
    }
  }
  return s;
}

const HASH_TYPE = { K: 0, R: 1, C: 2, H: 3, B: 4, A: 5, P: 6 };
function hashBoard(board, turn) {
  let h1 = turn === RED ? 0x27d4eb2d : 0x165667b1;
  let h2 = 0x9e3779b9;
  for (let r = 0; r < 10; r++) {
    const row = board[r];
    for (let c = 0; c < 9; c++) {
      const p = row[c];
      let v = 0, idx = r * 9 + c;
      if (p) {
        v = (p.owner === RED ? 1 : 2) | (HASH_TYPE[p.type] << 2) | (p.layer << 5) | (p.upgraded === false ? 0 : 1024);
        if (p.groups) {
          v = (v ^ (p.groups.length << 12)) >>> 0;
          let g = 0;
          for (let i = 0; i < p.groups.length; i++) g = (g * 7 + p.groups[i]) >>> 0;
          v = (v ^ g) >>> 0;
        }
      }
      h1 = Math.imul(h1 ^ (v + Math.imul(idx, 0x9e3779b1)), 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (v + Math.imul(idx, 0x85ebca6b)), 2246822519) >>> 0;
    }
  }
  return h1 * 1048576 + (h2 >>> 12);
}

function buildRepetitionCounts(input) {
  const hist = input.history;
  if (!hist || hist.length < 4) return null;
  let b = E.initBoard(), t = RED;
  const counts = new Map();
  let k = hashBoard(b, t);
  counts.set(k, (counts.get(k) || 0) + 1);
  for (let i = 0; i < hist.length; i++) {
    const m = hist[i];
    const sim = E.applyMove(b, m.srcCol, m.srcRow, m);
    if (sim.kingCaptured) break;
    b = sim.board;
    t = other(t);
    k = hashBoard(b, t);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return counts;
}

function cannonCanEatKing(board, c, r, kc, kr) {
  if (c !== kc && r !== kr) return false;
  const dc = kc > c ? 1 : kc < c ? -1 : 0;
  const dr = kr > r ? 1 : kr < r ? -1 : 0;
  let x = c + dc, y = r + dr;
  let first = false, inBlock = false;
  while (x !== kc || y !== kr) {
    const t = board[y][x];
    if (!first) {
      if (t) { first = true; inBlock = true; }
    } else if (inBlock) {
      if (!t) inBlock = false;
    } else if (t) {
      return false;
    }
    x += dc; y += dr;
  }
  return first;
}

const HORSE_JUMPS = [[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1],[2,0],[-2,0],[0,2],[0,-2]];
const horseVis = new Int32Array(90);
let horseStamp = 0;
let horseQ = new Int32Array(90);
function horseCanEatKing(board, c, r, kc, kr, attacker) {
  horseStamp++;
  if (horseStamp > 2000000000) { horseVis.fill(0); horseStamp = 1; }
  let qh = 0, qt = 0;
  const start = r * 9 + c;
  horseVis[start] = horseStamp;
  horseQ[qt++] = start;
  while (qh < qt) {
    const pos = horseQ[qh++];
    const x = pos % 9, y = (pos - x) / 9;
    for (let j = 0; j < 12; j++) {
      const nx = x + HORSE_JUMPS[j][0], ny = y + HORSE_JUMPS[j][1];
      if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
      const t = board[ny][nx];
      if (!t) continue;
      const id = ny * 9 + nx;
      if (t.owner === attacker) {
        if (horseVis[id] !== horseStamp) {
          horseVis[id] = horseStamp;
          horseQ[qt++] = id;
        }
      } else if (t.type === 'K' && nx === kc && ny === kr) {
        return true;
      }
    }
  }
  return false;
}

// Fast detection of an immediate king-killing move for `attacker`.
// Returns true only when a move immediately removes the defender's king
// (single-sided; simultaneous king deaths are not wins).
function hasMateIn1(board, attacker) {
  const defender = other(attacker);
  let kc = -1, kr = -1, kl = 0;
  const r0 = defender === RED ? 7 : 0;
  for (let r = r0; r <= r0 + 2 && kr < 0; r++) {
    for (let c = 3; c <= 5; c++) {
      const p = board[r][c];
      if (p && p.type === 'K' && p.owner === defender) { kc = c; kr = r; kl = p.layer; break; }
    }
  }
  if (kr < 0) {
    for (let r = 0; r < 10 && kr < 0; r++) {
      for (let c = 0; c < 9; c++) {
        const p = board[r][c];
        if (p && p.type === 'K' && p.owner === defender) { kc = c; kr = r; kl = p.layer; break; }
      }
    }
  }
  if (kr < 0) return true;
  let nearPawn = false;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p || p.owner !== attacker) continue;
      const top = p.groups ? p.groups[0] : p.layer;
      const dc0 = kc - c, dr0 = kr - r;
      if (p.type === 'A') {
        if (top < kl) continue;
        if (Math.max(Math.abs(dc0), Math.abs(dr0)) > top + 1) continue;
        for (let dc = -1; dc <= 1; dc += 2) for (let dr = -1; dr <= 1; dr += 2) {
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
          const t = board[nr][nc];
          if (t && t.owner === attacker) continue;
          if (t && t.owner !== attacker && t.layer > top) continue;
          if (nc === kc && nr === kr) return true;
          const x = Math.abs(nc - kc), y = Math.abs(nr - kr);
          if (x === y && x > 0 && x <= top) return true;
        }
      } else if (p.type === 'B') {
        if (top < kl) continue;
        if (Math.max(Math.abs(dc0), Math.abs(dr0)) > top + 2) continue;
        for (let dc = -2; dc <= 2; dc += 4) for (let dr = -2; dr <= 2; dr += 4) {
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
          const t = board[nr][nc];
          if (t && t.owner === attacker) continue;
          if (t && t.owner !== attacker && t.layer > top) continue;
          if (nc === kc && nr === kr) return true;
          if (nc === kc || nr === kr) {
            const x = Math.abs(nc - kc), y = Math.abs(nr - kr);
            const d = x > y ? x : y;
            if (d > 0 && d <= top) return true;
          }
        }
      } else if (p.type === 'P') {
        if (Math.abs(dc0) + Math.abs(dr0) === 1 && top >= kl) return true;
        if (Math.max(Math.abs(dc0), Math.abs(dr0)) <= p.layer) {
          if (kl <= 1) {
            const sim = E.applyMove(board, c, r, { col: c, row: r, kind: 'explode' });
            if (sim.kingCaptured === defender) return true;
          } else nearPawn = true;
        }
      } else if (p.type === 'R') {
        if (c !== kc && r !== kr) continue;
        if (top >= kl) {
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            let x = c + dc, y = r + dr;
            while (x >= 0 && x < 9 && y >= 0 && y < 10) {
              const t = board[y][x];
              if (t) {
                if (t.owner !== attacker && t.type === 'K' && top >= t.layer) return true;
                break;
              }
              x += dc; y += dr;
            }
          }
        }
        // charge: pick the first piece in each direction if friendly non-rook with a gap
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let x = c + dc, y = r + dr, gap = false;
          while (x >= 0 && x < 9 && y >= 0 && y < 10) {
            const t = board[y][x];
            if (!t) { gap = true; x += dc; y += dr; continue; }
            if (gap && t.owner === attacker && t.type !== 'R') {
              let pl = t.layer;
              if (t.groups && t.groups.length > 1) pl = t.groups[t.groups.length - 1];
              if (pl >= kl) {
                let xx = x + dc, yy = y + dr;
                let hit = false;
                while (xx >= 0 && xx < 9 && yy >= 0 && yy < 10) {
                  const q = board[yy][xx];
                  if (!q) { xx += dc; yy += dr; continue; }
                  if (q.type === 'K' && q.owner === defender) hit = true;
                  break;
                }
                if (hit) return true;
              }
            }
            break;
          }
        }
      } else if (p.type === 'K') {
        if (Math.max(Math.abs(dc0), Math.abs(dr0)) !== 1 || p.layer < kl) continue;
        {
          const inPal = c >= 3 && c <= 5 && (attacker === 'red' ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2));
          const diag = Math.abs(dc0) === 1 && Math.abs(dr0) === 1;
          if (inPal || !diag) return true;
        }
      } else if (p.type === 'H') {
        if (top < kl) continue;
        if (horseCanEatKing(board, c, r, kc, kr, attacker)) return true;
      } else if (p.type === 'C') {
        if (top < kl) continue;
        if (c !== kc && r !== kr) continue;
        if (cannonCanEatKing(board, c, r, kc, kr)) return true;
      }
    }
  }
  // Multi-source / chain explosion handling for thick kings is rare: use the full referee.
  if (nearPawn) {
    try {
      if (E.assessKingDanger(board, defender, true) === 'fatal') return true;
    } catch (e) { /* ignore */ }
  }
  return false;
}

function leafEval(board, turn, ply, ctx) {
  const opp = other(turn);
  // If side to move can kill the opponent king in one, this is effectively a mate.
  if (hasMateIn1(board, turn)) return MATE - ply - 1;
  return evalBoard(board, turn);
}

function quiesce(board, turn, alpha, beta, ply, ctx, qd) {
  if (checkTime()) return 0;
  if (ply + ctx.historyLen >= 200) return 0;
  if (hasMateIn1(board, turn)) return MATE - ply - 1;
  const stand = evalBoard(board, turn);
  if (qd <= 0) return stand;
  if (stand >= beta) return stand;
  let best = stand;
  let a = stand > alpha ? stand : alpha;
  const all = genAllFast(board, turn);
  const eats = [];
  for (let i = 0; i < all.length; i++) {
    const mv = all[i];
    if (mv.kind === 'eat') {
      const t = board[mv.row][mv.col];
      const sp = board[mv.srcRow][mv.srcCol];
      let sv = t ? (t.type === 'K' ? 1e9 : (LAYER_VAL[t.type] || 100) * t.layer) : 0;
      if (t && sp) {
        const ml = mv.layers !== undefined ? mv.layers : (sp.groups ? sp.groups[0] : sp.layer);
        if (ml < t.layer) sv -= (LAYER_VAL[sp.type] || 100) * ml * 0.5;
      }
      eats.push({ m: mv, s: sv });
    }
  }
  if (!eats.length) return best;
  if (eats.length > 1) {
    eats.sort((e1, e2) => e2.s - e1.s);
  }
  const opp = other(turn);
  for (let i = 0; i < eats.length; i++) {
    const m = eats[i].m;
    const sim = applyMoveFast(board, m.srcCol, m.srcRow, m);
    let sc;
    if (sim.kingCaptured) {
      if (sim.kingCaptured === 'draw') sc = 0;
      else if (sim.kingCaptured === turn) sc = -MATE + ply;
      else sc = MATE - ply;
    } else {
      sc = -quiesce(sim.board, opp, -beta, -a, ply + 1, ctx, qd - 1);
      if (stopped) return 0;
    }
    if (sc > best) best = sc;
    if (sc > a) {
      a = sc;
      if (a >= beta) break;
    }
  }
  return best;
}

// Compact move generator equivalent to the public kw rules, avoiding the
// allocations/logging of the reference generator in the hot search loop.
const hVis = new Int32Array(90);
const hMoveSeen = new Int32Array(90);
let hStamp = 0;
const hQueue = new Int32Array(90);
function genAllFast(board, owner) {
  const moves = [];
  const opp = owner === RED ? BLACK : RED;
  function pushPieceMoves(c, r, p) {
    const type = p.type;
    const top = type === 'K' ? p.layer : (p.groups ? p.groups[0] : p.layer);
    const isMerged = type !== 'K' && p.layer > 1 && p.groups && p.groups.length === 1;
    const startLen = moves.length;
    if (type === 'K') {
      const inPal = c >= 3 && c <= 5 && (owner === RED ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2));
      const dirs = inPal
        ? [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
        : [[1,0],[-1,0],[0,1],[0,-1]];
      for (let k = 0; k < dirs.length; k++) {
        const nc = c + dirs[k][0], nr = r + dirs[k][1];
        if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
        if (inPal && !(nc >= 3 && nc <= 5 && (owner === RED ? (nr >= 7 && nr <= 9) : (nr >= 0 && nr <= 2)))) continue;
        const t = board[nr][nc];
        if (!t) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'move', layers: top });
        else if (t.owner === opp) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'eat', layers: top });
      }
    } else if (type === 'P') {
      const ds = [[1,0],[-1,0],[0,1],[0,-1]];
      for (let k = 0; k < 4; k++) {
        const nc = c + ds[k][0], nr = r + ds[k][1];
        if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
        const t = board[nr][nc];
        if (!t) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'move', layers: top });
        else if (t.owner === owner && t.type === 'P') moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'stack', layers: top });
        else if (t.owner === opp) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'eat', layers: top });
      }
      moves.push({ srcCol: c, srcRow: r, col: c, row: r, kind: 'explode', layers: top });
    } else if (type === 'A') {
      for (let dc = -1; dc <= 1; dc += 2) for (let dr = -1; dr <= 1; dr += 2) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
        const t = board[nr][nc];
        if (!t) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'move', layers: top });
        else if (t.owner === owner && t.type === 'A') moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'stack', layers: top });
        else if (t.owner === opp) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'eat', layers: top });
      }
    } else if (type === 'B') {
      for (let dc = -2; dc <= 2; dc += 4) for (let dr = -2; dr <= 2; dr += 4) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nc > 8 || nr < 0 || nr > 9) continue;
        const t = board[nr][nc];
        if (!t) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'move', layers: top });
        else if (t.owner === owner && t.type === 'B') moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'stack', layers: top });
        else if (t.owner === opp) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'eat', layers: top });
      }
    } else if (type === 'R') {
      const ds = [[1,0],[-1,0],[0,1],[0,-1]];
      for (let k = 0; k < 4; k++) {
        const dc = ds[k][0], dr = ds[k][1];
        let nc = c + dc, nr = r + dr;
        while (nc >= 0 && nc <= 8 && nr >= 0 && nr <= 9) {
          const t = board[nr][nc];
          if (!t) {
            moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'move', layers: top });
          } else {
            if (t.owner === owner && t.type === 'R') moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'stack', layers: top });
            else if (t.owner === opp) moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'eat', layers: top });
            break;
          }
          nc += dc; nr += dr;
        }
        let gap = false;
        nc = c + dc; nr = r + dr;
        while (nc >= 0 && nc <= 8 && nr >= 0 && nr <= 9) {
          const t = board[nr][nc];
          if (!t) { gap = true; }
          else {
            if (gap && t.owner === owner && t.type !== 'R') {
              moves.push({ srcCol: c, srcRow: r, col: nc, row: nr, kind: 'charge', dc, dr, layers: top });
            }
            break;
          }
          nc += dc; nr += dr;
        }
      }
    } else if (type === 'C') {
      const ds = [[1,0],[-1,0],[0,1],[0,-1]];
      for (let k = 0; k < 4; k++) {
        const dc = ds[k][0], dr = ds[k][1];
        const line = [];
        let nc = c + dc, nr = r + dr;
        while (nc >= 0 && nc <= 8 && nr >= 0 && nr <= 9) {
          line.push(board[nr][nc]);
          nc += dc; nr += dr;
        }
        let i = 0, x = c + dc, y = r + dr;
        while (i < line.length && !line[i]) {
          moves.push({ srcCol: c, srcRow: r, col: x, row: y, kind: 'move', layers: top });
          i++; x += dc; y += dr;
        }
        const contStart = i;
        while (i < line.length && line[i]) {
          let j = i + 1;
          let tx = x + dc, ty = y + dr;
          while (j < line.length) {
            const tp = line[j];
            if (!tp) {
              moves.push({ srcCol: c, srcRow: r, col: tx, row: ty, kind: 'move', layers: top });
            } else {
              if (tp.owner === opp) moves.push({ srcCol: c, srcRow: r, col: tx, row: ty, kind: 'eat', layers: top });
              else if (tp.owner === owner && tp.type === 'C') moves.push({ srcCol: c, srcRow: r, col: tx, row: ty, kind: 'stack', layers: top });
              break;
            }
            j++; tx += dc; ty += dr;
          }
          i++; x += dc; y += dr;
        }
        if (contStart < line.length && line[contStart] && line[contStart].owner === owner && line[contStart].type === 'C') {
          const sx = c + dc * (contStart + 1), sy = r + dr * (contStart + 1);
          moves.push({ srcCol: c, srcRow: r, col: sx, row: sy, kind: 'stack', layers: top });
        }
      }
    } else if (type === 'H') {
      hStamp++;
      if (hStamp > 2000000000) { hVis.fill(0); hMoveSeen.fill(0); hStamp = 1; }
      let qh = 0, qt = 0;
      const start = r * 9 + c;
      hVis[start] = hStamp;
      hMoveSeen[start] = hStamp;
      hQueue[qt++] = start;
      while (qh < qt) {
        const pos = hQueue[qh++];
        const px = pos % 9, py = (pos - px) / 9;
        for (let j = 0; j < 12; j++) {
          const nx = px + HORSE_JUMPS[j][0], ny = py + HORSE_JUMPS[j][1];
          if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
          const t = board[ny][nx];
          if (!t) {
            const id = ny * 9 + nx;
            if (hMoveSeen[id] !== hStamp) {
              hMoveSeen[id] = hStamp;
              moves.push({ srcCol: c, srcRow: r, col: nx, row: ny, kind: 'move', layers: top });
            }
          } else if (t.owner === owner) {
            const id = ny * 9 + nx;
            if (t.type === 'H' && hMoveSeen[id] !== hStamp) {
              hMoveSeen[id] = hStamp;
              moves.push({ srcCol: c, srcRow: r, col: nx, row: ny, kind: 'stack', layers: top });
            }
            if (hVis[id] !== hStamp) {
              hVis[id] = hStamp;
              hQueue[qt++] = id;
            }
          } else {
            const id = ny * 9 + nx;
            if (hMoveSeen[id] !== hStamp) {
              hMoveSeen[id] = hStamp;
              moves.push({ srcCol: c, srcRow: r, col: nx, row: ny, kind: 'eat', layers: top });
            }
          }
        }
      }
    }
    // split moves for merged pieces
    if (isMerged) {
      const baseEnd = moves.length;
      for (let idx = startLen; idx < baseEnd; idx++) {
        const m = moves[idx];
        if (m.kind === 'explode') continue;
        for (let l = 1; l < top; l++) {
          moves.push({ srcCol: m.srcCol, srcRow: m.srcRow, col: m.col, row: m.row, kind: m.kind, dc: m.dc, dr: m.dr, layers: l });
        }
      }
    }
    // merge
    if (type !== 'K' && p.groups && p.groups.length > 1) {
      moves.push({ srcCol: c, srcRow: r, col: c, row: r, kind: 'merge', layers: p.layer });
    }
  }
  for (let r = 0; r < 10; r++) {
    const row = board[r];
    for (let c = 0; c < 9; c++) {
      const p = row[c];
      if (p && p.owner === owner) pushPieceMoves(c, r, p);
    }
  }
  return moves;
}

function clonePieceFast(p) {
  const q = { ...p };
  if (p.groups) q.groups = p.groups.slice();
  return q;
}

function applyGroupDamageFast(groups, damage) {
  let dmgLeft = damage;
  const result = new Array(groups.length);
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (dmgLeft <= 0) result[i] = g;
    else if (dmgLeft >= g) dmgLeft -= g;
    else { result[i] = g - dmgLeft; dmgLeft = 0; }
  }
  return result.filter(x => x !== undefined);
}

function applyMoveFast(board, srcCol, srcRow, move) {
  const piece = board[srcRow][srcCol];
  if (!piece || piece.upgraded === false) return E.applyMove(board, srcCol, srcRow, move);
  const kind = move.kind;
  if (kind === 'explode' || kind === 'charge' || kind === 'merge') return E.applyMove(board, srcCol, srcRow, move);
  const dc = move.col, dr = move.row;
  const b = new Array(10);
  for (let r = 0; r < 10; r++) b[r] = board[r].slice();
  let kingCaptured = null;
  const actualLayer = move.layers !== undefined ? move.layers : (piece.groups ? piece.groups[0] : piece.layer);
  const movedGroups = piece.groups ? [actualLayer] : null;
  const target = b[dr][dc];

  function checkKingOwner(owner) {
    if (kingCaptured === null) kingCaptured = owner;
    else if (kingCaptured !== owner && kingCaptured !== 'draw') kingCaptured = 'draw';
  }

  function removeSource() {
    const remaining = piece.layer - actualLayer;
    if (remaining > 0) {
      const rem = { ...piece, layer: remaining };
      if (piece.groups) {
        let remGs;
        if (piece.groups.length === 1 && actualLayer < piece.groups[0]) remGs = [piece.groups[0] - actualLayer];
        else remGs = piece.groups.slice(movedGroups ? movedGroups.length : 0);
        if (remGs && remGs.length > 0) rem.groups = remGs;
        else delete rem.groups;
      }
      b[srcRow][srcCol] = rem;
    } else {
      b[srcRow][srcCol] = null;
    }
  }

  if (!target || target.owner === piece.owner) {
    if (target && target.owner === piece.owner && target.type === piece.type) {
      const t = clonePieceFast(target);
      const maxLayer = piece.type === 'P' ? 5 : Infinity;
      const newLayer = Math.min(t.layer + actualLayer, maxLayer);
      if (t.groups) {
        t.groups = [...movedGroups, ...t.groups];
        let excess = t.groups.reduce((s, g) => s + g, 0) - newLayer;
        while (excess > 0 && t.groups.length > 0) {
          const last = t.groups[t.groups.length - 1];
          if (last <= excess) { excess -= last; t.groups.pop(); }
          else { t.groups[t.groups.length - 1] -= excess; excess = 0; }
        }
      }
      t.upgraded = t.upgraded !== false || piece.upgraded !== false;
      t.layer = newLayer;
      if (t.type === 'P' && t.groups) t.groups = [t.layer];
      b[dr][dc] = t;
    } else {
      const np = { ...piece, layer: actualLayer };
      if (movedGroups) np.groups = movedGroups.slice();
      b[dr][dc] = np;
    }
    removeSource();
  } else {
    // enemy target: layer combat
    if (actualLayer >= target.layer) {
      if (target.type === 'K') checkKingOwner(target.owner);
      const wp = { ...piece, layer: actualLayer };
      if (movedGroups) wp.groups = movedGroups.slice();
      b[dr][dc] = wp;
    } else {
      if (piece.type === 'K') checkKingOwner(piece.owner);
      const defLayer = target.layer - actualLayer;
      if (defLayer > 0) {
        const dp = clonePieceFast(target);
        dp.layer = defLayer;
        if (dp.groups) {
          const ng = applyGroupDamageFast(dp.groups, actualLayer);
          if (ng.length > 0) dp.groups = ng; else delete dp.groups;
        }
        b[dr][dc] = dp;
      } else {
        b[dr][dc] = null;
      }
    }
    removeSource();
  }

  const landed = b[dr][dc];
  if (landed && landed.owner === piece.owner) {
    if (piece.type === 'A' && kind !== 'stack') {
      const dmg = landed.groups ? landed.groups[0] : landed.layer;
      for (let k = 0; k < 4; k++) {
        const wdc = A_DIRS[k][0], wdr = A_DIRS[k][1];
        for (let step = 1; step <= dmg; step++) {
          const wc = dc + wdc * step, wr = dr + wdr * step;
          if (wc < 0 || wc > 8 || wr < 0 || wr > 9) break;
          const t = b[wr][wc];
          if (t && t.owner !== piece.owner) {
            if (t.layer > dmg) {
              const td = clonePieceFast(t);
              td.layer -= dmg;
              if (td.groups) {
                const ng = applyGroupDamageFast(td.groups, dmg);
                if (ng.length > 0) td.groups = ng; else delete td.groups;
              }
              b[wr][wc] = td;
            } else {
              if (t.type === 'K') checkKingOwner(t.owner);
              b[wr][wc] = null;
            }
          }
        }
      }
    } else if (piece.type === 'B' && kind !== 'stack') {
      const dmg = landed.groups ? landed.groups[0] : landed.layer;
      for (let k = 0; k < 4; k++) {
        const wdc = B_DIRS[k][0], wdr = B_DIRS[k][1];
        for (let step = 1; step <= dmg; step++) {
          const wc = dc + wdc * step, wr = dr + wdr * step;
          if (wc < 0 || wc > 8 || wr < 0 || wr > 9) break;
          const t = b[wr][wc];
          if (t && t.owner !== piece.owner) {
            if (t.layer > dmg) {
              const td = clonePieceFast(t);
              td.layer -= dmg;
              if (td.groups) {
                const ng = applyGroupDamageFast(td.groups, dmg);
                if (ng.length > 0) td.groups = ng; else delete td.groups;
              }
              b[wr][wc] = td;
            } else {
              if (t.type === 'K') checkKingOwner(t.owner);
              b[wr][wc] = null;
            }
          }
        }
      }
    } else if (piece.type === 'K' && kind === 'eat') {
      const kp = clonePieceFast(landed);
      kp.layer += 1;
      if (kp.groups) kp.groups = [kp.layer];
      b[dr][dc] = kp;
    }
  }
  return { board: b, kingCaptured };
}

let stopped = false;
let endTime = 0;
let nodeCount = 0;
let leafCount = 0;
let intCount = 0;
function checkTime() {
  if ((++nodeCount & 31) === 0 && performance.now() >= endTime) {
    stopped = true;
  }
  return stopped;
}

function negamax(board, turn, depth, alpha, beta, ply, ctx, canNull) {
  if (checkTime()) return 0;
  if (depth <= 0) { leafCount++; return quiesce(board, turn, alpha, beta, ply, ctx, 3); }
  intCount++;
  let ttMove = null;
  const hk = hashBoard(board, turn);
  const tte = ctx.tt.get(hk);
  if (tte) {
    if (tte.d >= depth) {
      ctx.ttHits++;
      if (tte.f === 0) return tte.s;
      if (tte.f === 1) { if (tte.s > alpha) alpha = tte.s; }
      else if (tte.f === 2) { if (tte.s < beta) beta = tte.s; }
      if (alpha >= beta) return tte.s;
    }
    ttMove = tte.m;
  }
  const alpha0 = alpha, beta0 = beta;
  if (canNull !== false && depth >= 3 && beta < MATE - 1000 && beta > -MATE + 1000) {
    if (evalBoard(board, turn) >= beta && !hasMateIn1(board, other(turn))) {
      const R = depth >= 6 ? 3 : 2;
      const ns = -negamax(board, other(turn), depth - 1 - R, -beta, -beta + 1, ply + 1, ctx, false);
      if (stopped) return 0;
      if (ns >= beta) return ns;
    }
  }
  const moves = genAllFast(board, turn);
  if (!moves.length) return 0;
  const kings = findKings(board);
  const oppKing = turn === RED ? kings.bk : kings.rk;
  const ownKing = turn === RED ? kings.rk : kings.bk;
  const ordered = orderMoves(board, turn, moves, oppKing, ownKing, ply, ctx, ttMove);
  let best = -INF;
  let bestMove = null;
  let a = alpha;
  let first = true;
  for (let i = 0; i < ordered.length; i++) {
    const m = ordered[i];
    const sim = applyMoveFast(board, m.srcCol, m.srcRow, m);
    let score;
    if (sim.kingCaptured) {
      if (sim.kingCaptured === 'draw') score = 0;
      else if (sim.kingCaptured === turn) score = -MATE + ply;
      else score = MATE - ply;
    } else {
      if (ply + 1 + ctx.historyLen >= 200) score = 0;
      else {
        const childD = depth - 1;
        if (first) {
          score = -negamax(sim.board, other(turn), childD, -beta, -a, ply + 1, ctx);
        } else {
          const src = board[m.srcRow][m.srcCol];
          const tactical = m.kind === 'eat' || m.kind === 'charge' || m.kind === 'explode' ||
            m.kind === 'stack' || m.kind === 'merge' ||
            (src && (src.type === 'A' || src.type === 'B' || src.type === 'P' || src.type === 'K' ||
              (src.type === 'K' && oppKing && Math.max(Math.abs(m.col - oppKing.c), Math.abs(m.row - oppKing.r)) <= 2)));
          let red = 0;
          if (depth >= 3 && i >= 4 && !tactical) red = (depth >= 5 && i >= 14) ? 2 : 1;
          const d2 = Math.max(0, childD - red);
          score = -negamax(sim.board, other(turn), d2, -a - 1, -a, ply + 1, ctx);
          if (red > 0 && score > a && !stopped) {
            score = -negamax(sim.board, other(turn), childD, -a - 1, -a, ply + 1, ctx);
          }
          if (score > a && score < beta && !stopped) {
            score = -negamax(sim.board, other(turn), childD, -beta, -a, ply + 1, ctx);
          }
        }
      }
      if (stopped) return 0;
    }
    if (score > best) { best = score; bestMove = m; }
    if (score > a) {
      a = score;
      if (ctx) {
        const hk = (((m.srcRow * 9 + m.srcCol) * 90 + (m.row * 9 + m.col)) * 6 + KIND_CODE[m.kind]);
        ctx.hist[hk] += (1 << Math.min(8, depth));
      }
    }
    if (a >= beta) {
      if (ctx && ply < 64) {
        const arr = ctx.killas[ply] || (ctx.killas[ply] = []);
        const same = arr[0] && arr[0].srcCol === m.srcCol && arr[0].srcRow === m.srcRow && arr[0].col === m.col && arr[0].row === m.row && arr[0].kind === m.kind && arr[0].layers === m.layers;
        if (!same) { arr.unshift(m); if (arr.length > 2) arr.pop(); }
      }
      break;
    }
    first = false;
  }
  if (Math.abs(best) < MATE - 100000 && ctx.tt.size < 400000 && bestMove) {
    const flag = best <= alpha0 ? 2 : best >= beta0 ? 1 : 0;
    const prev = ctx.tt.get(hk);
    if (!prev || depth >= prev.d) {
      ctx.tt.set(hk, { d: depth, s: best, f: flag, m: bestMove });
    }
  }
  return best;
}

function choose(input) {
  const choices = input.choices;
  if (!choices || !choices.length) return { index: 0 };
  const start = performance.now();
  const timeout = Number(input.timeout) || 500;
  let rem;
  if (Number.isFinite(input.deadline)) rem = input.deadline - Date.now();
  else rem = timeout;
  let margin;
  if (Number.isFinite(input.deadline)) margin = Math.min(220, Math.max(150, timeout * 0.04));
  else margin = rem < 20 ? rem * 0.12 : Math.min(30, rem * 0.12);
  if (rem < 1) rem = 1;
  endTime = start + Math.max(0.3, rem - margin);
  stopped = false;
  nodeCount = 0;
  leafCount = 0;
  intCount = 0;

  const board = input.board;
  const turn = input.turn;
  const opp = other(turn);
  const ctx = { killas: [], hist: new Int32Array(60000), historyLen: (input.history && input.history.length) || 0, tt: new Map(), ttHits: 0 };

  // Immediate king captures at root
  let drawIdx = -1;
  let bestFallback = 0;
  let bestFallbackScore = -INF;
  const kings = findKings(board);
  const oppKing = turn === RED ? kings.bk : kings.rk;
  const ownKing = turn === RED ? kings.rk : kings.bk;
  const rootOrderScores = new Array(choices.length);
  const rootDraw = new Uint8Array(choices.length);
  const repCounts = buildRepetitionCounts(input);
  for (let i = 0; i < choices.length; i++) {
    const m = choices[i];
    const sim = applyMoveFast(board, m.srcCol, m.srcRow, m);
    if (sim.kingCaptured === opp) { choose.stats = {depth: 99, score: MATE, nodes: 0, ms: performance.now() - start}; return { index: i }; }
    if (sim.kingCaptured === 'draw' && drawIdx < 0) drawIdx = i;
    if (!sim.kingCaptured) {
      if (ctx.historyLen + 1 >= 200) {
        rootDraw[i] = 1;
        if (drawIdx < 0) drawIdx = i;
      } else if (repCounts) {
        const rk = hashBoard(sim.board, opp);
        if ((repCounts.get(rk) || 0) >= 2) {
          rootDraw[i] = 1;
          if (drawIdx < 0) drawIdx = i;
        }
      }
    }
    const sc = sim.kingCaptured === turn ? -INF : moveScore(board, turn, m, oppKing, ownKing);
    rootOrderScores[i] = sc;
  }
  if (drawIdx >= 0 && performance.now() >= endTime) return { index: drawIdx };

  // Order root choices
  const rootOrder = [];
  for (let i = 0; i < choices.length; i++) rootOrder.push(i);
  rootOrder.sort((a, b) => rootOrderScores[b] - rootOrderScores[a]);
  let bestIndex = rootOrder[0];
  let bestScore = -INF;
  let completedDepth = 0;
  const depthInfo = [];

  // depth 1 quick root eval (also acts as fallback with static score)
  for (let oi = 0; oi < rootOrder.length; oi++) {
    if (performance.now() >= endTime) break;
    const i = rootOrder[oi];
    const m = choices[i];
    const sim = applyMoveFast(board, m.srcCol, m.srcRow, m);
    let sc;
    if (rootDraw[i] && !sim.kingCaptured) sc = 0;
    else if (sim.kingCaptured) {
      if (sim.kingCaptured === opp) { bestIndex = i; bestScore = MATE; break; }
      if (sim.kingCaptured === 'draw') sc = 0;
      else if (sim.kingCaptured === turn) sc = -MATE + 1;
      else sc = MATE - 1;
    } else if (rootDraw[i]) sc = 0;
    else sc = -leafEval(sim.board, opp, 1, ctx);
    if (sc > bestScore) { bestScore = sc; bestIndex = i; }
  }
  if (bestScore >= MATE - 1000 || performance.now() >= endTime) {
    choose.stats = { depth: 1, score: bestScore, nodes: nodeCount, ms: performance.now() - start };
    return { index: bestIndex };
  }

  // Iterative deepening
  let maxDepth = 8;
  for (let depth = 2; depth <= maxDepth; depth++) {
    if (performance.now() >= endTime) break;
    let iterBest = bestIndex;
    let iterScore = -INF;
    let alpha = -INF;
    let abortedAtRoot = false;
    const iterScores = new Float64Array(choices.length);
    iterScores.fill(-INF);
    let scoredAll = true;
    const rootLimit = rootOrder.length;
    for (let oi = 0; oi < rootLimit; oi++) {
      if (performance.now() >= endTime) { abortedAtRoot = true; break; }
      const i = rootOrder[oi];
      const m = choices[i];
      const sim = applyMoveFast(board, m.srcCol, m.srcRow, m);
      let sc;
      if (rootDraw[i] && !sim.kingCaptured) sc = 0;
      else if (sim.kingCaptured) {
        if (sim.kingCaptured === opp) sc = MATE - 1;
        else if (sim.kingCaptured === 'draw') sc = 0;
        else if (sim.kingCaptured === turn) sc = -MATE + 1;
        else sc = MATE - 1;
      }
      else {
        if (oi === 0) {
      sc = -negamax(sim.board, opp, depth - 1, -INF, -alpha, 1, ctx, true);
        } else {
          sc = -negamax(sim.board, opp, depth - 1, -alpha - 1, -alpha, 1, ctx, true);
          if (!stopped && sc > alpha && sc < INF) {
            sc = -negamax(sim.board, opp, depth - 1, -INF, -alpha, 1, ctx, true);
          }
        }
      }
      if (stopped) { abortedAtRoot = true; break; }
      iterScores[i] = sc;
      if (sc > iterScore) { iterScore = sc; iterBest = i; }
      if (sc > alpha) alpha = sc;
    }
    if (!abortedAtRoot && !stopped) {
      bestIndex = iterBest;
      bestScore = iterScore;
      completedDepth = depth;
      depthInfo.push({ d: depth, ms: +(performance.now() - start).toFixed(1), nodes: nodeCount });
      // Move best root choice to front for the next iteration.
      const pos = rootOrder.indexOf(bestIndex);
      if (pos > 0) { rootOrder.splice(pos, 1); rootOrder.unshift(bestIndex); }
      if (bestScore >= MATE - 1000) break;
    } else break;
  }
  choose.stats = { depth: completedDepth, score: bestScore, nodes: nodeCount, leaves: leafCount, ints: intCount, ttHits: ctx.ttHits, ttSize: ctx.tt.size, ms: performance.now() - start, depths: depthInfo };
  if (drawIdx >= 0 && bestScore < 0) return { index: drawIdx };
  return { index: bestIndex };
}
return choose;
}
