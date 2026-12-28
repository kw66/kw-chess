// Single rules implementation shared by the board, search workers and match referee.
function createXiangqi(search = '', {legacyReplay = false, priorSeason = false} = {}) {
// Only the read-only replay importer opts into pre-versioned games.
const rulesVersion = legacyReplay ? 'legacy' : priorSeason ? 'skill-rounds-1' : 'skill-rounds-2';
const matchLimit = legacyReplay || priorSeason ? 160 : 200;
const _urlParams = new URLSearchParams(search);
const _LEVEL_ID  = parseInt(_urlParams.get('levelId')) || 0;
const _AI_ON     = _urlParams.get('ai') === '1';
const _AI_TIME   = parseInt(_urlParams.get('aiTime')) || 500;
const _AI_STRENGTH = _urlParams.get('aiStrength') || '';
const _AI_SIDE_PARAM = (_urlParams.get('aiSide') || 'black').toLowerCase();
// 模式：classic（传统）/ mixed（混合：部分棋子升级）/ kw（科王：全升级）
const _MODE      = _urlParams.get('mode')
  || (_urlParams.get('classic') === '1' ? 'classic' : 'kw');
const _CLASSIC   = _MODE === 'classic';
const _MIXED     = _MODE === 'mixed';
const _KW        = _MODE === 'kw';
// 升级配置：pu / au 是逗号分隔的棋子键名（rook,cannon,horse,bishop,advisor,pawn,king）
const TYPE_TO_KEY = { K:'king', R:'rook', C:'cannon', H:'horse', B:'bishop', A:'advisor', P:'pawn' };
function _parseUpgrades(name) {
  const v = _urlParams.get(name);
  if (!v) return {};
  const obj = {};
  v.split(',').forEach(k => { const t = k.trim(); if (t) obj[t] = true; });
  return obj;
}
function _parsePositionSet(name) {
  const v = _urlParams.get(name);
  const set = new Set();
  if (!v) return set;
  v.split(',').forEach(token => {
    const parts = token.trim().split('_');
    if (parts.length !== 2) return;
    const col = Number(parts[0]);
    const row = Number(parts[1]);
    if (Number.isInteger(col) && Number.isInteger(row)) set.add(`${col}_${row}`);
  });
  return set;
}
const _PLAYER_UPGRADES = _parseUpgrades('pu'); // RED 方升级棋子
const _AI_UPGRADES     = _parseUpgrades('au'); // BLACK 方升级棋子
const _PLAYER_HANDICAP_UNUPGRADED = _parsePositionSet('phu'); // RED 方指定开局坐标不觉醒

const RULE_EAT_UNMERGE = false;  // 吃子后取消合体：消灭敌方后需重新花步合体才能整体出击

// ─────────────────────────────────────────────
const COLS = 9, ROWS = 10;
const CELL = 64, PAD = 44, R = 27;
const W = PAD*2 + CELL*(COLS-1);
const H = PAD*2 + CELL*(ROWS-1);

const TYPE = { KING:'K', ADVISOR:'A', BISHOP:'B', HORSE:'H', ROOK:'R', CANNON:'C', PAWN:'P' };
const RED = 'red', BLACK = 'black';
const enemy = o => o === RED ? BLACK : RED;
const _AI_SIDE = _AI_SIDE_PARAM === RED ? RED : BLACK;


// ─────────────────────────────────────────────
//  棋盘数据结构
//  board[row][col] = { type, owner, layer } | null
//  layer ≥ 1
// ─────────────────────────────────────────────
function emptyBoard() {
  return Array.from({length: ROWS}, () => Array(COLS).fill(null));
}

// 判断某种棋子在指定方是否升级
//  - classic: 全部 false
//  - kw: 默认 true，除非显式排除（很少用）
//  - mixed: 仅 upgrades 配置里列出的为 true，其余 false
function isPieceUpgraded(type, owner) {
  if (_CLASSIC) return false;
  const upgrades = owner === RED ? _PLAYER_UPGRADES : _AI_UPGRADES;
  const key = TYPE_TO_KEY[type];
  if (key in upgrades) return upgrades[key] === true;
  // mixed 模式：未列出 = 不升级；kw 模式：未列出 = 升级（容错）
  return _MIXED ? false : true;
}

function initBoard() {
  const b = emptyBoard();
  const place = (row, col, type, owner) => b[row][col] = {
    type,
    owner,
    layer: 1,
    groups: [1],
    upgraded: owner === RED && _PLAYER_HANDICAP_UNUPGRADED.has(`${col}_${row}`) ? false : isPieceUpgraded(type, owner)
  };

  // 黑方 row 0 底线
  const backRow = [TYPE.ROOK, TYPE.HORSE, TYPE.BISHOP, TYPE.ADVISOR, TYPE.KING,
                   TYPE.ADVISOR, TYPE.BISHOP, TYPE.HORSE, TYPE.ROOK];
  backRow.forEach((t, c) => place(0, c, t, BLACK));
  place(2, 1, TYPE.CANNON, BLACK); place(2, 7, TYPE.CANNON, BLACK);
  [0,2,4,6,8].forEach(c => place(3, c, TYPE.PAWN, BLACK));

  // 红方 row 9 底线
  backRow.forEach((t, c) => place(9, c, t, RED));
  place(7, 1, TYPE.CANNON, RED); place(7, 7, TYPE.CANNON, RED);
  [0,2,4,6,8].forEach(c => place(6, c, TYPE.PAWN, RED));

  return b;
}

// ─────────────────────────────────────────────
//  工具
// ─────────────────────────────────────────────
const inBoard = (c,r) => c>=0 && c<COLS && r>=0 && r<ROWS;

function inPalace(col, row, owner) {
  const rows = owner === RED ? [7,8,9] : [0,1,2];
  return col>=3 && col<=5 && rows.includes(row);
}

// 克隆棋盘（深拷贝）
function cloneBoard(b) {
  return b.map(row => row.map(cell => {
    if (!cell) return null;
    const c = {...cell};
    if (c.groups) c.groups = c.groups.slice();
    return c;
  }));
}


// ─────────────────────────────────────────────
//  层数差战斗结算
//  atk: 攻击方格 {type,owner,layer}  at: 目标格
//  返回 { atkResult, defResult }
//    atkResult: null(被压死) | {layer} (存活)
//    defResult: null(被全消) | {layer} (存活)
// ─────────────────────────────────────────────
function combatResult(atkLayer, defLayer) {
  if (atkLayer > defLayer) {
    // 攻强：攻方完整保留所有层数，防方消灭
    return { atkSurvive: atkLayer, defSurvive: 0 };
  }
  if (atkLayer === defLayer) {
    // 同层：攻方完整保留（不消耗）
    return { atkSurvive: atkLayer, defSurvive: 0 };
  }
  // 攻弱：攻方压死，防方保留差值层数
  return { atkSurvive: 0, defSurvive: defLayer - atkLayer };
}

// ─────────────────────────────────────────────
//  走法生成
//  返回 Move[]
//  Move = { col, row, type:'move'|'stack'|'eat'|'charge'|'explode',
//            chargeTarget?, chargeDir? }
// ─────────────────────────────────────────────

// 传统象棋：将帅对脸检测（同列，中间无任何棋子）
function kingsAreFacing(board) {
  const rk = findKing(board, RED);
  const bk = findKing(board, BLACK);
  if (!rk || !bk || rk.col !== bk.col) return false;
  const minR = Math.min(rk.row, bk.row), maxR = Math.max(rk.row, bk.row);
  for (let r = minR + 1; r < maxR; r++) { if (board[r][rk.col]) return false; }
  return true;
}

// ── 传统象棋走法（classic 模式用，无叠层/冲撞/连踩/地震/光波/爆炸）──
function generateClassicMoves(board, srcCol, srcRow) {
  const piece = board[srcRow][srcCol];
  if (!piece) return [];
  const { type, owner } = piece;
  const opp = enemy(owner);
  const moves = [];

  function tryAdd(c, r) {
    if (!inBoard(c, r)) return;
    const t = board[r][c];
    if (!t) moves.push({ col:c, row:r, kind:'move' });
    else if (t.owner === opp) moves.push({ col:c, row:r, kind:'eat' });
  }

  // 车：直线滑动
  if (type === TYPE.ROOK) {
    for (const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let c=srcCol+dc, r=srcRow+dr;
      while (inBoard(c,r)) {
        const t=board[r][c];
        if (!t) { moves.push({col:c,row:r,kind:'move'}); c+=dc; r+=dr; }
        else { if(t.owner===opp) moves.push({col:c,row:r,kind:'eat'}); break; }
      }
    }
  }
  // 炮：移动同车，吃子需越过且仅越过 1 枚炮架
  if (type === TYPE.CANNON) {
    for (const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let c=srcCol+dc, r=srcRow+dr, platform=false;
      while (inBoard(c,r)) {
        const t=board[r][c];
        if (!t) { if(!platform) moves.push({col:c,row:r,kind:'move'}); c+=dc; r+=dr; }
        else if (!platform) { platform=true; c+=dc; r+=dr; }
        else { if(t.owner===opp) moves.push({col:c,row:r,kind:'eat'}); break; }
      }
    }
  }
  // 马：日字形，检查蹩马腿
  if (type === TYPE.HORSE) {
    for (const [lc,lr,sc,sr] of [
      [1,0,1,1],[1,0,1,-1],[-1,0,-1,1],[-1,0,-1,-1],
      [0,1,1,1],[0,1,-1,1],[0,-1,1,-1],[0,-1,-1,-1],
    ]) {
      const mc=srcCol+lc, mr=srcRow+lr;
      if (!inBoard(mc,mr) || board[mr][mc]) continue; // 蹩马腿
      tryAdd(mc+sc, mr+sr);
    }
  }
  // 相/象：斜走2格，检查象眼，不能过河
  if (type === TYPE.BISHOP) {
    for (const [dc,dr] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const ec=srcCol+dc, er=srcRow+dr;
      if (!inBoard(ec,er) || board[er][ec]) continue; // 塞象眼
      const tc=ec+dc, tr=er+dr;
      if (!inBoard(tc,tr)) continue;
      if (owner===RED   && tr < 5) continue; // 红方不能过河
      if (owner===BLACK && tr > 4) continue; // 黑方不能过河
      tryAdd(tc, tr);
    }
  }
  // 仕/士：斜走1格，限九宫
  if (type === TYPE.ADVISOR) {
    for (const [dc,dr] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nc=srcCol+dc, nr=srcRow+dr;
      if (inPalace(nc,nr,owner)) tryAdd(nc,nr);
    }
  }
  // 帅/将：直走1格，限九宫
  if (type === TYPE.KING) {
    for (const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nc=srcCol+dc, nr=srcRow+dr;
      if (inPalace(nc,nr,owner)) tryAdd(nc,nr);
    }
  }
  // 对脸在本作是可落子的危险局面，必须提供实际吃将的应手。
  if (type === TYPE.KING && kingsAreFacing(board)) {
    const other = findKing(board, opp);
    if (board[other.row][other.col].upgraded === false && !moves.some(m=>m.row===other.row && m.col===other.col)) {
      tryAdd(other.col, other.row);
    }
  }
  // 兵/卒：过河前只能前进，过河后可横走
  if (type === TYPE.PAWN) {
    const fwd = owner===RED ? -1 : 1;
    tryAdd(srcCol, srcRow+fwd);
    const crossed = owner===RED ? srcRow<=4 : srcRow>=5;
    if (crossed) { tryAdd(srcCol-1,srcRow); tryAdd(srcCol+1,srcRow); }
  }
  return moves;
}

// 传统象棋：判断 owner 方是否正在被将军。
// 仅用于 classic 模式的合法性过滤，避免搜索和玩家走法进入违规局面。
function classicKingInCheck(board, owner) {
  if (kingsAreFacing(board)) return true;
  const king = findKing(board, owner);
  if (!king) return true;
  const { col: kc, row: kr } = king;
  const opp = enemy(owner);

  // 车/炮直线攻击
  for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    let c = kc + dc, r = kr + dr, screens = 0;
    while (inBoard(c, r)) {
      const p = board[r][c];
      if (p) {
        if (p.owner === opp) {
          if (screens === 0 && p.type === TYPE.ROOK) return true;
          if (screens === 1 && p.type === TYPE.CANNON) return true;
        }
        screens++;
        if (screens > 1) break;
      }
      c += dc; r += dr;
    }
  }

  // 马攻击：候选马位置 + 对应马腿
  for (const [hc, hr, lc, lr] of [
    [ 2, 1, 1, 1], [ 2,-1, 1,-1], [-2, 1,-1, 1], [-2,-1,-1,-1],
    [ 1, 2, 1, 1], [-1, 2,-1, 1], [ 1,-2, 1,-1], [-1,-2,-1,-1],
  ]) {
    const c = kc + hc, r = kr + hr;
    if (!inBoard(c, r)) continue;
    const p = board[r][c];
    if (p?.owner === opp && p.type === TYPE.HORSE && !board[kr + lr][kc + lc]) return true;
  }

  // 兵/卒攻击
  const pawnForward = opp === RED ? -1 : 1;
  const pr = kr - pawnForward;
  if (inBoard(kc, pr)) {
    const p = board[pr][kc];
    if (p?.owner === opp && p.type === TYPE.PAWN) return true;
  }
  for (const pc of [kc - 1, kc + 1]) {
    if (!inBoard(pc, kr)) continue;
    const p = board[kr][pc];
    const crossed = opp === RED ? kr <= 4 : kr >= 5;
    if (crossed && p?.owner === opp && p.type === TYPE.PAWN) return true;
  }

  // 士/象理论上很少直接攻击对方王，保留完整边界以支持异常局面。
  for (const [dc, dr] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
    const ac = kc + dc, ar = kr + dr;
    const a = inBoard(ac, ar) ? board[ar][ac] : null;
    if (a?.owner === opp && a.type === TYPE.ADVISOR && inPalace(kc, kr, opp)) return true;

    const bc = kc + dc * 2, br = kr + dr * 2;
    const eyeC = kc + dc, eyeR = kr + dr;
    const b = inBoard(bc, br) ? board[br][bc] : null;
    const targetAllowed = opp === RED ? kr >= 5 : kr <= 4;
    if (targetAllowed && b?.owner === opp && b.type === TYPE.BISHOP && !board[eyeR][eyeC]) return true;
  }

  return false;
}

