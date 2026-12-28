const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const fixtureWork = require('./fixture-work.cjs');

test('公开包计时边界和提示一致，提前结束须继续原场，重开助手不重置时间', async () => {
  const root=path.resolve(__dirname,'..'),dir=fixtureWork('clock-test-');
  execFileSync('python',['-m','zipfile','-e',path.join(root,'assets/ai-chess-challenge.zip'),dir]);
  const m=await import(pathToFileURL(path.join(dir,'match.mjs')));
  const start=Date.now()-1996000;
  const round={start,deadline:start+3600000,identity:['clock','test','fixture'],version:m.version};
  assert.equal(m.developmentMs,3600000);
  assert.equal(m.submitWindowMs,300000);
  for (const [elapsed,phase,left] of [
    [0,'develop',3600],[1996000,'develop',1604],[3299999,'develop',301],
    [3300000,'submit',300],[3599999,'submit',1],[3600000,'closed',0],
  ]) {
    const time=m.developmentClock(round,start+elapsed);
    assert.equal(time.phase,phase);
    assert.equal(time.remainingSeconds,left);
    assert.match(m.clockLine(round,start+elapsed),phase==='develop'?/禁止提前结束/:phase==='submit'?/可以交卷/:/停止开发/);
  }
  assert.throws(()=>m.developmentClock({...round,deadline:round.deadline+1}),/计时记录/);
  const run=(...args)=>spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',timeout:6000});
  assert.match(run('assistant.mjs','status').stdout,/未开赛/);
  assert.ok(!fs.existsSync(m.contest));
  fs.mkdirSync(m.contest);
  const file=path.join(m.contest,'round.json');
  m.write(file,round);
  const again=run('assistant.mjs','start','new','new','new');
  assert.equal(again.status,0);
  assert.match(again.stdout,/原始截止时间/);
  assert.match(again.stdout,/禁止提前结束/);
  assert.deepEqual(m.read(file),round);
  const early=run('challenge.mjs','submit');
  assert.notEqual(early.status,0);
  assert.match(early.stderr,/最后 5 分钟/);
  assert.match(run('practice.mjs','--check').stdout,/裁判计时/);
  assert.ok(!fs.existsSync(path.join(m.contest,'sealed.json')));
});

test('只封截止前快照，取消和联网拒绝打包，选手包不提供赛程',async()=>{
  const root=path.resolve(__dirname,'..');
  const dir=fixtureWork('clock-test-');
  execFileSync('python',['-m','zipfile','-e',path.join(root,'assets/ai-chess-challenge.zip'),dir]);
  const {version,contest,write,read,digest,stage}=await import(pathToFileURL(path.join(dir,'match.mjs')));
  const run=(args,code)=>{
    const p=spawnSync(process.execPath,['challenge.mjs',...args],{cwd:dir,encoding:'utf8',timeout:4000});
    assert.equal(p.status,code,p.stdout+p.stderr);
    return p.stdout+p.stderr;
  };
  const file=name=>path.join(contest,name);
  const stamp=Date.now()-120000, draft='console.log(\'{"index":0}\')';
  stage(file('submission'),'strategy.cjs','late edit');
  write(file('round.json'),{identity:['test','isolated','test'],version,start:stamp-3599999,deadline:stamp+1});
  write(file('draft.json'),{code:draft,stamp});
  run(['timer'],0);
  const pack=()=>spawnSync(process.execPath,['assistant.mjs'],{cwd:dir,encoding:'utf8',timeout:8000});
  assert.equal(pack().status,0);
  assert.equal(read(file('sealed.json')).digest,digest(draft));
  assert.match(run(['league',contest,contest],1),/doctor.*play.*status.*submit.*stop/);
  assert.ok(!fs.existsSync(path.join(dir,'league')));
  const sealed=read(file('sealed.json'));
  for(const [patch,msg] of [
    [{cancelled:true},/取消/],
    [{submitted:Date.now()+10000},/终稿/],
    [{stamp:stamp+2},/终稿/],
    [{version:'old'},/终稿/],
    [{identity:['other','test','test']},/终稿/],
  ]){
    fs.writeFileSync(file('sealed.json'),JSON.stringify({...sealed,...patch}));
    assert.match(pack().stderr,msg);
  }
  fs.writeFileSync(file('sealed.json'),JSON.stringify(sealed));
  write(file('network-violation.json'),{detected:stamp});
  assert.match(pack().stderr,/外部网卡/);
});


test('截止前写到一半的文件不覆盖上一份完整快照，检查语法时不会执行代码', async()=>{
  const root=path.resolve(__dirname,'..');
  const dir=fixtureWork('snapshot-test-');
  execFileSync('python',['-m','zipfile','-e',path.join(root,'assets/ai-chess-challenge.zip'),dir]);
  const {version,contest,stage,read,write}=await import(pathToFileURL(path.join(dir,'match.mjs')));
  const run=(...args)=>execFileSync(process.execPath,['challenge.mjs',...args],{cwd:dir,encoding:'utf8',timeout:8000});
  const stamp=Date.now()-9000,meta=path.join(contest,'round.json');
  const source=stage(path.join(contest,'submission'),'strategy.cjs','const choose = (');
  fs.utimesSync(source,stamp/1000,stamp/1000);
  const identity=['timer','harness','test'];
  write(meta,{version,identity,start:stamp-3400000,deadline:stamp+200000});
  assert.match(run('status'),/收卷进程未更新/);
  assert.match(run('status'),/语法/);
  const code='#!/usr/bin/env node\nthrow Error("must not execute at submission");';
  write(path.join(contest,'draft.json'),{stamp:stamp-3000,code});
  fs.writeFileSync(meta,JSON.stringify({identity,version,start:stamp-3597000,deadline:stamp+3000}));
  run('timer');
  const end=read(path.join(contest,'sealed.json'));
  assert.equal(end.code,code);
  assert.equal(end.recovered,true);
  assert.match(run('status'),/已回退/);
});
