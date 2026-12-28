'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function rosterPage() {
  const files = [];
  const ctx = vm.createContext({URLSearchParams, atob, performance, setTimeout, clearTimeout,
    createXiangqi:require('../assets/engine.js'),
    createBlobWorker(source){ return source; },
    document:{createElement:()=>({remove(){}}),head:{append(script){
      const name=script.src.split('?')[0];
      files.push(name);
      vm.runInContext(read(name),ctx,{filename:name});
      script.onload();
    }}}
  });
  const roster=vm.runInContext(read('assets/players/roster.js')+'\nChessRoster',ctx);
  return {ctx,roster,files};
}

test('争霸赛入口和说明不标赛季，观战与参赛入口分开', () => {
  const hall = read('assets/hall.js');
  assert.match(hall, /'arena','AI 棋圣争霸赛','自选对阵 · 现场解说'/);
  assert.match(read('assets/arena.js'), /下载参赛包/);
  for (const file of ['index.html', 'assets/hall.js', 'assets/arena.js', 'README.md', 'docs/balance.md']) {
    assert.doesNotMatch(read(file), /第[一二三四五六七八九十0-9]+(?:赛?季|届)|赛季/, file);
  }
});

test('四位棋手按需入席，剧情 AI 单列，同一棋手可以分执红黑', async () => {
  const {roster:r,files}=rosterPage();
  assert.deepEqual(Array.from(r.arena,p=>p.id),['astra','deepseek','doubao','opus','story']);
  assert.equal(r.list.length,4);
  assert.equal(r.get('story'),undefined);
  assert.equal(r.get('opus').edition,'Opus 5.6');
  assert.match(r.story.edition,/剧情 AI/);
  assert.equal(r.story.name,'大肥鱼');
  assert.deepEqual(Array.from(r.seats(r.list[1],r.list[1])),['DeepSeek 甲','DeepSeek 乙']);
  assert.equal(new Set(r.arena.map(p=>p.avatar)).size,5);
  for(const p of r.arena){
    assert.ok(fs.existsSync(path.join(root,p.avatar)));
    assert.ok(r.face(p).includes(p.avatar));
  }
  assert.equal(files.length,0);
  for(const name of ['story','../x','constructor','__proto__','file:///entry.js']){
    await assert.rejects(r.prepare(name),/未知棋手/);
    assert.throws(()=>r.worker(name));
  }
  assert.equal(files.length,0);
  await Promise.all([r.prepare('opus'),r.prepare('opus')]);
  assert.deepEqual(files,['./assets/players/s2-opus.js']);
  const shell=read('index.html');
  assert.match(shell,/assets\/arena\.js/);
  assert.doesNotMatch(shell,/assets\/players\/(?:s2-)?(?:astra|deepseek|doubao|opus)\.js/);
  assert.match(read('assets/hall.js'),/AI 棋圣争霸赛/);
});

test('四份浏览器程序只接收本局历史和合法候选，双边均可出手，不沿用旧版程序',async()=>{
  const {roster,files}=rosterPage();
  const make=require('../assets/engine.js');
  const {createMatch,findMoveIndex}=require('../assets/referee.js');
  const engine=make('?mode=kw');
  for(const p of roster.list){
    await roster.prepare(p.id);
    assert.ok(!fs.existsSync(path.join(root,'assets/players/'+p.id+'.js')));
    const code=roster.worker(p.id);
    assert.ok(code.includes(p.factory));
    for(const other of roster.list)if(other!==p)assert.ok(!code.includes(other.factory));
    const out=[];
    const env=vm.createContext({self:{},URLSearchParams,atob,performance,postMessage:v=>out.push(v)});
    vm.runInContext(code,env,{timeout:5000,filename:p.id});
    const m=createMatch(engine);
    for(const side of ['red','black']){
      const data=structuredClone({kind:'play',id:side,board:m.board,turn:side,played:m.moves,time:500});
      env.data=data;
      vm.runInContext('self.onmessage({data})',env,{timeout:5000});
      const reply=out.shift();
      assert.equal(reply.kind,'play',p.id+' '+side);
      assert.equal(reply.id,side);
      assert.equal(reply.stats.player,p.id);
      const idx=findMoveIndex(m.choices(),reply.move);
      assert.ok(idx>=0);
      m.play(idx);
    }
    env.self.onmessage({data:{id:1,kind:'play',played:[],until:1,time:500}});
    assert.equal(out.shift().kind,'failed');
  }
  assert.equal(files.length,4);
});