function generateMoves(board, srcCol, srcRow) {
  const piece = board[srcRow][srcCol];
  if (!piece) return [];
  // 按棋子自身升级状态分发：未升级棋子（含 classic 模式所有棋子、mixed 模式未升级棋子）走传统规则
  if (piece.upgraded === false) return generateClassicMoves(board, srcCol, srcRow);
  const { type, owner, layer } = piece;
  const opp = enemy(owner);
  const moves = [];

  // 辅助：添加普通落点（移动/叠层/吃子）
  function addMove(c, r) {
    if (!inBoard(c, r)) return;
    const target = board[r][c];
    if (!target) {
      moves.push({ col: c, row: r, kind: 'move' });
    } else if (target.owner === owner && target.type === type && type !== TYPE.KING) {
      // 同类同阵营 → 叠层（王除外）
      moves.push({ col: c, row: r, kind: 'stack' });
    } else if (target.owner === opp) {
      // 敌方 → 吃（按层数差结算）
      moves.push({ col: c, row: r, kind: 'eat' });
    }
    // 异类己方棋子 → 不能走
  }

  // ── 车 ──────────────────────────────────────
  if (type === TYPE.ROOK) {
    for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let c = srcCol+dc, r = srcRow+dr;
      while (inBoard(c,r)) {
        const t = board[r][c];
        if (!t) {
          moves.push({ col:c, row:r, kind:'move' });
        } else if (t.owner === owner && t.type === TYPE.ROOK) {
          moves.push({ col:c, row:r, kind:'stack' }); break;
        } else if (t.owner === opp) {
          moves.push({ col:c, row:r, kind:'eat' }); break;
        } else {
          // 己方异类棋子 → 可冲撞，见下；普通移动停止
          break;
        }
        c+=dc; r+=dr;
      }
      // Bug7修复：冲撞——找同线所有己方异类棋子（中间至少1空格），允许多个目标
      {
        let foundSpace = false;
        let c2 = srcCol+dc, r2 = srcRow+dr;
        while (inBoard(c2,r2)) {
          const t = board[r2][c2];
          if (!t) {
            foundSpace = true;
          } else {
            if (foundSpace && t.owner === owner && t.type !== TYPE.ROOK) {
              moves.push({ col:c2, row:r2, kind:'charge', dc, dr });
            }
            // 遇到任何棋子都停止（不管是否满足冲撞条件）
            break;
          }
          c2+=dc; r2+=dr;
        }
      }
    }
  }

  // ── 炮 ──────────────────────────────────────
  // 连续炮架：任意连续棋子段的任意前缀作为炮架
  if (type === TYPE.CANNON) {
    for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      // 先收集沿方向的所有格
      const line = []; // [{col,row,piece}]
      let c = srcCol+dc, r = srcRow+dr;
      while (inBoard(c,r)) {
        line.push({ col:c, row:r, piece: board[r][c] });
        c+=dc; r+=dr;
      }

      // 空格阶段：可直接落（移动或叠同类炮）
      let i = 0;
      while (i < line.length && !line[i].piece) {
        moves.push({ col:line[i].col, row:line[i].row, kind:'move' });
        i++;
      }
      // Bug1修复：空格阶段末尾若有己方同类炮，可叠层（无炮架平移叠子）
      // 上面循环结束时 i 是第一个有棋子的格，已在下面炮架段处理

      // 从 i 开始是连续棋子段（炮架候选起点）
      // 炮架前缀长度可以是 1..连续段长度
      // 越过前缀后，下一个格是落点
      const contStart = i; // 连续段起点（记录但主要靠i推进）
      while (i < line.length && line[i].piece) {
        // 以 contStart..i 作为炮架（前缀到第 i 格）
        // 越过后找落点：从 i+1 开始
        let j = i + 1;
        while (j < line.length) {
          const tgt = line[j];
          if (!tgt.piece) {
            moves.push({ col:tgt.col, row:tgt.row, kind:'move' });
          } else {
            // 第一个有棋子的格：敌方可吃，己方同类炮可叠层
            if (tgt.piece.owner === opp) {
              moves.push({ col:tgt.col, row:tgt.row, kind:'eat' });
            } else if (tgt.piece.owner === owner && tgt.piece.type === TYPE.CANNON) {
              moves.push({ col:tgt.col, row:tgt.row, kind:'stack' });
            }
            break;
          }
          j++;
        }
        i++;
      }
      // Bug1修复：炮无炮架时（contStart===i，即前面全是空格），
      // 若方向上第一个棋子恰好是己方同类炮，允许直接叠层
      // 注意：此时 i 已推进完连续段，contStart 指向第一个棋子位置
      // 已在空格阶段后处理：当 i===contStart 时该格棋子在 contStart，
      // 上方循环会以它作为"炮架段第0格"，j=contStart+1 找后续——
      // 但我们还需要允许「直接落到 contStart 格（叠层）」本身，
      // 因为炮无炮架时可以平移落到同类炮叠层。
      if (contStart < line.length && line[contStart].piece) {
        const tgt = line[contStart];
        if (tgt.piece.owner === owner && tgt.piece.type === TYPE.CANNON) {
          // 无炮架直接平移叠层
          moves.push({ col:tgt.col, row:tgt.row, kind:'stack' });
        }
      }
    }
    // 去重
    const seen = new Set();
    return moves.filter(m => {
      const k = `${m.col},${m.row},${m.kind}`;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
  }

  // ── 马 ──────────────────────────────────────
  // 无马腿。两种跳：走日(±1,±2)/(±2,±1)，直线跳2格(±2,0)/(0,±2)
  // 连踩：中间落在己方棋子上继续跳
  if (type === TYPE.HORSE) {
    const baseJumps = [
      [1,2],[1,-2],[-1,2],[-1,-2],
      [2,1],[2,-1],[-2,1],[-2,-1],
      [2,0],[-2,0],[0,2],[0,-2],
    ];
    // BFS 连踩
    const visited = new Set();
    const queue = [{ c: srcCol, r: srcRow, depth: 0 }];
    visited.add(`${srcCol},${srcRow}`);
    while (queue.length) {
      const { c, r } = queue.shift();
      for (const [dc, dr] of baseJumps) {
        const nc = c+dc, nr = r+dr;
        if (!inBoard(nc,nr)) continue;
        const t = board[nr][nc];
        if (!t) {
          // 空格：终点
          moves.push({ col:nc, row:nr, kind:'move' });
        } else if (t.owner === owner && t.type === TYPE.HORSE) {
          // 己方马：可叠层（终点），也可连踩继续
          moves.push({ col:nc, row:nr, kind:'stack' });
          if (!visited.has(`${nc},${nr}`)) {
            visited.add(`${nc},${nr}`);
            queue.push({ c:nc, r:nr });
          }
        } else if (t.owner === owner) {
          // 己方异类：连踩中间踏点，继续跳
          if (!visited.has(`${nc},${nr}`)) {
            visited.add(`${nc},${nr}`);
            queue.push({ c:nc, r:nr });
          }
        } else {
          // 敌方：终点，可吃
          moves.push({ col:nc, row:nr, kind:'eat' });
        }
      }
    }
    // 去重 + 过滤自叠（连踩绕回自身位置）
    const seen = new Set();
    return moves.filter(m => {
      if (m.col === srcCol && m.row === srcRow) return false;
      const k = `${m.col},${m.row},${m.kind}`;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
  }

  // ── 相 ──────────────────────────────────────
  // 斜跳2格，无象眼，可过河，落地发十字地震波
  if (type === TYPE.BISHOP) {
    for (const [dc,dr] of [[2,2],[2,-2],[-2,2],[-2,-2]]) {
      addMove(srcCol+dc, srcRow+dr);
    }
  }

  // ── 士 ──────────────────────────────────────
  // 斜走1格，可离宫可过河，落地发X形光波
  if (type === TYPE.ADVISOR) {
    for (const [dc,dr] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      addMove(srcCol+dc, srcRow+dr);
    }
  }

  // ── 王 ──────────────────────────────────────
  // 九宫内：八方向各1格（不能主动出宫）
  // 九宫外：四方向各1格
  if (type === TYPE.KING) {
    const inPal = inPalace(srcCol, srcRow, owner);
    const dirs = inPal
      ? [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
      : [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dc,dr] of dirs) {
      const nc = srcCol+dc, nr = srcRow+dr;
      if (!inBoard(nc,nr)) continue;
      // 九宫内王不能主动走出九宫
      if (inPal && !inPalace(nc, nr, owner)) continue;
      const t = board[nr][nc];
      if (!t) {
        moves.push({ col:nc, row:nr, kind:'move' });
      } else if (t.owner === opp) {
        moves.push({ col:nc, row:nr, kind:'eat' });
      }
      // 王不能叠层
    }
    // 觉醒王照面：同列无遮挡时，可主动击杀未觉醒的敌方将帅
    const otherKing = findKing(board,opp);
    const faceDir = otherKing && otherKing.row < srcRow ? -1 : 1;
    let fr = srcRow + faceDir;
    while (inBoard(srcCol, fr)) {
      const t = board[fr][srcCol];
      if (t) {
        if (t.owner === opp && t.type === TYPE.KING && t.upgraded === false) {
          if (!moves.some(m => m.col === srcCol && m.row === fr)) {
            moves.push({ col: srcCol, row: fr, kind: 'eat' });
          }
        }
        break;
      }
      fr += faceDir;
    }
  }

  // ── 兵 ──────────────────────────────────────
  // 觉醒兵：四方向各1格，可叠层（上限5），可自爆
  if (type === TYPE.PAWN) {
    for (const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      addMove(srcCol+dc, srcRow+dr);
    }
    // 觉醒兵可自爆
    moves.push({ col:srcCol, row:srcRow, kind:'explode' });
  }

  return moves;
}

// 从底部开始消耗 damage 层，返回存活的 groups 数组
function applyGroupDamage(groups, damage) {
  // 进攻方优先攻击底部（groups[last]），从末尾向前消耗伤害
  let dmgLeft = damage;
  const result = new Array(groups.length);
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (dmgLeft <= 0) result[i] = g;
    else if (dmgLeft >= g) dmgLeft -= g; // 该组被全灭，不写入
    else { result[i] = g - dmgLeft; dmgLeft = 0; }
  }
  return result.filter(x => x !== undefined);
}

function canSplitPiece(piece) {
  return isAwakenedPiece(piece)
    && piece.type !== TYPE.KING
    && piece.layer > 1
    && (!piece.groups || piece.groups.length === 1);
}

function canMergePiece(piece) {
  return isAwakenedPiece(piece)
    && piece.type !== TYPE.KING
    && !!piece.groups
    && piece.groups.length > 1;
}

function isAwakenedPiece(piece) {
  return !_CLASSIC && !!piece && piece.upgraded !== false;
}

function getDefaultMoveLayers(piece) {
  return piece.type === TYPE.KING ? piece.layer : (piece.groups ? piece.groups[0] : piece.layer);
}

// ─────────────────────────────────────────────
//  执行走法，返回 { newBoard, log[], kingCaptured }
//  log: 文字描述效果
// ─────────────────────────────────────────────
function applyMove(board, srcCol, srcRow, move, trace = false) {
  const b = cloneBoard(board);
  const piece = b[srcRow][srcCol];
  const { col: dc, row: dr, kind } = move;
  const log = [];
  let kingCaptured = null; // 失将一方，或同轮双王阵亡时的 'draw'

  function checkKing(r, c) {
    const t = b[r][c];
    if (t && t.type === TYPE.KING) {
      if (kingCaptured === null) {
        kingCaptured = t.owner;
      } else if (kingCaptured !== t.owner && kingCaptured !== 'draw') {
        kingCaptured = 'draw'; // 双王同时覆灭 → 和棋
      }
      log.push(`【${t.owner === RED ? '红' : '黑'}方王阵亡】`);
    }
  }

  // ── 通用单格移动 / 吃子 / 叠层 ──
  // moveLayers: 本次带走的层数（顶组或指定）
  // movedGroups: 本次带走的 groups 子数组（来自顶组）
  // movingPiece: 车冲撞时传入的被推棋子（已脱离棋盘）
  function doMoveOrEat(fromC, fromR, toC, toR, moveLayers, movingPiece, movedGroups) {
    const srcCell = movingPiece || b[fromR][fromC];
    const actualLayer = moveLayers !== undefined ? moveLayers : srcCell.layer;
    const tgt = b[toR][toC];

    if (!tgt || tgt.owner === srcCell.owner) {
      // 移动或叠层
      if (tgt && tgt.owner === srcCell.owner && tgt.type === srcCell.type) {
        const maxLayer = srcCell.type === TYPE.PAWN ? 5 : Infinity;
        const newLayer = Math.min(tgt.layer + actualLayer, maxLayer);
        const addedLayer = newLayer - tgt.layer;
        // 叠层：把移动棋子的组预置到目标棋子组的前面（未合并）
        if (movedGroups && tgt.groups) {
          tgt.groups = [...movedGroups, ...tgt.groups];
          // 若因上限削减，裁掉尾部多余层数
          let excess = tgt.groups.reduce((s,g)=>s+g,0) - newLayer;
          while (excess > 0 && tgt.groups.length > 0) {
            const last = tgt.groups[tgt.groups.length-1];
            if (last <= excess) { excess -= last; tgt.groups.pop(); }
            else { tgt.groups[tgt.groups.length-1] -= excess; excess = 0; }
          }
        }
        tgt.upgraded = tgt.upgraded !== false || srcCell.upgraded !== false;
        tgt.layer = newLayer;
        // 兵叠层后自动合体（不需要额外操作，范围立即生效）
        if (tgt.type === TYPE.PAWN && tgt.groups) tgt.groups = [tgt.layer];
        log.push(`${srcCell.type}叠层→${toC},${toR} 共${tgt.layer}层`);
      } else {
        const newPiece = { ...srcCell, layer: actualLayer };
        if (movedGroups) newPiece.groups = movedGroups.slice();
        b[toR][toC] = newPiece;
        log.push(`${srcCell.type}移动→${toC},${toR}`);
      }
      if (!movingPiece) {
        // remGs：源格剩余的 groups
        // 合体棋子拆分（单组，moveLayers < groups[0]）→ 剩余为 [groups[0]-moveLayers]
        // 未合体棋子移走顶组 → 剩余为 groups.slice(1...)
        let remGs = null;
        if (srcCell.groups) {
          if (srcCell.groups.length === 1 && actualLayer < srcCell.groups[0]) {
            remGs = [srcCell.groups[0] - actualLayer];
          } else {
            remGs = srcCell.groups.slice(movedGroups ? movedGroups.length : 0);
          }
        }
        const remaining = srcCell.layer - actualLayer;
        if (remaining > 0) {
          const remPiece = { ...srcCell, layer: remaining };
          if (remGs && remGs.length > 0) remPiece.groups = remGs;
          else if (remGs) delete remPiece.groups;
          b[fromR][fromC] = remPiece;
        } else {
          b[fromR][fromC] = null;
        }
      }
    } else {
      // 吃子（层数差结算）
      const res = combatResult(actualLayer, tgt.layer);
      // 只有防方被完全消灭时才检查王死亡
      if (res.defSurvive === 0) {
        checkKing(toR, toC);
      }
      if (res.atkSurvive > 0) {
        // 攻方胜：带走 moveLayers 层（含 movedGroups），其余留原格
        const winPiece = { ...srcCell, layer: res.atkSurvive };
        if (movedGroups) winPiece.groups = movedGroups.slice();
        // 成功消灭敌方后取消合体状态（王、兵豁免；受 RULE_EAT_UNMERGE 控制）
        if (RULE_EAT_UNMERGE && winPiece.type !== TYPE.KING && winPiece.type !== TYPE.PAWN
            && winPiece.groups && winPiece.groups.length === 1 && winPiece.layer > 1) {
          winPiece.groups = Array(winPiece.layer).fill(1);
        }
        b[toR][toC] = winPiece;
        log.push(`${srcCell.type}(${actualLayer}层)吃${tgt.type}(${tgt.layer}层)→存${res.atkSurvive}层${RULE_EAT_UNMERGE&&winPiece.groups&&winPiece.groups.length>1?'(解体)':''}`);
      } else {
        // 攻方被压死——检查攻方是否为王
        if (srcCell.type === TYPE.KING) {
          kingCaptured = srcCell.owner;
          log.push(`【${srcCell.owner === RED ? '红' : '黑'}方王阵亡】`);
        }
        if (res.defSurvive > 0) {
          // 防方存活，从底组开始扣除 actualLayer 层
          const newDefGs = tgt.groups ? applyGroupDamage(tgt.groups, actualLayer) : null;
          const defPiece = { ...tgt, layer: res.defSurvive };
          if (newDefGs && newDefGs.length > 0) defPiece.groups = newDefGs;
          b[toR][toC] = defPiece;
        } else {
          b[toR][toC] = null;
        }
        log.push(`${srcCell.type}(${actualLayer}层)被压死，敌存${res.defSurvive}层`);
      }
      if (!movingPiece) {
        let remGs = null;
        if (srcCell.groups) {
          if (srcCell.groups.length === 1 && actualLayer < srcCell.groups[0]) {
            remGs = [srcCell.groups[0] - actualLayer];
          } else {
            remGs = srcCell.groups.slice(movedGroups ? movedGroups.length : 0);
          }
        }
        const remaining = srcCell.layer - actualLayer;
        if (remaining > 0) {
          const remPiece = { ...srcCell, layer: remaining };
          if (remGs && remGs.length > 0) remPiece.groups = remGs;
          else if (remGs) delete remPiece.groups;
          b[fromR][fromC] = remPiece;
        } else {
          b[fromR][fromC] = null;
        }
      }
    }
  }

  // 记录致死技能。仕相直接吃将和落地波动杀将的落子类型可能相同。
  let kingEffect = null;
  // 爆炸与仕相波动共用扣层规则。旧棋谱仅用于只读回放。
  function damageAt(r, c, damage) {
    const t = b[r][c];
    if (legacyReplay && t.type === TYPE.KING) damage = Math.min(damage, t.layer - 1);
    if (t.layer > damage) {
      t.layer -= damage;
      if (t.groups) t.groups = applyGroupDamage(t.groups, damage);
    } else {
      if (t.type === TYPE.KING) kingEffect = kind === 'explode' ? 'explode' : 'wave';
      checkKing(r, c);
      b[r][c] = null;
    }
  }

  // 自爆为第 1 轮。先收齐本轮的所有命中，再结算伤害和胜负。
  // 本轮新触发的兵留到下一轮才自爆，同一枚兵只触发一次。
  if (kind === 'explode') {
    let current = [{col:srcCol, row:srcRow, radius:piece.layer}];
    const rounds = trace ? [] : undefined;
    let round = 0;
    while (current.length && !kingCaptured) {
      round++;
      const damage = new Map(), next = new Map();
      const cells = trace ? new Set() : null;
      for (const {col,row} of current) b[row][col] = null;
      log.push(`第${round}轮${round === 1 ? '自爆' : '连爆'}：${current.map(p=>p.col+','+p.row).join('、')}`);
      for (const {col,row,radius} of current) {
        for (let r=Math.max(0,row-radius); r<=Math.min(ROWS-1,row+radius); r++) {
          for (let c=Math.max(0,col-radius); c<=Math.min(COLS-1,col+radius); c++) {
            if (c === col && r === row) continue;
            const key = r*COLS+c;
            if (cells) cells.add(key);
            const t = b[r][c];
            if (!t) continue;
            if (t.type === TYPE.PAWN && (legacyReplay || isAwakenedPiece(t))) {
              if (!next.has(key)) next.set(key, {col:c,row:r,radius:t.layer});
            } else {
              damage.set(key, (damage.get(key) || 0) + 1);
            }
          }
        }
      }
      for (const [key,hits] of damage) {
        const r = Math.floor(key/COLS), c = key%COLS;
        const t = b[r][c];
        damageAt(r,c,hits);
        log.push(`爆炸命中${t.type}@${c},${r} ×${hits}，余${b[r][c]?.layer ?? 0}层`);
      }
      // Snapshots are only needed by the UI. Search uses the identical simulation.
      if (trace) rounds.push({
        sources:current, board:cloneBoard(b),
        cells:Array.from(cells, k=>({col:k%COLS, row:Math.floor(k/COLS)}))
      });
      current = Array.from(next.values());
    }
    return { board:b, log, kingCaptured, kingEffect, explosionRound:round, explosionRounds:rounds };
  }

  // ── 车冲撞 ──
  if (kind === 'charge') {
    const { dc: chDc, dr: chDr } = move;
    // 找车停的位置（目标棋子前一格）
    const targetPiece = b[dr][dc];
    const stopC = dc - chDc, stopR = dr - chDr;

    // 被推棋子继续沿方向飞出
    let pushC = dc + chDc, pushR = dr + chDr;
    let landC = dc, landR = dr; // 默认原地（不应出现）
    while (inBoard(pushC, pushR)) {
      const t = b[pushR][pushC];
      if (!t) {
        landC = pushC; landR = pushR;
        pushC += chDc; pushR += chDr;
      } else if (t.owner === targetPiece.owner) {
        // 己方同类棋子：直接叠加；异类或王：停在前一格
        if (t.type === targetPiece.type && t.type !== TYPE.KING) {
          landC = pushC; landR = pushR;
        } else {
          landC = pushC - chDc; landR = pushR - chDr;
        }
        break;
      } else {
        // 撞上敌方，按被推子层数结算。觉醒将帅成功吃子才成长。
        landC = pushC; landR = pushR;
        break;
      }
    }
    if (!inBoard(pushC, pushR)) {
      // 出界，停在边界
      landC = pushC - chDc; landR = pushR - chDr;
    }

    // 执行：车移到停止格，被推棋子移到落地格
    // 未合体叠层：只推走最底部的一组（groups[last]），其余散组留原格
    // 已合体/单层：整体推走
    const isUnmerged = targetPiece.groups && targetPiece.groups.length > 1;
    let pushed, remainGroups = null, remainLayer = 0;
    if (isUnmerged) {
      const bottomGroup = targetPiece.groups[targetPiece.groups.length - 1];
      pushed = { ...targetPiece, layer: bottomGroup, groups: [bottomGroup] };
      remainGroups = targetPiece.groups.slice(0, -1);
      remainLayer = targetPiece.layer - bottomGroup;
    } else {
      pushed = { ...targetPiece };
    }
    b[dr][dc] = remainLayer > 0
      ? { ...targetPiece, layer: remainLayer, groups: remainGroups }
      : null;
    // 车冲撞也需要拆分：未合体时只有顶部组参与冲撞，其余留原格
    const rookTopG = piece.groups ? piece.groups[0] : piece.layer;
    const rookML = move.layers !== undefined ? move.layers : rookTopG;
    const rookIsSplit = rookML < piece.layer;
    if (rookIsSplit) {
      const remRookGs = piece.groups?.length > 1 ? piece.groups.slice(1) : [piece.layer - rookML];
      const remRookL = piece.layer - rookML;
      b[srcRow][srcCol] = remRookL > 0 ? { ...piece, layer: remRookL, groups: remRookGs } : null;
      b[stopR][stopC] = { ...piece, layer: rookML, groups: [rookML] };
    } else {
      b[srcRow][srcCol] = null;
      b[stopR][stopC] = { ...piece };
    }

    const remDesc = remainLayer > 0 ? `(余${remainLayer}层留原格)` : '';
    const landTarget = b[landR][landC];
    if (!landTarget) {
      b[landR][landC] = pushed;
      log.push(`车冲撞→推${pushed.type}(${pushed.layer}层)至${landC},${landR}${remDesc}`);
    } else if (landTarget.owner === pushed.owner) {
      // 同类己方棋子：叠层（不自动合体；兵例外，自动合体）
      const oldTgtLayer = landTarget.layer;
      const maxLayer = pushed.type === TYPE.PAWN ? 5 : Infinity;
      const newLayer = Math.min(oldTgtLayer + pushed.layer, maxLayer);
      if (pushed.groups && landTarget.groups) {
        landTarget.groups = [...pushed.groups, ...landTarget.groups];
        let excess = landTarget.groups.reduce((s,g)=>s+g,0) - newLayer;
        while (excess > 0 && landTarget.groups.length > 0) {
          const last = landTarget.groups[landTarget.groups.length-1];
          if (last <= excess) { excess -= last; landTarget.groups.pop(); }
          else { landTarget.groups[landTarget.groups.length-1] -= excess; excess = 0; }
        }
      }
      landTarget.upgraded = landTarget.upgraded !== false || pushed.upgraded !== false;
      landTarget.layer = newLayer;
      if (landTarget.type === TYPE.PAWN && landTarget.groups) landTarget.groups = [landTarget.layer];
      log.push(`车冲撞→推${pushed.type}叠入同类(${pushed.layer}+${oldTgtLayer}→${newLayer}层)${remDesc}`);
    } else {
      // 撞敌方
      if (legacyReplay && landTarget.type === TYPE.KING) {
        if (pushed.type === TYPE.KING) kingCaptured = pushed.owner;
        log.push(`旧棋谱：冲撞未伤及将帅`);
        return { board: b, log, kingCaptured };
      }
      const res = combatResult(pushed.layer, landTarget.layer);
      if (!res.atkSurvive && pushed.type === TYPE.KING) kingCaptured = pushed.owner;
      if (res.defSurvive === 0) checkKing(landR, landC);
      if (res.atkSurvive > 0) {
        b[landR][landC] = { ...pushed, layer: res.atkSurvive };
        // 车输送觉醒王撞敌吃子：王成长（车是输送工具，王主动出击）
        if (pushed.type === TYPE.KING && pushed.upgraded !== false && !_CLASSIC) {
          b[landR][landC].layer += 1;
          if (b[landR][landC].groups) b[landR][landC].groups = [b[landR][landC].layer];
          log.push(`王(车撞)吃${landTarget.type}成长→${b[landR][landC].layer}层`);
        } else {
          // 被推棋子消灭敌方后取消合体（王、兵豁免；受 RULE_EAT_UNMERGE 控制）
          const lp = b[landR][landC];
          if (RULE_EAT_UNMERGE && lp.type !== TYPE.KING && lp.type !== TYPE.PAWN
              && lp.groups && lp.groups.length === 1 && lp.layer > 1) {
            lp.groups = Array(lp.layer).fill(1);
          }
          log.push(`推${pushed.type}撞敌${landTarget.type}(${pushed.layer}vs${landTarget.layer})→存${res.atkSurvive}层${lp.groups&&lp.groups.length>1?'(解体)':''}`);
        }
      } else {
        if (res.defSurvive > 0) {
          const newGs = landTarget.groups ? applyGroupDamage(landTarget.groups, pushed.layer) : null;
          const defPiece = { ...landTarget, layer: res.defSurvive };
          if (newGs && newGs.length > 0) defPiece.groups = newGs;
          b[landR][landC] = defPiece;
        } else {
          b[landR][landC] = null;
        }
        log.push(`推${pushed.type}被压死，敌存${res.defSurvive}层`);
      }
    }
    return { board: b, log, kingCaptured, kingEffect:kingCaptured ? 'charge' : null };
  }

  // ── 士落地X形光波 ──
  function advisorWave(bc, br, srcPiece) {
    const waveLen = srcPiece.groups ? srcPiece.groups[0] : srcPiece.layer;
    const dmg = srcPiece.groups ? srcPiece.groups[0] : srcPiece.layer; // 顶组层数造成伤害
    const opp2 = enemy(srcPiece.owner);
    for (const [wdc, wdr] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      for (let step = 1; step <= waveLen; step++) {
        const wc = bc + wdc*step, wr = br + wdr*step;
        if (!inBoard(wc,wr)) break;
        const t = b[wr][wc];
        if (t && t.owner === opp2) {
          const prev = t.layer;
          damageAt(wr, wc, dmg);
          log.push(`士X波${dmg}伤${t.type}@${wc},${wr}(${prev}→${b[wr][wc]?.layer??'消灭'}层)`);
        }
      }
    }
  }

  // ── 相落地十字地震波 ──
  function bishopWave(bc, br, srcPiece) {
    const waveLen = srcPiece.groups ? srcPiece.groups[0] : srcPiece.layer;
    const dmg = srcPiece.groups ? srcPiece.groups[0] : srcPiece.layer; // 顶组层数造成伤害
    const opp2 = enemy(srcPiece.owner);
    for (const [wdc, wdr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      for (let step = 1; step <= waveLen; step++) {
        const wc = bc + wdc*step, wr = br + wdr*step;
        if (!inBoard(wc,wr)) break;
        const t = b[wr][wc];
        if (t && t.owner === opp2) {
          const prev = t.layer;
          damageAt(wr, wc, dmg);
          log.push(`相十字波${dmg}伤${t.type}@${wc},${wr}(${prev}→${b[wr][wc]?.layer??'消灭'}层)`);
        }
      }
    }
  }

  // ── 合体 ──
  if (kind === 'merge') {
    if (!canMergePiece(piece)) {
      log.push(`${piece.type}不能合体`);
      return { board: b, log, kingCaptured };
    }
    b[srcRow][srcCol] = { ...piece, groups: [piece.layer] };
    log.push(`${piece.type}合体→${piece.layer}层`);
    return { board: b, log, kingCaptured };
  }

  // ── 普通移动/叠层/吃子 ──
  // move.layers: 本次带走几层（非王默认用顶组；王始终整枚行动）
  const topGroup = getDefaultMoveLayers(piece);
  let moveLayers = move.layers !== undefined ? move.layers : topGroup;
  if (piece.type === TYPE.KING) moveLayers = topGroup;
  // movedGroups：本次带走的 groups（单组，层数=moveLayers）
  // 对合体棋子拆分：movedGroups=[moveLayers]；对未合体：movedGroups=[topGroup]==[moveLayers]
  const movedGroups = piece.groups ? [moveLayers] : null;
  doMoveOrEat(srcCol, srcRow, dc, dr, moveLayers, undefined, movedGroups);

  // 落地后实际存在的棋子（可能是叠层后的合并结果）
  const landedPiece = b[dr][dc];

  if (landedPiece && landedPiece.owner === piece.owner) {
    const upgradedMove = piece.upgraded !== false && !_CLASSIC;
    // 仕相从成功落子的那组发波，叠层不发波。
    if (upgradedMove && piece.type === TYPE.ADVISOR && kind !== 'stack') {
      advisorWave(dc, dr, landedPiece); // 传落地后的实际 piece
    }
    if (upgradedMove && piece.type === TYPE.BISHOP && kind !== 'stack') {
      bishopWave(dc, dr, landedPiece); // 传落地后的实际 piece
    }

    // 将帅成功吃掉目标并站在落点上，额外增加一层。
    if (upgradedMove && piece.type === TYPE.KING && kind === 'eat') {
      landedPiece.layer += 1;
      if (landedPiece.groups) landedPiece.groups = [landedPiece.layer]; // 同步 groups
      log.push(`王吃子成长→${landedPiece.layer}层`);
    }
  }

  return { board: b, log, kingCaptured, kingEffect };
}

// ─────────────────────────────────────────────
//  安全过滤：走完后己方王是否存在且未被攻击
//  用于高亮提示（将军检测）
// ─────────────────────────────────────────────
// 在棋盘上找到指定阵营的王，返回 {col,row,layer} 或 null
function findKing(board, owner) {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      if (cell?.type === TYPE.KING && cell?.owner === owner)
        return { col: c, row: r, layer: cell.layer };
    }
  return null;
}

function unawakenedKingFacingThreat(board, owner) {
  const king = findKing(board, owner);
  const oppKing = findKing(board, enemy(owner));
  if (!king || !oppKing || king.col !== oppKing.col) return false;
  const ownPiece = board[king.row][king.col];
  if (!ownPiece || ownPiece.upgraded !== false) return false;
  const minR = Math.min(king.row, oppKing.row);
  const maxR = Math.max(king.row, oppKing.row);
  for (let r = minR + 1; r < maxR; r++) {
    if (board[r][king.col]) return false;
  }
  return true;
}

// ─────────────────────────────────────────────
//  全面评估某棋盘下 owner 方王的危险等级
//  遍历所有敌方回应（直接吃子 + 士光波 + 相地震波 + 车冲撞 + 兵自爆/连锁），
//  返回 'safe' | 'hurt' | 'fatal'
// ─────────────────────────────────────────────
function assessKingDanger(board, owner, fatalOnly = false) {
  const king = findKing(board, owner);
  if (!king) return 'fatal'; // 王已不存在
  if (unawakenedKingFacingThreat(board, owner)) return 'fatal';

  const opp = enemy(owner);
  let danger = 'safe';

  // 收集需要全量模拟的走法（有副作用的棋子）
  const needSim = [];
  // 包括可能被引爆的友兵。所有能覆盖王的兵数是爆炸伤害的上界。
  let possibleBlastHits = 0;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.type === TYPE.PAWN && (legacyReplay || isAwakenedPiece(p)) && Math.max(Math.abs(c-king.col), Math.abs(r-king.row)) <= p.layer)
        possibleBlastHits++;
      if (p.owner !== opp) continue;
      const ms = generateMoves(board, c, r);

      const pTopGroup = getDefaultMoveLayers(p);
      for (const m of ms) {
        // ① 直接吃王：用 combatResult 快速判断（不需要模拟）
        if (m.col === king.col && m.row === king.row && m.kind === 'eat') {
          const res = combatResult(pTopGroup, king.layer);
          if (res.defSurvive === 0) return 'fatal'; // 致死
          danger = 'hurt'; // 非致死伤害
          continue;
        }
        // ② 落点与王同轴或同斜线，且本次带走的层数足够。
        if (isAwakenedPiece(p) && (p.type === TYPE.ADVISOR || p.type === TYPE.BISHOP) && m.kind !== 'stack') {
          const x = Math.abs(m.col-king.col), y = Math.abs(m.row-king.row);
          if ((p.type === TYPE.ADVISOR ? x === y : !x || !y) && Math.max(x,y) <= pTopGroup
              && (!fatalOnly || pTopGroup >= king.layer)) needSim.push({c,r,p,m});
        }
        // ③ 冲撞只能沿车的朝向推子。中间的阻挡和分组由实际走法结算。
        if (m.kind === 'charge' && (m.dc ? m.row === king.row : m.col === king.col))
          needSim.push({c,r,p,m});
        // ④ 兵自爆（含连锁）可能炸到王
        if (p.type === TYPE.PAWN && m.kind === 'explode') {
          needSim.push({ c, r, p, m });
        }
      }
    }
  }

  // 对有副作用的走法做全量模拟
  for (const { c, r, p, m } of needSim) {
    if (m.kind === 'explode' && possibleBlastHits < (fatalOnly ? king.layer : 1)) continue;
    const pTop = getDefaultMoveLayers(p);
    const sim = applyMove(board, c, r, { ...m, layers: pTop });
    if (sim.kingCaptured === owner) return 'fatal';
    // 对方先失将或同轮双亡都不是对方的一手胜。
    if (sim.kingCaptured || fatalOnly) continue;
    if (sim.board[king.row][king.col].layer < king.layer) danger = 'hurt';
  }

  return danger;
}

