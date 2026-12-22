const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const run=require('../tournament/sprint.cjs');

test('本地试赛时钟、替换稿、截止收卷和换边积分',()=>{
  const work=path.join(__dirname,'../work');
  fs.mkdirSync(work,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(work,'sprint-test-'));
  const dir=path.join(tmp,'round');
  const ok=path.join(__dirname,'../tournament/starter.cjs');
  const bad=path.join(tmp,'bad.cjs');
  fs.writeFileSync(bad,'console.log("{}")');
  let tick=1730000000000;
  const cmd=(c,...args)=>run([c,dir,...args],()=>tick);
  cmd('start');
  cmd('submit','a',bad);
  cmd('submit','b',bad);
  assert.throws(()=>cmd('play'),/开发期/);
  tick+=3599999;
  cmd('submit','a',ok);
  tick++;
  assert.throws(()=>cmd('submit','b',ok),/已截止/);
  const rows=cmd('play');
  assert.equal(rows[0].id,'a');
  assert.equal(rows[0].points,2);
  assert.equal(rows[1].losses,2);
});