test('表演赛允许切换用时、暂停和导入，但不会把参赛代码放进棋谱',()=>{
  const src=read('assets/arena.js');
  assert.match(src,/class="arena-clock"/);
  assert.match(src,/prepareSeats\(true\)/);
  assert.match(src,/ai-chess-challenge\.zip/);
  assert.match(src,/对阵|自动换边/);
  assert.doesNotMatch(src,/eval\(|new Function\(|\.innerHTML\s*=\s*data\.|\.src\s*=\s*data\./);
  const board=read('index-legacy.html');
  assert.match(board,/if\(guestSeat\)return settle\(interrupted\(\),true\)/);
  assert.match(board,/!guestSeat && window.Worker/);
  assert.match(board,/s=>s\.played/);
  assert.match(board,/retry-guest/);
});

test('残局与复盘试走按实际模式加载内置 AI，不依赖参赛棋手', async () => {
  const shell = read('index.html');
  const files = Array.from(shell.matchAll(/<script src="\.\/([^"?]+)/g), m=>m[1]);
  const ctx = vm.createContext({URLSearchParams, atob, performance, document:{
    createElement:()=>({}),
    head:{append(script){
      vm.runInContext(read(script.src.split('?')[0]),ctx);
      script.onload();
    }}
  }});
  for (const name of ['engine','convoy','variation']) {
    const file='assets/'+name+'.js';
    assert.ok(files.includes(file));
    assert.doesNotMatch(read(file), /loadExhibitionAssets/);
    if(name!=='engine')assert.match(read(file),/loadSearchAssets\(e\._MODE\)/);
  }
  vm.runInContext(read('assets/engine.js'),ctx);
  for(const mode of ['kw','mixed','classic']){
    const e=ctx.createXiangqi('?mode='+mode);
    await ctx.loadSearchAssets(e._MODE);
    const ai=e.createAI();
    assert.equal(typeof ai.bestMoveAsync,'function');
    assert.equal(typeof ai.prepareEndgames,'function');
  }
});

test('浏览器按棋局加载对应模型，传统残局与科王残局互不阻塞', () => {
  const full = require('../assets/search-data.js')();
  const read = (name) => fs.readFileSync(require.resolve('../assets/' + name), 'utf8');
  for (const [mode, keys] of [
    ['kw', ['book', 'model', 'order', 'lastUnits', 'tables']],
    ['classic', ['book', 'model', 'order', 'classic', 'endings']],
    ['mixed', ['book', 'model', 'order', 'mixed', 'tables']],
  ]) {
    const ctx = vm.createContext({ URLSearchParams, self: {}, location: { search: '?mode=' + mode } });
    ctx.importScripts = (...names) => {
      for (const name of names) vm.runInContext(read(name.split('?')[0]), ctx);
    };
    vm.runInContext(read('search-worker.js'), ctx);
    const data = vm.runInContext('gameSearchData()', ctx);
    assert.deepEqual(Object.keys(data).sort(), keys.sort());
    for (const k of keys) assert.equal(JSON.stringify(data[k]) === JSON.stringify(full[k]), true, k);
    assert.equal(typeof ctx.self.onmessage, 'function');
  }
});

test('联网开局先载入搜索模型，进入后半盘再加载对应的残局库，最初创建的评估器仍可用', async () => {
  const make = require('../assets/engine.js');
  const full = require('../assets/search-data.js')();
  for (const [mode, keys] of [['classic',['endings']],['kw',['lastUnits','tables']],['mixed',['tables']]]) {
    const search = '?ai=1&mode='+mode+'&deferTables=1';
    const signals=[],files=[];
    const env = vm.createContext({ self:{}, location:{ search }, atob, performance, URLSearchParams, setTimeout, clearTimeout,
      postMessage:z=>signals.push(z) });
    env.importScripts=(...names)=>{
      for (const url of names) {
        const file=url.split('?')[0].replace(/^\.\//,'');
        files.push(file);
        vm.runInContext(read('assets/'+file),env);
      }
    };
    vm.runInContext(read('assets/search-worker.js'),env);
    const e=make(search);
    const initial=env.gameSearchData();
    for(const k of keys)assert.equal(initial[k],undefined);
    if(mode==='classic')assert.deepEqual(JSON.parse(JSON.stringify(initial.classic)),full.classic);
    const send=async board=>{
      signals.length=0;
      await env.self.onmessage({data:{kind:'play',id:1,board,turn:'red',time:95,history:[]}});
      const last=signals.at(-1);
      assert.equal(last.kind,'play');
      assert.ok(e.genAll(board,'red').some(q=>['srcRow','srcCol','row','col','layers','kind'].every(k=>q[k]===last.move[k])));
    };
    await send(e.initBoard());
    for(const k of keys)assert.equal(env.gameSearchData()[k],undefined);
    const b=e.initBoard();
    for(let i=0;i<10;i++)for(let j=0;j<9;j++)
      if(!['K','R','H'].includes(b[i][j]?.type))b[i][j]=null;
    await send(b);
    const once=files.length;
    await send(b);
    assert.equal(files.length,once);
    for(const k of keys)assert.equal(JSON.stringify(env.gameSearchData()[k])===JSON.stringify(full[k]),true,k);
  }
});
