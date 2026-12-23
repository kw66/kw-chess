// A shared script for the illustrated reader and full-screen view.
// Free browsing does not advance the campaign. Continuous reading stops at choices.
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
  let observer;
  function decorate(scene) {
    observer?.disconnect();
    const host = app.querySelector('.story-visual,.after-still');
    if (!host) return;
    const still = host.classList.contains('after-still');
    if (still && !SoulStage.reduced()) host.insertAdjacentHTML('beforeend', effects(host.dataset.shot));
    host.classList.add('can-screen');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'film-open';
    button.dataset.action = 'view-cinema';
    button.innerHTML = icon('play') + '看演出';
    button.title = '带对白的剧情连播';
    host.append(button);
    const photo = host.querySelector('img');
    if (still || !photo) return;
    const place = () => {
      if (!photo.isConnected || !photo.naturalWidth) return;
      const w = Math.min(photo.clientWidth, (photo.clientHeight * photo.naturalWidth) / photo.naturalHeight);
      const h = Math.min(photo.clientHeight, (w * photo.naturalHeight) / photo.naturalWidth);
      button.style.left = 8 + photo.offsetLeft + (photo.clientWidth - w) / 2 + 'px';
      button.style.bottom = 8 + host.clientHeight - photo.offsetTop - (photo.clientHeight + h) / 2 + 'px';
    };
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(place);
      observer.observe(photo);
      observer.observe(host);
    }
    photo.addEventListener('load', place, { once: true });
    place();
  }

  // Keep spoken takes intact. The rest uses the same text as the illustrated
  // page, split into short cuts at natural pauses for portrait screens.
  function storyboard(scene) {
    const after = scene.kind === 'match';
    const image = after ? Chronicle.art(scene.day) : scene.image;
    const shot = after ? image.name : shots[scene.id] || 'jade-' + scene.pieceKey;
    const beats = [];
    function text(words, role = '', mood = 'smile') {
      if (!words) return;
      const sentences = words.match(/[^。！？]+[。！？]?[」]?/gu) || [words];
      let line = '';
      for (const part of sentences) {
        if (line && line.length + part.length > 41) {
          beats.push({ words: line, role, mood });
          line = '';
        }
        line += part;
      }
      if (line) beats.push({ words: line, role, mood });
    }
    const voice = (id) => {
      const [role, words, mood, length] = VoiceBook[id];
      beats.push({ role, words, mood, seconds: length, cue: id });
    };
    // Both the book and theatre use the original paragraphs. A spoken cue is
    // indivisible. Only the live notation, title cards and prose are silent.
    const body = after ? getMatchBody(scene) : scene.body;
    if (after) text(getMatchResultText(scene));
    for (const id of SceneSound.lines(scene)) voice(id);
    if (scene.id === 'after-loss') text(scene.quote);
    for (const line of body) {
      if (line.cue) voice(line.cue);
      else text(line);
    }
    return { scene, image, shot, beats };
  }

  function program(scenes, from) {
    const parts = [storyboard(scenes[from])];
    let next = from + 1;
    // Choices, handicaps, match briefings and new games are always explicit.
    while (
      scenes[next]?.kind === 'story' &&
      !parts.at(-1).scene.restartOnly &&
      parts.at(-1).scene.id !== 'ending'
    ) {
      parts.push(storyboard(scenes[next++]));
    }
    if (parts.at(-1).scene.id === 'ending') return { parts, next: next - 1, label: '打开残局', letter: true };
    const target = scenes[next];
    const label =
      target?.kind === 'match'
        ? '赛前准备'
        : target?.kind === 'choice'
          ? '选择棋魂'
          : target?.kind === 'handicap-choice'
            ? '选择让魂'
            : target?.kind === 'ending'
              ? '查看战绩'
              : '回到剧情';
    return { parts, next: target ? next : null, label };
  }

  function follow() {
    if (atHome || state.activeMatch || !app?.querySelector?.('.story-panel')) return;
    const scene = buildScenes()[state.currentScene];
    if (scene.kind === 'story' || scene.kind === 'awakening' || isMatchCompleted(scene)) show(true);
  }
  function show(reading = false) {
    if (app.querySelector('dialog[open]') || state.activeMatch) return;
    const scenes = buildScenes(),
      from = state.currentScene;
    const { parts, next, label, letter } = program(scenes, from);
    const flow = reading;
    const el = document.createElement('dialog');
    el.className = 'theatre' + (reading ? ' reading' : '');
    el.setAttribute('aria-label', '剧情演出');
    el.innerHTML = `<section class="screen">
      <div class="shot-window"><div class="projection"></div></div>
      <section class="pages" aria-label="剧情正文" tabindex="0" hidden></section>
      <header><div class="film-name"><span></span><h2></h2></div>
        <button data-film="view" title="切换图文与全屏演出"></button>
        <button data-film="skip" title="跳到下一处操作">跳过</button>
        <button data-action="audio" aria-label="切换全部声音" aria-pressed="${soundOn}">${icon(soundOn ? 'sound' : 'mute')}</button>
        <button data-film="exit" aria-label="退出演出">${icon('close')}</button></header>
      <div class="subtitles" aria-live="polite" aria-atomic="true">
        <div class="performer"></div><div class="caption"><b></b><p></p></div>
        <button data-film="again" aria-label="重听本句" title="重听本句">${icon('sound')}</button>
      </div>
      <div class="film-seek" role="group" aria-label="选择镜头"></div>
      <footer>
        <button data-film="prev" title="上一句（←）" aria-label="上一句">${icon('back')}</button>
        <button data-film="auto" title="暂停或连播（空格）"></button>
        <span class="progress-name"></span>
        <button data-film="next" title="下一句（→）"></button>
      </footer>
    </section>`;
    app.append(el);
    el.showModal();
    const get = (q) => el.querySelector(q),
      control = (k) => get('[data-film=' + k + ']');
    const rail = get('.film-seek'),
      stage = get('.projection'),
      words = get('.subtitles');
    const pages = get('.pages');
    pages.setAttribute('aria-label', '剧情正文，滚动暂停，点击段落从该句继续');
    const portrait = () => {
      el.classList.toggle('reading', reading);
      pages.hidden = !reading;
      words.hidden = reading;
      control('view').innerHTML = icon(reading ? 'play' : 'book');
      control('view').setAttribute('aria-label', reading ? '全屏演出' : '图文阅读');
    };
    portrait();
    let part = -1,
      index = 0,
      autoplay = true,
      timer,
      sequence = 0,
      closed = false;
    const last = () => part === parts.length - 1 && index === parts[part].beats.length - 1;
    const playing = () => autoplay && (flow || !last());
    function hud() {
      const { beats } = parts[part];
      control('prev').disabled = part === 0 && index === 0;
      control('auto').innerHTML =
        last() && !flow
          ? icon('restart') + '重放'
          : playing()
            ? icon('pause') + '暂停'
            : icon('play') + '连播';
      control('next').innerHTML =
        (last() ? label : index === beats.length - 1 ? '下一幕' : '下一句') + icon('next');
      control('next').classList.toggle('last', last());
      get('.progress-name').textContent =
        parts.length > 1 ? `第 ${part + 1} / ${parts.length} 幕` : `${index + 1} / ${beats.length}`;
      el.classList.toggle('paused', !autoplay);
      control('skip').hidden = next === null;
      const active = pages.querySelector('[data-part="' + part + '"][data-line="' + index + '"]');
      pages.querySelector('[aria-current]')?.removeAttribute('aria-current');
      active?.setAttribute('aria-current', 'step');
      if (active && reading && playing()) focusLine(active);
      const audible = beats[index].cue && soundOn && SceneSound.levels.voice;
      control('again').hidden = !audible;
      [...rail.children].forEach((b, i) => {
        b.setAttribute('aria-current', i === index ? 'step' : 'false');
        b.classList.toggle('past', i < index);
      });
    }
    function cancel(preserve = false) {
      sequence++;
      clearTimeout(timer);
      if (!preserve) SceneSound.stop();
    }
    function exit(advance) {
      if (closed) return;
      closed = true;
      StageFoley.stop();
      cancel();
      document.removeEventListener('visibilitychange', hidden);
      el.close();
      el.remove();
      if (advance && next !== null) {
        moveToScene(next, false);
        if (letter) {
          SceneSound.stop();
          showLetter();
        }
      } else if (flow && part > 0) moveToScene(from + part, false);
      else SceneSound.score(scenes[from]);
    }
    // Scrolling ahead previews upcoming paragraphs without changing the save.
    parts.forEach(({ scene, image, beats }, number) => {
      const heading = document.createElement('h3');
      heading.textContent = scene.kind === 'match' ? image.place : scene.title;
      pages.append(heading);
      beats.forEach((v, j) => {
        const line = document.createElement('button');
        line.type = 'button';
        line.dataset.part = number;
        line.dataset.line = j;
        line.className =
          'verse' +
          (v.role === '机' ? ' rival' : v.role === '裁' ? ' umpire' : '') +
          (v.role === '心' || !v.role ? ' prose' : '');
        if (v.role && v.role !== '心')
          line.innerHTML =
            SceneSound.face(v.role, v.mood) + '<span><b>' + SceneSound.byline(v.role, v.cue) + '</b></span>';
        const content = document.createElement('span');
        content.textContent = decode(v.words);
        (line.querySelector('span') || line).appendChild(content);
        pages.append(line);
      });
    });
    function mount(n) {
      part = n;
      if (flow) {
        state.currentScene = from + n;
        state.maxScene = Math.max(state.maxScene, state.currentScene);
        saveState();
      }
      const { scene, image, beats, shot } = parts[part];
      SceneSound.score(scene);
      StageFoley.play(shot);
      get('.film-name span').textContent = scene.act;
      get('.film-name h2').textContent = scene.kind === 'match' ? image.place : scene.title;
      stage.dataset.shot = shot;
      stage.classList.toggle('square', shot.startsWith('jade-') || shot === 'victory');
      const backdrop = new URL(image?.src || './assets/story-art/q-landscape.webp', document.baseURI);
      stage.parentElement.style.setProperty('--back', `url("${backdrop.href}")`);
      stage.innerHTML = image
        ? `<div class="camera"><img src="${image.src}" alt="${image.alt}" draggable="false">${SoulStage.reduced() ? '' : effects(shot)}</div>`
        : '<div class="scroll-shot">' + renderSceneImage(scene) + '</div>';
      if (!SoulStage.reduced()) {
        stage.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
        if (scene.kind === 'awakening') playAccent();
      }
      rail.innerHTML = beats
        .map(
          (b, i) => `<button title="第 ${i + 1} 句" aria-label="第 ${i + 1} 句" data-beat="${i}"></button>`,
        )
        .join('');
      if (parts[n + 1]?.image) {
        const preload = new Image();
        preload.src = parts[n + 1].image.src;
      }
    }
    function decode(text) {
      return text
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&amp;', '&');
    }
    function focusLine(active) {
      const y = active.offsetTop - (pages.clientHeight - active.offsetHeight) * 0.44;
      pages.scrollTo({ top: Math.max(0, y), behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
    }
    let startTime = 0,
      elapsed = 0;
    function display(n, i, resume = false) {
      const inherit = part === -1 || resume;
      const playhead = inherit ? SceneSound.playhead(parts[n].beats[i].cue) : null;
      cancel(playhead !== null);
      if (n !== part) mount(n);
      index = i;
      const beat = parts[part].beats[index];
      const { role, mood, words: text, cue, seconds } = beat;
      const byline = SceneSound.byline(role, cue);
      words.className =
        'subtitles' + (role ? ' actor' : '') + (role === '机' ? ' jade' : role === '心' ? ' thought' : '');
      get('.performer').innerHTML = role ? SceneSound.face(role, mood) : '';
      get('.caption b').innerHTML = byline;
      get('.caption p').textContent = decode(text);
      if (!SoulStage.reduced()) {
        words.animate(
          [
            { opacity: 0.5, transform: 'translateY(3px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 210, easing: 'ease-out' },
        );
        const camera = get('.camera');
        if (camera) {
          const close = !!role && !stage.classList.contains('square');
          camera.style.setProperty(
            '--focus',
            role === '机' ? '68% 43%' : role === '裁' ? '50% 40%' : '39% 39%',
          );
          camera.style.setProperty('--zoom', close ? '1.045' : '1');
        }
      }
      hud();
      if (reading && !autoplay) focusLine(pages.querySelector('[aria-current]'));
      startTime = performance.now() - (playhead !== null ? 1000 * playhead : resume ? elapsed : 0);
      elapsed = 0;
      const ticket = sequence,
        start = startTime;
      const readingTime = Math.max(1890, 570 + Array.from(text).length * 163);
      // Time a single pause after the recorded line actually ends. A scene
      // change gets a longer beat. Silent reading retains its own pace.
      const voiced = cue && soundOn && SceneSound.levels.voice;
      const cut = index === parts[part].beats.length - 1;
      const pauseMs = !voiced ? 200 : last() ? 500 : cut ? 300 : 160;
      const minTime = voiced ? seconds * 1000 + pauseMs : readingTime;
      function wait() {
        if (ticket !== sequence || !playing() || closed) return;
        timer = setTimeout(
          () => {
            if (ticket !== sequence || !playing() || closed || !el.isConnected) return;
            if (!last()) step(1);
            else exit(next !== null);
          },
          Math.max(pauseMs, minTime - (performance.now() - start)),
        );
      }
      if (!cue || !SceneSound.perform(cue, words, wait, inherit)) wait();
    }
    function step(d) {
      if (d > 0 && last()) return;
      if (d < 0 && !part && !index) return;
      const i = index + d;
      if (i < 0) display(part - 1, parts[part - 1].beats.length - 1);
      else if (i >= parts[part].beats.length) display(part + 1, 0);
      else display(part, i);
    }
    function pause() {
      autoplay = false;
      elapsed = performance.now() - startTime;
      cancel(true);
      SceneSound.hold();
      StageFoley.stop();
      hud();
    }
    function toggle() {
      if (playing()) return pause();
      autoplay = true;
      if (parts[part].shot === 'rain') StageFoley.play('rain');
      if (last() && !flow) display(0, 0);
      else display(part, index, true);
    }
    function hidden() {
      if (!document.hidden) return;
      StageFoley.stop();
      if (autoplay) pause();
    }
    document.addEventListener('visibilitychange', hidden);
    el.addEventListener('cancel', (event) => {
      event.preventDefault();
      exit(false);
    });
    el.addEventListener('close', () => exit(false));
    el.addEventListener('keydown', (event) => {
      if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
      if (!['ArrowLeft', 'ArrowRight', ' '].includes(event.key)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === ' ') toggle();
      else step(event.key === 'ArrowLeft' ? -1 : 1);
    });
    for (const type of ['wheel', 'touchmove'])
      pages.addEventListener(
        type,
        () => {
          if (playing()) pause();
        },
        { passive: true },
      );
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) {
        if (e.target.closest('.shot-window,.subtitles')) step(1);
        return;
      }
      if (b.dataset.action === 'audio') {
        // The shared audio action cancels the playing line. Re-arm a silent
        // reading interval when muted and replay the line when unmuted.
        const seq = sequence;
        setTimeout(() => {
          if (closed || seq !== sequence) return;
          if (!soundOn) StageFoley.stop();
          if (parts[part].beats[index].cue) display(part, index);
          else hud();
        }, 0);
        return;
      }
      if (b.dataset.line !== undefined) {
        autoplay = true;
        return display(+b.dataset.part, +b.dataset.line);
      }
      if (b.dataset.beat !== undefined) return display(part, +b.dataset.beat);
      switch (b.dataset.film) {
        case 'view':
          reading = !reading;
          portrait();
          if (reading) focusLine(pages.querySelector('[aria-current]'));
          return;
        case 'skip':
          return exit(true);
        case 'exit':
          return exit(false);
        case 'auto':
          return toggle();
        case 'prev':
          return step(-1);
        case 'next':
          return last() ? exit(true) : step(1);
        case 'again':
          return display(part, index);
      }
    });
    display(0, 0);
    control('auto').focus({ preventScroll: true });
  }
  return { decorate, show, program, follow };
})();
