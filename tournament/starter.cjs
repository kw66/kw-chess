// Self-contained example. Read one position, choose one legal index and exit.
const {board,choices}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const value={K:100000,R:9,H:8,C:8,B:4,A:4,P:1};
function score(m) {
  const target=board[m.row][m.col];
  if(m.kind==='eat' && m.layers>=target.layer)return value[target.type]*target.layer;
  if(m.kind==='move')return 0.1-0.01*Math.abs(m.col-4);
  return 0;
}
let index=0;
for(let i=1;i<choices.length;i++)if(score(choices[i])>score(choices[index]))index=i;
console.log(JSON.stringify({index}));
