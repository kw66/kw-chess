// 只校验输入输出。请自行实现走法选择，保留函数接口即可使用快速练习。
function choose(input) {
  if (!input.choices.length) throw Error('没有候选着法');
  return { index: 0 };
}
module.exports = choose;
if (require.main === module) {
  const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  process.stdout.write(JSON.stringify(choose(input)));
}