function wouldLeaveOwnerUnsafe(boardAfter, owner, kingCaptured = null) {
  if (kingCaptured === owner) return true;
  if (kingCaptured === enemy(owner) || kingCaptured === 'draw') return false;
  if (_CLASSIC) return classicKingInCheck(boardAfter, owner);
  return assessKingDanger(boardAfter, owner, true) === 'fatal';
}


function genAll(board, owner) {
  const moves = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.owner !== owner) continue;
      const topGroup = getDefaultMoveLayers(p);
      const isMerged = canSplitPiece(p);
      for (const m of generateMoves(board, c, r)) {
        // 默认：带走 topGroup 层
        moves.push({ srcCol:c, srcRow:r, ...m, layers: topGroup });
        // 合体棋子拆分走法：可只带走 1..topGroup-1 层
        if (isMerged && m.kind !== 'explode') {
          for (let splitL = 1; splitL < topGroup; splitL++) {
            moves.push({ srcCol:c, srcRow:r, ...m, layers: splitL });
          }
        }
      }
      // 合体走法：groups 超过1个组时可合体
      if (canMergePiece(p)) {
        moves.push({ srcCol:c, srcRow:r, col:c, row:r, kind:'merge', layers: p.layer });
      }
    }
  return moves;
}

function createAI(exhibition) {
  // Search is a separate module. The tournament build strips only this adapter.
  const create = typeof createBoardSearch === 'function' ? createBoardSearch : require('./search-core.js');
  const data = typeof gameSearchData === 'function' ? gameSearchData : require('./search-data.js');
  // Two self-play profiles for the exhibition board only. Both search the same rules.
  const config=_KW && exhibition==='attack' ? {mix:1.23,tempo:46,awake:[0,0,1130,1170,835,550,380,135],pressure:25,major:8}
    : _KW && exhibition==='center' ? {mix:1.24,tempo:38,awake:[0,0,1130,1170,835,590,402,226],pressure:9,major:6} : undefined;
  // HTTP games need the evaluator right away. Its table references must
  // remain valid when the endgame files arrive later, including while pondering.
  const training = data();
  const classicPending = _CLASSIC && !training.endings;
  const awakePending = _KW && !training.lastUnits;
  if (classicPending) training.endings = {};
  if (awakePending) training.lastUnits = {};
  const ai = create({genAll,applyMove,initBoard,enemy,wouldLeaveOwnerUnsafe,assessKingDanger,_CLASSIC,_MODE},training,config);
  ai.attachEndgames = () => {
    if (classicPending && typeof gameClassicEndings === 'function')
      Object.assign(training.endings, gameClassicEndings());
    if (awakePending && typeof gameAwakeData === 'function')
      Object.assign(training.lastUnits, gameAwakeData().lastUnits);
    if (!_CLASSIC && !training.tables && typeof gamePalaceData === 'function')
      training.tables = gamePalaceData().tables;
  };
  return ai;
}

