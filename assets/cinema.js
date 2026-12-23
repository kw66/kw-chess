// An optional player for the current stretch of story. Opening and closing
// the theatre never advance a save. Only the final navigation button can.
const Cinema = (() => {
  const shots = {
    prologue: 'champion',
    'prologue-future': 'morning',
    'ai-era': 'ai',
    'human-hope': 'contract',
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
    call: [89, 9],
    interview: [83, 44],
    midnight: [38, 37],
  };
  const light = (x, y) => `<i class="lens-star" style="left:${x}%;top:${y}%"></i>`;
  function effects(shot) {
    const steam = shot === 'supper' || shot === 'call';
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
    const leaves = ['champion', 'morning', 'call', 'chalk', 'broadcast', 'promise', 'victory'].includes(shot);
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
      beats.push({ role, words, mood: id === 'pEight' ? 'wry' : mood, seconds: length, cue: id });
    };
    const body = after ? getMatchBody(scene) : scene.body;
    const paragraph = (i) => text(body[i]);
    if (after) {
      const h = Chronicle.read(scene.day)?.highlight;
      text(getMatchResultText(scene));
      body.forEach((line) => (line.cue ? voice(line.cue) : text(line)));
      if (h) text(`第 ${h.ply} 手，${h.move.label}。${Chronicle.response(scene.day, h)}`, '机', 'wonder');
      if (scene.day === 9) voice('pThanks');
      else if (scene.day === 10) voice('pOneMore');
    } else if (scene.kind === 'awakening') {
      voice(SceneSound.lines(scene)[0]);
      body.forEach((_, i) => paragraph(i));
    } else
      switch (scene.id) {
        case 'prologue':
          text(scene.quote);
          voice('pTape');
          voice('pEight');
          paragraph(0);
          paragraph(1);
          paragraph(2);
          paragraph(3);
          break;
        case 'prologue-future':
          text(scene.quote);
          voice('pPuzzle');
          paragraph(0);
          paragraph(1);
          paragraph(2);
          voice('pCold');
          break;
        case 'ai-era':
          paragraph(0);
          paragraph(1);
          text(body[2], '我', 'wonder');
          text(body[3], '教');
          paragraph(4);
          voice('pName');
          voice('pInvite');
          break;
        case 'human-hope':
          body.forEach((_, i) => paragraph(i));
          voice('pSign');
          break;
        case 'match-1-before':
          paragraph(0);
          paragraph(1);
          paragraph(2);
          voice('pWait');
          break;
        case 'first-win-ending':
          text('裁判宣布你获胜。对面的小家伙看着空了的将位，过了好一会儿，才抬起头。');
          voice('pShort');
          paragraph(1);
          paragraph(2);
          break;
        case 'after-loss':
          text(scene.quote);
          paragraph(0);
          paragraph(1);
          voice(SceneSound.lines(scene)[0]);
          paragraph(2);
          paragraph(3);
          break;
        case 'awakening-prelude-2':
          text(scene.quote);
          voice('pKnock');
          paragraph(0);
          paragraph(1);
          voice('pHear');
          paragraph(2);
          paragraph(3);
          break;
        case 'before-final':
          voice('pEmpty');
          paragraph(0);
          voice('pAll');
          paragraph(1);
          text(body[2], '机');
          paragraph(3);
          break;
        case 'ending':
          text(scene.quote);
          paragraph(0);
          voice('pShelf');
          paragraph(1);
          voice('pMessage');
          paragraph(2);
          paragraph(3);
          break;
        case 'handicap-intro':
          voice('pHandicap');
          paragraph(0);
          voice('pHorseNo');
          paragraph(1);
          paragraph(2);
          break;
        default:
          body.forEach((_, i) => paragraph(i));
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

  function show() {
    if (app.querySelector('dialog[open]') || state.activeMatch) return;
    const scenes = buildScenes(),
      from = state.currentScene;
    const { parts, next, label, letter } = program(scenes, from);
    const el = document.createElement('dialog');
    el.className = 'theatre';
    el.setAttribute('aria-label', '剧情演出');
    el.innerHTML = `<section class="screen">
      <div class="shot-window"><div class="projection"></div></div>
      <header><div class="film-name"><span></span><h2></h2></div>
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
    let part = -1,
      index = 0,
      autoplay = true,
      timer,
      sequence = 0,
      closed = false;
    const last = () => part === parts.length - 1 && index === parts[part].beats.length - 1;
    const playing = () => autoplay && !last();
    function hud() {
      const { beats } = parts[part];
      control('prev').disabled = part === 0 && index === 0;
      control('auto').innerHTML = last()
        ? icon('restart') + '重放'
        : playing()
          ? icon('pause') + '暂停'
          : icon('play') + '连播';
      control('next').innerHTML =
        (last() ? label : index === beats.length - 1 ? '下一幕' : '下一句') + icon('next');
      control('next').classList.toggle('last', last());
      get('.progress-name').textContent = `${index + 1} / ${beats.length}`;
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
        moveToScene(next);
        if (letter) {
          SceneSound.stop();
          showLetter();
        }
      } else SceneSound.score(scenes[from]);
    }
    function mount(n) {
      part = n;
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
        if (scene.kind === 'awakening') playAccent('arrival');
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
      const name = SceneSound.names[role] || '';
      words.className =
        'subtitles' + (role ? ' actor' : '') + (role === '机' ? ' jade' : role === '心' ? ' thought' : '');
      get('.performer').innerHTML = role ? SceneSound.face(role, mood) : '';
      get('.caption b').textContent = name;
      get('.caption p').textContent = text
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&amp;', '&');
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
            role === '机' ? '68% 43%' : role === '教' ? '45% 40%' : '39% 39%',
          );
          camera.style.setProperty('--zoom', close ? '1.09' : '1');
        }
      }
      hud();
      startTime = performance.now() - (playhead !== null ? 1000 * playhead : resume ? elapsed : 0);
      elapsed = 0;
      const ticket = sequence,
        start = startTime;
      const minTime = cue ? seconds * 1000 + 400 : Math.max(2260, 850 + Array.from(text).length * 158);
      function wait() {
        if (ticket !== sequence || !playing() || closed) return;
        timer = setTimeout(
          () => {
            if (ticket === sequence && playing() && !closed) step(1);
          },
          Math.max(200, minTime - (performance.now() - start)),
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
      if (last()) display(0, 0);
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
      if (b.dataset.beat !== undefined) return display(part, +b.dataset.beat);
      switch (b.dataset.film) {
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
  return { decorate, show, program };
})();
