// Shared match protocol. Bots select a move by index, never supply a replacement board.
function createMatch(engine, limit = engine.matchLimit ?? 200) {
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
      // Finish the decisive round even on the last allowed ply. A threat alone
      // never removes a king or prevents the other side from playing a move.
      const lost = sim.kingCaptured;
      if (lost === 'draw') {
        result = {winner:null,reason:'双王同归'};
      } else {
        const took = lost === turn;
        const reason = sim.kingEffect === 'charge' ? (took ? '冲撞杀王' : '冲撞失将') :
          sim.kingEffect === 'wave' ? '波动杀王' :
          sim.kingEffect === 'explode' ? (took ? '爆炸杀王' : '爆炸失将') :
          (took ? '吃将' : '失将');
        result = {winner:engine.enemy(lost),reason};
      }
      if (sim.explosionRound) result.explosionRound = sim.explosionRound;
    } else if (!choices().length) {
      if (engine.rulesVersion === 'legacy') lose('无子可动');
      else result = {winner:null,reason:'无子可动'};
    } else if (count() >= 3) result = {winner:null,reason:'三次重复'};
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

function matchScores(games) {
  const scores=[0,0];
  for (const {red,black,result} of games) {
    if (!result) continue;
    if (result.winner===null) { scores[0]+=.5; scores[1]+=.5; }
    else scores[result.winner==='red'?red:black]++;
  }
  return scores;
}
if (typeof module!=='undefined') module.exports={createMatch,findMoveIndex,matchScores};
