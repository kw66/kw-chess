const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

test('外部程序双局换边，超时与非法着法按局判负，禁止覆盖棋谱',t=>{
  const root=path.resolve(__dirname,'..');
  const work=path.join(root,'work');
  fs.mkdirSync(work,{recursive:true});
  const dir=fs.mkdtempSync(path.join(work,'referee-'));
  const slow=path.join(dir,'slow.cjs'),bad=path.join(dir,'bad.cjs'),out=path.join(dir,'pair.json');
  fs.writeFileSync(slow,'setTimeout(()=>{},3000)');
  fs.writeFileSync(bad,'console.log(JSON.stringify({index:-2}))');
  t.after(()=>{
    for(const file of [slow,bad,out]) if(fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  const run=()=>execFileSync(process.execPath,['tournament/duel.cjs',slow,bad,'kw','700',out],
    {cwd:root,stdio:'pipe',timeout:9000,windowsHide:true});
  run();
  const record=JSON.parse(fs.readFileSync(out));
  assert.deepEqual(record.games.map(g=>g.red),[0,1]);
  assert.deepEqual(record.games.map(g=>g.result.reason),['超时','非法着法']);
  assert.deepEqual(record.scores,[1,1]);
  assert.throws(run,/棋谱已存在/);
  assert.deepEqual(JSON.parse(fs.readFileSync(out)),record);
});
