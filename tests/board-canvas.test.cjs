'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/board-fx.js'), 'utf8');

function canvas() {
  const c = new EventTarget();
  const g = {
    isContextLost: () => !!c.lost,
    setTransform(a,b,c,d,e,f) { this.matrix = {a,b,c,d,e,f}; },
    getTransform() { return this.matrix; },
    clearRect(...rect) { this.cleared = rect; },
  };
  Object.assign(c, {
    width:1200, height:1328, style:{}, setAttribute(){}, after(){},
    getContext:()=>g,
    reset() { g.setTransform(1,0,0,1,0,0); },
    lose() { c.lost=true; c.reset(); c.dispatchEvent(new Event('contextlost')); },
    restore() { c.lost=false; c.dispatchEvent(new Event('contextrestored')); },
  });
  c.reset();
  return c;
}

function scene() {
  const surface = canvas(), overlay = canvas(), frames = [];
  const { watchBoardCanvas, boardEffects } = vm.runInNewContext(source + '\n({watchBoardCanvas,boardEffects})', {
    document:{createElement:()=>overlay},
    requestAnimationFrame:fn=>frames.push(fn), cancelAnimationFrame(){},
  });
  const fx = boardEffects(surface, null, null, 64, () => false, () => [], 2);
  const cache = new Map(), draws = [];
  let position = 19;
  const manager = watchBoardCanvas(surface, 2, () => {cache.clear();fx.clear();}, () => {
    if (manager.begin()) draws.push(position);
  });
  for (const key of ['wood','horse','pawn']) {
    const tile = canvas();
    manager.cache(tile);
    cache.set(key, tile);
  }
  return {surface,overlay,fx,manager,cache,draws,frames,advance:()=>position++,tick:()=>frames.splice(0).forEach(f=>f())};
}

test('棋盘恢复按最新局面重画，暂停时无需再走一步，多个贴图失效只重画一次', () => {
  const s = scene();
  const layers = [...s.cache.values()];
  s.surface.lose();
  for (const layer of layers) layer.lose();
  assert.equal(s.manager.begin(), false);
  assert.equal(s.cache.size, 0);
  s.tick();
  assert.deepEqual(s.draws, []);
  s.advance();
  s.surface.restore();
  s.tick();
  assert.deepEqual(s.draws, [20]);
  assert.equal(s.surface.getContext().getTransform().a, 2);
  const paused = scene();
  for (const layer of [...paused.cache.values()]) layer.lose();
  assert.equal(paused.frames.length, 1);
  paused.tick();
  assert.deepEqual(paused.draws, [19]);
});

test('主画布无事件重置和特效层单独恢复，都使用完整的双倍分辨率', () => {
  const s = scene();
  assert.ok(s.manager.begin());
  assert.equal(s.cache.size, 3);
  s.surface.reset();
  s.overlay.reset();
  assert.ok(s.manager.begin());
  assert.equal(s.cache.size, 0);
  s.overlay.lose();
  s.overlay.restore();
  const expected = {a:2,b:0,c:0,d:2,e:0,f:0};
  assert.deepEqual(s.surface.getContext().getTransform(), expected);
  assert.deepEqual(s.overlay.getContext().getTransform(), expected);
  assert.deepEqual(s.overlay.getContext().cleared, [0,0,600,664]);
});
