// Browser entry. Each call starts a new search with only the supplied game history.
function chooseDeepSeek(position, rules) {
  'use strict';
  // Alpha-beta searcher for KW Xiangqi. Single file, synchronous entry.
  const E = rules;
  const WIN = 100000000;
  const INF = 1000000000;
  const BASE = { K: 240, R: 125, C: 64, H: 86, B: 68, A: 58, P: 42 };
  const TYPE_ORDER = { K: 0, R: 1, C: 2, H: 3, B: 4, A: 5, P: 6 };
  const ENEMY = { red: 'black', black: 'red' };
  const HORSE_JUMPS = [[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1],[2,0],[-2,0],[0,2],[0,-2]];
  const DIR4 = [[1,0],[-1,0],[0,1],[0,-1]];
  const DIR8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

  function pieceValue(p) {
    let l = p.layer;
    let v = (BASE[p.type] || 0) * (l + 0.07 * Math.max(0, l - 1));
    if (p.groups && p.groups.length > 1) v *= 0.85;
    return v;
  }

  // 53-bit position key including all move-relevant fields.
  function boardKey(board, turn) {
    let a = 2166136261 ^ (turn === 'red' ? 1 : 2), b = 0x9e3779b9;
    for (let r = 0; r < 10; r++) {
      const row = board[r];
      for (let c = 0; c < 9; c++) {
        const p = row[c];
        if (!p) continue;
        let x = (c * 31 + r * 131 + (p.owner === 'red' ? 7 : 13) + (p.type.charCodeAt(0) << 5) + p.layer * 101 + (p.upgraded === false ? 3 : 0)) | 0;
        a = Math.imul(a ^ x, 16777619);
        b = Math.imul(b ^ (x * 2654435761), 2246822519);
        if (p.groups) {
          for (let i = 0; i < p.groups.length; i++) {
            let y = (p.groups[i] * 193 + i * 17 + 5) | 0;
            a = Math.imul(a ^ y, 16777619);
            b = Math.imul(b ^ (y * 3266489917), 2246822519);
          }
        }
      }
    }
    return (a >>> 0) * 2097152 + ((b >>> 11) & 0x1fffff);
  }

  let tt = new Map();
  let nodes = 0;
  let evalCount = 0, genCount = 0;
  let killers1 = new Int32Array(64), killers2 = new Int32Array(64), histMove = new Int32Array(8100);
  let endTime = 0;
  let hitTime = false;
  const TIMEOUT = { timeout: true };

  function checkTime() {
    if ((nodes & 127) === 0 && performance.now() >= endTime) {
      hitTime = true;
      throw TIMEOUT;
    }
  }

  // Exact fast test: does `attacker` have a legal move that immediately removes
  // `victim`'s king (and not a mutual draw)? Mirrors engine's fatal-only danger scan.
  function canKillKing(board, attacker, victim) {
    const vk = E.findKing(board, victim);
    if (!vk) return false;
    const kc = vk.col, kr = vk.r !== undefined ? vk.r : vk.row, kl = vk.layer;
    const pawns = [];
    for (let r = 0; r < 10; r++) {
      const row = board[r];
      for (let c = 0; c < 9; c++) {
        const p = row[c];
        if (!p || p.owner !== attacker) continue;
        const type = p.type;
        const l = p.groups ? p.groups[0] : p.layer;
        if (type === 'H') {
          if (l < kl) {
            // Still could kill only if l >= kl; skip BFS for weaker horses.
          } else {
            const seen = new Uint8Array(90);
            const qc = [c], qr = [r];
            seen[r * 9 + c] = 1;
            for (let qi = 0; qi < qc.length; qi++) {
              const bc = qc[qi], br = qr[qi];
              for (let k = 0; k < 12; k++) {
                const nc = bc + HORSE_JUMPS[k][0], nr = br + HORSE_JUMPS[k][1];
                if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
                const t = board[nr][nc];
                if (!t) continue;
                if (t.owner === attacker) {
                  const id = nr * 9 + nc;
                  if (!seen[id]) { seen[id] = 1; qc.push(nc); qr.push(nr); }
                } else if (t.type === 'K' && t.owner === victim) {
                  return true;
                }
              }
            }
          }
        } else if (type === 'R') {
          for (let d = 0; d < 4; d++) {
            const dc = DIR4[d][0], dr = DIR4[d][1];
            let cc = c + dc, rr = r + dr, foundSpace = false;
            while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10) {
              const t = board[rr][cc];
              if (!t) { foundSpace = true; cc += dc; rr += dr; continue; }
              if (t.owner === victim && t.type === 'K') {
                if (l >= t.layer) return true;
              } else if (foundSpace && t.owner === attacker && t.type !== 'R') {
                const pl = t.groups && t.groups.length > 1 ? t.groups[t.groups.length - 1] : t.layer;
                if (pl >= kl) {
                  let c3 = cc + dc, r3 = rr + dr;
                  while (c3 >= 0 && c3 < 9 && r3 >= 0 && r3 < 10) {
                    const t3 = board[r3][c3];
                    if (!t3) { c3 += dc; r3 += dr; continue; }
                    if (t3.owner === victim && t3.type === 'K') return true;
                    break;
                  }
                }
              }
              break;
            }
          }
        } else if (type === 'C') {
          if (l < kl) continue;
          for (let d = 0; d < 4; d++) {
            const dc = DIR4[d][0], dr = DIR4[d][1];
            const cells = [];
            let cc = c + dc, rr = r + dr;
            while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10) {
              cells.push(board[rr][cc]);
              cc += dc; rr += dr;
            }
            let i = 0;
            while (i < cells.length && !cells[i]) i++;
            while (i < cells.length && cells[i]) {
              let j = i + 1;
              while (j < cells.length && !cells[j]) j++;
              if (j < cells.length) {
                const t = cells[j];
                if (t.owner === victim && t.type === 'K') return true;
              }
              i++;
            }
          }
        } else if (type === 'B' || type === 'A') {
          const step = type === 'B' ? 2 : 1;
          for (let d = 0; d < 4; d++) {
            const dc = (d & 1 ? 1 : -1) * step, dr = (d & 2 ? 1 : -1) * step;
            const nc = c + dc, nr = r + dr;
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            const t = board[nr][nc];
            if (t) {
              if (t.owner === attacker) continue;
              if (t.type === 'K' && t.owner === victim) {
                if (l >= t.layer) return true;
                continue;
              }
              if (t.layer > l) continue;
            }
            if (l < kl) continue;
            const x = Math.abs(nc - kc), y = Math.abs(nr - kr);
            if (type === 'B') {
              if ((nc === kc && y <= l) || (nr === kr && x <= l)) return true;
            } else {
              if (x === y && x <= l) return true;
            }
          }
        } else if (type === 'P') {
          for (let d = 0; d < 4; d++) {
            const nc = c + DIR4[d][0], nr = r + DIR4[d][1];
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            const t = board[nr][nc];
            if (t && t.owner === victim && t.type === 'K' && l >= t.layer) return true;
          }
          pawns.push({ c, r, l });
        } else if (type === 'K') {
          const inPal = E.inPalace(c, r, attacker);
          const dirs = inPal ? DIR8 : DIR4;
          for (let d = 0; d < dirs.length; d++) {
            const nc = c + dirs[d][0], nr = r + dirs[d][1];
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            if (inPal && !E.inPalace(nc, nr, attacker)) continue;
            const t = board[nr][nc];
            if (t && t.owner === victim && t.type === 'K' && p.layer >= t.layer) return true;
          }
        }
      }
    }
    // Explosion chains: only simulate own pawns that can chain to a blast touching the king.
    if (pawns.length) {
      const allPawns = [];
      for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
        const p = board[r][c];
        if (p && p.type === 'P') allPawns.push({ c, r, l: p.layer });
      }
      for (const src of pawns) {
        // Chebyshev reachability over triggering pawns.
        const seen = new Set([src.r * 9 + src.c]);
        const q = [src];
        let hitsKing = false;
        for (let qi = 0; qi < q.length && !hitsKing; qi++) {
          const a = q[qi];
          if (Math.max(Math.abs(a.c - kc), Math.abs(a.r - kr)) <= a.l) hitsKing = true;
          for (const b of allPawns) {
            const id = b.r * 9 + b.c;
            if (seen.has(id)) continue;
            if (Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r)) <= a.l) {
              seen.add(id);
              q.push(b);
            }
          }
        }
        if (!hitsKing) continue;
        const sim = E.applyMove(board, src.c, src.r, {
          col: src.c, row: src.r, kind: 'explode', layers: src.l
        });
        if (sim.kingCaptured === victim) return true;
      }
    }
    return false;
  }

  // Allocation-light exact immediate kill test with pre-located victim king.
  const _horseSeen = new Uint16Array(90);
  const _horseQ = new Int32Array(100);
  let _horseStamp = 0;
  const _allPC = new Int8Array(12), _allPR = new Int8Array(12), _allPL = new Int8Array(12);
  function canKillFast(board, attacker, victim, kc, kr, kl) {
    let pawnCount = 0;
    const ownPawnC = [0,0,0,0,0], ownPawnR = [0,0,0,0,0], ownPawnL = [0,0,0,0,0];
    for (let r = 0; r < 10; r++) {
      const row = board[r];
      for (let c = 0; c < 9; c++) {
        const p = row[c];
        if (!p || p.owner !== attacker) continue;
        const type = p.type;
        const l = p.groups ? p.groups[0] : p.layer;
        if (type === 'H') {
          if (l < kl) continue;
          _horseStamp++;
          if (_horseStamp > 65000) { _horseSeen.fill(0); _horseStamp = 1; }
          let head = 0, tail = 0;
          const sid = r * 9 + c;
          _horseSeen[sid] = _horseStamp;
          _horseQ[tail++] = sid;
          while (head < tail) {
            const cur = _horseQ[head++];
            const bc = cur % 9, br = (cur / 9) | 0;
            for (let k = 0; k < 12; k++) {
              const nc = bc + HORSE_JUMPS[k][0], nr = br + HORSE_JUMPS[k][1];
              if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
              const t = board[nr][nc];
              if (!t) continue;
              if (t.owner === attacker) {
                const id = nr * 9 + nc;
                if (_horseSeen[id] !== _horseStamp) {
                  _horseSeen[id] = _horseStamp;
                  _horseQ[tail++] = id;
                }
              } else if (t.type === 'K' && t.owner === victim) return true;
            }
          }
        } else if (type === 'R') {
          for (let d = 0; d < 4; d++) {
            const dc = DIR4[d][0], dr = DIR4[d][1];
            let cc = c + dc, rr = r + dr, foundSpace = false;
            while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10) {
              const t = board[rr][cc];
              if (!t) { foundSpace = true; cc += dc; rr += dr; continue; }
              if (t.owner === victim && t.type === 'K') {
                if (l >= t.layer) return true;
              } else if (foundSpace && t.owner === attacker && t.type !== 'R') {
                const pl = t.groups && t.groups.length > 1 ? t.groups[t.groups.length - 1] : t.layer;
                if (pl >= kl) {
                  let c3 = cc + dc, r3 = rr + dr;
                  while (c3 >= 0 && c3 < 9 && r3 >= 0 && r3 < 10) {
                    const t3 = board[r3][c3];
                    if (!t3) { c3 += dc; r3 += dr; continue; }
                    if (t3.owner === victim && t3.type === 'K') return true;
                    break;
                  }
                }
              }
              break;
            }
          }
        } else if (type === 'C') {
          if (l < kl) continue;
          for (let d = 0; d < 4; d++) {
            const dc = DIR4[d][0], dr = DIR4[d][1];
            let cc = c + dc, rr = r + dr;
            while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10 && !board[rr][cc]) {
              cc += dc; rr += dr;
            }
            if (cc < 0 || cc >= 9 || rr < 0 || rr >= 10) continue;
            // First occupied cell is the beginning of the contiguous screen run.
            let tc = cc + dc, tr = rr + dr;
            while (tc >= 0 && tc < 9 && tr >= 0 && tr < 10 && board[tr][tc]) {
              const t = board[tr][tc];
              if (t.owner === victim && t.type === 'K') return true;
              tc += dc; tr += dr;
            }
            while (tc >= 0 && tc < 9 && tr >= 0 && tr < 10 && !board[tr][tc]) {
              tc += dc; tr += dr;
            }
            if (tc >= 0 && tc < 9 && tr >= 0 && tr < 10) {
              const t = board[tr][tc];
              if (t.owner === victim && t.type === 'K') return true;
            }
          }
        } else if (type === 'B' || type === 'A') {
          const step = type === 'B' ? 2 : 1;
          for (let d = 0; d < 4; d++) {
            const dc = (d & 1 ? 1 : -1) * step, dr = (d & 2 ? 1 : -1) * step;
            const nc = c + dc, nr = r + dr;
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            const t = board[nr][nc];
            if (t) {
              if (t.owner === attacker) continue;
              if (t.type === 'K' && t.owner === victim) {
                if (l >= t.layer) return true;
                continue;
              }
              if (t.layer > l) continue;
            }
            if (l < kl) continue;
            const x = Math.abs(nc - kc), y = Math.abs(nr - kr);
            if (type === 'B') {
              if ((nc === kc && y <= l) || (nr === kr && x <= l)) return true;
            } else if (x === y && x <= l) return true;
          }
        } else if (type === 'P') {
          if (pawnCount < 5) {
            ownPawnC[pawnCount] = c; ownPawnR[pawnCount] = r; ownPawnL[pawnCount] = l;
            pawnCount++;
          }
          if (l >= kl) {
            for (let d = 0; d < 4; d++) {
              const nc = c + DIR4[d][0], nr = r + DIR4[d][1];
              if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
              const t = board[nr][nc];
              if (t && t.owner === victim && t.type === 'K') return true;
            }
          }
        } else if (type === 'K') {
          const inPal = E.inPalace(c, r, attacker);
          const dirs = inPal ? DIR8 : DIR4;
          for (let d = 0; d < dirs.length; d++) {
            const nc = c + dirs[d][0], nr = r + dirs[d][1];
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            if (inPal && !E.inPalace(nc, nr, attacker)) continue;
            const t = board[nr][nc];
            if (t && t.owner === victim && t.type === 'K' && p.layer >= t.layer) return true;
          }
        }
      }
    }
    if (pawnCount) {
      let allN = 0;
      for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
        const p = board[r][c];
        if (p && p.type === 'P' && allN < 12) {
          _allPC[allN] = c; _allPR[allN] = r; _allPL[allN] = p.layer; allN++;
        }
      }
      for (let pi = 0; pi < pawnCount; pi++) {
        let srcId = -1;
        for (let i = 0; i < allN; i++) {
          if (_allPC[i] === ownPawnC[pi] && _allPR[i] === ownPawnR[pi]) { srcId = i; break; }
        }
        if (srcId < 0) continue;
        let frontier = 1 << srcId, reach = frontier, hits = false;
        while (frontier) {
          let next = 0;
          for (let a = 0; a < allN; a++) {
            if (!(frontier & (1 << a))) continue;
            const ac = _allPC[a], ar = _allPR[a], al = _allPL[a];
            if (Math.max(Math.abs(ac - kc), Math.abs(ar - kr)) <= al) hits = true;
            for (let b = 0; b < allN; b++) {
              if (reach & (1 << b)) continue;
              if (Math.max(Math.abs(ac - _allPC[b]), Math.abs(ar - _allPR[b])) <= al) {
                reach |= 1 << b; next |= 1 << b;
              }
            }
          }
          frontier = next;
        }
        if (!hits) continue;
        const sim = E.applyMove(board, ownPawnC[pi], ownPawnR[pi], {
          col: ownPawnC[pi], row: ownPawnR[pi], kind: 'explode', layers: ownPawnL[pi]
        });
        if (sim.kingCaptured === victim) return true;
      }
    }
    return false;
  }

  const _pc = new Int8Array(40), _pr = new Int8Array(40), _pt = new Uint8Array(40);
  const _ptop = new Int8Array(40), _praw = new Int8Array(40), _po = new Uint8Array(40);
  const _pp = new Array(40);
  const _attPC = new Int8Array(6), _attPR = new Int8Array(6), _attPL = new Int8Array(6);
  const _allPC2 = new Int8Array(12), _allPR2 = new Int8Array(12), _allPL2 = new Int8Array(12);
  let _pn = 0, _allPN = 0;
  const TC_K = 75, TC_R = 82, TC_C = 67, TC_H = 72, TC_B = 66, TC_A = 65, TC_P = 80;

  function canKillList(board, attackerFlag, kc, kr, kl) {
    let pawnCount = 0;
    const attackerOwner = attackerFlag === 0 ? _turnOwner : (_turnOwner === 'red' ? 'black' : 'red');
    const victimOwner = attackerFlag === 0 ? (_turnOwner === 'red' ? 'black' : 'red') : _turnOwner;
    for (let i = 0; i < _pn; i++) {
      if (_po[i] !== attackerFlag) continue;
      const type = _pt[i];
      const l = _ptop[i];
      const c = _pc[i], r = _pr[i];
      if (type === TC_H) {
        if (l < kl) continue;
        _horseStamp++;
        if (_horseStamp > 65000) { _horseSeen.fill(0); _horseStamp = 1; }
        let head = 0, tail = 0;
        const sid = r * 9 + c;
        _horseSeen[sid] = _horseStamp;
        _horseQ[tail++] = sid;
        while (head < tail) {
          const cur = _horseQ[head++];
          const bc = cur % 9, br = (cur / 9) | 0;
          for (let k = 0; k < 12; k++) {
            const nc = bc + HORSE_JUMPS[k][0], nr = br + HORSE_JUMPS[k][1];
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            const t = board[nr][nc];
            if (!t) continue;
            if (t.owner === attackerOwner) {
              const id = nr * 9 + nc;
              if (_horseSeen[id] !== _horseStamp) {
                _horseSeen[id] = _horseStamp;
                _horseQ[tail++] = id;
              }
            } else if (t.type === 'K' && t.owner === victimOwner) return true;
          }
        }
      } else if (type === TC_R) {
        for (let d = 0; d < 4; d++) {
          const dc = DIR4[d][0], dr = DIR4[d][1];
          let cc = c + dc, rr = r + dr, foundSpace = false;
          while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10) {
            const t = board[rr][cc];
            if (!t) { foundSpace = true; cc += dc; rr += dr; continue; }
            if (t.owner === victimOwner && t.type === 'K') {
              if (l >= t.layer) return true;
            } else if (foundSpace && t.owner === attackerOwner && t.type !== 'R') {
              const pl = t.groups && t.groups.length > 1 ? t.groups[t.groups.length - 1] : t.layer;
              if (pl >= kl) {
                let c3 = cc + dc, r3 = rr + dr;
                while (c3 >= 0 && c3 < 9 && r3 >= 0 && r3 < 10) {
                  const t3 = board[r3][c3];
                  if (!t3) { c3 += dc; r3 += dr; continue; }
                  if (t3.owner === victimOwner && t3.type === 'K') return true;
                  break;
                }
              }
            }
            break;
          }
        }
      } else if (type === TC_C) {
        if (l < kl) continue;
        for (let d = 0; d < 4; d++) {
          const dc = DIR4[d][0], dr = DIR4[d][1];
          let cc = c + dc, rr = r + dr;
          while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10 && !board[rr][cc]) { cc += dc; rr += dr; }
          if (cc < 0 || cc >= 9 || rr < 0 || rr >= 10) continue;
          let tc = cc + dc, tr = rr + dr;
          while (tc >= 0 && tc < 9 && tr >= 0 && tr < 10 && board[tr][tc]) {
            if (board[tr][tc].owner === victimOwner && board[tr][tc].type === 'K') return true;
            tc += dc; tr += dr;
          }
          while (tc >= 0 && tc < 9 && tr >= 0 && tr < 10 && !board[tr][tc]) { tc += dc; tr += dr; }
          if (tc >= 0 && tc < 9 && tr >= 0 && tr < 10 && board[tr][tc].owner === victimOwner && board[tr][tc].type === 'K') return true;
        }
      } else if (type === TC_B || type === TC_A) {
        const step = type === TC_B ? 2 : 1;
        for (let d = 0; d < 4; d++) {
          const dc = (d & 1 ? 1 : -1) * step, dr = (d & 2 ? 1 : -1) * step;
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
          const t = board[nr][nc];
          if (t) {
            if (t.owner !== attackerOwner) {
              if (t.type === 'K') {
                if (t.owner === victimOwner && l >= t.layer) return true;
                continue;
              }
              if (t.layer > l) continue;
            } else continue;
          }
          if (l < kl) continue;
          const x = Math.abs(nc - kc), y = Math.abs(nr - kr);
          if (type === TC_B) {
            if ((nc === kc && y <= l) || (nr === kr && x <= l)) return true;
          } else if (x === y && x <= l) return true;
        }
      } else if (type === TC_P) {
        if (pawnCount < 5) {
          _attPC[pawnCount] = c; _attPR[pawnCount] = r; _attPL[pawnCount] = _praw[i];
          pawnCount++;
        }
        if (l >= kl) {
          for (let d = 0; d < 4; d++) {
            const nc = c + DIR4[d][0], nr = r + DIR4[d][1];
            if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
            const t = board[nr][nc];
            if (t && t.type === 'K' && t.owner === victimOwner) return true;
          }
        }
      } else if (type === TC_K) {
        const owner = attackerOwner;
        const inPal = E.inPalace(c, r, owner);
        const dirs = inPal ? DIR8 : DIR4;
        for (let d = 0; d < dirs.length; d++) {
          const nc = c + dirs[d][0], nr = r + dirs[d][1];
          if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
          if (inPal && !E.inPalace(nc, nr, owner)) continue;
          const t = board[nr][nc];
          if (t && t.type === 'K' && t.owner === victimOwner && _praw[i] >= t.layer) return true;
        }
      }
    }
    if (pawnCount) {
      for (let pi = 0; pi < pawnCount; pi++) {
        let srcId = -1;
        for (let i = 0; i < _allPN; i++) {
          if (_allPC2[i] === _attPC[pi] && _allPR2[i] === _attPR[pi]) { srcId = i; break; }
        }
        if (srcId < 0) continue;
        let frontier = 1 << srcId, reach = frontier, hits = false;
        while (frontier) {
          let next = 0;
          for (let a = 0; a < _allPN; a++) {
            if (!(frontier & (1 << a))) continue;
            const ac = _allPC2[a], ar = _allPR2[a], al = _allPL2[a];
            if (Math.max(Math.abs(ac - kc), Math.abs(ar - kr)) <= al) hits = true;
            for (let b = 0; b < _allPN; b++) {
              if (reach & (1 << b)) continue;
              if (Math.max(Math.abs(ac - _allPC2[b]), Math.abs(ar - _allPR2[b])) <= al) {
                reach |= 1 << b; next |= 1 << b;
              }
            }
          }
          frontier = next;
        }
        if (!hits) continue;
        const sim = E.applyMove(board, _attPC[pi], _attPR[pi], {
          col: _attPC[pi], row: _attPR[pi], kind: 'explode', layers: _attPL[pi]
        });
        if (sim.kingCaptured === victimOwner) return true;
      }
    }
    return false;
  }

  let _turnOwner = 'red';
  function evalBoard(board, turn) {
    evalCount++;
    _turnOwner = turn;
    _pn = 0; _allPN = 0;
    let ownKc = -1, ownKr = -1, ownKl = 0;
    let oppKc = -1, oppKr = -1, oppKl = 0;
    for (let r = 0; r < 10; r++) {
      const row = board[r];
      for (let c = 0; c < 9; c++) {
        const p = row[c];
        if (!p) continue;
        const i = _pn++;
        _pc[i] = c; _pr[i] = r; _pt[i] = p.type.charCodeAt(0);
        _ptop[i] = p.groups ? p.groups[0] : p.layer;
        _praw[i] = p.layer;
        _pp[i] = p;
        const own = p.owner === turn;
        _po[i] = own ? 0 : 1;
        if (p.type === 'K') {
          if (own) { ownKc = c; ownKr = r; ownKl = p.layer; }
          else { oppKc = c; oppKr = r; oppKl = p.layer; }
        } else if (p.type === 'P') {
          _allPC2[_allPN] = c; _allPR2[_allPN] = r; _allPL2[_allPN] = p.layer; _allPN++;
        }
      }
    }
    if (ownKc < 0) return -WIN;
    if (oppKc < 0) return WIN - 1;
    if (canKillList(board, 0, oppKc, oppKr, oppKl)) return WIN - 1;
    const danger = canKillList(board, 1, ownKc, ownKr, ownKl);
    let score = 0;
    for (let i = 0; i < _pn; i++) {
      const p = _pp[i];
      const c = _pc[i], r = _pr[i];
      const isOwn = _po[i] === 0;
      const raw = _praw[i];
      let v = (BASE[p.type] || 0) * (raw + 0.07 * Math.max(0, raw - 1));
      if (p.groups && p.groups.length > 1) v *= 0.85;
      const kc2 = isOwn ? oppKc : ownKc, kr2 = isOwn ? oppKr : ownKr;
      const adv = p.owner === 'red' ? (6 - r) : (r - 3);
      const center = 4 - Math.abs(c - 4);
      if (p.type === 'P') {
        if (kc2 >= 0) {
          const d = Math.max(Math.abs(c - kc2), Math.abs(r - kr2));
          v += Math.max(0, 7 - d) * 3.2 * raw;
        }
        v += center * 1.0;
      } else if (p.type === 'B' || p.type === 'A') {
        v += center * 1.5 + Math.max(-2, Math.min(4, adv)) * 1.5;
      } else if (p.type === 'H') {
        v += center * 1.5 + Math.max(-2, Math.min(4, adv)) * 1.5;
      } else if (p.type === 'C' || p.type === 'R') {
        v += center * 0.7 + Math.max(-2, Math.min(4, adv)) * 0.5;
      } else if (p.type === 'K') {
        if (!E.inPalace(c, r, p.owner)) v -= 50;
      }
      score += isOwn ? v : -v;
    }
    if (danger) score -= 240000;
    return score;
  }

  function isWaveKill(p, m, board, enemyOwner) {
    if (!p || (p.type !== 'A' && p.type !== 'B')) return false;
    if (m.kind === 'stack') return false;
    const k = E.findKing(board, enemyOwner);
    if (!k) return false;
    const l = p.groups ? p.groups[0] : p.layer;
    const dc = Math.abs(m.col - k.col), dr = Math.abs(m.row - k.row);
    if (p.type === 'B') {
      if ((m.col === k.col || m.row === k.r) && Math.max(dc, dr) <= l) return l >= k.layer;
    } else {
      if (dc === dr && dc <= l) return l >= k.layer;
    }
    return false;
  }

  function moveScore(m, board, turn, ply) {
    const p = board[m.srcRow] && board[m.srcRow][m.srcCol];
    if (!p) return 0;
    const enemy = ENEMY[turn];
    let s = 0;
    const l = m.layers !== undefined ? m.layers : E.getDefaultMoveLayers(p);
    const target = board[m.row] && board[m.row][m.col];
    if (m.kind === 'eat') {
      if (target) {
        if (target.type === 'K' && l >= target.layer) return 9000000;
        const tv = pieceValue(target);
        if (l >= target.layer) s += 100000 - tv + tv * 1.5;
        else s += -30000 + tv * 0.25;
        if (target.type === 'K') s += 200000;
      }
    } else if (m.kind === 'charge') {
      const pushed = target;
      if (pushed) {
        const pl = pushed.groups && pushed.groups.length > 1 ? pushed.groups[pushed.groups.length - 1] : pushed.layer;
        // See if pushed piece lands on an enemy piece.
        let cc = m.col + (m.dc || 0), rr = m.row + (m.dr || 0);
        while (cc >= 0 && cc < 9 && rr >= 0 && rr < 10) {
          const t = board[rr][cc];
          if (!t) { cc += m.dc || 0; rr += m.dr || 0; continue; }
          if (t.owner === enemy) {
            if (t.type === 'K' && pl >= t.layer) return 8500000;
            if (pl >= t.layer) s += 70000 + pieceValue(t);
            else s += -15000 + pieceValue(t) * 0.2;
          }
          break;
        }
        s += 2000 + (p.type === 'K' ? 30000 : 0);
      }
    } else if (m.kind === 'explode') {
      const ek = E.findKing(board, enemy);
      const ok = E.findKing(board, turn);
      if (ek) {
        const d = Math.max(Math.abs(m.srcCol - ek.c), Math.abs(m.srcRow - ek.r));
        if (d <= p.layer) {
          if (ek.layer <= 1) s += 8000000;
          else s += 500000;
        }
        if (d <= p.layer + 2) s += 20000;
      }
      if (ok) {
        const d = Math.max(Math.abs(m.srcCol - ok.c), Math.abs(m.srcRow - ok.r));
        if (d <= p.layer) s -= 5000000;
      }
    } else if (m.kind === 'merge') {
      s += 2500 + pieceValue(p);
    } else if (m.kind === 'stack') {
      s += 3000 + (target ? pieceValue(target) : 0);
    } else if ((p.type === 'A' || p.type === 'B') && m.kind !== 'stack') {
      if (isWaveKill(p, m, board, enemy)) return 7500000;
      const ek = E.findKing(board, enemy);
      if (ek) {
        const dc = Math.abs(m.col - ek.c), dr = Math.abs(m.row - ek.r);
        const aligned = p.type === 'B' ? (m.col === ek.c || m.row === ek.r) : (dc === dr);
        const dist = Math.max(dc, dr);
        if (aligned && dist <= l) s += 8000 + (ek.layer <= l ? 200000 : 0);
        else if (aligned && dist <= l + 2) s += 500;
        else if (dist <= 2) s += 200;
      }
    }
    // Quiet move positional ordering.
    const center = 4 - Math.abs(m.col - 4);
    const adv = p.owner === 'red' ? (6 - m.row) : (m.row - 3);
    s += center * 2 + adv * 2;
    if (p.type === 'P') s += 10;
    return s;
  }

  function negamax(board, depth, alpha, beta, turn, ply) {
    checkTime();
    nodes++;
    if (depth <= 0) return evalBoard(board, turn);
    const key = boardKey(board, turn);
    let tte = tt.get(key);
    let ttIdx = -1;
    if (tte && tte.depth >= depth) {
      if (tte.flag === 0) return tte.score;
      if (tte.flag === 1 && tte.score <= alpha) return tte.score;
      if (tte.flag === 2 && tte.score >= beta) return tte.score;
    }
    if (tte) ttIdx = tte.best;
    const enemy = ENEMY[turn];
    // Null-move pruning in non-terminal windows.
    if (depth >= 3 && beta < WIN - 1000) {
      const R = depth >= 6 ? 4 : depth >= 4 ? 3 : 2;
      const nullVal = -negamax(board, depth - 1 - R, -beta, -beta + 1, enemy, ply + 1);
      if (nullVal >= beta) return beta;
    }
    let moves = E.genAll(board, turn);
    genCount++;
    if (!moves.length) return 0;
    const scored = new Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      let s = moveScore(m, board, turn, ply);
      if (m.kind !== 'eat' && m.kind !== 'explode' && m.kind !== 'charge') {
        const mk = (m.srcRow * 9 + m.srcCol) * 90 + m.row * 9 + m.col;
        if (mk === killers1[ply]) s += 9000;
        else if (mk === killers2[ply]) s += 6000;
        const h = histMove[mk];
        if (h > 0) s += Math.min(3000, h >> 2);
      }
      scored[i] = { m, idx: i, s };
    }
    scored.sort((a, b) => b.s - a.s);
    if (ttIdx >= 0) {
      for (let i = 0; i < scored.length; i++) {
        if (scored[i].idx === ttIdx) {
          if (i > 0) { const t = scored[i]; scored.splice(i, 1); scored.unshift(t); }
          break;
        }
      }
    }
    const alphaOrig = alpha;
    let best = -INF, bestIdx = -1;
    let moveCount = 0;
    for (let i = 0; i < scored.length; i++) {
      const sm = scored[i].m;
      const sim = E.applyMove(board, sm.srcCol, sm.srcRow, sm);
      let val;
      if (sim.kingCaptured) {
        if (sim.kingCaptured === 'draw') val = 0;
        else if (sim.kingCaptured === turn) val = -WIN;
        else val = WIN;
      } else {
        if ((nodes & 127) === 0 && performance.now() >= endTime) {
          hitTime = true;
          throw TIMEOUT;
        }
        const isQuiet = sm.kind !== 'eat' && sm.kind !== 'explode' && sm.kind !== 'charge'
          && sm.kind !== 'stack' && sm.kind !== 'merge' && scored[i].s < 1500;
        // Late move reductions for quiet moves.
        let red = 0;
        if (isQuiet && depth >= 2 && moveCount >= 3) {
          red = 1;
          if (depth >= 4 && moveCount >= 8) red = 2;
          if (depth >= 5 && moveCount >= 16) red = 3;
          if (depth >= 7 && moveCount >= 28) red = 4;
        }
        const d = depth - 1 - red;
        if (moveCount === 0) {
          val = -negamax(sim.board, d, -beta, -alpha, enemy, ply + 1);
        } else {
          val = -negamax(sim.board, d, -alpha - 1, -alpha, enemy, ply + 1);
          if (val > alpha && (red > 0 || val < beta)) {
            val = -negamax(sim.board, depth - 1, -beta, -alpha, enemy, ply + 1);
          }
        }
      }
      moveCount++;
      if (val > best) { best = val; bestIdx = scored[i].idx; }
      if (val > alpha) alpha = val;
      if (alpha >= beta) {
        if (sm.kind !== 'eat' && sm.kind !== 'explode' && sm.kind !== 'charge') {
          const mk = (sm.srcRow * 9 + sm.srcCol) * 90 + sm.row * 9 + sm.col;
          if (mk !== killers1[ply]) {
            killers2[ply] = killers1[ply];
            killers1[ply] = mk;
          }
          const h = histMove[mk] + depth * depth * 8;
          histMove[mk] = h > 40000 ? 40000 : h;
        }
        break;
      }
    }
    if (bestIdx >= 0 && !hitTime) {
      const flag = best <= alphaOrig ? 1 : best >= beta ? 2 : 0;
      if (tt.size > 180000) tt.clear();
      tt.set(key, { depth, score: best, flag, best: bestIdx });
    }
    return best;
  }

  function historyCounts(history, currentBoard, currentTurn) {
    const counts = new Map();
    let b = E.initBoard(), t = 'red';
    counts.set(boardKey(b, t), (counts.get(boardKey(b, t)) || 0) + 1);
    for (let i = 0; i < history.length; i++) {
      const m = history[i];
      const out = E.applyMove(b, m.srcCol, m.srcRow, m);
      b = out.board; t = ENEMY[t];
      const k = boardKey(b, t);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    // Ensure current board is counted even if history was unusual.
    const ck = boardKey(currentBoard, currentTurn);
    if (!counts.has(ck)) counts.set(ck, 1);
    return counts;
  }

  function choose(input) {
    const t0 = performance.now();
    const tNow = Date.now();
    const timeout = Number(input.timeout) > 0 ? Number(input.timeout) : 1000;
    let remain = timeout;
    if (Number.isFinite(input.deadline)) remain = Math.max(10, Math.min(remain, input.deadline - tNow));
    const reserve = Number.isFinite(input.deadline)
      ? Math.min(timeout * 0.35, Math.min(380, Math.max(150, timeout * 0.12)))
      : Math.min(8, timeout * 0.25);
    const budget = Math.max(1, remain - reserve);
    endTime = t0 + budget;
    hitTime = false;
    nodes = 0;
    evalCount = 0; genCount = 0;
    tt = new Map();
    killers1.fill(-1); killers2.fill(-1); histMove.fill(0);

    const board = input.board;
    const turn = input.turn;
    const enemy = ENEMY[turn];
    const choices = input.choices && input.choices.length ? input.choices : E.genAll(board, turn);
    if (!choices.length) return { index: 0 };

    // Immediate root win and repetition data.
    let histCounts = null;
    try { histCounts = historyCounts(input.history || [], board, turn); } catch (e) { histCounts = null; }
    const totalPly = (input.history ? input.history.length : 0) + 1;
    let root = new Array(choices.length);
    let maxStatic = -INF, fallback = 0;
    for (let i = 0; i < choices.length; i++) {
      const m = choices[i];
      const sim = E.applyMove(board, m.srcCol, m.srcRow, m);
      if (sim.kingCaptured) {
        if (sim.kingCaptured !== 'draw' && sim.kingCaptured !== turn) return { index: i };
        if (sim.kingCaptured === 'draw') {
          root[i] = { m, idx: i, s: 100000, pre: 0, sim };
          if (maxStatic < 100000) { maxStatic = 100000; fallback = i; }
          continue;
        }
        root[i] = { m, idx: i, s: -9000000, pre: -WIN, sim };
        continue;
      }
      let pre = null;
      const keyAfter = boardKey(sim.board, enemy);
      if ((histCounts && (histCounts.get(keyAfter) || 0) >= 2) || totalPly >= 200) pre = 0;
      const sc = moveScore(m, board, turn, 0);
      root[i] = { m, idx: i, s: sc, pre, sim };
      if (pre === null && sc > maxStatic) { maxStatic = sc; fallback = i; }
    }
    root.sort((a, b) => b.s - a.s);
    // Prefer safe non-losing fallback.
    if (root.length && root[0].pre === null) fallback = root[0].idx;

    let best = fallback;
    let lastScore = 0;
    let ordered = root.slice();
    const maxDepth = 20;
    let reachedDepth = 0;
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -INF;
      let iterBest = -1;
      let iterScore = -INF;
      let completed = true;
      for (let ri = 0; ri < ordered.length; ri++) {
        if (performance.now() >= endTime) { completed = false; break; }
        const rm = ordered[ri];
        let val;
        if (rm.pre !== null) {
          val = rm.pre === 0 ? 0 : rm.pre; // pre-computed terminal/draw
        } else {
          try {
            // Root child is searched with negamax window (-INF, -alpha).
            val = -negamax(rm.sim.board, depth - 1, -INF, -alpha, enemy, 1);
          } catch (e) {
            if (e === TIMEOUT) { completed = false; break; }
            throw e;
          }
        }
        rm.last = val;
        if (val > alpha) { alpha = val; iterBest = rm; iterScore = val; }
      }
      if (iterBest && (completed || depth === 1)) {
        best = iterBest.idx;
        lastScore = iterScore;
      }
      if (completed) {
        // Order the next iteration by the scores found in this iteration.
        ordered.sort((a, b) => (b.last === undefined ? b.s : b.last) - (a.last === undefined ? a.s : a.last) || b.s - a.s);
        const bi = ordered.findIndex(x => x.idx === best);
        if (bi > 0) { const [x] = ordered.splice(bi, 1); ordered.unshift(x); }
      }
      if (!completed) break;
      reachedDepth = depth;
      if (lastScore >= WIN - 10 || lastScore <= -WIN + 10) break;
    }
    choose.stats = { depth: reachedDepth, nodes, evalCount, genCount, elapsed: performance.now() - t0, score: lastScore };
    return { index: best };
  }
  return choose(position);
}
