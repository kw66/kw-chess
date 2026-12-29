// One story stage. Narrative scenes, soul choices and live matches use the same route.
const Cinema = (() => {
  const shots = {
    prologue: 'champion',
    'prologue-future': 'morning',
    'ai-era': 'ai',
    'human-hope': 'chief',
    'match-1-before': 'broadcast',
    'after-loss': 'rain',
    'first-win-ending': 'promise',
    'awakening-prelude-2': 'awaken',
    'before-final': 'final',
    ending: 'victory',
    'handicap-intro': 'jade-horse',
  };
  const glints = {
    champion: [81, 11],
    morning: [66, 44],
    ai: [73, 30],
    awaken: [78, 70],
    final: [50, 39],
    broadcast: [76, 29],
    promise: [52, 53],
    post: [15, 23],
    fold: [48, 51],
    lamp: [58, 47],
    chief: [51, 78],
    interview: [83, 44],
    midnight: [38, 37],
  };
  const light = (x, y) => `<i class="lens-star" style="left:${x}%;top:${y}%"></i>`;
  function effects(shot) {
    const steam = shot === 'morning';
    const bits = [];
    if (glints[shot]) bits.push(light(...glints[shot]));
    if (shot === 'interview') bits.push(light(10, 53));
    if (shot.startsWith('jade-')) bits.push(light(37, 79), light(73, 68));
    if (steam) {
      bits.push(
        `<svg class="warm-steam" viewBox="0 0 100 100">${[15, 40, 60]
          .map(
            (x, i) =>
              `<path stroke="white" stroke-linecap="round" fill="none" stroke-width="${i === 1 ? 6 : 4}" pathLength="100" d="M${x} 92q-12-15 9-32t1-33Q${x - 7} 18 ${x + 2} 2"/>`,
          )
          .join('')}</svg>`,
      );
    }
    if (shot === 'chalk' || shot === 'club' || shot === 'midnight') {
      const d = {
        chalk: 'M48 78Q53 74 63 74m-2-1 2 1-2 1',
        club: 'M10 68Q8 55 6 46m14 9q6 2 6 9m-3 2Q18 69 13 56',
        midnight: 'M28 79C32 71 30 68 29 63Q26 48 38 37',
      }[shot];
      bits.push(
        `<svg class="trace-stroke" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${d}" pathLength="100"/></svg>`,
      );
    }
    const leaves = ['champion', 'morning', 'lamp', 'chalk', 'broadcast', 'promise', 'victory'].includes(shot);
    const rain = shot === 'rain';
    const n = rain ? 25 : leaves ? 6 : 11;
    for (let i = 0; i < n; i++) {
      const x = rain ? (i % 2) * 67 + ((i * 83) % 30) : leaves ? (i % 2 ? 77 : 3) + i * 2.8 : (i * 47) % 97;
      const y = leaves || rain ? 0 : 18 + ((i * 19) % 80);
      const duration = rain ? 0.72 + (i % 4) * 0.2 : (leaves ? 6 : 3) + (i % 5);
      bits.push(
        `<i class="${rain ? 'film-rain' : leaves ? 'film-leaf' : 'film-dust'}" style="left:${x}%;top:${y}%;animation-duration:${duration}s;animation-delay:-${(i * 2.38).toFixed(1)}s;--drift:${(i % 2 ? -1 : 1) * ((i % 3) + 1) * 9}px">${leaves ? '<svg viewBox="0 0 30 30"><path fill="#fdc238" d="M12 20Q-1 17 1 9 5 1 11 4L15 12 18 2Q25 0 29 9 32 17 15 21L18 29H16Z"/><path fill="#fff4a2" d="M12 19 5 6Q8 3 10 5L14 17 21 3Q24 4 25 7L15 19Z"/></svg>' : ''}</i>`,
      );
    }
    return `<div aria-hidden="true" class="shot-effects" data-shot="${shot}">${bits.join('')}</div>`;
  }
  function canPlay(scene) {
    return scene.kind === 'story' || scene.kind === 'awakening' || isMatchCompleted(scene);
  }

  // A recorded passage is one uninterrupted take. Dynamic passages use the
  // current game record and get the same space and reading time as narration.
  function storyboard(scene) {
    const after = scene.kind === 'match';
    const image = after ? Chronicle.art(scene.day) : scene.image;
    const shot = after ? image.name : shots[scene.id] || 'jade-' + scene.pieceKey;
    const body = after ? getMatchBody(scene) : scene.body;
    const beats = [];
    let art = image, name = shot;
    const prose = words => beats.push({ words, role: '旁', image: art, shot: name });
    if (after) prose(getMatchResultText(scene));
    for (const item of body) {
      if (!item.cue) {
        prose(item);
        continue;
      }
      if (item.shot) {
        name = item.shot;
        art = { src: './assets/story-art/q-' + name + '.webp', alt: item.alt };
      }
      const [role, words, mood, seconds] = VoiceBook[item.cue];
      beats.push({ role, words, mood, seconds, cue: item.cue, image: art, shot: name });
      if (item.cue === 'window' && scene.quote) {
        const move=Chronicle.read(1)?.moves.findLast(m=>m.side==='red');
        prose(move?scene.quote.replace(/「.*?」/,'「'+move.label+'」'):scene.quote);
      }
    }
    return { scene, image, shot, beats };
  }

  function program(scenes, from) {
    const parts = [storyboard(scenes[from])];
    let next = from + 1;
    while (scenes[next]?.kind === 'story' && !parts.at(-1).scene.restartOnly && parts.at(-1).scene.id !== 'ending') {
      parts.push(storyboard(scenes[next++]));
    }
    const letter = parts.at(-1).scene.id === 'ending';
    const target = scenes[next];
    const label = target?.kind === 'match' ? (isMatchCompleted(target) ? '赛后' : '入局')
      : target?.kind === 'choice' ? '选棋魂' : target?.kind === 'handicap-choice' ? '选让魂'
      : target?.kind === 'ending' ? '看战绩' : '下一幕';
    return { parts, next: target ? next : null, letter, label };
  }

  function frame() {
    return `<section class="novel" aria-label="剧情">
      <div class="art-window"><div class="projection"></div>
        <div class="scene-mark" aria-hidden="true"></div>
        <div class="memory-cut" aria-hidden="true" hidden></div>
        <div class="scene-links"></div>
      </div>
      <section class="script">
        <div class="script-heading"><b></b><span></span>
          <button data-film="again" aria-label="重听这一段" title="重听这一段">${icon('sound')}</button>
        </div>
        <div class="passage" role="log" aria-live="polite" aria-atomic="true"></div>
        <div class="film-seek" aria-label="段落进度"></div>
        <footer>
          <button data-film="prev" aria-label="上一段" title="上一段（←）">${icon('back')}</button>
          <button data-film="auto" title="暂停或继续（空格）"></button>
          <button data-film="skip" title="跳到下一处操作">跳过</button>
          <button data-film="next"></button>
        </footer>
      </section>
    </section>`;
  }

  let current;
  function stop() {
    current?.dispose();
    current = null;
  }
  function soundChanged() {
    current?.sync();
  }

  function start(scenes) {
    const from = state.currentScene;
    const { parts, next, label, letter } = program(scenes, from);
    const host = app.querySelector('.novel');
    const get = q => host.querySelector(q);
    const control = name => get('[data-film="' + name + '"]');
    const stage = get('.projection'), script = get('.script'), copy = get('.passage');
    const links = get('.scene-links'), rail = get('.film-seek');
    let part = -1, line = 0, automatic = true, ended = false;
    let prefetched;
    let timer, serial = 0, started = 0, elapsed = 0, closed = false, finishedTake = false;
    const section = () => parts[part];
    const passage = () => section().beats[line];
    const finalLine = () => line === section().beats.length - 1;
    const last = () => part === parts.length - 1 && finalLine();
    const isEnd = () => last() && (letter || next === null);
    const muted = () => !soundOn || !SceneSound.levels.voice;
    function cancel(hold = false) {
      serial++;
      clearTimeout(timer);
      if (!hold) SceneSound.stop();
    }
    function dispose() {
      closed = true;
      cancel();
      StageFoley.stop();
      watcher.disconnect();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', key);
    }
    function paintLinks(scene) {
      if (scene.kind === 'match') {
        const hasMoves = !!Chronicle.read(scene.day);
        links.innerHTML = `<span>${resultCaption(scene)}</span>
          ${hasMoves ? `<button data-action="read-game" data-day="${scene.day}">${icon('review')}复盘</button>` : ''}
          <button data-action="replay-match">${icon('restart')}重下本局</button>`;
      } else if (scene.kind === 'awakening') {
        links.innerHTML = `<button data-action="guide" data-piece="${scene.pieceKey}">${icon('spark')}${movesGuide[scene.pieceKey][0]}</button>
          <button data-action="back-choice" data-day="${scene.day}" data-slot="${scene.slot}">${icon('undo')}改选</button>`;
      } else if (scene.id === 'ending') {
        links.innerHTML = `<button data-action="last-letter">${icon('practice')}大肥鱼的残局</button>`;
      } else if (scene.restartOnly) {
        links.innerHTML = Chronicle.read(1) ? `<button data-action="read-game" data-day="1">${icon('review')}首局复盘</button>` : '';
      } else links.replaceChildren();
    }

    function mount(n) {
      part = n;
      const { scene, beats } = section();
      if (state.currentScene !== from + n) {
        state.currentScene = from + n;
        state.maxScene = Math.max(state.maxScene, state.currentScene);
        app.querySelector('.story-track').outerHTML = renderStoryTrack(scenes);
        bindStoryTrack();
      }
      SceneSound.score(scene);
      paintLinks(scene);
      rail.innerHTML = beats.map((_, i) =>
        `<button data-beat="${i}" aria-label="第 ${i + 1} 段"></button>`).join('');
      if (scene.kind === 'awakening') playAccent();
      for (const art of [parts[n + 1]?.image, beats.find(b => b.shot !== section().shot)?.image]) {
        if (art) new Image().src = art.src;
      }
    }

    function project(beat) {
      const { shot, image, role, cue } = beat;
      const square = shot.startsWith('jade-') || shot === 'victory';
      if (stage.dataset.shot !== shot) {
        stage.querySelector('.seven-lights')?.remove();
        stage.dataset.shot = shot;
        stage.classList.toggle('square', square);
        const old = stage.lastElementChild;
        const card = document.createElement('div');
        card.className = 'camera';
        card.style.setProperty('--scene', `url("${new URL(image.src, document.baseURI).href}")`);
        card.innerHTML = `<div class="painting"><img src="${image.src}" alt="${image.alt}" draggable="false">${SoulStage.reduced() ? '' : effects(shot)}</div>`;
        stage.append(card);
        if (old) {
          if (SoulStage.reduced()) old.remove();
          else {
            const fade = card.animate([{opacity: 0}, {opacity: 1}], {duration: 530, easing: 'ease-out'});
            fade.onfinish = () => old.remove();
          }
        }
        StageFoley.play(shot);
      }
      const actor = ['我','机','裁','心'].includes(role);
      const fx = [...stage.querySelectorAll('.camera')].at(-1).style;
      fx.setProperty('--focus', role === '机' ? '69% 40%' : role === '裁' ? '50% 37%' : '40% 39%');
      fx.setProperty('--zoom', square ? '1' : actor ? '1.055' : '1.008');
      const mark = get('.scene-mark');
      mark.textContent = section().scene.kind === 'awakening' ? section().scene.title
        : ({reveal: 'DeepSeek · 大肥鱼', clause: '十五番棋 · 赛约', ninth: '第九冠'})[cue] || '';
      const oldSouls = stage.querySelector('.seven-lights');
      if (cue === 'seven' && !oldSouls) {
        const row = document.createElement('div');
        row.className = 'seven-lights';
        row.setAttribute('aria-hidden', 'true');
        const order = ['rook', 'horse', 'cannon', 'pawn', 'advisor', 'bishop', 'king'];
        for (const [i, key] of order.entries()) {
          const disk = document.createElement('i');
          disk.textContent = PIECE_BY_KEY[key].name;
          // Seconds into the mastered take, measured at the name of each piece.
          disk.style.animationDelay = (muted() ? i * 0.18 : [1.93, 2.84, 3.47, 4.21, 4.78, 5.32, 5.68][i]) + 's';
          row.append(disk);
        }
        stage.append(row);
      } else if (cue !== 'seven') oldSouls?.remove();
      host.dataset.shot = shot;
    }

    function hud() {
      control('prev').disabled = !part && !line && !from;
      control('again').hidden = !passage().cue || muted();
      control('auto').innerHTML = ended ? icon('restart') + '重读' : automatic ? icon('pause') + '暂停' : icon('play') + '继续';
      control('skip').hidden = last() || ended;
      control('next').innerHTML = (isEnd() ? letter ? '让魂挑战' : retainedOpening() ? '回到棋魂篇' : '重新开始'
        : last() ? label : finalLine() ? '下一幕' : '下一段') + icon('next');
      host.classList.toggle('paused', !automatic);
      rail.querySelectorAll('button').forEach((b, i) => {
        b.setAttribute('aria-current', i === line ? 'step' : 'false');
        b.classList.toggle('past', i < line);
      });
    }

    function display(n, i, resume = false) {
      const keep = resume && SceneSound.playhead(parts[n].beats[i].cue) !== null;
      if (!resume) finishedTake = false;
      cancel(keep);
      ended = false;
      if (part !== n) mount(n);
      line = i;
      state.storyLine = i;
      saveState();
      const beat = passage(), { words, role, mood, seconds, cue } = beat;
      project(beat);
      Folio.render(host,section().scene,beat,i);
      const nextCue=section().beats[i+1]?.cue||parts[part+1]?.beats[0]?.cue;
      if(!muted()&&nextCue&&prefetched?.dataset.clip!==nextCue) {
        prefetched=new Audio();
        prefetched.preload='auto';
        prefetched.dataset.clip=nextCue;
        prefetched.src='./assets/audio/voice/'+nextCue+'.mp3?v=novel1';
      }
      script.dataset.role = role;
      const by = get('.script-heading b');
      by.textContent = SceneSound.byline(role);
      if (role !== '旁') by.insertAdjacentHTML('afterbegin', SceneSound.face(role, mood));
      const counter = get('.script-heading span');
      counter.textContent = (i + 1) + ' / ' + section().beats.length;
      const paragraph = document.createElement('p');
      const previous = section().beats[i - 1];
      // Leave closely related prose on the paper while the next thought is read.
      if (previous && ['foresight','sure','stranger','fish','alone','clause','pulse','pact','windowSeven',
        'threats','reverse','today','awake'].includes(cue) && previous.role === '旁' &&
        previous.words.length + words.length <= 51) {
        const earlier = document.createElement('span');
        earlier.textContent = previous.words;
        paragraph.append(earlier);
      }
      paragraph.append(document.createTextNode(words));
      copy.replaceChildren(paragraph);
      copy.scrollTop = 0;
      if (copy.scrollHeight > copy.clientHeight + 1 && paragraph.firstElementChild) paragraph.firstElementChild.remove();
      if (!resume && !SoulStage.reduced()) {
        paragraph.animate([{ opacity: 0.35, translate: '0 5px' }, { opacity: 1, translate: '0 0' }],
          { duration: 310, easing: 'ease-out' });
      }
      hud();
      const spent = resume ? elapsed : 0;
      started = performance.now() - spent;
      elapsed = 0;
      const id = serial;
      const voiced = cue && !muted();
      const linger = ['sure', 'doubt', 'caught', 'now', 'today', 'pulse'].includes(cue);
      const gap = linger ? 980 : finalLine() ? 680 : role === '旁' ? 360 : 270;
      const readMs = Math.max(2390, 680 + Array.from(words).length * 173);
      const duration = voiced ? Math.max(seconds * 1000, readMs * 0.84) :
        !i && section().scene.kind==='match' ? Math.min(3500,readMs) : readMs;
      function wait() {
        if (id !== serial || closed) return;
        finishedTake = true;
        if (!automatic) return;
        timer = setTimeout(() => {
          if (closed || id !== serial || !automatic || !host.isConnected) return;
          if (isEnd()) {
            ended = true;
            automatic = false;
            hud();
          } else forward();
        }, Math.max(gap, duration + gap - (performance.now() - started)));
      }
      if (finishedTake || !voiced || !SceneSound.perform(cue, script, wait, keep)) wait();
    }

    function forward() {
      if (last()) {
        if (next !== null) return moveToScene(next);
        if (retainedOpening()) return resumeRoute();
        return askRestart();
      }
      if (finalLine()) display(part + 1, 0);
      else display(part, line + 1);
    }
    function previous() {
      if (line) display(part, line - 1);
      else if (part) display(part - 1, parts[part - 1].beats.length - 1);
      else if (from) goScene(from - 1);
    }
    function pause() {
      if (!automatic) return;
      automatic = false;
      elapsed = performance.now() - started;
      cancel(true);
      SceneSound.hold();
      StageFoley.stop();
      hud();
    }
    function toggle() {
      if (automatic) return pause();
      automatic = true;
      if (passage().shot === 'rain') StageFoley.play('rain');
      if (ended) display(part, 0);
      else display(part, line, true);
    }
    function hide() {
      if (document.hidden) { pausedForMenu = false; pause(); }
    }
    function key(e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
          app.querySelector('dialog[open]') || !['ArrowLeft','ArrowRight',' '].includes(e.key)) return;
      if (e.key === ' ' && e.target.closest('button:not([data-film])')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.key === ' ') toggle();
      else if (e.key === 'ArrowLeft') previous();
      else if (!isEnd()) forward();
    }
    // Menus sit above this same scene. Never advance the story underneath them.
    let pausedForMenu = false;
    const watcher = new MutationObserver(() => {
      if (closed) return;
      if (app.querySelector('dialog[open]')) {
        if (automatic) { pausedForMenu = true; pause(); }
        else if (!app.querySelector('dialog[open] .letter')) SceneSound.hold();
      } else if (pausedForMenu && !document.hidden) {
        pausedForMenu = false;
        toggle();
      }
    });
    watcher.observe(app, { childList: true });
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', key);
    host.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) {
        if (!isEnd() && event.target.closest('.projection,.passage') && !window.getSelection()?.toString()) forward();
        return;
      }
      if (button.dataset.beat !== undefined) return display(part, +button.dataset.beat);
      switch (button.dataset.film) {
        case 'skip':
          if (letter || next === null) {
            const end = parts.length - 1;
            return display(end, parts[end].beats.length - 1);
          }
          return moveToScene(next);
        case 'prev': return previous();
        case 'auto': return toggle();
        case 'next': return forward();
        case 'again': return display(part, line);
      }
    });
    current = {
      dispose,
      sync() {
        if (!ended && automatic) display(part, line);
        else hud();
      },
    };
    display(0, clampInt(state.storyLine, 0, parts[0].beats.length - 1));
  }

  // Count the same passages the reader will show, including dynamic match commentary.
  function progress(scene) {
    if (!canPlay(scene)) return '';
    const count = storyboard(scene).beats.length;
    return count ? scene.title + ' · 第 ' + (clampInt(state.storyLine, 0, count - 1) + 1) + ' / ' + count + ' 段' : '';
  }
  return { canPlay, frame, start, stop, program, soundChanged, progress };
})();
