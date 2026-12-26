'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('旧赛棋手已从自由对弈和游戏注册表撤下，剧情角色保留', () => {
  const context = vm.createContext({});
  vm.runInContext(read('assets/players/roster.js'), context);
  const roster = vm.runInContext('ChessRoster', context);
  assert.deepEqual(Object.keys(roster).sort(), ['face', 'house']);
  assert.equal(typeof roster.worker, 'undefined');
  assert.equal(typeof roster.prepare, 'undefined');
  assert.equal(roster.house.name, '弈衡');
  assert.match(roster.face(roster.house), /q-jade-king\.webp/);
  assert.ok(fs.existsSync(path.join(root, 'assets/story-art/q-ai.webp')));
});

test('旧比赛页面、执行代码和角色头像不再随游戏发布', () => {
  const shell = read('index.html');
  const hall = read('assets/hall.js');
  const board = read('index-legacy.html');
  assert.doesNotMatch(shell, /assets\/arena\.js|assets\/players\/(astra|deepseek|doubao|opus)\.(js|webp)/);
  assert.doesNotMatch(hall, /AI 棋圣争霸赛|showArena\(|case 'arena'/);
  assert.doesNotMatch(board, /assets\/players\/(astra|deepseek|doubao|opus)\.js/);
  assert.doesNotMatch(board, /guestAssets|retry-guest|guestError|assets\/players\//);
  assert.equal(fs.existsSync(path.join(root, 'assets/arena.js')), false);
  for (const id of ['astra', 'deepseek', 'doubao', 'opus']) {
    assert.equal(fs.existsSync(path.join(root, `assets/players/${id}.js`)), false);
    assert.equal(fs.existsSync(path.join(root, `assets/players/${id}.webp`)), false);
  }
});

test('残局与复盘试走按实际模式加载内置 AI，首页不引用观战脚本', async () => {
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