return {
  _urlParams, rulesVersion, matchLimit, _LEVEL_ID, _AI_ON, _AI_TIME, _AI_STRENGTH, _MODE, _CLASSIC, COLS, CELL, W, H, TYPE, RED, enemy, _AI_SIDE, emptyBoard, initBoard, inBoard, inPalace, cloneBoard, generateMoves, genAll, canSplitPiece, canMergePiece, getDefaultMoveLayers, applyMove, findKing, assessKingDanger, wouldLeaveOwnerUnsafe, createAI, BLACK, ROWS, PAD, R
};
}
if (typeof module !== "undefined") module.exports = createXiangqi;

// Local file previews cannot import a separate worker script in many browsers.
// Package exactly the same engine, searcher, data and handler there.
// The spectator iframe only renders. Load search data in the host that
// actually needs it, with one pending request per script (including file:).
function searchParts(mode, analysisOnly = false, opening = false) {
  const names = ['search-core', 'search-data'];
  if (mode === 'classic') {
    names.push('search-classic');
    if (!opening) names.push('search-classic-endings');
  } else {
    if (mode === 'mixed') names.push('search-mixed');
    else if (!opening) names.push('search-awake');
    if (!analysisOnly && !opening) names.push('search-palace');
  }
  return names;
}
const searchLoads = new Map();
function loadSearchAssets(mode, analysisOnly = false, opening = false) {
  return Promise.all(searchParts(mode, analysisOnly, opening).map(name => {
    if (!searchLoads.has(name)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './assets/' + name + '.js?v=' + (name.startsWith('search-classic') ? 'late1' : name === 'search-core' ? 'wdl2' : 'match2');
        script.onload = resolve;
        script.onerror = () => {
          searchLoads.delete(name);
          script.remove();
          reject(Error('棋手载入失败'));
        };
        document.head.append(script);
      });
      searchLoads.set(name, pending);
    }
    return searchLoads.get(name);
  }));
}
// Only the playing worker uses the learned policy. Replays and the meter keep
// their own evaluator. On file://, dependencies have to be in the blob itself.
// Select once from the starting position. Captures must not change the model mid-game.
function campaignVariant(rules) {
  if (rules._MODE !== 'mixed') return rules._MODE;
  const pieces = rules.initBoard().flat().filter(Boolean);
  if (pieces.every(p => p.upgraded !== false)) return 'kw';
  const active = pieces.filter(p => p.upgraded !== false);
  if (active.length && active.every(p => p.owner === active[0].owner && p.type === active[0].type)) {
    return active[0].type === 'H' ? 'solo' : 'first';
  }
  const horses = pieces.filter(p => p.type === 'H');
  const fullyAwake = side => horses.filter(p => p.owner === side && p.upgraded !== false).length === 2;
  const dormant = side => horses.every(p => p.owner !== side || p.upgraded === false);
  if ((fullyAwake('red') && dormant('black')) || (fullyAwake('black') && dormant('red'))) return 'horse';
  return 'mixed';
}

