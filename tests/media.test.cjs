const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assets = path.resolve(__dirname, '../assets');
const script = (file) => fs.readFileSync(path.join(assets, file), 'utf8');
const clips = vm.runInNewContext(script('voice-book.js') + '\nVoiceBook;');
test('对白、字幕、三段配乐和插图一一对应', () => {
  const dir = path.join(assets, 'audio/voice');
  const files = fs.readdirSync(dir).sort();
  assert.deepEqual(
    files,
    Object.keys(clips)
      .map((k) => k + '.mp3')
      .sort(),
  );
  const pages = script('scene-sound.js') + script('story.js');
  for (const [key, [actor, text, mood, length]] of Object.entries(clips)) {
    assert.match(actor, /^[机心我教车马炮兵仕相帅]$/);
    assert.ok(text.length > 1 && mood && length > 0.34 && length < 15);
    assert.ok(fs.statSync(path.join(dir, key + '.mp3')).size > 4096);
    assert.ok(
      pages.includes("'" + key + "'") || /^(horse|rook|bishop|advisor|king|cannon|pawn)Call$/.test(key),
      key,
    );
  }
  for (const k of ['lantern', 'crossing', 'garden'])
    assert.ok(fs.statSync(path.join(assets, 'audio', k + '.mp3')).size > 100000);
  for (const k of ['champion-acts', 'ai-acts', 'coach'])
    assert.ok(fs.statSync(path.join(assets, 'story-art', 'q-' + k + '.webp')).size > 1024);
});

test('场景切换与悔棋时停止语音，离开旧页面后不再接话', () => {
  const timers = new Map();
  const active = [];
  let id = 0;
  class Speaker {
    constructor() {
      this.dataset = {};
      this.paused = true;
      active.push(this);
    }
    play() {
      this.paused = false;
      this.onplaying?.();
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    removeAttribute() {}
  }
  const ctx = vm.createContext({
    Audio: Speaker,
    localStorage: {
      getItem() {
        return null;
      },
    },
    window: { addEventListener() {} },
    document: {
      hidden: false,
      addEventListener(k, fn) {
        if (k === 'pointerdown') ctx.unlock = fn;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    soundOn: true,
    setTimeout(fn, ms) {
      timers.set(++id, { fn, ms });
      return id;
    },
    clearTimeout(i) {
      timers.delete(i);
    },
  });
  vm.runInContext(script('voice-book.js') + '\n' + script('scene-sound.js'), ctx);
  ctx.unlock();
  const call = (s) => vm.runInContext(s, ctx);
  call("SceneSound.replay({dataset:{cue:'pEight'},classList:{add(){},remove(){}}})");
  const old = active.at(-1);
  assert.match(old.src, /pEight/);
  assert.equal(old.paused, false);
  call("SceneSound.enter({id:'after-loss'})");
  assert.equal(old.paused, true);
  assert.equal(old.onended, null);
  call("SceneSound.replay({dataset:{cue:'myCheck'},classList:{add(){},remove(){}}})");
  call('SceneSound.reset()');
  assert.ok(active.filter((x) => x.src?.includes('voice')).every((x) => x.paused));
});
