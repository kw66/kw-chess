const {mode,turn,board,choices}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const engine=require('../assets/engine.js')('?mode='+mode);
const {chooseBaseline}=require('../assets/referee.js');
console.log(JSON.stringify({index:chooseBaseline(engine,board,turn,choices,'center')}));