function campaignParts(mode, query = location.search) {
  if (mode === 'mixed') mode = campaignVariant(createXiangqi(query));
  const net = {kw:'awake', mixed:'mixed', classic:'classic', horse:'horse', first:'first', solo:'solo'}[mode];
  return net ? ['campaign-pilot', 'campaign-' + net] : [];
}
function loadCampaignParts(mode) {
  if (location.protocol !== 'file:' || typeof Worker === 'undefined') return Promise.resolve();
  const parts = campaignParts(mode);
  // file:// workers cannot fetch an optional compressed file later.
  if (parts.includes('campaign-awake')) parts.push('campaign-rook', 'campaign-duels');
  return Promise.all(parts.map(name => new Promise(resolve => {
    const script = document.createElement('script');
    script.onload = script.onerror = () => resolve();
    script.src='./assets/'+name+'.js?v=tactic2';
    document.head.append(script);
  })));
}
function startSearchWorker(query) {
  if (location.protocol !== 'file:') {
    const params = new URLSearchParams(query);
    params.set('v','tactic2');
    if (params.get('ai') === '1' && !params.has('spectate') && !params.has('exhibition'))
      params.set('deferTables', '1');
    return new Worker('./assets/search-worker.js?'+params);
  }
  const extras = [typeof gameClassicData==='function'&&gameClassicData,
    typeof gameClassicEndings==='function'&&gameClassicEndings,
    typeof gameMixedData==='function'&&gameMixedData,
    typeof gameAwakeData==='function'&&gameAwakeData,
    typeof gamePalaceData==='function'&&gamePalaceData].filter(Boolean);
  const campaign = [typeof StreamPlayer==='function'&&StreamPlayer,
    typeof campaignComputer==='function'&&campaignComputer,
    typeof createCampaignPilot==='function'&&createCampaignPilot,
    typeof awakeCampaignNet==='function'&&awakeCampaignNet,
    typeof mixedCampaignNet==='function'&&mixedCampaignNet,
    typeof classicCampaignNet==='function'&&classicCampaignNet,
    typeof horseCampaignNet==='function'&&horseCampaignNet,
    typeof campaignRookTable==='function'&&campaignRookTable,
    typeof campaignDuelTable==='function'&&campaignDuelTable].filter(Boolean);
  const body = [createXiangqi,createBoardSearch,campaignVariant,...extras,...campaign,gameSearchData,installSearchHandler]
    .map(f=>f.toString()).concat('installSearchHandler(' + JSON.stringify(query) + ');').join('\n');
  return createBlobWorker(body);
}
function createBlobWorker(body) {
  const url = URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  // WebKit opens the local script asynchronously. Keep it available until
  // startup completes, with a fallback for workers cancelled before replying.
  try {
    const worker = new Worker(url);
    const release = () => {
      clearTimeout(timeout);
      worker.removeEventListener('message', release);
      worker.removeEventListener('error', release);
      URL.revokeObjectURL(url);
    };
    const timeout = setTimeout(release, 15000);
    worker.addEventListener('message', release);
    worker.addEventListener('error', release);
    return worker;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
function installSearchHandler(query, fetchTables) {
  const rules=createXiangqi(query);
  const profile=rules._urlParams.get('exhibition');
  const variant = campaignVariant(rules);
  // Classic consults its opening book. The other campaign players only
  // need the second engine for analysis, missed assets or specialized endings.
  const defer = !profile && ['kw','mixed','horse','first','solo'].includes(variant)
    && typeof createCampaignPilot === 'function';
  let evaluator;
  const build = () => evaluator ??= rules.createAI(profile);
  const base = defer ? build : build();
  // The first unlock has dedicated weights and uses the mixed search rules.
  const ai = !profile && typeof createCampaignPilot === 'function'
    ? createCampaignPilot(rules, base, ['first','solo'].includes(variant) ? 'mixed' : variant) : base;
  const key=(b,turn)=>JSON.stringify([turn,b.map(row=>row.map(p=>p&&[p.type,p.owner,p.layer,p.groups,p.upgraded]))]);
  // Repetition and remaining plies depend on how the position was reached.
  const route = h => h.map(x => key(x.board, x.turn)).join('|');
  let predicted=null;
  self.onmessage=async ({data})=>{
    const {board,turn,time,history=[],kind,id}=data;
    if (fetchTables && (kind === 'analyze' || board.flat().filter(Boolean).length <= 14)) {
      // The page starts warming these URLs earlier. If they are unavailable
      // the evaluator still handles all legal moves, without a table shortcut.
      try {
        fetchTables();
        evaluator?.attachEndgames?.();
      } catch { /* optional endgame resources */ }
      fetchTables = null;
    }
    // The spectator uses a dedicated neutral worker. No opening shortcut,
    // style bias, cached prediction or early return on the sole safe move.
    if(kind==='analyze'){
      const move=await ai.bestMoveAsync(board,turn,time,history,undefined,{analyze:true,matchLimit:data.matchLimit});
      postMessage({kind,id,move,stats:ai.searchStats()});
      return;
    }
    if(kind==='predict'){
      predicted=null;
      // Do not assume the player's move. Search one likely continuation during idle time.
      const move=await ai.bestMoveAsync(board,turn,180,history,undefined,{matchLimit:data.matchLimit});
      if(!move)return postMessage({id,kind:'idle'});
      const sim=rules.applyMove(board,move.srcCol,move.srcRow,move);
      if(sim.kingCaptured)return postMessage({id,kind:'idle'});
      const next=rules.enemy(turn);
      // Tell the board as soon as reply analysis has actually started. A
      // matching quick move can keep this worker while the piece is in flight.
      let sent=false;
      const report=()=>{
        if(sent)return;
        sent=true;
        postMessage({kind:'expect',id,move});
      };
      // The board keeps a sliding window of 360 positions. Forecast the same window.
      const nextHistory=(history.length===360?history.slice(1):history).concat({board,turn});
      const response=await ai.bestMoveAsync(sim.board,next,1280,nextHistory,undefined,{adaptive:true,book:true,report,matchLimit:data.matchLimit});
      if(!response)return postMessage({id,kind:'idle'});
      predicted={key:key(sim.board,next),path:route(nextHistory),limit:data.matchLimit,
        ply:(data.ply??history.length)+1,response,stats:ai.searchStats()};
      postMessage({kind:'forecast',id,move,response,stats:ai.searchStats()});
      return;
    }
    const hit=predicted?.ply===(data.ply??history.length)&&predicted.key===key(board,turn)
      &&predicted.limit===data.matchLimit&&predicted.path===route(history);
    // A cached evaluation can depend on repetition and the remaining
    // plies even when a later position happens to agree with a guessed branch.
    if (predicted && !hit) ai.clearTT?.();
    const warm=hit?predicted:null;
    predicted=null;
    // Leave the host a completed iteration if a slow device hits the absolute deadline.
    const playing=kind==='play';
    const report=playing?(move,stats)=>postMessage({kind:'iteration',id,move,hit,stats}):undefined;
    const remaining=playing&&data.until ? Math.max(1,Math.min(time,data.until-Date.now())) : time;
    // Only the exact simulated position can inherit a completed reply.
    // Keep that iteration available if the page's time limit fires.
    if(playing&&warm){
      if(['book','only','capture','proof','palace','endgame','hold'].includes(warm.stats.reason)){
        return postMessage({kind,id,move:warm.response,hit,stats:{...warm.stats,ponderDepth:warm.stats.depth,elapsed:0}});
      }
      report(warm.response,warm.stats);
    }
    const move=await ai.bestMoveAsync(board,turn,remaining,history,undefined,{
      warm:hit,carried:playing?warm:null,adaptive:playing,book:playing,report,matchLimit:data.matchLimit
    });
    const stats=ai.searchStats();
    if(playing&&warm)stats.ponderDepth=warm.stats.depth;
    postMessage(playing?{kind,id,move,hit,stats}:move);
  };
}

// In the awakened game a rook can push its own king outside the palace.
// The ordinary endgame tables contain only the continuations that start
// inside it. A rare, already displaced position may need a different file.
// Only the board requests it, after reaching the relevant piece combination.
function createRookEndings({ genAll, applyMove, enemy, inPalace }, load) {
  const readTable = load || fetchDistances;
  let current = null, pending = null;
  const retryAfter = new Map();
  const kinds = 'HCBAP';

  function fetchDistances(key) {
    if (typeof document === 'undefined' || typeof DecompressionStream !== 'function') return;
    return new Promise(resolve => {
      const tag = document.createElement('script');
      tag.src = './assets/rook-endings/' + key + '.js?v=1';
      tag.async = true;
      tag.onload = tag.onerror = () => {
        tag.remove();
        resolve(tag.rookData);
      };
      document.head.append(tag);
    });
  }

  // The direct index stores both turns with at most three pieces. For four,
  // only the defending turn is stored. The other turn costs one legal ply.
  async function unpack(key) {
    const row = await readTable(key);
    if (!row || row[0] !== key || !/^[0-3]{4}$/.test(row[1]) || new Set(row[1]).size !== 4)
      return null;
    const decoded = atob(row[2]), bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    const raw = new Int8Array(await new Response(stream).arrayBuffer());
    if (raw.length !== 4217400) return null;
    let size = 1;
    const stride = [];
    for (const axis of [...row[1]].reverse()) {
      stride[axis] = size;
      size *= [50, 9, 90, 90][axis];
    }
    return { key, raw, stride };
  }

  function ready(key, side) {
    if (current?.side !== side) return;
    if (current.key === key) return current;
    if (current.lower?.key === key) return current.lower;
  }

  function material(board) {
    const units = board.flat().filter(Boolean);
    if (units.length < 3 || units.length > 4 || units.some(p => !p.upgraded)) return;
    const rook = units.find(p => p.type === 'R');
    const guard = units.find(p => kinds.includes(p.type));
    if ((rook && rook.layer !== 1) || (guard && guard.layer !== 1)) return;
    if ((!rook && !guard) || (rook && guard && rook.owner === guard.owner)) return;
    const side = rook?.owner || enemy(guard.owner);
    const king = units.find(p => p.type === 'K' && p.owner === side);
    const other = units.find(p => p.type === 'K' && p.owner !== side);
    if (!king || !other || units.length !== 2 + Number(!!rook) + Number(!!guard)) return;
    if (king.layer > (guard ? 2 : 3) || other.layer > (rook ? 1 : 2)) return;
    if (board.some((row,y) => row.some((p,x) => p === other && !inPalace(x,y,other.owner)))) return;
    const outside = board.some((row,y) => row.some((p,x) => p === king && !inPalace(x,y,side)));
    // A bare opposing king is already covered by the normal player. Keep
    // the present file after an exchange, without loading a new table.
    const key = guard ? guard.type + '-' + king.layer : current?.key;
    if (!key || (!outside && !ready(key, side))) return;
    return { key, side, outside };
  }

  function prepare(board) {
    const cfg = material(board);
    if (!cfg || ready(cfg.key, cfg.side)) return;
    if (retryAfter.get(cfg.key) > Date.now()) return;
    if (pending?.key === cfg.key && pending.side === cfg.side) return pending.task;
    const req = { ...cfg };
    pending = req;
    // An advisor or elephant wave can take a layer without leaving the
    // board. A two-layer king can therefore need both tables on one ply.
    const canDamage = req.key === 'A-2' || req.key === 'B-2';
    const lower = canDamage ? unpack(req.key[0] + '-1') : null;
    req.task = Promise.all([unpack(req.key), lower]).then(([data, second]) => {
      if (pending === req && data && (!canDamage || second))
        current = { ...data, side: req.side, lower: second && { ...second, side: req.side } };
    }).catch(() => {
      // Missing data or codecs leave the normal search available.
    }).finally(() => {
      if (pending !== req) return;
      if (!ready(req.key, req.side)) retryAfter.set(req.key, Date.now() + 30000);
      pending = null;
    });
    return req.task;
  }

  function address(board, turn, table) {
    const { key, side, raw } = table;
    let k, z, x, y, hp, ep;
    for (let row = 0; row < 10; row++) for (let col = 0; col < 9; col++) {
      const p = board[row][col];
      if (!p) continue;
      const sq = (side === 'red' ? row : 9 - row) * 9 + col;
      if (p.type === 'K') {
        if (p.owner === side) { k = sq; hp = p.layer; }
        else { z = sq; ep = p.layer; }
      } else if (p.type === 'R' && p.owner === side && p.layer === 1) x = sq;
      else if (p.type === key[0] && p.owner !== side && p.layer === 1) y = sq;
      else return;
    }
    if (k === undefined || z === undefined || !inPalace(z % 9, Math.floor(z / 9), 'black')) return;
    if (k % 9 > 4) {
      const mirror = i => i + 8 - 2 * (i % 9);
      k = mirror(k); z = mirror(z);
      if (x !== undefined) x = mirror(x);
      if (y !== undefined) y = mirror(y);
    }
    const f = Number(x !== undefined) + 2 * Number(y !== undefined);
    if (hp < 1 || hp > 3 - (f >> 1) || ep < 1 || ep > 2 - (f & 1)) return;
    const kr = Math.floor(k / 9) * 5 + k % 9;
    const kb = Math.floor(z / 9) * 3 + z % 9 - 3;
    if (f === 3) {
      const view = hp === Number(key[2]) ? table : hp === 1 ? table.lower : null;
      if (!view) return;
      if (turn === side) return null;
      const { stride } = view;
      return view.raw[572400 + kr*stride[0] + kb*stride[1] + x*stride[2] + y*stride[3]];
    }
    let i = (((hp - 1) * (2 - (f & 1)) + ep - 1) * 50 + kr) * 9 + kb;
    if (f & 1) i = 90 * i + x;
    if (f & 2) i = 90 * i + y;
    return raw[[0, 5400, 248400][f] + 2 * i + Number(turn !== side)];
  }

  function pick(board, turn, history = []) {
    if (!current) return;
    const cfg = material(board);
    if (!cfg || !ready(cfg.key, cfg.side)) return;
    const short = b => b.flat().map(p => p ? p.owner[0]+p.type+p.layer : '.').join('');
    const seen = new Map();
    for (const h of history) if (h.turn !== turn && h.board.flat().filter(Boolean).length <= 4) {
      const id = short(h.board);
      seen.set(id, (seen.get(id) || 0) + 1);
    }
    function solve(b, side, root) {
      const known = address(b, side, current);
      if (known === undefined) return;
      if (!root && known !== null) return { distance: known };
      const next = enemy(side);
      let best;
      for (const move of genAll(b, side)) {
        const r = applyMove(b, move.srcCol, move.srcRow, move);
        let distance;
        if (r.kingCaptured) distance = r.kingCaptured === 'draw' ? 0 : r.kingCaptured === next ? 1 : -1;
        else {
          const reply = solve(r.board, next, false);
          if (!reply) return;
          const v = reply.distance;
          distance = v ? -v - Math.sign(v) : 0;
        }
        const score = Math.sign(distance) * (30000 - Math.abs(distance));
        const visits = root && !score ? seen.get(short(r.board)) || 0 : 0;
        if (!best || score > best.score || (score === best.score && visits < best.visits))
          best = { score, distance, move, visits };
      }
      // Check that the best legal action agrees with the stored result.
      if (!best || (known !== null && best.distance !== known)) return;
      return best;
    }
    const best = solve(board, turn, true);
    if (!best) return;
    const { move, score, distance } = best;
    return { move, stats: { score, depth: 0, nodes: 0, distance: Math.abs(distance),
      reason: score ? 'endgame' : 'hold', source: 'displaced-king' } };
  }

  return { prepare, pick };
}

if (typeof module !== 'undefined') module.exports.createRookEndings = createRookEndings;
