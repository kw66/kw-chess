// Single rules implementation shared by the board, search workers and match referee.
function createXiangqi(search = '') {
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
          moves.push({ col: srcCol, row: fr, kind: 'eat' });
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

// 从顶部开始消耗 damage 层，返回存活的 groups 数组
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
function applyMove(board, srcCol, srcRow, move) {
  const b = cloneBoard(board);
  const piece = b[srcRow][srcCol];
  const { col: dc, row: dr, kind } = move;
  const log = [];
  let kingCaptured = null; // null | 'red' | 'black'

  function checkKing(r, c) {
    const t = b[r][c];
    if (t && t.type === TYPE.KING) {
      if (kingCaptured === null) {
        kingCaptured = t.owner;
      } else if (kingCaptured !== t.owner && kingCaptured !== 'draw') {
        kingCaptured = 'draw'; // 双王同时覆灭 → 和棋
      }
      log.push(`【${t.owner === RED ? '红' : '黑'}方王被消灭！游戏结束】`);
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
          log.push(`【${srcCell.owner === RED ? '红' : '黑'}方王被消灭！游戏结束】`);
        }
        if (res.defSurvive > 0) {
          // 防方存活：从顶部消耗 actualLayer 伤害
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

  // ── 自爆（兵）──
  if (kind === 'explode') {
    // 爆炸范围 = 总层数（piece.layer），不管是否合体；合体只影响移动
    // 爆炸伤害 = 固定1层（防止大面积清屏）
    function applyExplosionHit(nr, nc) {
      const t = b[nr][nc];
      if (!t) return;
      if (t.layer > 1) {
        t.layer -= 1;
        if (t.groups) t.groups = applyGroupDamage(t.groups, 1);
        log.push(`爆炸1伤${t.type}@${nc},${nr}→剩${t.layer}层`);
      } else {
        if (t.type === TYPE.KING) {
          log.push(`爆炸波及${t.type}@${nc},${nr}，王必须被直接吃掉才会结束`);
          return;
        }
        checkKing(nr, nc);
        b[nr][nc] = null;
        log.push(`爆炸消灭${t.type}@${nc},${nr}`);
      }
    }
    function explodeAt(ec, er, radius) {
      const queue = [{ c:ec, r:er, rad:radius }];
      // 仅追踪兵格防止循环引爆，非兵格可被多次命中
      const explodedPawns = new Set();
      explodedPawns.add(`${ec},${er}`);
      b[er][ec] = null; // 自爆棋子消失
      log.push(`兵在${ec},${er}自爆(半径${radius})`);

      while (queue.length) {
        const { c, r, rad } = queue.shift();
        for (let dc2 = -rad; dc2 <= rad; dc2++) {
          for (let dr2 = -rad; dr2 <= rad; dr2++) {
            if (dc2===0 && dr2===0) continue;
            const nc = c+dc2, nr = r+dr2;
            if (!inBoard(nc,nr)) continue;
            const t = b[nr][nc];
            if (!t) continue;
            const key = `${nc},${nr}`;
            if (t.type === TYPE.PAWN) {
              // 兵：防止重复引爆（循环链保护），连锁半径=总层数
              if (explodedPawns.has(key)) continue;
              explodedPawns.add(key);
              const chainRad = t.layer; // 总层数（不管合不合体）
              log.push(`连锁引爆兵@${nc},${nr}(半径${chainRad})`);
              checkKing(nr, nc);
              b[nr][nc] = null;
              queue.push({ c:nc, r:nr, rad:chainRad });
            } else {
              // 非兵：每次爆炸都造成1层伤害（多兵覆盖时累计）
              applyExplosionHit(nr, nc);
            }
          }
        }
      }
    }
    const explodeRadius = piece.layer; // 范围=总层数，不管是否合体
    explodeAt(srcCol, srcRow, explodeRadius);
    return { board: b, log, kingCaptured };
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
        // 敌方棋子，吃子结算（王被推撞死不触发王增长）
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
      if (landTarget.type === TYPE.KING) {
        if (pushed.type === TYPE.KING) kingCaptured = pushed.owner;
        log.push(`推${pushed.type}撞到${landTarget.type}@${landC},${landR}，王必须被直接吃掉才会结束`);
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
    return { board: b, log, kingCaptured };
  }

  // 波动伤害：n叠士/相波动每格造成n点伤害（waveScaleByLayer）
  function applyWaveHit(wr, wc, dmg) {
    const t = b[wr][wc];
    if (!t) return;
    if (t.layer > dmg) {
      t.layer -= dmg;
      if (t.groups) t.groups = applyGroupDamage(t.groups, dmg);
    } else {
      if (t.type === TYPE.KING) {
        t.layer = 1;
        if (t.groups) t.groups = [1];
        return;
      }
      checkKing(wr, wc);
      b[wr][wc] = null;
    }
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
          applyWaveHit(wr, wc, dmg);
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
          applyWaveHit(wr, wc, dmg);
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
    // Bug2+6修复：士/相光波用落地后的实际 layer（叠层后更大，吃子后可能更小）
    // 叠层时不触发波；移动/吃子时触发
    if (upgradedMove && piece.type === TYPE.ADVISOR && kind !== 'stack') {
      advisorWave(dc, dr, landedPiece); // 传落地后的实际 piece
    }
    if (upgradedMove && piece.type === TYPE.BISHOP && kind !== 'stack') {
      bishopWave(dc, dr, landedPiece); // 传落地后的实际 piece
    }

    // Bug3修复：王主动吃子增长
    // 规则：王成功完整吃掉目标并站在目标点上才增长，固定 +1
    // combatResult 已正确结算存活层数，增长在结算之后额外 +1
    if (upgradedMove && piece.type === TYPE.KING && kind === 'eat') {
      landedPiece.layer += 1;
      if (landedPiece.groups) landedPiece.groups = [landedPiece.layer]; // 同步 groups
      log.push(`王吃子成长→${landedPiece.layer}层`);
    }
  }

  return { board: b, log, kingCaptured };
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

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.owner !== opp) continue;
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
        // 波动与自爆保留将帅最后一层。敌车把子推向我方将帅也不能吃将。
        if (fatalOnly) continue;
        // ② 士/相落地波可能波及王
        if (!_CLASSIC && p.upgraded !== false && (p.type === TYPE.ADVISOR || p.type === TYPE.BISHOP) && m.kind !== 'stack') {
          needSim.push({ c, r, p, m });
        }
        // ③ 车冲撞可能把己方棋子推撞王
        if (p.type === TYPE.ROOK && m.kind === 'charge') {
          needSim.push({ c, r, p, m });
        }
        // ④ 兵自爆（含连锁）可能炸到王
        if (p.type === TYPE.PAWN && m.kind === 'explode') {
          needSim.push({ c, r, p, m });
        }
      }
    }
  }

  // 对有副作用的走法做全量模拟
  for (const { c, r, p, m } of needSim) {
    const pTop = getDefaultMoveLayers(p);
    const sim = applyMove(board, c, r, { ...m, layers: pTop });
    if (sim.kingCaptured === owner) return 'fatal';
    const k2 = findKing(sim.board, owner);
    if (!k2) return 'fatal';
    if (k2.layer < king.layer) danger = 'hurt';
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

function createAI() {
  // ── 配置 ──
  const TT_BITS = 20;
  const TT_SIZE = 1 << TT_BITS;          // 1048576 条目（4×扩容，提升命中率）
  const TT_MASK = TT_SIZE - 1;
  const MAX_PLY = 20;
  const NULL_R  = 2;                      // 空着裁剪缩减深度
  const QS_MAX  = 4;                      // 静态搜索最大深度

  // ── 子力价值 ──
  // 传统象棋：马/炮/士象均为传统价值；科王象棋：马/炮大幅增强，士象也增强
  // 三套独立的材料价值表（对应训练分别得到的三个 AI）
  const CLASSIC_VAL = { K:10000, R:900,  C:450,  H:400,  B:200, A:200, P:100 };
  const KW_VAL      = { K:10000, R:900,  C:780,  H:780,  B:380, A:380, P:100 };
  // MIXED_VAL：部分觉醒规则下的独立棋子价值表
  const MIXED_VAL   = { K:10000, R:1115, C:1004, H:1327, B:496, A:423, P:390 };
  // VAL：保留给"模式级"的全局阈值/边界使用（裁剪、futility margin 等），按当前模式选默认表
  const VAL = _CLASSIC ? CLASSIC_VAL : (_MIXED ? MIXED_VAL : KW_VAL);
  const MIXED_NON_KING_KEYS = ['rook', 'cannon', 'horse', 'bishop', 'advisor', 'pawn'];
  const MIXED_HAS_NON_KING_UPGRADE = _MIXED && MIXED_NON_KING_KEYS.some(k => _PLAYER_UPGRADES[k] || _AI_UPGRADES[k]);
  function mixedUsesClassicSearchProfile() {
    return _MIXED && !MIXED_HAS_NON_KING_UPGRADE;
  }
  // 按棋子升级状态做三路分发：未升级走 CLASSIC_VAL，升级棋子按模式选 MIXED 或 KW
  function pieceVal(p) {
    if (p.upgraded === false) return CLASSIC_VAL[p.type];
    return _MIXED ? MIXED_VAL[p.type] : KW_VAL[p.type];
  }
  // 叠层倍率：1叠攻2叠时攻方全灭而守方只削弱，非线性防御价值
  // 2叠=2.8x, 3叠=4.6x (原0.85系数严重低估叠层战略价値)
  function layerMul(n) { return n <= 1 ? 1 : 1 + 1.0 * (n - 1); }
  // 合体棋子非线性战力加成：合体后不仅数值翻倍，还获得战术优势
  // 2层 → +80, 3层 → +200, 4层 → +360（平方增长，反映合体棋子的碾压能力）
  function stackCombatBonus(type, layer) {
    if (layer <= 1) return 0;
    // 战斗型棋子（车/马/炮）合体后战力提升最大
    const typeW = (type === TYPE.ROOK || type === TYPE.HORSE || type === TYPE.CANNON) ? 1.0
                : (type === TYPE.PAWN) ? 0.6 : 0.4;  // 兵适中，仕象较弱
    return layer * (layer - 1) * 40 * typeW;
  }

  // ══════════════════════════════════════════════
  //  ① Zobrist 哈希
  // ══════════════════════════════════════════════
  const ZOBRIST = (() => {
    let s = 1234567890;
    function r32() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s >>> 0; }
    const keys = [];
    for (let r = 0; r < ROWS; r++) {
      keys[r] = [];
      for (let c = 0; c < COLS; c++) {
        keys[r][c] = [];
        for (let o = 0; o < 2; o++) {
          keys[r][c][o] = [];
          for (let t = 0; t < 7; t++) {
            keys[r][c][o][t] = [];
            for (let l = 0; l < 8; l++) keys[r][c][o][t][l] = r32();
          }
        }
      }
    }
    // 叠层 groups 结构哈希键（topGroup 值，区分合体/未合体状态）
    const groupKeys = [];
    for (let r = 0; r < ROWS; r++) {
      groupKeys[r] = [];
      for (let c = 0; c < COLS; c++) {
        groupKeys[r][c] = [];
        for (let g = 0; g < 8; g++) groupKeys[r][c][g] = r32();
      }
    }
    // 混合模式下，同一位置/类型/层数的棋子可能因觉醒状态不同而拥有完全不同走法。
    const upgradeKeys = [];
    for (let r = 0; r < ROWS; r++) {
      upgradeKeys[r] = [];
      for (let c = 0; c < COLS; c++) {
        upgradeKeys[r][c] = [];
        for (let o = 0; o < 2; o++) {
          upgradeKeys[r][c][o] = [];
          for (let t = 0; t < 7; t++) upgradeKeys[r][c][o][t] = r32();
        }
      }
    }
    return { keys, groupKeys, upgradeKeys, side: r32() };
  })();
  const T_IDX = { K:0, R:1, C:2, H:3, B:4, A:5, P:6 };
  const O_IDX = { [RED]:0, [BLACK]:1 };

  function hashPiece(r, c, p) {
    let h = ZOBRIST.keys[r][c][O_IDX[p.owner]][T_IDX[p.type]][Math.min(p.layer, 8) - 1];
    if (p.upgraded !== false) {
      h ^= ZOBRIST.upgradeKeys[r][c][O_IDX[p.owner]][T_IDX[p.type]];
    }
    // 未合体时 topGroup ≠ layer，需额外哈希以区分合体/未合体状态
    if (p.layer > 8) h ^= Math.imul(p.layer, 0x9e3779b1);
    if (p.groups && p.groups.length > 1) {
      h ^= ZOBRIST.groupKeys[r][c][Math.min(p.groups[0], 8) - 1];
    }
    return h >>> 0;
  }
  function hashBoard(board, turn) {
    let h = turn === BLACK ? ZOBRIST.side : 0;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) { const p = board[r][c]; if (p) h ^= hashPiece(r, c, p); }
    return h >>> 0;
  }

  function createsKnownRepetition(boardAfter, nextTurn, pathLen = MAX_PLY) {
    const hash = hashBoard(boardAfter, nextTurn);
    if (gameHashes.has(hash)) return true;
    const limit = Math.max(0, Math.min(pathLen, searchPath.length));
    for (let i = 0; i < limit; i++) {
      if (searchPath[i] === hash) return true;
    }
    return false;
  }

  // ── 将军检测（AI内部，扫描直接吃王走法 + 传统模式将帅对脸）──
  function isInCheck(board, owner) {
    if (_CLASSIC) return classicKingInCheck(board, owner);
    return assessKingDanger(board, owner, true) === 'fatal';
  }

  // ── SEE-lite：简化静态交换估值 ──
  // 攻方层数 >= 守方层数 → 无损吃子，返回目标价值（合算）
  // 攻方层数 < 守方层数  → 攻方死亡，净收益 = atkTop*(defVal - atkVal)
  //   正值=合算（如兵换车），负值=亏本（如车换兵）
  function seeLite(src, tgt) {
    const atkTop = src.groups ? src.groups[0] : src.layer;
    const defTop = tgt.layer;
    if (_CLASSIC) return pieceVal(tgt) - pieceVal(src);
    if (atkTop >= defTop) return pieceVal(tgt) * tgt.layer; // 赢的交换
    return atkTop * (pieceVal(tgt) - pieceVal(src));         // 可能亏本
  }

  // ══════════════════════════════════════════════
  //  ② 置换表
  // ══════════════════════════════════════════════
  const TT_EXACT = 0, TT_LOWER = 1, TT_UPPER = 2;
  let tt = null;

  function ensureSearchTables() {
    if (tt) return;
    tt = new Map();
    killers = Array.from({ length: MAX_PLY }, () => [null, null]);
    historyTab = Array.from({ length: 90 }, () => new Int32Array(90));
    counterTab = Array.from({ length: 90 }, () => new Array(90).fill(null));
  }

  function ttProbe(hash, depth, alpha, beta) {
    ensureSearchTables();
    const e = tt.get(hash & TT_MASK);
    if (!e || e.hash !== hash) return null;
    if (e.depth >= depth) {
      if (e.flag === TT_EXACT) return { score: e.score, move: e.move };
      if (e.flag === TT_LOWER && e.score >= beta)  return { score: e.score, move: e.move };
      if (e.flag === TT_UPPER && e.score <= alpha) return { score: e.score, move: e.move };
    }
    return { move: e.move }; // 深度不够仅返回走法用于排序
  }
  function ttStore(hash, depth, score, flag, move) {
    ensureSearchTables();
    const i = hash & TT_MASK;
    const old = tt.get(i);
    if (!old || old.depth <= depth) {
      if (tt.size > TT_SIZE) tt.clear();
      tt.set(i, { hash, depth, score, flag, move });
    }
  }

  // ══════════════════════════════════════════════
  //  ③ 杀手着法（每层2个）
  // ══════════════════════════════════════════════
  let killers = null;

  function moveEq(a, b) {
    return a && b && a.srcCol === b.srcCol && a.srcRow === b.srcRow
      && a.col === b.col && a.row === b.row && a.kind === b.kind && a.layers === b.layers;
  }
  function addKiller(ply, m) {
    ensureSearchTables();
    if (ply >= MAX_PLY) return;
    if (m.kind === 'eat') return;
    if (moveEq(killers[ply][0], m)) return;
    killers[ply][1] = killers[ply][0];
    killers[ply][0] = m;
  }
  function isKiller(ply, m) {
    ensureSearchTables();
    if (ply >= MAX_PLY) return false;
    return moveEq(killers[ply][0], m) || moveEq(killers[ply][1], m);
  }

  // ══════════════════════════════════════════════
  //  ④ 历史启发表
  // ══════════════════════════════════════════════
  let historyTab = null;
  function hIdx(c, r) { return r * 9 + c; }
  function addHistory(m, depth) {
    ensureSearchTables();
    historyTab[hIdx(m.srcCol, m.srcRow)][hIdx(m.col, m.row)] += depth * depth;
  }
  function getHistory(m) {
    ensureSearchTables();
    return historyTab[hIdx(m.srcCol, m.srcRow)][hIdx(m.col, m.row)];
  }

  // ── 反向走法启发（Counter-Move Heuristic）──
  // counterTab[prevFrom][prevTo] = 上次对手走 prev 后，我方产生 beta-cutoff 的走法
  let counterTab = null;
  let prevMove = null; // 上一步对手走法（negamax 搜索路径中）
  function addCounter(prev, m) {
    ensureSearchTables();
    if (!prev || m.kind === 'eat') return;
    counterTab[hIdx(prev.srcCol, prev.srcRow)][hIdx(prev.col, prev.row)] = m;
  }
  function getCounter(prev) {
    ensureSearchTables();
    if (!prev) return null;
    return counterTab[hIdx(prev.srcCol, prev.srcRow)][hIdx(prev.col, prev.row)];
  }

  // ══════════════════════════════════════════════
  //  ⑤ 增强评估函数
  // ══════════════════════════════════════════════
  function posBonus(type, col, normRow) {
    const cd = Math.abs(col - 4);
    switch (type) {
      case 'P': return normRow * 10 + (normRow >= 5 ? 25 : 0) - cd * 4;
      case 'R': return 15 - cd * 3 + (normRow >= 2 && normRow <= 8 ? 5 : 0);
      case 'C': return 12 - cd * 2 + (normRow >= 3 && normRow <= 7 ? 8 : 0);
      case 'H': return 20 - cd * 5 + (normRow >= 2 && normRow <= 7 ? 10 : 0);
      case 'A': return 10 - cd * 2 + (normRow >= 3 && normRow <= 7 ? 8 : 0);
      case 'B': return 10 - cd * 2 + (normRow >= 3 && normRow <= 7 ? 8 : 0);
      default: return 0;
    }
  }

  // 炮线威胁检测：扫描王所在行/列，是否有敌方炮隔子瞄准
  function cannonLineThreat(board, kingCol, kingRow, oppSide) {
    let threat = 0;
    for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let c = kingCol+dc, r = kingRow+dr, platforms = 0;
      while (inBoard(c,r)) {
        const p = board[r][c];
        if (p) {
          platforms++;
          if (p.owner === oppSide && p.type === TYPE.CANNON && platforms >= 2) {
            threat += 200 * p.layer;
          }
        }
        c+=dc; r+=dr;
      }
    }
    return threat;
  }

  // 王周围可吃目标评估
  function kingEatTargets(board, kingCol, kingRow, kingLayer, owner) {
    const opp = enemy(owner);
    const inPal = inPalace(kingCol, kingRow, owner);
    const dirs = inPal ? [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
                       : [[1,0],[-1,0],[0,1],[0,-1]];
    let bonus = 0;
    for (const [dc,dr] of dirs) {
      const nc = kingCol+dc, nr = kingRow+dr;
      if (!inBoard(nc,nr)) continue;
      if (inPal && !inPalace(nc, nr, owner)) continue;
      const t = board[nr][nc];
      if (t && t.owner === opp && kingLayer >= t.layer) {
        bonus += 60 + pieceVal(t) * 0.05;
      }
    }
    return bonus;
  }

  function classicDevelopmentBonus(type, col, row, owner) {
    const normR = owner === RED ? (9 - row) : row;
    const startRow = owner === RED ? 9 : 0;
    let bonus = 0;
    if (type === TYPE.KING) {
      if (row !== startRow || col !== 4) bonus -= 180;
      return bonus;
    }
    if (type === TYPE.HORSE) {
      if (normR >= 2) bonus += 34;
      if (col >= 2 && col <= 6) bonus += 10;
      if ((owner === RED && row === 9) || (owner === BLACK && row === 0)) bonus -= 12;
    } else if (type === TYPE.CANNON) {
      if (normR >= 2 && normR <= 5) bonus += 18;
      if (col === 4) bonus += 18;
      if (normR >= 6) bonus -= 22;
    } else if (type === TYPE.ROOK) {
      if (normR >= 1) bonus += 14;
      if (col >= 3 && col <= 5) bonus += 8;
    } else if (type === TYPE.PAWN) {
      if (normR >= 1) bonus += 8;
      if (normR >= 5) bonus += 18;
    } else if (type === TYPE.ADVISOR || type === TYPE.BISHOP) {
      if (inPalace(col, row, owner)) bonus += 8;
    }
    return bonus;
  }

  function evaluate(board, owner) {
    const CONTEMPT = 50;
    let score = CONTEMPT;
    const opp = enemy(owner);
    let mkR = -1, mkC = -1, mkL = 1, mkUp = true, okR = -1, okC = -1, okL = 1, okUp = true;
    let myAttackers = 0, totalPieces = 0;
    let myMaterial = 0, oppMaterial = 0;
    // 合体潜力计数：仅统计觉醒（upgraded）棋子，因为合体是觉醒规则
    const myUpgPcCount = {}, opUpgPcCount = {};
    for (const t of [TYPE.ROOK, TYPE.CANNON, TYPE.HORSE, TYPE.ADVISOR, TYPE.BISHOP, TYPE.PAWN]) {
      myUpgPcCount[t] = 0; opUpgPcCount[t] = 0;
    }

    // 第一遍：子力 + 位置 + 找王
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        totalPieces++;
        const mine = p.owner === owner, sign = mine ? 1 : -1;
        const normR = p.owner === RED ? (9 - r) : r;
        let val;
        if (p.type === TYPE.KING) {
          // 王不用 VAL[K]*layerMul — VAL[K]=10000 是终局检测值，若直接乘以 layerMul
          // 会让 2 层王贡献差值 18000 分，直接触发"必胜"，掩盖所有其他局面因素。
          // 改用独立评估基值：每层约等于一辆车的价值，体现"难杀+可吃子"的战略价值
          // 但不会造成分数爆炸。
          const KING_EVAL_BASE = 900;          // 基础战略价值（约等于 1 辆车弱一点）
          const KING_LAYER_VAL = 500;          // 每多一层的额外价值（约半辆车）
          val = KING_EVAL_BASE + posBonus(p.type, c, normR)
              + (inPalace(c, r, p.owner) ? 30 : -15)
              + (p.layer - 1) * KING_LAYER_VAL;
          if (mine) { mkR = r; mkC = c; mkL = p.layer; mkUp = p.upgraded !== false; }
          else      { okR = r; okC = c; okL = p.layer; okUp = p.upgraded !== false; }
      } else {
          const isUpgradedPiece = p.upgraded !== false;
          val = pieceVal(p) * layerMul(p.layer) + posBonus(p.type, c, normR)
              + (isUpgradedPiece ? stackCombatBonus(p.type, p.layer) : 0);
          if (p.layer >= 2) val += (p.layer - 1) * 15; // 叠层战术加分
          // 未合体叠层：topGroup < layer，有战术损失，扣分催促AI尽快合体
          if (isUpgradedPiece && p.groups && p.groups.length > 1) val -= (p.layer - p.groups[0]) * 20;
          if (!isUpgradedPiece) {
            val += classicDevelopmentBonus(p.type, c, r, p.owner);
          } else {
            // 过河奖励
            if (p.type !== TYPE.PAWN && normR >= 5) val += 40;
            // 重型棋子在中路加分
            if ((p.type === TYPE.ROOK || p.type === TYPE.CANNON) && c >= 3 && c <= 5) val += 15;
          }
        }
        score += sign * val;
        const pv = pieceVal(p);
        const isUpg = p.upgraded !== false && p.type !== TYPE.KING;
        if (mine) { myMaterial += pv; if (isUpg) myUpgPcCount[p.type] = (myUpgPcCount[p.type] || 0) + 1; }
        else      { oppMaterial += pv; if (isUpg) opUpgPcCount[p.type] = (opUpgPcCount[p.type] || 0) + 1; }
        if (mine && normR >= 5 && (p.type === TYPE.ROOK || p.type === TYPE.HORSE || p.type === TYPE.CANNON || p.type === TYPE.PAWN)) myAttackers++;
      }

    // ── 合体潜力：成双觉醒棋子的合体战略潜力 ──
    // 仅统计 upgraded 棋子（合体是觉醒规则；混合模式下未升级棋子不参与）
    if (!_CLASSIC) {
      const PAIR_POT = { [TYPE.HORSE]:65, [TYPE.ROOK]:60, [TYPE.CANNON]:55,
                         [TYPE.ADVISOR]:40, [TYPE.BISHOP]:40, [TYPE.PAWN]:18 };
      for (const t of [TYPE.ROOK, TYPE.CANNON, TYPE.HORSE, TYPE.ADVISOR, TYPE.BISHOP, TYPE.PAWN]) {
        const mc = myUpgPcCount[t] || 0, oc = opUpgPcCount[t] || 0;
        if (mc >= 2) score += mc * PAIR_POT[t];
        if (oc >= 2) score -= oc * PAIR_POT[t];
      }
    }

    // 渐变阶段：phase=1开局, phase=0残局（连续插值，避免突变）
    const phase      = Math.max(0, Math.min(1, (totalPieces - 6) / 22));
    const isEndgame  = phase < 0.25;
    const isOpening  = phase > 0.75;
    // 阶段系数：叠层竞速在开局最重要，兵群在中局最强，王成长在残局关键
    const stackRaceW = 0.4 + phase * 1.1;   // 残局0.4 → 开局1.5
    const clusterW   = 0.6 - phase * 0.2;   // 残局0.6 → 开局0.4
    const kingGrowW  = 1.5 - phase * 0.9;   // 残局1.5 → 开局0.6
    if (_CLASSIC && phase > 0.55) {
      const myHomeRow = owner === RED ? 9 : 0;
      const oppHomeRow = opp === RED ? 9 : 0;
      const earlyKingMovePenalty = 380 * phase;
      if (mkR >= 0 && (mkR !== myHomeRow || mkC !== 4)) score -= earlyKingMovePenalty;
      if (okR >= 0 && (okR !== oppHomeRow || okC !== 4)) score += earlyKingMovePenalty;
    }
    if (_MIXED && phase > 0.55) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const p = board[r][c];
          if (!p || p.type !== TYPE.KING || p.upgraded !== false) continue;
          const homeRow = p.owner === RED ? 9 : 0;
          if (r === homeRow && c === 4) continue;
          const penalty = 380 * phase;
          score += (p.owner === owner ? -penalty : penalty);
        }
      }
    }
    score += myAttackers * (isEndgame ? 40 : 25);
    if (myMaterial > oppMaterial) score += (myMaterial - oppMaterial) * 0.1;

    // ── 士/相波动威胁 ──
    // 合体后 topGroup>=2 的士/相，其线路上可触达的敌方棋子代表即时战术威胁
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p || (p.type !== TYPE.ADVISOR && p.type !== TYPE.BISHOP)) continue;
        if (p.upgraded === false) continue;
        const tg = p.groups ? p.groups[0] : p.layer;
        if (tg < 2) continue;
        const mine = p.owner === owner, sign = mine ? 1 : -1;
        const oppSide = p.owner === RED ? BLACK : RED;
        const dirs = p.type === TYPE.ADVISOR
          ? [[1,1],[1,-1],[-1,1],[-1,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1]];
        let waveThreat = 0;
        for (const [dc, dr] of dirs) {
          for (let k = 1; k <= tg; k++) {
            const wc = c + dc * k, wr = r + dr * k;
            if (wc < 0 || wc >= COLS || wr < 0 || wr >= ROWS) break;
            const t = board[wr][wc];
            if (t && t.owner === oppSide) waveThreat += tg * 12;
          }
        }
        score += sign * waveThreat;
      }
    }

    // ── 兵群连锁威胁（专属策略1，位置感知版，仅科王模式）──
    // 核心逻辑基于觉醒兵自爆连锁，传统模式兵不能爆炸，此块无意义
    if (!_CLASSIC) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const p = board[r][c];
          if (!p || p.type !== TYPE.PAWN) continue;
          if (p.upgraded === false) continue; // 未觉醒兵不会自爆/连锁
          const sign = p.owner === owner ? 1 : -1;
          const normR = p.owner === RED ? (9 - r) : r;
          const posMul = normR >= 7 ? 1.2 : normR >= 5 ? 1.0 : normR >= 3 ? 0.4 : 0.1;
          const rad = p.layer;
          let clusterBonus = 0;
          for (let dr2 = -rad; dr2 <= rad; dr2++) {
            for (let dc2 = -rad; dc2 <= rad; dc2++) {
              if (dc2 === 0 && dr2 === 0) continue;
              const nc = c + dc2, nr2 = r + dr2;
              if (nc < 0 || nc >= COLS || nr2 < 0 || nr2 >= ROWS) continue;
              const t = board[nr2][nc];
              if (!t) continue;
              if (t.owner === p.owner && t.type === TYPE.PAWN) {
                clusterBonus += t.layer * 14;
              } else if (t.owner !== p.owner) {
                if (t.type === TYPE.PAWN) {
                  clusterBonus -= t.layer * 10;
                } else {
                  clusterBonus += 8;
                }
              }
            }
          }
          score += sign * clusterBonus * clusterW * posMul;
        }
      }
    }

    // ── 叠层竞速 + 反合体威胁（开局权重更高，仅科王模式）──
    if (!_CLASSIC) {
      for (const side of [owner, opp]) {
        const sideSign = side === owner ? 1 : -1;
        for (const t of [TYPE.ROOK, TYPE.CANNON, TYPE.HORSE, TYPE.ADVISOR, TYPE.BISHOP]) {
          const pts = [];
          for (let r = 0; r < ROWS; r++)
            for (let c = 0; c < COLS; c++) {
              const p = board[r][c];
              if (p && p.owner === side && p.type === t && p.upgraded !== false) pts.push({ c, r, layer: p.layer });
            }
          if (pts.length < 2) continue;
          for (let i = 0; i < pts.length; i++)
            for (let j = i + 1; j < pts.length; j++) {
              const dist = Math.abs(pts[i].c - pts[j].c) + Math.abs(pts[i].r - pts[j].r);
              if (dist <= 8) score += sideSign * Math.max(0, (9 - dist) * 10.8) * stackRaceW;
              // ── 反合体紧急威胁：距离1-2时合体即将发生，大幅增加权重 ──
              // 战斗型棋子（车/马/炮）合体威胁最大
              if (dist <= 2 && side !== owner) {
                const typeUrgency = (t === TYPE.ROOK || t === TYPE.HORSE || t === TYPE.CANNON) ? 1.0 : 0.4;
                const mergedLayer = pts[i].layer + pts[j].layer;
                // 合体后的战力飞跃：惩罚对手即将获得的战力增量
                score -= stackCombatBonus(t, mergedLayer) * 0.6 * typeUrgency;
              }
            }
        }
      }
    }

    // ── 马覆盖点位（机动性）评分 ──
    // 未觉醒马：8个日字方向；觉醒马：12方向（额外4个正向跳）
    {
      const HORSE_DIRS_CLASSIC = [[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]];
      const HORSE_DIRS_KEWANG = [[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1],[2,0],[-2,0],[0,2],[0,-2]];
      for (let mhr = 0; mhr < 10; mhr++) for (let mhc = 0; mhc < 9; mhc++) {
        const p = board[mhr][mhc]; if (!p || p.type !== TYPE.HORSE) continue;
        const mine = p.owner === owner, sign = mine ? 1 : -1;
        const tg = p.groups ? p.groups[0] : p.layer;
        const horseDirs = p.upgraded === false ? HORSE_DIRS_CLASSIC : HORSE_DIRS_KEWANG;
        let coverage = 0;
        for (const [dc, dr] of horseDirs) {
          const nc = mhc + dc, nr = mhr + dr;
          if (nc < 0 || nc >= 9 || nr < 0 || nr >= 10) continue;
          const t = board[nr][nc];
          if (!t || t.owner !== p.owner) coverage++;
        }
        score += sign * coverage * 8.92 * (1 + (tg - 1) * 0.3);
      }
    }

    // ── 车王对齐冲撞路线（专属策略3）──
    // 车冲撞王飞出是觉醒车/王的专属组合技：要求己方车觉醒 + 己方王觉醒
    if (!_CLASSIC && mkR >= 0 && mkUp) {
      for (let r2 = 0; r2 < ROWS; r2++) for (let c2 = 0; c2 < COLS; c2++) {
        const p = board[r2][c2];
        if (!p || p.owner !== owner || p.type !== TYPE.ROOK) continue;
        if (p.upgraded === false) continue; // 未觉醒车不会冲撞王
        let pdc = 0, pdr = 0, hasGap = false, clearPath = true;
        if (r2 === mkR && c2 !== mkC) {
          pdc = c2 < mkC ? 1 : -1;
          for (let cc = c2 + pdc; cc !== mkC; cc += pdc) {
            if (!hasGap) hasGap = true;
            if (board[mkR][cc]) { clearPath = false; break; }
          }
        } else if (c2 === mkC && r2 !== mkR) {
          pdr = r2 < mkR ? 1 : -1;
          for (let rr = r2 + pdr; rr !== mkR; rr += pdr) {
            if (!hasGap) hasGap = true;
            if (board[rr][mkC]) { clearPath = false; break; }
          }
        }
        if (!hasGap || !clearPath) continue;
        score += 25;
        let ec = mkC + pdc, er = mkR + pdr;
        while (inBoard(ec, er)) {
          const t = board[er][ec];
          if (t) {
            if (t.owner === opp && mkL >= (t.groups ? t.groups[0] : t.layer))
              score += 120;
            break;
          }
          ec += pdc; er += pdr;
        }
      }
    }

    // 炮线威胁检测
    if (mkR >= 0) score -= cannonLineThreat(board, mkC, mkR, opp);
    if (okR >= 0) score += cannonLineThreat(board, okC, okR, owner);

    // 王吃子成长机会（仅觉醒王：传统帅被动防守，不应激励其主动吃子）
    if (mkR >= 0 && mkUp) score += kingEatTargets(board, mkC, mkR, mkL, owner);
    if (okR >= 0 && okUp) score -= kingEatTargets(board, okC, okR, okL, opp);

    // 残局王距离
    if (isEndgame && mkR >= 0 && okR >= 0) {
      const kingDist = Math.abs(mkR-okR) + Math.abs(mkC-okC);
      if (mkL >= okL) score += (14-kingDist) * 15;
      else score -= (14-kingDist) * 5;
    }
    // 王成长加成（残局更关键）
    if (okUp && okL >= 2) score -= okL * 60 * kingGrowW;
    if (mkUp && mkL >= 2) score += mkL * 60 * kingGrowW;

    // ── 王安全度（开局/中局权重高，残局衰减）──
    for (const [kr, kc, kSide, sgn] of [[mkR, mkC, owner, 1], [okR, okC, opp, -1]]) {
      if (kr < 0) continue;
      // 近邻友方棋子 = 防御盾（仕/象比普通棋子更重要）
      let defenders = 0, guardCount = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = kr + dr, nc = kc + dc;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        const p = board[nr][nc];
        if (p && p.owner === kSide) {
          defenders++;
          if (p.type === TYPE.ADVISOR || p.type === TYPE.BISHOP) guardCount++;
        }
      }
      // 开放直线暴露（3格内无友方棋子遮挡 → 易被车/炮攻击）
      let openLines = 0;
      for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        let shielded = false;
        let nc = kc + dc, nr = kr + dr;
        for (let step = 0; step < 3; step++) {
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) break;
          const p = board[nr][nc];
          if (p) { if (p.owner === kSide) shielded = true; break; }
          nc += dc; nr += dr;
        }
        if (!shielded) openLines++;
      }
      const kSafety = defenders * 12 - openLines * 18
                     + guardCount * 25  // 仕/象护王额外加分
                     + (guardCount === 0 && !isEndgame ? -60 : 0) // 裸王惩罚
                     + (inPalace(kc, kr, kSide) ? 20 : 0);
      score += sgn * kSafety * Math.max(phase, 0.3); // 残局也保留30%权重
    }

    // 王周围敌方棋子威胁（所有合体棋子都计层数加成）
    if (mkR >= 0) {
      for (let r = Math.max(0, mkR-3); r <= Math.min(9, mkR+3); r++)
        for (let c = Math.max(0, mkC-3); c <= Math.min(8, mkC+3); c++) {
          const p = board[r][c]; if (!p || p.owner !== opp) continue;
          const d = Math.max(Math.abs(c-mkC), Math.abs(r-mkR));
          score -= 25 / d;
          // 合体棋子近王 = 高度危险（层数越高威胁越大）
          if (p.upgraded !== false && p.layer >= 2) score -= p.layer * 22 / d;
          else if (p.type === TYPE.PAWN) score -= p.layer * 18 / d;
        }
    }
    // 对方王周围己方棋子压制
    if (okR >= 0) {
      for (let r = Math.max(0, okR-3); r <= Math.min(9, okR+3); r++)
        for (let c = Math.max(0, okC-3); c <= Math.min(8, okC+3); c++) {
          const p = board[r][c]; if (!p || p.owner !== owner) continue;
          const d = Math.max(Math.abs(c-okC), Math.abs(r-okR));
          score += 25 / d;
          if (p.upgraded !== false && p.layer >= 2) score += p.layer * 22 / d;
          else if (p.type === TYPE.PAWN) score += p.layer * 18 / d;
        }
    }
    // ── 车机动性（开放列/半开放列 + 前进位置奖励）──
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.type !== TYPE.ROOK) continue;
      const sign = p.owner === owner ? 1 : -1;
      let rb = 0;
      let myP = false, oppP = false;
      for (let rr = 0; rr < ROWS; rr++) {
        const t = board[rr][c];
        if (t && t.type === TYPE.PAWN) { if (t.owner === p.owner) myP = true; else oppP = true; }
      }
      if (!myP && !oppP) rb += 35;  // 完全开放列
      else if (!myP)     rb += 17;  // 半开放列（无己方兵阻挡）
      const normRr = p.owner === RED ? (9 - r) : r;
      if (normRr >= 7) rb += 28;
      else if (normRr >= 5) rb += 10;
      score += sign * rb;
    }

    // ── 悬挂棋子检测（SEE-lite 轻量版，双向对称）──
    // 对方可吃己方棋子 → 扣分；己方可吃对方棋子 → 加分
    // 必须双向检测，否则在对称局面（如开局）会产生虚假的先手劣势
    for (const [attSide, defSide, sgn] of [[opp, owner, -1], [owner, opp, 1]]) {
      for (const m of genTacticalMoves(board, attSide, true)) {
        if (m.kind !== 'eat') continue;
        const src = board[m.srcRow]?.[m.srcCol];
        const tgt = board[m.row]?.[m.col];
        if (!src || !tgt || tgt.owner !== defSide || tgt.type === TYPE.KING) continue;
        const see = seeLite(src, tgt);
        if (see > 0) score += sgn * Math.min(see, pieceVal(tgt)) * 0.21;
      }
    }

    // ── 残局进攻/守和（增强版）──
    if (isEndgame && mkR >= 0 && okR >= 0) {
      const matAdv = myMaterial - oppMaterial;
      const kingDist = Math.abs(mkR - okR) + Math.abs(mkC - okC);
      if (matAdv > 200) {
        // 优势方：强制靠近对方王，压缩逃路
        const advFactor = Math.min(matAdv / 500, 2.0); // 优势越大越积极
        score += (14 - kingDist) * 25 * advFactor;

        // The king's palace boundary, upgrades and stack strength all
        // matter. Empty cells outside the palace are not escape routes.
        const escapes=generateMoves(board,okC,okR).filter(m=>
          m.kind==='move' || (m.kind==='eat' && board[m.row][m.col].layer<=okL));
        score += (8-escapes.length)*20*advFactor;

        // 己方棋子靠近对方王区域的额外奖励
        for (let r = Math.max(0, okR - 4); r <= Math.min(9, okR + 4); r++)
          for (let c = Math.max(0, okC - 4); c <= Math.min(8, okC + 4); c++) {
            const p = board[r][c];
            if (!p || p.owner !== owner || p.type === TYPE.KING) continue;
            const d = Math.max(Math.abs(c - okC), Math.abs(r - okR));
            score += 25 / d * advFactor;
          }
      } else if (matAdv < -200) {
        // 劣势方：王远离，争取和棋
        const defFactor = Math.min(-matAdv / 500, 2.0);
        score += kingDist * 10 * defFactor;
        score += 100;
      }
    }

    // ── 车目标感：对准敌王行/列的车获得攻击奖励 ──
    if (okR >= 0) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p || p.type !== TYPE.ROOK || p.owner !== owner) continue;
        // 车与敌王同行或同列 → 潜在攻击线
        if (r === okR || c === okC) {
          score += 30;
          // 路径上无障碍 → 直接攻击线
          let clear = true;
          if (r === okR) {
            const minC = Math.min(c, okC), maxC = Math.max(c, okC);
            for (let cc = minC + 1; cc < maxC; cc++) if (board[r][cc]) { clear = false; break; }
          } else {
            const minR = Math.min(r, okR), maxR = Math.max(r, okR);
            for (let rr = minR + 1; rr < maxR; rr++) if (board[rr][c]) { clear = false; break; }
          }
          if (clear) score += 50; // 开放攻击线额外加分
        }
      }
    }
    if (mkR >= 0) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p || p.type !== TYPE.ROOK || p.owner !== opp) continue;
        if (r === mkR || c === mkC) {
          score -= 30;
          let clear = true;
          if (r === mkR) {
            const minC = Math.min(c, mkC), maxC = Math.max(c, mkC);
            for (let cc = minC + 1; cc < maxC; cc++) if (board[r][cc]) { clear = false; break; }
          } else {
            const minR = Math.min(r, mkR), maxR = Math.max(r, mkR);
            for (let rr = minR + 1; rr < maxR; rr++) if (board[rr][c]) { clear = false; break; }
          }
          if (clear) score -= 50;
        }
      }
    }

    return score;
  }

  // ══════════════════════════════════════════════
  //  走法生成
  // ══════════════════════════════════════════════
  function searchMoveAllowedAfter(boardAfter, owner, kingCaptured) {
    return !wouldLeaveOwnerUnsafe(boardAfter, owner, kingCaptured);
  }

  // Non-capturing landings can still remove material. Keep the same signal
  // for ordering, late move pruning and the tactical extension at the horizon.
  const diagonals = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const axes = [[1,0],[0,1],[-1,0],[0,-1]];
  function waveGain(board, p, move, layers) {
    if (_CLASSIC || p.upgraded === false || (move.kind !== 'move' && move.kind !== 'eat')) return 0;
    const dirs = p.type === TYPE.ADVISOR ? diagonals : p.type === TYPE.BISHOP ? axes : null;
    if (!dirs || (move.kind === 'eat' && board[move.row][move.col].layer > layers)) return 0;
    let gain = 0;
    for (const [dx,dy] of dirs) {
      for (let d=1;d<=layers;d++) {
        const x=move.col+dx*d, y=move.row+dy*d;
        if (!inBoard(x,y)) break;
        const target=board[y][x];
        if (!target || target.owner===p.owner) continue;
        gain += target.type===TYPE.KING ? 550*Math.min(layers,target.layer-1)
          : pieceVal(target)*Math.min(layers,target.layer);
      }
    }
    return gain;
  }

  // Use the rules simulator for chains and charges. A pawn can set off a
  // second blast beyond its own radius, and either side can lose layers.
  function specialGain(board,m) {
    const owner=board[m.srcRow][m.srcCol].owner;
    const {board:after,kingCaptured}=applyMove(board,m.srcCol,m.srcRow,m);
    if (kingCaptured===owner) return -99999;
    const balance=b=>sideTacticalMaterial(b,owner)-sideTacticalMaterial(b,enemy(owner));
    return balance(after)-balance(board);
  }

  function genTacticalMoves(board, owner, capturesOnly=false) {
    const moves = [];
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p || p.owner !== owner) continue;
        const topGroup = getDefaultMoveLayers(p);
        for (const m of generateMoves(board, c, r)) {
          if (capturesOnly && m.kind !== 'eat') continue;
          if (m.kind === 'explode') {
            // Do not spend the capture search on empty blasts. A pawn chain is always relevant.
            let hit = false;
            for (let y=Math.max(0,r-p.layer);y<=Math.min(ROWS-1,r+p.layer)&&!hit;y++)
              for (let x=Math.max(0,c-p.layer);x<=Math.min(COLS-1,c+p.layer);x++) {
                const t=board[y][x];
                if (t && (t.owner!==owner || (t!==p && t.type===TYPE.PAWN))) {hit=true;break;}
              }
            if (!hit) continue;
          }
          if (m.kind === 'charge' || m.kind === 'explode') {
            const action={srcCol:c,srcRow:r,...m,layers:topGroup};
            if (specialGain(board,action)>0) moves.push(action);
          } else if (m.kind === 'eat' || waveGain(board,p,m,topGroup)>0) {
            moves.push({srcCol:c,srcRow:r,...m,layers:topGroup});
          }
        }
      }
    return moves;
  }

  // ══════════════════════════════════════════════
  //  走法排序（TT走法 > 吃子MVV-LVA > 杀手 > 历史）
  // ══════════════════════════════════════════════
  // Score each move once. Sorting may call its comparator many times.
  function orderMoves(moves,board,ply,ttMove,prevM) {
    const scored=moves.map(m=>({m,score:moveScore(m,board,ply,ttMove,prevM)}));
    scored.sort((a,b)=>b.score-a.score);
    for(let i=0;i<moves.length;i++) moves[i]=scored[i].m;
  }

  function moveScore(m, board, ply, ttMove, prevM) {
    if (ttMove && moveEq(m, ttMove)) return 9000000;
    let s = 0;
    if (m.kind === 'eat') {
      const tgt = board[m.row]?.[m.col];
      const src = board[m.srcRow]?.[m.srcCol];
      if (tgt && src) {
        const srcTop = m.layers ?? getDefaultMoveLayers(src);
        const tgtTop = tgt.layer;
        if (srcTop >= tgtTop) {
          // 赢的吃子：MVV-LVA，优先吃高价值高层数目标，用廉价棋子吃
          s += 100000 + pieceVal(tgt) * Math.min(tgt.layer, 8) * 10 - pieceVal(src);
          if (!_CLASSIC && src.type === TYPE.KING && src.upgraded !== false) s += 150000; // 觉醒王吃子成长
        } else {
          // 输的吃子（牺牲/战术弃子）：大幅降低，排在杀手之后
          s += 5000 + pieceVal(tgt) * Math.min(tgt.layer, 8) * 2;
        }
      }
    }
    if (m.kind === 'explode' || m.kind === 'charge') {
      const gain=specialGain(board,m);
      s += gain>0 ? 100000+gain*10 : gain===0 ? 6000 : gain*4;
    } else if (!_CLASSIC) {
      const gain=waveGain(board,board[m.srcRow][m.srcCol],m,m.layers);
      if (gain>0) s += (m.kind==='eat'?0:100000)+gain*10;
    }
    if (m.kind === 'merge') {
      // 合体紧迫性：附近有敌方且合体后能打赢时优先级提升
      const p = board[m.row]?.[m.col];
      let urgency = 5000;
      if (p) {
        for (let dr2 = -3; dr2 <= 3 && urgency < 13000; dr2++) {
          for (let dc2 = -3; dc2 <= 3; dc2++) {
            const nc = m.col + dc2, nr2 = m.row + dr2;
            if (!inBoard(nc, nr2)) continue;
            const t = board[nr2]?.[nc];
            if (t && t.owner !== p.owner) {
              const tTop = t.groups ? t.groups[0] : t.layer;
              if (p.layer > tTop) urgency = 13000; // 合体后立即能赢
              else urgency = Math.max(urgency, 8000);
            }
          }
        }
      }
      s += urgency;
    }
    if (ply < MAX_PLY && isKiller(ply, m)) s += 50000;
    // 反向走法启发：对手上一步后，我方之前产生 cutoff 的走法
    const cm = getCounter(prevM);
    if (cm && moveEq(cm, m)) s += 30000;
    s += Math.min(getHistory(m), 40000);
    if (m.kind === 'stack') s += 10000;
    return s;
  }

  // ══════════════════════════════════════════════
  //  ⑥ 静态搜索（Quiescence Search）
  // ══════════════════════════════════════════════
  let nodes = 0, stopped = false;
  // ── 重复局面检测 ──
  const gameHashes = new Set();      // 实际对局中出现过的局面哈希
  const searchPath = new Uint32Array(40); // 搜索路径哈希（按 ply 索引，无需清理）

  function quiescence(board, alpha, beta, owner, dl, qd) {
    nodes++;
    if ((nodes & 63) === 0 && (Date.now() > dl || ponderAbort)) { stopped = true; return 0; }
    if (!findKing(board, owner)) return -99999;
    if (!findKing(board, enemy(owner))) return 99999;

    const stand = evaluate(board, owner);
    if (qd <= 0) return stand;
    // 被将军时不能“停着不走”。也搜索垫子、移将等安静应手。
    const checked = isInCheck(board, owner);
    if (!checked && stand >= beta) return beta;
    if (!checked && stand > alpha) alpha = stand;
    let escaped = false;
    const caps = checked ? genAll(board, owner) : genTacticalMoves(board, owner);
    // MVV-LVA 排序 + SEE-lite 预估，好的吃子排前面
    caps.sort((a, b) => {
      const sa = board[a.srcRow]?.[a.srcCol], ta = board[a.row]?.[a.col];
      const sb = board[b.srcRow]?.[b.srcCol], tb = board[b.row]?.[b.col];
      const va = (ta && sa) ? seeLite(sa, ta) : 0;
      const vb = (tb && sb) ? seeLite(sb, tb) : 0;
      return vb - va;
    });

    for (const m of caps) {
      if (!checked && m.kind === 'eat') {
        const src = board[m.srcRow]?.[m.srcCol];
        const tgt = board[m.row]?.[m.col];
        if (src && tgt && !waveGain(board,src,m,m.layers)) {
          // SEE-lite 剪枝：亏本超过一个兵的吃子，在QS里跳过（避免无谓兑子拉低分数）
          // 例外：攻击对方王附近的棋子不剪枝
          const see = seeLite(src, tgt);
          if (see < -VAL.P && tgt.type !== TYPE.KING) continue;
          // Delta 剪枝：即使吃到目标，也追不上 alpha（仅在非接近和棋时）
          if (alpha > -80000 && stand + pieceVal(tgt) * tgt.layer + 200 < alpha) continue;
        }
      }
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      if (!searchMoveAllowedAfter(nb, owner, kc)) continue;
      if (kc === enemy(owner)) return 99999;
      escaped = true;
      const v = -quiescence(nb, -beta, -alpha, enemy(owner), dl, qd - 1);
      if (stopped) return 0;
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return checked && !escaped ? -99999 : alpha;
  }

  // ══════════════════════════════════════════════
  //  NegaMax + Alpha-Beta（LMR + PVS + 全部优化）
  // ══════════════════════════════════════════════
  // LMR 深度缩减公式（激进版）：使用对数公式，分支因子越大缩减越多
  // R = max(1, floor(ln(depth) × ln(mi+1) / 1.8))
  // 对比旧版 √depth × √(mi+1) / 3：在高 mi 时缩减更深
  function lmrReduction(depth, mi) {
    const R = Math.floor(Math.log(depth) * Math.log(mi + 1) / 1.8);
    return Math.min(depth - 1, Math.max(1, R));
  }

  // negamax 最大累计延伸深度（防止将军延伸无限循环）
  const MAX_EXT = 6;

  function negamax(board, depth, alpha, beta, owner, dl, ply, doNull, extSoFar = 0, prevMv = null) {
    nodes++;
    if ((nodes & 31) === 0 && (Date.now() > dl || ponderAbort)) { stopped = true; return 0; }
    if (!findKing(board, owner)) return -99999 - depth;
    if (!findKing(board, enemy(owner))) return 99999 + depth;
    if (depth <= 0) return quiescence(board, alpha, beta, owner, dl, QS_MAX);

    const hash = hashBoard(board, owner);

    // ── 重复局面检测：不要把重复当作中性 0 分，否则劣势方会主动循环长将/长捉。
    // 这里的局面是上一手造成的，所以给“当前待走方”大分；
    // 上一层取负后，造成重复的一方会得到强烈差评。
    if (ply > 0) {
      if (gameHashes.has(hash)) return 90000 - ply;
      for (let i = 0; i < ply; i++) if (searchPath[i] === hash) return 90000 - ply;
    }
    searchPath[ply] = hash;

    // ── 置换表探测 ──
    let ttMove = null;
    const ttHit = ttProbe(hash, depth, alpha, beta);
    if (ttHit) {
      if (ttHit.score !== undefined) return ttHit.score;
      ttMove = ttHit.move;
    }

    // ── 内部迭代加深（IID）：无 TT 走法时先浅搜以改善走法排序 ──
    if (!ttMove && depth >= 4 && ply > 0) {
      negamax(board, depth - 2, alpha, beta, owner, dl, ply, doNull, extSoFar, prevMv);
      if (stopped) return 0;
      const iidHit = ttProbe(hash, 0, -100000, 100000);
      if (iidHit?.move) ttMove = iidHit.move;
    }

    const inCheck = isInCheck(board, owner);
    // ── 扩展无效裁剪（Extended Futility Pruning）──
    // depth=1: margin=车+100=1100, depth=2: 1600, depth=3: 2100
    // 远低于 alpha 时不可能追上，直接返回静态分
    if (!inCheck && depth <= 3 && beta < 90000) {
      const futMargin = VAL.R + 100 + (depth - 1) * 500;
      const stand = evaluate(board, owner);
      if (stand + futMargin < alpha) return stand;
    }

    // ── Razoring：depth 2-3 时评估差距大，用 QS 验证后剪枝 ──
    if (!inCheck && depth >= 2 && depth <= 3 && beta < 90000) {
      const razMargin = 300 + (depth - 1) * 250; // depth2=550, depth3=800
      const razStand = evaluate(board, owner);
      if (razStand + razMargin < alpha) {
        const qv = quiescence(board, alpha, beta, owner, dl, QS_MAX);
        if (stopped) return 0;
        if (qv < alpha) return qv;
      }
    }

    // ── 自适应空着裁剪（Adaptive Null-Move Pruning）──
    // R 随 depth 增长：depth 6+ 用 R=3, 否则 R=2
    // 评估远超 beta 时额外 +1（验证性裁剪更激进）
    if (!inCheck && doNull && depth >= 3 && ply > 0) {
      let nmR = depth >= 6 ? 3 : 2;
      const nmStand = evaluate(board, owner);
      if (nmStand >= beta + 200) nmR++;
      const nv = -negamax(board, depth - 1 - nmR, -beta, -beta + 1, enemy(owner), dl, ply + 1, false, extSoFar, prevMv);
      if (stopped) return 0;
      if (nv >= beta) return beta;
    }

    const moves = genAll(board, owner);
    if (!moves.length) return -99999 - depth;
    orderMoves(moves, board, ply, ttMove, prevMv);
    const searchMoves = inCheck ? moves : limitSearchMoves(moves, depth, ply);

    // ── 当前方是否被将军（LMP/History Pruning 在被将军时跳过）──


    let best = -Infinity, bestMove = null, flag = TT_UPPER, searchedAny = false;

    // ── LMP 阈值表：depth → 最多搜索的安静走法数 ──
    const LMP_LIMITS = [0, 8, 14, 22];

    for (let mi = 0, quietCount = 0; mi < searchMoves.length; mi++) {
      const m = searchMoves[mi];
      const isQuiet = m.kind === 'move' && !isKiller(ply, m)
        && !waveGain(board,board[m.srcRow][m.srcCol],m,m.layers);

      // ── Late Move Pruning：浅层跳过排名靠后的安静走法 ──
      if (isQuiet) {
        quietCount++;
        if (!inCheck && depth <= 3 && beta < 90000
            && quietCount > LMP_LIMITS[depth]) continue;
        // ── History Pruning：历史得分极低的安静走法在浅层剪掉 ──
        if (!inCheck && depth <= 4 && beta < 90000
            && getHistory(m) < -(depth * depth * 80)) continue;
      }

      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      if (!searchMoveAllowedAfter(nb, owner, kc)) continue;
      searchedAny = true;
      if (kc === enemy(owner)) {
        ttStore(hash, depth, 99999 + depth, TT_EXACT, m);
        return 99999 + depth;
      }

      // ── 将军延伸：走法使对方进入将军状态，延伸1层（最多 MAX_EXT 累计）──
      let ext = 0;
      if (extSoFar < MAX_EXT && isInCheck(nb, enemy(owner))) ext = 1;

      let v;
      if (mi === 0) {
        // ── PVS：第一个走法全窗口 ──
        v = -negamax(nb, depth - 1 + ext, -beta, -alpha, enemy(owner), dl, ply + 1, true, extSoFar + ext, m);
      } else {
        // ── LMR：后续安静走法缩减深度 ──
        let R = 0;
        if (ext === 0 && depth >= 2 && mi >= 2 && isQuiet) {
          R = lmrReduction(depth, mi);
          // ── History-based LMR 加/减：历史低分多减，高分少减 ──
          const hv = getHistory(m);
          if (hv < 0) R = Math.min(R + 1, depth - 1);
          else if (hv > depth * depth * 40) R = Math.max(R - 1, 0);
        }
        const d1 = R > 0 ? Math.max(depth - 1 - R + ext, 1) : depth - 1 + ext;
        v = -negamax(nb, d1, -alpha - 1, -alpha, enemy(owner), dl, ply + 1, R === 0, extSoFar + ext, m);
        if (!stopped && v > alpha) {
          v = -negamax(nb, depth - 1 + ext, -beta, -alpha, enemy(owner), dl, ply + 1, true, extSoFar + ext, m);
        }
      }
      if (stopped) return 0;

      if (v > best) { best = v; bestMove = m; }
      if (v > alpha) { alpha = v; flag = TT_EXACT; }
      if (alpha >= beta) {
        addKiller(ply, m);
        addHistory(m, depth);
        addCounter(prevMv, m);
        // ── 历史惩罚：之前搜索过但没产生 cutoff 的安静走法扣分 ──
        for (let pi = 0; pi < mi; pi++) {
          const pm = moves[pi];
          if (pm.kind === 'move' && !isKiller(ply, pm))
            historyTab[hIdx(pm.srcCol, pm.srcRow)][hIdx(pm.col, pm.row)] -= depth * depth;
        }
        flag = TT_LOWER;
        break;
      }
    }

    if (!searchedAny) return inCheck ? -99999 - depth : evaluate(board, owner);
    if (bestMove) ttStore(hash, depth, best, flag, bestMove);
    return best === -Infinity ? -99999 : best;
  }

  // ══════════════════════════════════════════════
  //  迭代加深入口
  // ══════════════════════════════════════════════
  const ROOT_VARIETY = 10; // 根节点多样化容差（分）—— 对局游戏减小随机性

  function exposureValue(piece) {
    if (!piece) return 0;
    return pieceVal(piece) * Math.max(1, Math.min(piece.layer || 1, 8));
  }

  function tacticalMaterialValue(piece) {
    if (!piece) return 0;
    if (piece.type === TYPE.KING) {
      return 1200 + Math.max(0, (piece.layer || 1) - 1) * 550;
    }
    return exposureValue(piece);
  }

  function sideTacticalMaterial(board, owner) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (p && p.owner === owner) score += tacticalMaterialValue(p);
      }
    }
    return score;
  }

  function materialBalance(board, owner) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        score += (p.owner === owner ? 1 : -1) * exposureValue(p);
      }
    }
    return score;
  }

  function moveLandingSquare(move) {
    if (move.kind === 'explode') return null;
    if (move.kind === 'charge') return { col: move.col - move.dc, row: move.row - move.dr };
    return { col: move.col, row: move.row };
  }

  function isTacticalReply(board, move) {
    if (move.kind === 'eat' || move.kind === 'explode' || move.kind === 'charge') return true;
    const src = board[move.srcRow]?.[move.srcCol];
    return !!(src && !_CLASSIC && src.upgraded !== false
      && (src.type === TYPE.ADVISOR || src.type === TYPE.BISHOP)
      && move.kind !== 'stack');
  }

  function immediateTradePenalty(board, owner, move, boardAfter = null, kingCaptured = null) {
    if (kingCaptured === enemy(owner)) return 0;
    if (kingCaptured === owner) return 99999;
    let nb = boardAfter;
    let kc = kingCaptured;
    if (!nb) {
      const sim = applyMove(board, move.srcCol, move.srcRow, move);
      nb = sim.board;
      kc = sim.kingCaptured;
      if (!searchMoveAllowedAfter(nb, owner, kc)) return 99999;
      if (kc === enemy(owner)) return 0;
    }

    const beforeBalance = materialBalance(board, owner);
    const afterBalance = materialBalance(nb, owner);
    const immediateGain = Math.max(0, afterBalance - beforeBalance);
    const ownMaterialAfterMove = sideTacticalMaterial(nb, owner);
    const opp = enemy(owner);
    const oppMaterialAfterMove = sideTacticalMaterial(nb, opp);
    let worstGlobalLoss = 0;

    const landing = moveLandingSquare(move);
    const landed = landing && inBoard(landing.col, landing.row) ? nb[landing.row]?.[landing.col] : null;
    const landedValue = landed && landed.owner === owner ? exposureValue(landed) : 0;
    let worstLoss = 0;

    for (const reply of genAll(nb, opp)) {
      if (!isTacticalReply(nb, reply)) continue;
      const { board: rb, kingCaptured: rkc } = applyMove(nb, reply.srcCol, reply.srcRow, reply);
      if (!searchMoveAllowedAfter(rb, opp, rkc)) continue;
      if (rkc === owner) return 99999;
      const ownLoss = Math.max(0, ownMaterialAfterMove - sideTacticalMaterial(rb, owner));
      const oppCost = Math.max(0, oppMaterialAfterMove - sideTacticalMaterial(rb, opp));
      worstGlobalLoss = Math.max(worstGlobalLoss, ownLoss - oppCost * 0.65);
      if (landedValue > 0) {
        const after = rb[landing.row]?.[landing.col];
        let loss = 0;
        if (!after || after.owner !== owner || after.type !== landed.type) {
          loss = landedValue;
        } else if (after.layer < landed.layer) {
          loss = (landed.layer - after.layer) * pieceVal(landed);
        }
        if (loss > worstLoss) worstLoss = loss;
      }
    }

    const penalty = Math.max(worstLoss, worstGlobalLoss) - immediateGain * 0.75;
    if (penalty <= 0) return 0;
    return penalty + (_CLASSIC || mixedUsesClassicSearchProfile() ? 1200 : 260);
  }

  function searchMoveLimit(depth, ply) {
    if (_CLASSIC || mixedUsesClassicSearchProfile()) return Infinity;
    if (ply === 0) {
      if (depth >= 6) return 30;
      if (depth >= 4) return 36;
      return 48;
    }
    if (depth >= 5) return ply <= 2 ? 26 : 20;
    if (depth >= 3) return ply <= 2 ? 32 : 24;
    return 40;
  }

  function limitSearchMoves(moves, depth, ply) {
    const limit = searchMoveLimit(depth, ply);
    return Number.isFinite(limit) && moves.length > limit ? moves.slice(0, limit) : moves;
  }

  function bestMove(board, owner, ms, history) {
    ensureSearchTables();
    const dl = Date.now() + ms;
    let best = null;
    nodes = 0; stopped = false; ponderAbort = false;
    let lastScores = null;
    let prevScore = 0; // 上一深度的最优分，用于预设搜索窗口
    for (let i = 0; i < MAX_PLY; i++) killers[i] = [null, null]; // 每次搜索重置杀手表

    // ── 重复局面检测初始化：收集对局历史中的所有局面哈希 ──
    gameHashes.clear();
    if (history) {
      for (const entry of history) gameHashes.add(hashBoard(entry.board, entry.turn));
    }
    searchPath[0] = hashBoard(board, owner); // 根节点

    const moves = genAll(board, owner);
    if (!moves.length) return null;
    for (const m of moves) {
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      if (searchMoveAllowedAfter(nb, owner, kc) && kc === enemy(owner)) return m;
    }

    const ASPIRATION_INIT = 40; // 初始窗口半径（分）

    const minAcceptedDepth = 2;
    for (let d = 1; d <= 20; d++) {
      const hash = hashBoard(board, owner);
      const ttHit = ttProbe(hash, 0, 0, 0);
      const ttM = ttHit?.move || null;
      orderMoves(moves, board, 0, ttM, null);
      const searchMoves = isInCheck(board, owner) ? moves : limitSearchMoves(moves, d, 0);

      // ── Aspiration Windows：从第4层起用对称窗口，失败则指数扩宽后重搜 ──
      let aspirDelta = ASPIRATION_INIT;
      let aspirAlpha = d >= 4 ? prevScore - aspirDelta : -Infinity;
      let aspirBeta  = d >= 4 ? prevScore + aspirDelta :  Infinity;

      // 最多重搜 3 次（每次扩宽一倍）
      for (let retry = 0; retry < 4; retry++) {
        let alpha = aspirAlpha;
        let dBest = null;
        const depthScores = [];
        let failLow = false, failHigh = false;

        for (let ri = 0; ri < searchMoves.length; ri++) {
          const m = searchMoves[ri];
          const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
          if (!searchMoveAllowedAfter(nb, owner, kc)) { depthScores.push({ m, v: -Infinity }); continue; }
          if (createsKnownRepetition(nb, enemy(owner), 1)) { depthScores.push({ m, v: -90000, exact: true }); continue; }
          if (kc === enemy(owner)) return m;
          if (kc === 'draw') {
            depthScores.push({ m, v: 0, exact: true });
            if (0 > alpha) { alpha = 0; dBest = m; }
            continue;
          }

          let v, exact = false;
          if (!dBest) {
            v = -negamax(nb, d - 1, -aspirBeta, -alpha, enemy(owner), dl, 1, true);
            exact = true;
          } else {
            v = -negamax(nb, d - 1, -alpha - 1, -alpha, enemy(owner), dl, 1, true);
            if (!stopped && v > alpha) {
              v = -negamax(nb, d - 1, -aspirBeta, -alpha, enemy(owner), dl, 1, true);
              exact = true;
            }
          }
          if (stopped) break;
          if (d === 1) v -= immediateTradePenalty(board, owner, m, nb, kc);
          depthScores.push({ m, v, exact });
          if (v > alpha) { alpha = v; dBest = m; }
        }

        if (stopped) break;

        // 检查窗口失败：fail-low（alpha 未超过下界）或 fail-high（超过上界）
        if (d >= 4 && alpha <= aspirAlpha && retry < 3) {
          failLow = true;
          aspirAlpha = Math.max(alpha - aspirDelta, -Infinity);
          aspirDelta *= 3;
          continue; // 重搜
        }
        if (d >= 4 && dBest && depthScores.some(s => s.v > aspirBeta - 1) && retry < 3) {
          failHigh = true;
          aspirBeta = Math.min(aspirBeta + aspirDelta, Infinity);
          aspirDelta *= 3;
          continue;
        }

        // 窗口成功。普通根着至少完成 2 ply 后才接受，避免 depth1 只看到一手吃子。
        if (dBest) {
          if (d >= minAcceptedDepth) {
            best = dBest;
            lastScores = depthScores;
          }
          prevScore = alpha;
        }
        // console.log(`AI depth${d}${retry>0?'(retry'+retry+')':''}: ${alpha} (${nodes}节点)`);
        if (alpha > 90000) { stopped = true; }
        break;
      }

      if (stopped) break;
    }

    // 根节点多样化：仅在已精确评分的走法中随机选，避免把零窗口探测的虚高分误当等优走法
    if (!_CLASSIC && !mixedUsesClassicSearchProfile() && lastScores && lastScores.length > 0) {
      const bestScore = Math.max(...lastScores.filter(s => s.exact).map(s => s.v));
      const candidates = lastScores.filter(s => s.exact && s.v >= bestScore - ROOT_VARIETY && s.v > -90000);
      if (candidates.length > 1) best = candidates[Math.floor(Math.random() * candidates.length)].m;
    }

    if (!best && moves.length) {
      best = (_CLASSIC || mixedUsesClassicSearchProfile()) ? classicTwoPlyFallback(board, owner, moves) : fallbackRootMove(board, owner, moves);
    }
    if (usesRootTacticalSanity() && best) best = classicRootTacticalSanity(board, owner, moves, best, dl);
    return best;
  }

  function pickRootVariety(lastScores, best) {
    if (!lastScores || lastScores.length === 0) return best;
    const exactScores = lastScores.filter(s => s.exact).map(s => s.v);
    if (!exactScores.length) return best;
    const bestScore = Math.max(...exactScores);
    const candidates = lastScores.filter(s => s.exact && s.v >= bestScore - ROOT_VARIETY && s.v > -90000);
    return candidates.length > 1 ? candidates[Math.floor(Math.random() * candidates.length)].m : best;
  }

  function fallbackRootMove(board, owner, moves) {
    const safe = moves.filter(m => {
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      return searchMoveAllowedAfter(nb, owner, kc) && !createsKnownRepetition(nb, enemy(owner), 1);
    });
    if (!safe.length) {
      const legal = moves.filter(m => {
        const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
        return searchMoveAllowedAfter(nb, owner, kc);
      });
      return legal[0] || moves[0] || null;
    }
    let bestMove = safe[0];
    let bestScore = -Infinity;
    for (const m of safe) {
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      const redScore = kc === RED ? -99980 : kc === BLACK ? 99980 : kc === 'draw' ? 0 : evaluate(nb, RED);
      const score = (owner === RED ? redScore : -redScore) - immediateTradePenalty(board, owner, m, nb, kc);
      if (score > bestScore) { bestScore = score; bestMove = m; }
    }
    return bestMove;
  }

  function quickFallbackRootMove(board, owner, moves, deadline = Infinity) {
    let bestMove = null;
    let bestScore = -Infinity;
    for (const m of moves.slice(0, 32)) {
      if (Date.now() > deadline) break;
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      if (!searchMoveAllowedAfter(nb, owner, kc) || createsKnownRepetition(nb, enemy(owner), 1)) continue;
      if (kc === enemy(owner)) return m;
      const redScore = kc === RED ? -99980 : kc === BLACK ? 99980 : kc === 'draw' ? 0 : evaluate(nb, RED);
      const score = owner === RED ? redScore : -redScore;
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }
    if (bestMove) return bestMove;
    return moves.find(m => {
      const sim = applyMove(board, m.srcCol, m.srcRow, m);
      return searchMoveAllowedAfter(sim.board, owner, sim.kingCaptured);
    }) || moves[0] || null;
  }

  function classicTwoPlyFallback(board, owner, moves) {
    let bestMove = null;
    let bestScore = -Infinity;
    for (const m of moves) {
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      if (!searchMoveAllowedAfter(nb, owner, kc)) continue;
      if (createsKnownRepetition(nb, enemy(owner), 1)) continue;
      let ownerScore;
      if (kc === enemy(owner)) {
        ownerScore = 99999;
      } else if (kc === 'draw') {
        ownerScore = 0;
      } else {
        let worstScore = Infinity;
        let replied = false;
        for (const reply of genAll(nb, enemy(owner))) {
          const { board: rb, kingCaptured: rkc } = applyMove(nb, reply.srcCol, reply.srcRow, reply);
          if (!searchMoveAllowedAfter(rb, enemy(owner), rkc)) continue;
          replied = true;
          let redScore;
          if (rkc === owner) redScore = owner === RED ? -99999 : 99999;
          else if (rkc === enemy(owner)) redScore = owner === RED ? 99999 : -99999;
          else if (rkc === 'draw') redScore = 0;
          else redScore = evaluate(rb, RED);
          const score = owner === RED ? redScore : -redScore;
          if (score < worstScore) worstScore = score;
        }
        if (!replied) worstScore = owner === RED ? evaluate(nb, RED) : -evaluate(nb, RED);
        ownerScore = worstScore;
      }
      ownerScore -= immediateTradePenalty(board, owner, m, nb, kc);
      if (ownerScore > bestScore) {
        bestScore = ownerScore;
        bestMove = m;
      }
    }
    return bestMove || fallbackRootMove(board, owner, moves);
  }

  function searchRootDepth(board, owner, moves, depth, dl, prevScore) {
    const hash = hashBoard(board, owner);
    const ttHit = ttProbe(hash, 0, 0, 0);
    const ttM = ttHit?.move || null;
    orderMoves(moves, board, 0, ttM, null);
    const searchMoves = isInCheck(board, owner) ? moves : limitSearchMoves(moves, depth, 0);

    const ASPIRATION_INIT = 40;
    let aspirDelta = ASPIRATION_INIT;
    let aspirAlpha = depth >= 4 ? prevScore - aspirDelta : -Infinity;
    let aspirBeta  = depth >= 4 ? prevScore + aspirDelta :  Infinity;
    let partial = null;

    for (let retry = 0; retry < 4; retry++) {
      let alpha = aspirAlpha;
      let dBest = null;
      const depthScores = [];

      for (let ri = 0; ri < searchMoves.length; ri++) {
        if (Date.now() > dl || ponderAbort) { stopped = true; break; }
        const m = searchMoves[ri];
        const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
        if (!searchMoveAllowedAfter(nb, owner, kc)) { depthScores.push({ m, v: -Infinity }); continue; }
        if (createsKnownRepetition(nb, enemy(owner), 1)) { depthScores.push({ m, v: -90000, exact: true }); continue; }
        if (kc === enemy(owner)) return { completed: true, best: m, score: 99999 + depth, scores: [{ m, v: 99999 + depth, exact: true }], mate: true };
        if (kc === 'draw') {
          depthScores.push({ m, v: 0, exact: true });
          if (0 > alpha) { alpha = 0; dBest = m; }
          continue;
        }

        let v, exact = false;
        if (!dBest) {
          v = -negamax(nb, depth - 1, -aspirBeta, -alpha, enemy(owner), dl, 1, true);
          exact = true;
        } else {
          v = -negamax(nb, depth - 1, -alpha - 1, -alpha, enemy(owner), dl, 1, true);
          if (!stopped && v > alpha) {
            v = -negamax(nb, depth - 1, -aspirBeta, -alpha, enemy(owner), dl, 1, true);
            exact = true;
          }
        }
        if (stopped) break;
        if (depth === 1) v -= immediateTradePenalty(board, owner, m, nb, kc);
        depthScores.push({ m, v, exact });
        if (v > alpha) { alpha = v; dBest = m; }
      }

      if (stopped) {
        if (dBest) partial = { completed: false, partial: true, best: dBest, score: alpha, scores: depthScores };
        break;
      }

      if (depth >= 4 && alpha <= aspirAlpha && retry < 3) {
        aspirAlpha = Math.max(alpha - aspirDelta, -Infinity);
        aspirDelta *= 3;
        continue;
      }
      if (depth >= 4 && dBest && depthScores.some(s => s.v > aspirBeta - 1) && retry < 3) {
        aspirBeta = Math.min(aspirBeta + aspirDelta, Infinity);
        aspirDelta *= 3;
        continue;
      }

      return { completed: true, best: dBest, score: alpha, scores: depthScores };
    }

    return partial || { completed: false };
  }

  let lastDepth = 0;
  async function bestMoveAsync(board, owner, ms, history, shouldContinue = () => true) {
    ensureSearchTables();
    const totalMs = Math.max(80, Math.trunc(Number(ms) || 0));
    const start = Date.now();
    const workerSearch = typeof document === "undefined";
    const sliceMs = workerSearch ? totalMs : Math.min(totalMs, 100);
    let best = null;
    let emergencyBest = null;
    let lastScores = null;
    let prevScore = 0;
    let depth = 1;
    lastDepth = 0;
    const minAcceptedDepth = 2;
    nodes = 0; stopped = false; ponderAbort = false;
    for (let i = 0; i < MAX_PLY; i++) killers[i] = [null, null];

    gameHashes.clear();
    if (history) {
      for (const entry of history) gameHashes.add(hashBoard(entry.board, entry.turn));
    }
    searchPath[0] = hashBoard(board, owner);

    const moves = genAll(board, owner);
    if (!moves.length) return null;
    for (const m of moves) {
      const { board: nb, kingCaptured: kc } = applyMove(board, m.srcCol, m.srcRow, m);
      if (searchMoveAllowedAfter(nb, owner, kc) && kc === enemy(owner)) return m;
    }

    while (!ponderAbort && shouldContinue() && Date.now() - start < totalMs && depth <= 20) {
      const remaining = totalMs - (Date.now() - start);
      const sliceDeadline = Date.now() + Math.max(40, Math.min(sliceMs, remaining));
      stopped = false;
      const result = searchRootDepth(board, owner, moves, depth, sliceDeadline, prevScore);
      if (result.completed && result.best && depth >= minAcceptedDepth) {
        best = result.best;
        lastScores = result.scores || lastScores;
      }
      if (result.best && (result.completed || !emergencyBest)) emergencyBest = result.best;
      if (result.completed) prevScore = result.score;
      if (result.completed) {
        lastDepth = depth;
        // console.log(`AI depth${depth}: ${result.score} (${nodes}节点)`);
        if (result.mate || result.score > 90000) break;
        depth++;
      }
      if (ponderAbort || !shouldContinue() || Date.now() - start >= totalMs) break;
      await new Promise(resolve => setTimeout(resolve, 0));
    }


    if (!ponderAbort && shouldContinue() && !best) {
      best = emergencyBest || quickFallbackRootMove(board, owner, moves, Date.now() + 50);
    }
    if (!ponderAbort && shouldContinue() && !lastScores && usesRootTacticalSanity() && best) {
      best = classicRootTacticalSanity(board, owner, moves, best, Date.now() + 50);
    }
    return ponderAbort || !shouldContinue() ? null : best;
  }

  function clearTT() {
    if (!tt) return;
    tt.clear();
    for (const row of historyTab) row.fill(0);
    for (const row of counterTab) row.fill(null);
  }

  // 供显示用：带静态搜索（QS）的快速估值，解算吃子链后再返回分数
  // nextMover = 下一个实际走棋方；返回值始终为红方视角（正=红方有利）
  function quickEval(board, nextMover) {
    nodes = 0;
    stopped = false;
    const score = quiescence(board, -100000, 100000, nextMover, Date.now() + 30, QS_MAX);
    const raw = stopped ? evaluate(board, nextMover) : score;
    // raw 是 nextMover 视角；统一转为红方视角
    return nextMover === RED ? raw : -raw;
  }

  function redScoreAfterMove(board, owner, move) {
    const { board: nb, kingCaptured: kc } = applyMove(board, move.srcCol, move.srcRow, move);
    if (!searchMoveAllowedAfter(nb, owner, kc)) return null;
    if (kc === RED) return { board: nb, score: -99980, terminal: true };
    if (kc === BLACK) return { board: nb, score: 99980, terminal: true };
    if (kc === 'draw') return { board: nb, score: 0, terminal: true };
    return { board: nb, score: evaluate(nb, RED), terminal: false };
  }

  function terminalRedScore(board, owner) {
    if (!findKing(board, RED) && !findKing(board, BLACK)) return 0;
    if (!findKing(board, RED)) return -99980;
    if (!findKing(board, BLACK)) return 99980;
    return null;
  }

  function classicCaptureSettledRedScore(board, owner, depth = 6, memo = new Map()) {
    const terminal = terminalRedScore(board, owner);
    if (terminal !== null) return terminal;

    const key = `${hashBoard(board, owner)}:${owner}:${depth}`;
    if (memo.has(key)) return memo.get(key);

    const stand = evaluate(board, RED);
    if (depth <= 0) {
      memo.set(key, stand);
      return stand;
    }

    let best = stand;
    const captures = genTacticalMoves(board, owner, true)
      .filter(m => m.kind === 'eat')
      .sort((a, b) => {
        const at = board[a.row]?.[a.col];
        const bt = board[b.row]?.[b.col];
        const av = at ? pieceVal(at) * Math.max(1, at.layer || 1) : 0;
        const bv = bt ? pieceVal(bt) * Math.max(1, bt.layer || 1) : 0;
        return bv - av;
      });

    for (const move of captures) {
      const { board: nb, kingCaptured: kc } = applyMove(board, move.srcCol, move.srcRow, move);
      if (!searchMoveAllowedAfter(nb, owner, kc)) continue;
      let score;
      if (kc === RED) score = -99980;
      else if (kc === BLACK) score = 99980;
      else if (kc === 'draw') score = 0;
      else score = classicCaptureSettledRedScore(nb, enemy(owner), depth - 1, memo);

      if (owner === RED) best = Math.max(best, score);
      else best = Math.min(best, score);
    }

    memo.set(key, best);
    return best;
  }

  function classicMoveSettledOwnerScore(board, owner, move) {
    const { board: nb, kingCaptured: kc } = applyMove(board, move.srcCol, move.srcRow, move);
    if (!searchMoveAllowedAfter(nb, owner, kc)) return -Infinity;
    if (createsKnownRepetition(nb, enemy(owner), 1)) return -90000;
    if (kc === enemy(owner)) return 99980;
    if (kc === owner) return -99980;
    if (kc === 'draw') return 0;
    const redScore = classicCaptureSettledRedScore(nb, enemy(owner));
    const ownerScore = owner === RED ? redScore : -redScore;
    return ownerScore - immediateTradePenalty(board, owner, move, nb, kc);
  }

  function rootSanityOwnerScore(board, owner, move, deadline = Infinity) {
    if (_CLASSIC || mixedUsesClassicSearchProfile()) return classicMoveSettledOwnerScore(board, owner, move);
    const first = redScoreAfterMove(board, owner, move);
    if (!first) return -Infinity;
    const value = owner === RED ? first.score : -first.score;
    return value - immediateTradePenalty(board, owner, move, first.board);
  }

  function classicRootTacticalSanity(board, owner, moves, currentBest, deadline = Infinity) {
    if (!usesRootTacticalSanity() || !currentBest) return currentBest;
    let best = currentBest;
    let bestScore = rootSanityOwnerScore(board, owner, currentBest, deadline);
    const margin = _CLASSIC ? 160 : 80;
    const limit = _CLASSIC || mixedUsesClassicSearchProfile() ? 24 : 12;
    for (const move of moves.slice(0, limit)) {
      if (Date.now() > deadline) break;
      const score = rootSanityOwnerScore(board, owner, move, deadline);
      if (score > bestScore + margin) {
        best = move;
        bestScore = score;
      }
    }
    return best;
  }

  function usesRootTacticalSanity() {
    return true;
  }

  const DISPLAY_EVAL_BUDGET_MS = 50;
  const DISPLAY_ROOT_LIMIT = _CLASSIC ? 20 : 14;
  const DISPLAY_REPLY_LIMIT = _CLASSIC ? 20 : 14;

  function isDisplayCriticalMove(board, move) {
    if (move.kind === 'eat' || move.kind === 'explode') return true;
    if (move.kind === 'charge') return !!board[move.row]?.[move.col];
    return waveGain(board,board[move.srcRow][move.srcCol],move,move.layers)>0;
  }

  function orderedDisplayMoves(board, owner, moves, limit) {
    const ttHit = ttProbe(hashBoard(board, owner), 0, 0, 0);
    const ttM = ttHit?.move || null;
    const sorted = moves.slice();
    orderMoves(sorted, board, 0, ttM, null);
    const critical = [];
    const quiet = [];
    for (const move of sorted) {
      if (isDisplayCriticalMove(board, move)) critical.push(move);
      else quiet.push(move);
    }
    return critical.concat(quiet.slice(0, Math.max(0, limit - critical.length)));
  }

  function urgentDisplayRedScore(board, owner, moves) {
    const ordered = orderedDisplayMoves(board, owner, moves, moves.length);
    let bestOwnerScore = -Infinity;
    let bestRedScore = null;
    for (const move of ordered) {
      const result = redScoreAfterMove(board, owner, move);
      if (!result) continue;
      const ownerScore = owner === RED ? result.score : -result.score;
      if (ownerScore > bestOwnerScore) {
        bestOwnerScore = ownerScore;
        bestRedScore = result.score;
      }
    }
    return bestRedScore;
  }

  function bestReplyAdjustedRedScore(board, owner, move, deadline = Infinity) {
    const first = redScoreAfterMove(board, owner, move);
    if (!first) return null;
    if (first.terminal) return first.score;

    const replyOwner = enemy(owner);
    const replies = orderedDisplayMoves(first.board, replyOwner, genAll(first.board, replyOwner), DISPLAY_REPLY_LIMIT);
    let hasReply = false;
    let bestReplyScoreForReplyOwner = -Infinity;
    let replyRedScore = first.score;

    for (const reply of replies) {
      if (Date.now() > deadline) break;
      const next = redScoreAfterMove(first.board, replyOwner, reply);
      if (!next) continue;
      hasReply = true;
      const scoreForReplyOwner = replyOwner === RED ? next.score : -next.score;
      if (scoreForReplyOwner > bestReplyScoreForReplyOwner) {
        bestReplyScoreForReplyOwner = scoreForReplyOwner;
        replyRedScore = next.score;
      }
    }

    return hasReply ? replyRedScore : first.score;
  }

  // 显示用浅搜索：下一方先选最优走法，再按对手最优应对后的局面估值。
  // 返回值始终为红方视角，供胜率条显示。
  function displayEval(board, nextMover) {
    const owner = nextMover || RED;
    const terminal = terminalRedScore(board, owner);
    if (terminal !== null) return terminal;
    if (_CLASSIC) return quickEval(board, owner);
    const deadline = Date.now() + DISPLAY_EVAL_BUDGET_MS;
    const baseRedScore = evaluate(board, RED);
    const allMoves = genAll(board, owner);
    if (assessKingDanger(board, owner) === 'fatal') {
      const urgentRedScore = urgentDisplayRedScore(board, owner, allMoves);
      return urgentRedScore === null ? baseRedScore : urgentRedScore;
    }
    const moves = orderedDisplayMoves(board, owner, allMoves, DISPLAY_ROOT_LIMIT);
    if (!moves.length) return baseRedScore;
    let bestOwnerScore = -Infinity;
    let bestAfterReplyRedScore = baseRedScore;
    for (const move of moves) {
      if (Date.now() > deadline) break;
      const redScore = bestReplyAdjustedRedScore(board, owner, move, deadline);
      if (redScore === null) continue;
      const ownerScore = owner === RED ? redScore : -redScore;
      if (ownerScore > bestOwnerScore) {
        bestOwnerScore = ownerScore;
        bestAfterReplyRedScore = redScore;
      }
    }
    if (bestOwnerScore === -Infinity) return baseRedScore;
    if (Math.abs(bestAfterReplyRedScore) >= 90000) return bestAfterReplyRedScore;
    const replyDelta = bestAfterReplyRedScore - baseRedScore;
    const maxDelta = _CLASSIC ? 180 : 260;
    const weight = _CLASSIC ? 0.45 : 0.5;
    return baseRedScore + Math.max(-maxDelta, Math.min(maxDelta, replyDelta)) * weight;
  }

  // ── Pondering：利用对手时间持续思考，预热 TT ──
  let ponderAbort = false;
  function abortPonder() { ponderAbort = true; }

  function ponder(board, oppSide, ms, history) {
    ponderAbort = false;
    const hash = hashBoard(board, oppSide);
    const ttHit = ttProbe(hash, 0, -100000, 100000);
    if (!ttHit?.move) return;
    const pred = ttHit.move;
    const { board: nb, kingCaptured: kc } = applyMove(board, pred.srcCol, pred.srcRow, pred);
    if (kc) return;
    const aiSide = enemy(oppSide);
    const hist2 = history ? [...history, { board, turn: oppSide }] : [{ board, turn: oppSide }];
    // 用给定时间搜索"对手走完后我该怎么应"
    bestMove(nb, aiSide, ms, hist2);
  }

  // 持续 Pondering：反复加深搜索直到被中断
  // 每轮搜索 sliceMs 毫秒，搜完一轮检查是否该停止
  function ponderLoop(board, oppSide, sliceMs, history) {
    ponderAbort = false;
    const hash = hashBoard(board, oppSide);

    // 尝试预测对手的前几步走法（多路预测）
    const predictions = [];
    const ttHit = ttProbe(hash, 0, -100000, 100000);
    if (ttHit?.move) predictions.push(ttHit.move);

    // 如无预测走法，用快速1层搜索找到
    if (predictions.length === 0) {
      bestMove(board, oppSide, 50, history);
      if (ponderAbort) return;
      const hit2 = ttProbe(hash, 0, -100000, 100000);
      if (hit2?.move) predictions.push(hit2.move);
    }
    if (predictions.length === 0) return;

    // 对最可能的对手走法，持续加深搜索我方应手
    const pred = predictions[0];
    const { board: nb, kingCaptured: kc } = applyMove(board, pred.srcCol, pred.srcRow, pred);
    if (kc) return;

    const aiSide = enemy(oppSide);
    const hist2 = history ? [...history, { board, turn: oppSide }] : [{ board, turn: oppSide }];

    // 反复用 sliceMs 时间片搜索，每次结果存入 TT 供后续加深
    while (!ponderAbort) {
      bestMove(nb, aiSide, sliceMs, hist2);
      if (ponderAbort) break;
      // 每轮之间让出主线程一帧
      break; // 同步版本：一次搜索后返回，由外层 setTimeout 循环调用
    }
  }

  return {
    bestMove, bestMoveAsync, clearTT, evaluate, quickEval, displayEval, ponder, ponderLoop, abortPonder,
    searchStats: () => ({depth:lastDepth,nodes}),
    _debugGenAll: genAll,
    _debugTacticalMoves: genTacticalMoves,
    _debugHashBoard: hashBoard,
  };
}

return {
  _urlParams, _LEVEL_ID, _AI_ON, _AI_TIME, _AI_STRENGTH, _MODE, _CLASSIC, COLS, CELL, W, H, TYPE, RED, enemy, _AI_SIDE, emptyBoard, initBoard, inBoard, inPalace, cloneBoard, generateMoves, genAll, canSplitPiece, canMergePiece, getDefaultMoveLayers, applyMove, findKing, assessKingDanger, wouldLeaveOwnerUnsafe, createAI, BLACK, ROWS, PAD, R
};
}
if (typeof module !== "undefined") module.exports = createXiangqi;

// Local file previews cannot import a separate worker script in many browsers.
// Package the same engine and message handler with a fixed configuration.
function startSearchWorker(query) {
  if (location.protocol !== 'file:') return new Worker('./assets/search-worker.js'+query);
  const body = [createXiangqi.toString(), installSearchHandler.toString(),
    'installSearchHandler(' + JSON.stringify(query) + ');'].join('\n');
  const url = URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
}
function installSearchHandler(query) {
  const ai = createXiangqi(query).createAI();
  self.onmessage = async ({data}) => {
    const {board,turn,time,history} = data;
    postMessage(await ai.bestMoveAsync(board,turn,time,history));
  };
}
