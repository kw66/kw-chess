// Local referee for trusted submissions. No shell, clean process for every decision.
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const createXiangqi = require('../assets/engine.js');
const {createMatch,matchScores} = require('../assets/referee.js');
const [a,b,mode='kw',budget='3000',out='duel-'+Date.now()+'.json'] = process.argv.slice(2);
const timeout=Number(budget);
if (!a || !b || !['kw','classic'].includes(mode) || !Number.isSafeInteger(timeout) || timeout<100 || timeout>600000)
  throw Error('node tournament/duel.cjs A.cjs B.cjs [kw|classic] [100..600000 ms] [out.json]');
const bots=[a,b].map(file=>fs.realpathSync(file));
if (!bots.every(p=>/\.(cjs|mjs|js|py)$/i.test(p))) throw Error('仅支持 Node.js 或 Python 棋手');
if (fs.existsSync(out)) throw Error('棋谱已存在，请指定新文件名');
const players=bots.map(p=>path.basename(p).slice(0,48));
const rules=createXiangqi('?mode='+mode);
const games=[];
for (const red of [0,1]) {
  const match=createMatch(rules);
  while (!match.result) {
    const bot=bots[match.turn==='red'?red:1-red];
    const input=JSON.stringify({
      mode,timeout,turn:match.turn,board:match.board,history:match.moves,choices:match.choices()
    })+'\n';
    const result=spawnSync(bot.endsWith('.py')?'python':process.execPath,[bot],{
      input,encoding:'utf8',timeout,killSignal:'SIGKILL',windowsHide:true,maxBuffer:65536
    });
    if(result.error || result.status!==0){
      console.error(path.basename(bot),result.error?.message||result.stderr.slice(0,400));
      match.lose(result.error?.code==='ETIMEDOUT'?'超时':'程序错误');
    } else {
      try { const decision=JSON.parse(result.stdout); match.play(decision?.index); }
      catch { match.lose('非法着法'); }
    }
  }
  games.push(match.record(red,1-red));
  console.log('第'+games.length+'局',players[red]+' 执红',match.moves.length+' 手',match.result);
}
const scores=matchScores(games);
fs.writeFileSync(out,JSON.stringify({format:'kw-duel-1',mode,timeout,players,games,scores},null,2),{flag:'wx'});
console.log(players[0],scores.join(' : '),players[1],out);
