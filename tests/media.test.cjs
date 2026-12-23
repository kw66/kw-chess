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
  const pages = script('booth.js') + script('match-cues.js') + script('scene-sound.js') + script('story.js') + script('chronicle.js') + script('lessons.js');
  for (const [key, [actor, text, mood, length]] of Object.entries(clips)) {
    assert.match(actor, /^[旁机心我裁]$/);
    assert.ok(text.length > 1 && mood && length > 0.34 && length < 15);
    assert.ok(fs.statSync(path.join(dir, key + '.mp3')).size > 4096);
    assert.ok(
      pages.includes("'" + key + "'") || /^(horse|rook|bishop|advisor|king|cannon|pawn)Call$/.test(key),
      key,
    );
  }
  for (const k of ['lantern', 'crossing', 'garden'])
    assert.ok(fs.statSync(path.join(assets, 'audio', k + '.mp3')).size > 100000);
  for (const k of ['champion-acts', 'ai-acts', 'chief'])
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
  call("SceneSound.perform('firstCup',null,null,false)");
  const old = active.at(-1);
  assert.match(old.src, /firstCup/);
  assert.equal(old.paused, false);
  call("SceneSound.enter({id:'after-loss'})");
  assert.equal(old.paused, true);
  assert.equal(old.onended, null);
  call("SceneSound.perform('myCheck',null,null,false)");
  call('SceneSound.reset()');
  assert.ok(active.filter((x) => x.src?.includes('voice')).every((x) => x.paused));

  // The reader owns the pause between lines. Completing a clip signals it
  // immediately, once, and leaving the scene cancels the next callback.
  let endings = 0;
  ctx.done = () => endings++;
  assert.ok(call("SceneSound.perform('challenge',null,done,false)"));
  const end = active.at(-1).onended;
  end();
  end();
  assert.equal(endings, 1);
  call("SceneSound.perform('aiMeet',null,done,false)");
  const stale = active.at(-1).onended;
  call('SceneSound.enter()');
  stale();
  assert.equal(endings, 1);
});

test('剧情十个场景的插画可用，按角色或按天生成的文件名也纳入美术清单', () => {
  const art = vm.runInNewContext(script('chronicle.js') + '\nChronicle.art');
  const scenes = Array.from({ length: 10 }, (_, i) => art(i + 1));
  const srcs = scenes.map((s) => path.basename(s.src));
  assert.equal(new Set(srcs).size, 10);
  const folder = path.join(assets, 'story-art');
  const available = fs.readdirSync(folder);
  for (const [i, scene] of scenes.entries()) {
    assert.ok(scene.place && scene.name && scene.alt);
    assert.ok(available.includes(srcs[i]), scene.src);
  }
  const sources = fs
    .readdirSync(assets)
    .filter((name) => /\.(js|css)$/.test(name))
    .map(script)
    .join('\n');
  const host = { addEventListener() {} };
  const cast = vm.runInNewContext(script('scene-sound.js') + '\nSceneSound', {
    window: host,
    document: host,
    VoiceBook: clips,
    localStorage: { getItem: () => null },
  });
  const faces = new Set();
  for (const [role, text, mood] of Object.values(clips)) {
    assert.doesNotMatch(text, /小鲸|小蓝鲸|AI 生成配音/);
    assert.doesNotMatch(cast.byline(role), /AI 生成配音/);
    if (role === '旁') continue;
    const html = cast.face(role, mood);
    assert.doesNotMatch(html, /undefined|NaN/);
    const src = html.match(/<img src="\.\/assets\/story-art\/([^"]+)"/)?.[1];
    assert.ok(available.includes(src), role);
    faces.add(src);
  }
  assert.equal(cast.byline('旁'), '旁白');
  assert.equal(cast.byline('心'), '八冠王 · 心声');
  assert.equal(cast.byline('机'), '大肥鱼');
  assert.equal((sources.match(/AI 生成配音/g) || []).length, 1);
  assert.match(script('story.js'), /class="cast-credit".+AI 生成配音/);
  assert.doesNotMatch(sources, /看演出|小鲸|小蓝鲸|view-cinema|data-film="view"/);
  for (const name of available) {
    assert.ok(sources.includes(name) || srcs.includes(name) || faces.has(name), name);
  }
});

test('离线和缺少 Web Audio 的浏览器都能播放独立棋盘音效，静音能截停尾音', () => {
  const events = [];
  class Player {
    play() {
      events.push(this);
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  }
  const board = fs.readdirSync(path.join(assets, 'audio/board'));
  const browser = vm.createContext({
    soundOn: true,
    Audio: Player,
    audioContext: undefined,
    SceneSound: { levels: { effects: 75 } },
    window: { location: { protocol: 'file:' }, addEventListener() {} },
    document: { hidden: false, addEventListener() {} },
  });
  const mixer = vm.runInContext(script('board-audio.js') + '\nBoardAudio;', browser);
  const keys = [
    'lift',
    'wood',
    'take',
    'hoof',
    'dash',
    'ram',
    'fire',
    'fuse',
    'blast',
    'blade',
    'quake',
    'stack',
    'join',
    'rise',
  ];
  for (const key of keys) mixer.play({ key });
  assert.deepEqual(board.sort(), keys.map((k) => k + '.mp3').sort());
  assert.deepEqual(
    events.map((p) => p.src),
    keys.map((k) => './assets/audio/board/' + k + '.mp3'),
  );
  assert.ok(events.every((p) => p.volume > 0 && p.volume <= 0.75));
  assert.ok(events.every((p) => fs.statSync(path.join(assets, '..', p.src)).size > 1024));
  browser.soundOn = false;
  mixer.sync();
  assert.ok(events.every((p) => p.paused));
  mixer.play({ key: 'wood' });
  browser.soundOn = true;
  browser.document.hidden = true;
  mixer.play({ key: 'take' });
  assert.equal(events.length, keys.length);
});
