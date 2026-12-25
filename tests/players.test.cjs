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
  assert.equal(roster.list.length, 0);
  assert.equal(roster.get('astra'), undefined);
  assert.equal(roster.get('deepseek'), undefined);
  assert.equal(roster.get('doubao'), undefined);
  assert.equal(roster.get('opus'), undefined);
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
  assert.match(board, /Contest-derived guests have been withdrawn/);
  assert.equal(fs.existsSync(path.join(root, 'assets/arena.js')), false);
  for (const id of ['astra', 'deepseek', 'doubao', 'opus']) {
    assert.equal(fs.existsSync(path.join(root, `assets/players/${id}.js`)), false);
    assert.equal(fs.existsSync(path.join(root, `assets/players/${id}.webp`)), false);
  }
});

test('旧自由对弈存档会被清理，弈衡与剧情模式仍可用', () => {
  const hall = read('assets/hall.js');
  const shell = read('index.html');
  assert.match(hall, /if\(v\?\.guest\)\{localStorage\.removeItem\(freeKey\);return;\}/);
  assert.match(hall, /\['practice','自由对弈'/);
  assert.match(hall, /\['story',/);
  assert.doesNotMatch(shell, /AI 棋圣争霸赛/);
});
