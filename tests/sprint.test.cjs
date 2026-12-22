const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');

test('超时写入时只封截止前快照，取消、联网记录及同一目录重复参赛都不能进入赛程',async()=>{
  const root=path.resolve(__dirname,'..'),work=path.join(root,'work');
  fs.mkdirSync(work,{recursive:true});
  const dir=fs.mkdtempSync(path.join(work,'clock-test-'));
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
  assert.equal(read(file('sealed.json')).digest,digest(draft));
  assert.match(run(['league',contest,contest],1),/重复/);
  const b=path.join(dir,'other');
  fs.mkdirSync(b);
  write(path.join(b,'sealed.json'),{cancelled:true});
  assert.match(run(['league',contest,b],1),/取消/);
  write(file('network-violation.json'),{detected:stamp});
  assert.match(run(['league',contest,b],1),/外部网卡/);
});
