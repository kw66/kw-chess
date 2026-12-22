// Local, trusted practice only. The organiser owns the clock and submissions.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {matchScores}=require('../assets/referee.js');
const digest=buf=>createHash('sha256').update(buf).digest('hex');
const write=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function run([command,folder,...args],now=Date.now) {
  if(!folder)throw Error('用法见 tournament/SPRINT.md');
  const root=path.resolve(folder);
  const meta=path.join(root,'round.json');
  const rules=()=>['../assets/engine.js','../assets/referee.js','duel.cjs'].map(
    name=>digest(fs.readFileSync(path.join(__dirname,name))));
  if(command==='start'){
    const [mode='kw',budget='3000']=args;
    if(!['kw','classic'].includes(mode)||!Number.isSafeInteger(+budget)||+budget<100||+budget>600000)throw Error('规则或每手时限无效');
    const start=now();
    fs.mkdirSync(root);
    write(meta,{start,deadline:start+3600000,mode,budget:+budget,rules:rules()});
    fs.mkdirSync(path.join(root,'entries'));
  }
  const round=read(meta);
  if(JSON.stringify(round.rules)!==JSON.stringify(rules()))throw Error('开赛后裁判或引擎有变动');
  const remain=()=>round.deadline-now();
  if(command==='start'||command==='status') {
    console.log('截止时间',new Date(round.deadline).toISOString(),'剩余秒数',Math.max(0,Math.ceil(remain()/1000)));
    return;
  }
  if(command==='submit'){
    const [id,source]=args;
    if(!/^[a-zA-Z0-9_-]{1,32}$/.test(id||'')||!source)throw Error('请提供选手编号和单文件程序路径');
    const ext=path.extname(source).toLowerCase();
    if(!['.cjs','.mjs','.js','.py'].includes(ext))throw Error('文件类型无效');
    if(remain()<=0)throw Error('提交已截止');
    const body=fs.readFileSync(source);
    const time=now();
    if(time>=round.deadline)throw Error('提交已截止');
    const dir=path.join(root,'entries',id.toLowerCase());
    fs.mkdirSync(dir,{recursive:true});
    const file=time+ext;
    fs.writeFileSync(path.join(dir,file),body,{flag:'wx'});
    write(path.join(dir,time+'.json'),{time,file,digest:digest(body)});
    console.log(id, '已收卷',digest(body).slice(0,12));
    return;
  }
  if(command!=='play')throw Error('支持 start、status、submit、play');
  if(remain()>0)throw Error('仍在开发期，请用 duel.cjs 自行练习');
  const entries=path.join(root,'entries');
  const ids=fs.readdirSync(entries).sort();
  if(ids.length<2)throw Error('至少需要两位选手');
  const bots=ids.map(id=>{
    const dir=path.join(entries,id);
    const record=fs.readdirSync(dir).filter(n=>/^\d+\.json$/.test(n)).sort().at(-1);
    const {file,time,digest:hash}=read(path.join(dir,record));
    const body=fs.readFileSync(path.join(dir,file));
    if(time>=round.deadline || time<round.start || hash!==digest(body))throw Error('提交校验失败 '+id);
    return {id,body,file:id+path.extname(file)};
  });
  const out=path.join(root,'results-'+now());
  fs.mkdirSync(out);
  for(const {body,file} of bots)fs.writeFileSync(path.join(out,file),body,{flag:'wx'});
  const rows=ids.map(id=>({id,wins:0,draws:0,losses:0,points:0}));
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
    const pair=[i,j], file=path.join(out,(i+1)+'-vs-'+(j+1)+'.json');
    execFileSync(process.execPath,[path.join(__dirname,'duel.cjs'),
      ...pair.map(k=>path.join(out,bots[k].file)),round.mode,String(round.budget),file],
      {stdio:'inherit',windowsHide:true});
    const {games}=read(file);
    for(const game of games)matchScores([game]).forEach((point,k)=>{
      const row=rows[pair[k]];
      row.points+=point;
      row[point===1?'wins':point?'draws':'losses']++;
    });
  }
  rows.sort((a,b)=>b.points-a.points);
  write(path.join(out,'standings.json'),rows);
  console.table(rows);
  return rows;
}
if(require.main===module)run(process.argv.slice(2));
module.exports=run;
