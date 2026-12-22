// Shared match protocol. Bots select a move by index, never supply a replacement board.
function createMatch(engine, limit = 160) {
  const positions = new Map();
  const moves = [], history = [];
  let board = engine.initBoard(), turn = 'red', result = null;
  function count() {
    const key = turn + JSON.stringify(board.map(row => row.map(p =>
      p && [p.owner,p.type,p.upgraded,p.layer,p.groups])));
    const n = (positions.get(key) || 0) + 1;
    positions.set(key,n);
    return n;
  }
  count();
  function choices() {
    return result ? [] : engine.genAll(board,turn);
  }
  function lose(reason) {
    if (!result) result = {winner:engine.enemy(turn),reason};
  }
  function play(index) {
    if (result) throw Error('对局已结束');
    const m = Number.isInteger(index) && choices()[index];
    if (!m) return lose('非法着法');
    const sim = engine.applyMove(board,m.srcCol,m.srcRow,m);
    history.push({board,turn});
    moves.push(m);
    board = sim.board;
    turn = engine.enemy(turn);
    if (sim.kingCaptured) {
      result = sim.kingCaptured === 'draw' ? {winner:null,reason:'双王同归'} :
        {winner:engine.enemy(sim.kingCaptured),reason:sim.kingCaptured===turn?'吃将':'失将'};
    } else if (!choices().length) lose('无子可动');
    else if (count() >= 3) result = {winner:null,reason:'三次重复'};
    else if (moves.length >= limit) result = {winner:null,reason:'达到手数上限'};
  }
  return {
    get board(){return board},get turn(){return turn},get result(){return result},
    choices,play,lose,history,moves,
    record(red,black){ return {red,black,moves:[...moves],result}; }
  };
}

function findMoveIndex(list,move) {
  return list.findIndex(m => ['srcCol','srcRow','col','row','kind','layers'].every(k => m[k] === move?.[k]));
}

// Lightweight baseline with immediate captures and a positional or material preference.
function chooseBaseline(engine,board,turn,list,style='attack') {
  const value = {R:900,H:700,C:700,B:340,A:340,P:140,K:1800};
  let best = -Infinity, pick = 0;
  for (const [i,m] of list.entries()) {
    const sim = engine.applyMove(board,m.srcCol,m.srcRow,m);
    if (sim.kingCaptured === engine.enemy(turn)) return i;
    let score = engine.wouldLeaveOwnerUnsafe(sim.board,turn,sim.kingCaptured) ? -1e6 : 0;
    for (const row of sim.board) for (const p of row) {
      if (p) score += (p.owner===turn ? 1 : -1)*p.layer*value[p.type];
    }
    const king = engine.findKing(sim.board,engine.enemy(turn));
    const distance = king ? Math.abs(m.col-king.col)+Math.abs(m.row-king.row) : 0;
    score += style==='attack' ? 14-distance : (m.kind==='stack'?80:0)-Math.abs(m.col-4);
    if (score>best) { best=score; pick=i; }
  }
  return pick;
}

function matchScores(games) {
  const scores=[0,0];
  for (const {red,black,result} of games) {
    if (!result) continue;
    if (result.winner===null) { scores[0]+=.5; scores[1]+=.5; }
    else scores[result.winner==='red'?red:black]++;
  }
  return scores;
}
if (typeof module!=='undefined') module.exports={createMatch,findMoveIndex,chooseBaseline,matchScores};
