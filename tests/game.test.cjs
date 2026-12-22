const test = require('node:test');
const assert = require('node:assert/strict');
const createXiangqi = require('../assets/engine.js');
const {createMatch,matchScores,findMoveIndex} = require('../assets/referee.js');
const kw=createXiangqi(), classic=createXiangqi('?mode=classic');
const piece=(type,owner='red',layer=1,upgraded=true)=>({type,owner,layer,groups:[layer],upgraded});
function move(engine,b,x,y,c,r,kind,layers=1) {
  const m=engine.generateMoves(b,x,y).find(m=>m.col===c&&m.row===r&&m.kind===kind);
  assert.ok(m,kind);
  const before=JSON.stringify(b);
  const sim=engine.applyMove(b,x,y,{...m,layers});
  assert.equal(JSON.stringify(b),before,'simulation must not mutate the input');
  return sim;
}
test('传统开局与混合觉醒按阵营区分',()=>{
  assert.equal(createMatch(classic).choices().length,44);
  const b=createXiangqi('?mode=mixed&pu=horse&au=pawn&phu=1_9').initBoard();
  assert.equal(b[9][1].upgraded,false);
  assert.equal(b[9][7].upgraded,true);
  assert.equal(b[0][1].upgraded,false);
  assert.equal(b[3][0].upgraded,true);
});
test('车拆出一层冲撞，原位仍留一层，友兵吃卒',()=>{
  const b=kw.emptyBoard();
  b[3][0]=piece('R','red',2);b[3][2]=piece('P');b[3][6]=piece('P','black');
  const {board}=move(kw,b,0,3,2,3,'charge');
  assert.deepEqual(board[3][0].groups,[1]);
  assert.equal(board[3][1].layer,1);
  assert.equal(board[3][6].owner,'red');
  assert.equal(board[3][2],null);
});
test('借友马、借友兵都能连跳，炮架必须连续',()=>{
  const b=kw.emptyBoard();b[3][0]=piece('H');b[2][4]=piece('P','black');
  for (const t of ['H','P']) {b[3][2]=piece(t);move(kw,b,0,3,4,2,'eat');}
  b[3][0]=piece('C');b[3][3]=piece('B');b[3][6]=piece('P','black');
  move(kw,b,0,3,6,3,'eat');
  b[3][3]=null;b[3][4]=piece('B');
  assert.ok(!kw.generateMoves(b,0,3).some(m=>m.col===6&&m.row===3));
});
test('连爆伤友军，波动免伤友军，两者都能杀王',()=>{
  const b=kw.emptyBoard();b[3][3]=piece('P');b[4][4]=piece('P','black');b[5][5]=piece('R');b[4][5]=piece('K','black');
  const sim=move(kw,b,3,3,3,3,'explode');
  assert.equal(sim.board[5][5],null);
  assert.equal(sim.board[4][5],null);
  assert.equal(sim.kingCaptured,'black');
  assert.equal(sim.explosionRound,2);
  const c=kw.emptyBoard();c[5][1]=piece('B');c[3][4]=piece('K','black');c[2][3]=piece('R');c[3][2]=piece('H','black');
  const wave=move(kw,c,1,5,3,3,'move').board;
  assert.equal(wave[3][4],null);assert.equal(wave[2][3].type,'R');assert.equal(wave[3][2],null);
});
test('叠层、合体和层数差结算',()=>{
  const b=kw.emptyBoard(); b[5][2]=piece('R'); b[5][4]=piece('R'); b[5][6]=piece('C','black',2);
  const stacked=move(kw,b,2,5,4,5,'stack').board;
  assert.deepEqual(stacked[5][4].groups,[1,1]);
  const weak=move(kw,stacked,4,5,6,5,'eat').board;
  assert.equal(weak[5][6].layer,1);
  assert.equal(weak[5][4].layer,1);
  const merged=kw.applyMove(stacked,4,5,{kind:'merge',col:4,row:5}).board;
  assert.deepEqual(merged[5][4].groups,[2]);
  assert.deepEqual(move(kw,merged,4,5,6,5,'eat',2).board[5][6],piece('R','red',2));
});
test('将帅照面只能远吃未觉醒的王，AI 不漏一步胜',async()=>{
  for (const e of [classic,kw]) {
    const b=e.emptyBoard();
    b[9][4]=piece('K','red',1,e===kw);b[0][4]=piece('K','black',1,false);
    const m=await e.createAI().bestMoveAsync(b,'red',100,[]);
    assert.equal(e.applyMove(b,m.srcCol,m.srcRow,m).kingCaptured,'black');
    b[0][4].upgraded=true;
    assert.equal(e.generateMoves(b,4,9).some(m=>m.row===0),false);
  }
});
test('将军时 AI 找到安全应手',async()=>{
  const b=classic.emptyBoard();
  b[9][4]=piece('K','red',1,false);b[0][3]=piece('K','black',1,false);b[5][4]=piece('R','black',1,false);
  const m=await classic.createAI().bestMoveAsync(b,'red',250,[]);
  assert.equal(classic.wouldLeaveOwnerUnsafe(classic.applyMove(b,m.srcCol,m.srcRow,m).board,'red'),false);
});
test('第三次重复、手数上限、非法输入和换色积分',()=>{
  const m=createMatch(classic);
  for(let n=0;n<2;n++) for(const [x,y,u,v] of [[1,9,2,7],[1,0,2,2],[2,7,1,9],[2,2,1,0]]){
    m.play(m.choices().findIndex(a=>a.srcCol===x&&a.srcRow===y&&a.col===u&&a.row===v));
  }
  assert.equal(m.result.reason,'三次重复');
  const short=createMatch(kw,1); short.play(0); assert.equal(short.result.reason,'达到手数上限');
  const bad=createMatch(kw); bad.play(-1); assert.equal(bad.result.winner,'black');
  assert.deepEqual(matchScores([m.record(0,1),bad.record(1,0)]),[1.5,.5]);
});
test('两种规则的游戏 AI 对局均能从零逐手还原',()=>{
  for(const e of [classic,kw]){
    const m=createMatch(e), copy=createMatch(e);
    const ai=e.createAI();
    while(!m.result) {
      const move=ai.bestMove(m.board,m.turn,3000,m.history,{nodes:1024,matchLimit:e.matchLimit});
      m.play(findMoveIndex(m.choices(),move));
    }
    for(const move of m.moves) copy.play(findMoveIndex(copy.choices(),move));
    assert.deepEqual(copy.result,m.result);
    assert.deepEqual(copy.board,m.board);
  }
});
test('将帅被友车推出撞上厚叠时，失将即判负',()=>{
  const b=kw.emptyBoard();
  b[9][0]=piece('R'); b[9][4]=piece('K'); b[9][8]=piece('P','black',2);
  const sim=move(kw,b,0,9,4,9,'charge');
  assert.equal(sim.kingCaptured,'red');
  assert.equal(sim.board[9][8].layer,1);
});
test('觉醒仕的斜线光波只打敌子，王吃子长一层',()=>{
  const b=kw.emptyBoard();
  b[5][2]=piece('A'); b[3][2]=piece('P','black');b[3][4]=piece('C');
  const wave=move(kw,b,2,5,3,4,'move').board;
  assert.equal(wave[3][2],null);assert.equal(wave[3][4].type,'C');
  b[9][4]=piece('K');b[8][5]=piece('P','black');
  const king=move(kw,b,4,9,5,8,'eat').board[8][5];
  assert.equal(king.layer,2);assert.deepEqual(king.groups,[2]);
});
