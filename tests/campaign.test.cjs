'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const make = require('../assets/engine.js');

function worker(search, missing = false) {
  const loaded = [], messages = [];
  const ctx = vm.createContext({ self: {}, URLSearchParams, location: {search}, performance, atob,
    postMessage: z => messages.push(z) });
  function load(name) {
    const file = name.split('?')[0].replace(/^\.\//, '');
    loaded.push(file);
    if (missing && file.startsWith('campaign-')) throw Error('unavailable');
    vm.runInContext(fs.readFileSync(require.resolve('../assets/' + file),'utf8'), ctx);
  }
  ctx.importScripts = (...files) => files.forEach(load);
  load('search-worker.js');
  return { ctx, loaded, async send(kind) {
    const e = make(search), board = e.initBoard();
    await ctx.self.onmessage({data: {kind, board, turn:'red', id:2, history:[], time:100}});
    const last = messages.at(-1);
    assert.equal(last.kind,kind);
    assert.ok(e.genAll(board,'red').some(m => ['srcCol','srcRow','row','col','layers','kind'].every(k=>m[k]===last.move[k])));
    return last.stats;
  } };
}
const seven = 'rook,bishop,cannon,horse,advisor,pawn,king';
const final = '?mode=mixed&pu='+seven+'&au='+seven;
test('剧情按初始棋面加载单份棋力模型，指定位置未觉醒时使用混合模型', async () => {
  for(const [q,expected] of [['?mode=classic','classic'],['?mode=kw','awake'],['?mode=mixed&pu=rook','first'],['?mode=mixed&au=horse','solo'],['?mode=mixed&pu=horse','solo'],
    ['?mode=mixed&pu=rook,pawn&au=pawn','mixed'],['?mode=mixed&pu=horse,rook&au=rook','horse'],
    ['?mode=mixed&au=horse,rook&pu=rook','horse'],[final,'awake'],[final+'&phu=0_9','mixed']]){
    const w = worker(q);
    assert.deepEqual(w.loaded.filter(n=>n.startsWith('campaign-')),['campaign-pilot.js','campaign-'+expected+'.js']);
    const s = await w.send('play');
    assert.equal(s.reason,'campaign');
    assert.ok(s.nodes>0);
    assert.notEqual((await w.send('analyze')).reason,'campaign');
  }
});
test('缺少加速器或使用独立风格时仍能走棋', async () => {
  for(const [q,missing] of [['?mode=kw',true],['?mode=kw&exhibition=center',false]]){
    const w = worker(q,missing);
    assert.notEqual((await w.send('play')).reason,'campaign');
  }
});
test('对局按整叠将帅层数编码，非法返回不会越过公开棋规',()=>{
  const q='?mode=kw', w=worker(q);
  const e=make(q),b=e.initBoard(), ai=w.ctx.campaignComputer('kw');
  for(const n of [1,2,5,9,12,20,30]){
    const king=b[9][4]; king.groups=[n]; king.layer=n;
    ai.state(b);
    const data=new Uint8Array(ai.api.memory.buffer,ai.api.inputPtr(),90);
    assert.equal(data[85], n===1?1:28+n);
    ai.api.setup(0,0,200,100,1e20);
    assert.equal(ai.api.legal(),e.genAll(b,'red').length);
  }
  const legal=e.genAll(b,'red')[0];
  w.ctx.campaignComputer=()=>({choose:()=>({move:{row:-2,col:-1,srcRow:-2,srcCol:-1}})});
  const guarded=w.ctx.createCampaignPilot(e,{bestMove:()=>legal});
  assert.equal(guarded.bestMove(b,'red',100),legal);
});

test('车对单士按公开规则逐步兑现胜法，倒转阵营同样可用', async () => {
  const q = '?mode=kw', w = worker(q), e = make(q);
  Object.assign(w.ctx, { ReadableStream, Response, DecompressionStream });
  vm.runInContext(fs.readFileSync(require.resolve('../assets/campaign-rook.js'), 'utf8'), w.ctx);
  vm.runInContext(fs.readFileSync(require.resolve('../assets/campaign-duels.js'), 'utf8'), w.ctx);
  const machine = w.ctx.campaignComputer('kw');
  await Promise.all([machine.prepare(),machine.prepareDuels(),
    machine.arm([{type:'R',owner:'red',layer:1,upgraded:true},{type:'A',owner:'black',layer:1,upgraded:true}])]);
  const ai = w.ctx.createCampaignPilot(e, e.createAI());
  for (const side of ['red','black']) {
    let b = e.emptyBoard(), turn = side;
    const history = [];
    const other = e.enemy(side);
    for (const [x,y,t,owner] of [[4,1,'K',other],[3,5,'A',other],[5,9,'K',side],[1,2,'R',side]]) {
      b[side==='red'?y:9-y][x] = {type:t,owner,layer:1,groups:[1],upgraded:true};
    }
    const start = machine.probe(b,turn);
    assert.ok(start>2 && !(start&1));
    let result;
    for (let remaining=start>>1; remaining>0; --remaining) {
      const legal=e.genAll(b,turn);
      let move;
      if(turn===side) {
        move=await ai.bestMoveAsync(b,turn,500,history,undefined,{matchLimit:200});
        assert.equal(ai.searchStats().reason,'endgame');
        assert.ok(legal.some(a=>['srcCol','srcRow','col','row','kind','layers'].every(k=>a[k]===move[k])));
      } else {
        let distance=-1;
        for(const z of legal) {
          const reply=e.applyMove(b,z.srcCol,z.srcRow,z);
          if(reply.kingCaptured) {
            assert.equal(reply.kingCaptured,other);
            continue;
          }
          const value=machine.distance(reply.board,side);
          const d=value===512?machine.probe(reply.board,side):2*value;
          assert.ok(d>=2 && !(d&1) && (d>>1)<remaining);
          if(d>distance){distance=d;move=z;}
        }
      }
      assert.ok(move);
      result=e.applyMove(b,move.srcCol,move.srcRow,move);
      history.push({board:b,turn});
      if(result.kingCaptured)break;
      turn=e.enemy(turn);
      b=result.board;
    }
    assert.equal(result.kingCaptured,other);
    assert.ok(history.length<=start/2);
  }
});


test('续算时保留预判完成的深度，窗口不足时也不会用浅层覆盖', () => {
  const q='?mode=kw',w=worker(q),e=make(q),b=e.initBoard();
  const raw=w.ctx.campaignComputer('kw'),legal=e.genAll(b,'red');
  const first=raw.choose(b,'red',legal,[],5000,{nodes:12000,limit:200});
  assert.ok(first.depth>=2);
  const stats={depth:first.depth,score:first.score,reason:'campaign'};
  const carried={response:first.move,stats};
  const follow=raw.choose(b,'red',legal,[],5000,{nodes:1,limit:200,carried});
  assert.equal(follow.depth,first.depth);
  assert.equal(follow.resumedDepth,first.depth);
  assert.equal(follow.index,first.index);
  const reports=[];
  const last=raw.choose(b,'red',legal,[],5000,{nodes:80000,limit:200,carried,
    report:(move,s)=>reports.push(s.depth)});
  assert.ok(last.depth>=first.depth);
  assert.ok(reports.every(d=>d>first.depth));
  assert.equal(raw.choose(b,'red',legal,[],5000,{nodes:2000,limit:200}).resumedDepth,0);
});
test('棋盘相同但历史或手数规则不同，都不能套用预测的应手',async()=>{
  const q='?mode=kw',w=worker(q),e=make(q),b=e.initBoard(),messages=[];
  w.ctx.postMessage=data=>messages.push(data);
  const send=async data=>{
    await w.ctx.self.onmessage({data});
    return messages.at(-1);
  };
  for (const caseId of ['same','route','limit']){
    const f=await send({kind:'predict',id:1,board:b,turn:'red',history:[],matchLimit:200});
    assert.equal(f.kind,'forecast');
    const m=f.move,x=e.applyMove(b,m.srcCol,m.srcRow,m);
    const h=caseId==='route'?e.applyMove(b,0,9,e.genAll(b,'red').find(z=>z.srcCol===0&&z.srcRow===9)).board:b;
    const v=await send({kind:'play',id:2,time:170,board:x.board,turn:'black',
      history:[{board:h,turn:'red'}],matchLimit:caseId==='limit'?180:200});
    assert.equal(v.kind,'play');
    assert.equal(v.hit,caseId==='same');
    if(caseId==='same'){
      assert.equal(v.stats.resumedDepth,f.stats.depth);
      assert.ok(v.stats.depth>=v.stats.resumedDepth);
    }else assert.ok(!v.stats.resumedDepth);
  }
});


test('全觉醒搜索能在换子前查询已经随游戏提供的小残局，超出范围时留给搜索', async()=>{
  const q='?mode=kw',w=worker(q),e=make(q);
  Object.assign(w.ctx,{ReadableStream,Response,DecompressionStream});
  const m=w.ctx.campaignComputer('kw');
  const unit=(owner,type,n=1)=>({owner,type,layer:n,groups:[n],upgraded:true});
  const b=e.emptyBoard();
  b[9][4]=unit('red','K');
  b[0][4]=unit('black','K');
  b[2][4]=unit('red','H');
  m.state(b);
  assert.equal(m.api.probeDistance(0),512);
  await m.arm([b[2][4],unit('black','P'),unit('red','C')]);
  m.state(b);assert.equal(m.api.probeDistance(0),1);
  b[2][4]=unit('red','P',2);
  await m.arm([b[2][4],unit('black','R'),unit('black','H')]);
  m.state(b);assert.equal(m.api.probeDistance(0),1);
  b[0][4]=unit('black','K',5);m.state(b);
  assert.equal(m.api.probeDistance(0),512);
  b[0][4]=unit('black','K');b[2][4]=unit('red','H');
  b[2][4].upgraded=false;m.state(b);
  assert.equal(m.api.probeDistance(0),512);
});


test('车冲撞后将帅从宫外回到中线，换边和左右镜像仍能接上最短胜线', async () => {
  const q = '?mode=kw', w = worker(q), e = make(q);
  Object.assign(w.ctx, {ReadableStream, Response, DecompressionStream});
  for (const k of ['rook','duels']) {
    vm.runInContext(fs.readFileSync(require.resolve('../assets/campaign-'+k+'.js'), 'utf8'),w.ctx);
  }
  const oracle = w.ctx.campaignComputer('kw');
  await Promise.all([oracle.prepare(), oracle.prepareDuels()]);
  const ai = w.ctx.createCampaignPilot(e, e.createAI());
  for (const side of ['red','black']) for (const mirror of [false,true]) {
    const b = e.emptyBoard(), foe = e.enemy(side);
    for (const [x,y,t,o,n] of [[5,9,'K',side,2],[5,1,'R',side,1],[3,8,'K',foe,1],[4,5,'A',foe,1]]) {
      b[side==='black'?y:9-y][mirror?8-x:x] = {type:t,owner:o,layer:n,groups:[n],upgraded:true};
    }
    assert.equal(oracle.distance(b,side),7);
    const move = await ai.bestMoveAsync(b,side,1500,[],undefined,{matchLimit:200});
    const out = e.applyMove(b,move.srcCol,move.srcRow,move);
    assert.ok(!out.kingCaptured);
    assert.equal(ai.searchStats().reason,'endgame');
    assert.equal(oracle.distance(out.board,foe),-6);
    const stack = b[side==='black'?9:0][mirror?3:5];
    stack.layer=3; stack.groups=[3];
    assert.equal(oracle.distance(b,side),512);
    stack.layer=2; stack.groups=[2];stack.upgraded=false;
    assert.equal(oracle.distance(b,side),512);
  }
});


test('全觉醒按需创建备用引擎，普通落子不重复分配，分析仍使用独立引擎', async()=>{
  const q='?mode=kw', w=worker(q), e=make(q), b=e.initBoard();
  let count=0, reads=0;
  const ai=w.ctx.createCampaignPilot(e,()=>{
    count++;
    return {bestMoveAsync:async(board,turn,ms)=>{
      assert.ok(ms>0 && ms<=260);
      reads++;
      return e.genAll(board,turn).at(-1);
    },clearTT(){},searchStats(){return {reason:'standby'}}};
  });
  ai.clearTT();
  await ai.bestMoveAsync(b,'red',250);
  assert.equal(ai.searchStats().reason,'campaign');
  assert.equal(count,0);
  for(let i=0;i<2;i++) {
    const next=await ai.bestMoveAsync(b,'red',260,[],undefined,{analyze:true});
    assert.ok(next);
    assert.equal(ai.searchStats().reason,'standby');
  }
  assert.equal(count,1);assert.equal(reads,2);
});


test('剧情第 2 至 8 局的 448 种觉醒组合按开局分流，另查让魂局的双马',()=>{
  const w=worker('?mode=mixed&au=horse');
  const list=['king','rook','horse','cannon','bishop','advisor','pawn'];
  const names=mask=>list.filter((s,j)=>mask>>j&1).join(',');
  const count={solo:0,first:0,horse:0,mixed:0};
  for(let j=0;j<7;j++)for(let before=0;before<128;before++){
    if(before&(1<<j))continue;
    const day=2+before.toString(2).replace(/0/g,'').length;
    const next=before|(1<<j);
    const q='?mode=mixed&pu='+names(day%2?next:before)+'&au='+names(day%2?before:next);
    const expected=day===2?(j===2?'solo':'first'):(j===2?'horse':'mixed');
    const config=make(q);
    assert.equal(w.ctx.campaignVariant(config),expected,q);
    assert.deepEqual([...w.ctx.campaignParts('mixed',q)],['campaign-pilot','campaign-'+expected],q);
    count[expected]++;
  }
  assert.deepEqual(count,{solo:1,first:6,horse:63,mixed:378});
  for(const [disabled,expected]of [['','kw'],['1_9','mixed'],['7_9','mixed'],['1_9,7_9','horse'],['0_9,8_9','mixed']]){
    const q=final+'&phu='+disabled;
    assert.equal(w.ctx.campaignVariant(make(q)),expected,q);
  }
});

test('预测落空时丢弃旧搜索缓存，命中时继续上一层',async()=>{
  const search='?mode=kw',w=worker(search),e=make(search),b=e.initBoard();
  const player={resets:0,last:{},clearTT(){ this.resets++; },searchStats(){return this.last;},
    async bestMoveAsync(board,turn,ms,history,active,opts){
      this.last={reason:'campaign',depth:4,score:10,resumedDepth:opts.carried?4:0};
      return e.genAll(board,turn)[0];
    }};
  w.ctx.createCampaignPilot=()=>player;
  w.ctx.installSearchHandler(search);
  const messages=[];
  w.ctx.postMessage=d=>messages.push(d);
  const send=async data=>{await w.ctx.self.onmessage({data});return messages.at(-1)};
  for(const same of [true,false,true]){
    const f=await send({kind:'predict',id:3,board:b,turn:'red',history:[]});
    const m=same?f.move:e.genAll(b,'red').at(-1);
    const result=e.applyMove(b,m.srcCol,m.srcRow,m);
    const before=player.resets;
    const r=await send({kind:'play',id:4,time:200,history:[{board:b,turn:'red'}],board:result.board,turn:'black'});
    assert.equal(r.hit,same);
    assert.equal(r.stats.resumedDepth,same?4:0);
    assert.equal(player.resets-before,same?0:1);
  }
});


test('混合局先落子再分析，备用棋手只在首次分析时创建一次', async () => {
  for (const query of ['au=horse','pu=rook','pu=horse,advisor&au=advisor','pu=rook,pawn&au=pawn']) {
    const w=worker('?mode=mixed&'+query);
    const factory=w.ctx.createBoardSearch;
    let calls=0;
    w.ctx.createBoardSearch=(...args) => { calls++; return factory(...args); };
    assert.equal((await w.send('play')).reason,'campaign');
    assert.equal(calls,0);
    for (let i=0;i<2;i++) assert.notEqual((await w.send('analyze')).reason,'campaign');
    assert.equal(calls,1);
  }
});

test('按开局精简输入后，普通棋局和马魂开局只接受各自可达的棋子状态', () => {
  for (const [query, mode] of [['?mode=classic', 'classic'], ['?mode=mixed&au=horse', 'mixed']]) {
    const { ctx } = worker(query);
    const machine = ctx.campaignComputer(mode);
    const rules = make(query);
    const board = rules.initBoard();
    assert.equal(machine.accepts(board), true);
    const horse = board[0][1];
    if (mode === 'mixed') {
      const stack = rules.genAll(board, 'black').find(x => x.kind === 'stack' && x.srcCol === 1);
      assert.ok(stack);
      const next = rules.applyMove(board, stack.srcCol, stack.srcRow, stack).board;
      assert.equal(machine.accepts(next), true);
      const merge = rules.genAll(next, 'black').find(x => x.kind === 'merge');
      assert.ok(merge);
      assert.equal(machine.accepts(rules.applyMove(next, merge.srcCol, merge.srcRow, merge).board), true);
    } else {
      horse.upgraded = true;
      assert.equal(machine.accepts(board), false);
      horse.upgraded = false;
    }
    board[0][4].upgraded = true;
    assert.equal(machine.accepts(board), false);
  }
});
