const {test}=require('node:test');
const assert=require('node:assert/strict');
const rules=require('../assets/engine.js')('?mode=kw');
const ai=rules.createAI();
function setup(str){
  const b=rules.emptyBoard();
  if(!str) return b;
  for(const [x,y,t,n] of str.split(' ')){
    const layer=Number(n)||1, type=t.toUpperCase();
    b[y][x]={owner:t===type?'red':'black',type,layer,upgraded:true,groups:[layer]};
  }
  return b;
}
function tactics(b) {
  const before=JSON.stringify(b);
  const list=ai._debugTacticalMoves(b,'red');
  assert.equal(JSON.stringify(b),before);
  return list;
}
test('仕相落空点的双杀纳入战术搜索，保留将帅最后一层',()=>{
  for(const [pos,type] of [['38A 36r 58c','A'],['29B 46r 57c','B']]){
    const b=setup('49K 30k '+pos);
    const m=tactics(b).find(m=>m.col===4&&m.row===7&&m.kind==='move');
    assert.ok(m,type);
    const after=rules.applyMove(b,m.srcCol,m.srcRow,m).board;
    assert.deepEqual(after.flat().filter(p=>p?.owner==='black').map(p=>p.type),['K']);
  }
  assert.equal(tactics(setup('49K 36k 38A')).some(m=>m.col===4&&m.row===7),false);
});
test('战术延伸只保留有净收益的连爆和冲撞',()=>{
  const has=(s,k)=>tactics(setup('49K 30k '+s)).some(m=>m.kind===k);
  assert.ok(has('34P 44p 55r','explode'));
  assert.ok(!has('34P 44p 55R','explode'));
  assert.ok(has('14R 34P 74h','charge'));
  assert.ok(!has('14R 34H 74p2','charge'));
});
test('七个图鉴练习按实际引擎结算，棋子与层数符合说明',()=>{
  const vm=require('node:vm');
  const src=require('node:fs').readFileSync(require.resolve('../assets/lessons.js'),'utf8');
  const {drills,drillPosition}=vm.runInNewContext(src+';({drills,drillPosition})',{
    createXiangqi:require('../assets/engine.js'),document:{addEventListener(){}}
  });
  const remaining={rook:'12R 62P',horse:'42H 23P',cannon:'22P 32B 62C',pawn:'',bishop:'32B 23P',advisor:'32A',king:'42K2'};
  for (const [key,result] of Object.entries(remaining)){
    const {board,col,row,moves}=drillPosition(key);
    const {target,kind}=drills[key];
    const m=moves.find(m=>String(m.col-1)+String(m.row-5)===target&&m.kind===kind);
    assert.ok(m,key);
    const after=rules.applyMove(board,col,row,m).board;
    const expected=result && result.split(' ').map(([x,y,...rest])=>
      String(+x+1)+String(+y+5)+rest.join('')).join(' ');
    assert.deepEqual(structuredClone(after),setup(expected),key);
  }
});

test('局势评估可脱离页面，开局和落子后均返回有效数值',()=>{
  const board=rules.initBoard();
  const m=rules.genAll(board,'red').find(m=>m.srcCol===1 && m.srcRow===9 && m.col===2 && m.row===7);
  assert.ok(Number.isFinite(ai.displayEval(board,'red')));
  assert.ok(Number.isFinite(ai.displayEval(rules.applyMove(board,1,9,m).board,'black')));
});
