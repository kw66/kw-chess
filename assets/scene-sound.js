// The game never waits on an audio file. A scene change invalidates all scheduled lines.
const SceneSound = (() => {
  const names = {
    裁: '裁判 · 豆包',
    心: '八冠王 · 心声',
    我: '八冠王',
    机: '小鲸',
    马: '马魂',
    兵: '兵魂',
    炮: '炮魂',
    帅: '帅魂',
    仕: '仕魂',
    车: '车魂',
    相: '相魂',
  };
  const art = {
    裁: 'chief',
    机: 'ai',
    心: 'champion',
    我: 'champion',
    马: 'jade-horse',
    兵: 'jade-pawn',
    帅: 'jade-king',
    炮: 'jade-cannon',
    仕: 'jade-advisor',
    相: 'jade-bishop',
    车: 'jade-rook',
  };
  const portrait = (role) => './assets/story-art/q-' + art[role] + '.webp';
  function expression(role, mood) {
    if (role === '裁') return ' face-chief';
    if (!['心', '机', '我'].includes(role)) return '';
    const frame = { grit: 0, star: 1, smile: 1, shock: 2, sweat: 2, wonder: 3, wry: 3 }[mood] ?? 0;
    return ' face-' + art[role] + ' pose-' + frame;
  }
  function face(role, mood) {
    return `<picture class="cast-face${expression(role, mood)}"><img src="${portrait(role)}" alt=""></picture>`;
  }
  function setFace(el, role, mood) {
    if (!el) return;
    el.className = 'cast-face' + expression(role, mood);
    el.querySelector('img').src = portrait(role);
  }
  function react(mine, mood, reply) {
    const el = document.querySelector('.opponents');
    if (!el) return;
    const actors = el.querySelectorAll('picture');
    setFace(actors[0], '我', mine ? mood : reply);
    setFace(actors[1], '机', mine ? reply : mood);
  }
  const declaim = {
    rook: 'heroRook',
    horse: 'heroHorse',
    cannon: 'heroCannon',
    pawn: 'heroPawn',
    bishop: 'heroBishop',
    advisor: 'heroAdvisor',
    king: 'heroKing',
  };
  const marks = { wry: '…', star: '✦', grit: '!', sweat: '…', smile: '♪', shock: '!?', wonder: '?' };
  const defaults = { music: 22, voice: 86, effects: 75 };
  const levels = { ...defaults };
  for (const k in levels) {
    const saved = localStorage.getItem('kw_vol_' + k);
    if (saved !== null && Number.isFinite(+saved)) levels[k] = Math.max(0, Math.min(100, +saved));
  }
  let bg = null,
    channel = null,
    pending = 0,
    fade = 0,
    session = 0,
    chapter = null,
    mode = 'garden',
    activated = false;
  let exchange = null;
  let spoken = new Set(),
    lastLine = 0,
    lastPly = 0,
    lead = 50,
    peak = 0,
    historyPly = 0;
  const underlays = new Set();
  function ramp() {
    if (fade) return;
    const tick = () => {
      fade = 0;
      let moving = false;
      const volume =
        soundOn && !document.hidden ? levels.music * 0.01 * (channel?.audio?.paused === false ? 0.31 : 1) : 0;
      for (const item of underlays) {
        const target = item === bg ? volume : 0;
        const change = target - item.volume;
        if (Math.abs(change) < 0.002) {
          item.volume = target;
          if (!target) {
            item.pause();
            if (item !== bg) {
              item.removeAttribute('src');
              underlays.delete(item);
            }
          }
        } else {
          item.volume = Math.max(0, Math.min(1, item.volume + change * (change > 0 ? 0.13 : 0.31)));
          moving = true;
        }
      }
      if (moving) fade = setTimeout(tick, 38);
    };
    tick();
  }
  function music() {
    if (typeof Audio === 'undefined' || !activated || !soundOn || !levels.music || document.hidden) {
      ramp();
      return;
    }
    if (!bg || bg.dataset.theme !== mode) {
      const next = new Audio();
      next.dataset.theme = mode;
      next.loop = true;
      next.volume = 0;
      next.src = './assets/audio/' + mode + '.mp3';
      bg = next;
      underlays.add(bg);
    }
    if (bg.paused) bg.play().catch(() => {});
    ramp();
  }
  function stop() {
    session++;
    clearTimeout(pending);
    pending = 0;
    if (channel) {
      const { audio, element } = channel;
      channel = null;
      audio.onended = audio.onerror = null;
      audio.pause();
      element?.classList.remove('talking');
    }
    ramp();
  }
  function speak(id, element, then = null) {
    if (!soundOn || !levels.voice || document.hidden || !activated || typeof Audio === 'undefined') return;
    const audio = new Audio();
    const line = { audio, element, id, then };
    channel = line;
    const end = () => {
      if (channel !== line) return;
      channel = null;
      audio.pause();
      audio.onended = audio.onerror = null;
      line.element?.classList.remove('talking');
      clearTimeout(pending);
      ramp();
      line.then?.();
    };
    line.end = end;
    audio.preload = 'auto';
    audio.onended = audio.onerror = end;
    audio.onplaying = () => {
      if (channel !== line) return;
      line.element?.classList.add('talking');
      ramp();
    };
    // Tempo is baked into each recording, including previews and replays.
    audio.src = './assets/audio/voice/' + id + '.mp3?v=tempo110';
    audio.volume = levels.voice * 0.01;
    pending = setTimeout(end, Math.max(4800, (VoiceBook[id][3] + 3) * 1000));
    audio.play().catch(end);
    return true;
  }
  function lines(scene) {
    if (scene.quoteCue) return [scene.quoteCue];
    if (scene.kind === 'awakening') return [declaim[scene.pieceKey]];
    return [];
  }
  function quote(scene) {
    const ids = lines(scene);
    return ids.length
      ? '<div class="spoken-lines">' + ids.map(button).join('') + '</div>'
      : '<blockquote>' + scene.quote + '</blockquote>';
  }
  // Shown with the announcer in the reader, full-screen playback and verdict.
  const voiceCredit = '<small class="voice-credit">AI 生成配音</small>';
  function speaker(role, cue) {
    return cue === 'hello' ? '小鲸 · DeepSeek' : names[role] || '';
  }
  function byline(role, cue) {
    return speaker(role, cue) + (role === '裁' ? voiceCredit : '');
  }
  function button(id) {
    const [role, text, mood] = VoiceBook[id],
      color = role === '机' || role === '裁' ? 'jade' : role === '心' ? 'thought' : 'warm';
    return `<button type="button" class="voice-line ${color}" data-action="hear-line" data-cue="${id}" aria-label="重听${names[role]}${role === '裁' ? '，AI 生成配音' : ''}，${text}">
      <span class="portrait">${face(role, mood)}<i>${marks[mood] || ''}</i></span>
      <span class="delivery"><b>${byline(role, id)}</b><span>${text}</span></span>
      <span class="waveform" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button>`;
  }
  function score(scene, match = false) {
    mode = match
      ? 'crossing'
      : ['after-loss', 'awakening-prelude-2', 'before-final'].includes(scene?.id) ||
          (scene?.kind === 'match' && [2, 7, 8].includes(scene.day))
        ? 'lantern'
        : 'garden';
    music();
  }
  function playhead(id) {
    if (!id || channel?.id !== id) return null;
    return channel.audio.currentTime || 0;
  }
  function hold() {
    if (!channel) return;
    clearTimeout(pending);
    channel.held = true;
    channel.audio.pause();
    channel.element?.classList.remove('talking');
    ramp();
  }
  function perform(id, element, done, inherit) {
    // When the same line is already playing on the page, move the caption
    // and completion callback to the theatre without repeating its opening.
    if (inherit && playhead(id) !== null) {
      const take = channel;
      take.element?.classList.remove('talking');
      take.element = element;
      take.then = done;
      if (take.held) {
        take.held = false;
        pending = setTimeout(take.end, (VoiceBook[id][3] + 3 - playhead(id)) * 1000);
        take.audio.play().catch(take.end);
      } else if (!take.audio.paused) element.classList.add('talking');
      return true;
    }
    stop();
    return !!VoiceBook[id] && !!speak(id, element, done);
  }
  function enter(scene = null, match = false) {
    stop();
    chapter = match ? scene : null;
    exchange = null;
    spoken = new Set();
    lastLine = lastPly = historyPly = peak = 0;
    lead = 50;
    score(scene, match);
    // Story playback belongs to Cinema. Manual pages only speak when tapped.
  }
  function line(id, didMove = 0, force = false) {
    const card = document.querySelector('.soul-voice');
    if (!card || !chapter || chapter.practice || !VoiceBook[id] || document.querySelector('dialog[open]'))
      return false;
    if (
      !force &&
      (spoken.has(id) ||
        channel ||
        (lastLine && Date.now() - lastLine < 8800) ||
        (lastPly && didMove - lastPly < 4))
    )
      return false;
    stop();
    spoken.add(id);
    lastLine = Date.now();
    lastPly = didMove;
    const [role, text, mood] = VoiceBook[id];
    card.dataset.mood = mood;
    card.dataset.mark = marks[mood];
    setFace(
      card.querySelector('picture'),
      role,
      ['aiTrick', 'myBorrow', 'aiTease', 'myWait', 'aiEscape'].includes(id) ? 'wry' : mood,
    );
    card.querySelector('b').textContent = names[role];
    card.querySelector('span').textContent = '「' + text + '」';
    if (!SoulStage.reduced())
      card.animate(
        [
          { opacity: 0.7, translate: '0 3px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 214 },
      );
    speak(id, card);
    return true;
  }
  function answer(cue, ply, mine) {
    const pairs = {
      aiCheck: 'myEscape',
      myCheck: 'aiEscape',
      aiTrick: 'myBorrow',
      stack: 'aiTease',
      aiWait: 'myWait',
    };
    const id = pairs[cue];
    if (!id || spoken.has(id)) return;
    exchange = { id, ply: ply + 1, mine: !mine };
  }
  function respond(data, mine, key) {
    if (!chapter || chapter.practice) return false;
    const ply = data.ply || 1;
    if (data.check || data.taken > 1 || data.ride) react(mine, 'grit', 'shock');
    else if (data.capture) react(mine, 'wry', 'grit');
    else if (data.skill === 'stack' || data.skill === 'merge') react(mine, 'smile', 'wry');
    else if (!data.skill && ply % 3 === 0) react(mine, 'grit', 'grit');
    const first = key + 'Call',
      skill = data.awake && data.signature && data.skill;
    if (data.round > 1 && channel) return true;
    if (exchange && data.ply >= exchange.ply) {
      const reply = exchange;
      exchange = null;
      if (!data.ended && !data.check && reply.ply === ply && mine === reply.mine) {
        const own = session;
        const follow = () => {
          if (own !== session || historyPly > ply || spoken.has(reply.id)) return;
          if (channel) {
            setTimeout(follow, 150);
            return;
          }
          line(reply.id, ply, true);
        };
        setTimeout(follow, 230);
        return true;
      }
    }
    let cue = '';
    if (data.check) cue = mine ? 'myCheck' : 'aiCheck';
    else if (mine && data.ride) cue = 'ride';
    else if (
      !mine &&
      skill &&
      data.skill !== 'stack' &&
      chapter.day > 2 &&
      chapter.day < 10 &&
      state.selected[chapter.day - 3] === key
    )
      cue = 'aiTrick';
    else if (mine && data.skill === 'explode') cue = data.friendlyFire ? 'blast2' : 'pawnCall';
    else if (mine && data.taken === 2 && !spoken.has('multi')) cue = 'multi';
    else if (mine && data.taken > 2) cue = 'aiSurprise';
    else if (mine && data.skill === 'merge') cue = 'merge';
    else if (mine && data.skill === 'stack' && key !== 'pawn') cue = 'stack';
    else if (
      skill &&
      mine &&
      (['charge', 'shoot', 'wave', 'grow'].includes(data.skill) || (data.skill === 'jump' && data.depth > 1))
    )
      cue = first;
    else if (mine && data.capture && data.taken >= 2) cue = 'aiSurprise';
    else if (!mine && data.capture && data.taken >= 2) cue = 'mySurprise';
    else if (ply >= 34 && data.left <= 9) cue = mine ? 'myLate' : 'aiLate';
    else if (!mine && ply >= 19 && ply < 37 && Math.abs(lead - 50) < 9) cue = 'aiWait';
    if (cue && line(cue, ply)) {
      if (!data.ended) answer(cue, ply, mine);
      return true;
    }
    return !!channel || Date.now() - lastLine < 3000;
  }
  function swing(pct, ply) {
    if (!chapter || chapter.practice || !ply || ply <= historyPly) return;
    const change = pct - lead;
    if (lead >= 63) peak = 1;
    else if (lead <= 37) peak = -1;
    historyPly = ply;
    lead = pct;
    if (ply < 5 || pct === 0 || pct === 100) return;
    if (change >= 16 || (peak === -1 && pct >= 57)) {
      line('mySwing', ply);
      peak = 0;
    } else if (change <= -16 || (peak === 1 && pct <= 43)) {
      line('aiSwing', ply);
      peak = 0;
    }
  }
  function verdict(winner) {
    return winner === 'draw' ? 'judgeDraw' : winner === 'red' ? 'judgeRed' : 'judgeBlack';
  }
  function finish(scene, outcome, plies, showedNewSkill = false) {
    exchange = null;
    react(outcome === 'win', outcome === 'draw' ? 'wry' : 'smile', outcome === 'draw' ? 'wry' : 'shock');
    if (!chapter || scene.practice) return;
    // The player alternates seats through game nine. Only the referee
    // announces the result. Wait for a finishing call before her verdict.
    const winner = outcome === 'win' ? getPlayerSideForDay(scene.day) : getAiSideForDay(scene.day);
    const decision = verdict(outcome === 'draw' ? 'draw' : winner);
    const response =
      outcome === 'draw'
        ? 'aiEven'
        : outcome !== 'win'
          ? 'aiAgain'
          : scene.day === 9
            ? 'pThanks'
            : scene.day === 10
              ? 'pOneMore'
              : showedNewSkill
                ? 'pTrain'
                : 'aiLearn';
    if (!plies) stop();
    const own = session;
    const side = document.querySelector('.story-game-side');
    const canSpeak = () =>
      own === session &&
      chapter?.id === scene.id &&
      !document.hidden &&
      !document.querySelector('dialog[open]');
    const reactAfter = () => {
      if (!canSpeak() || scene.day === 1) return;
      side?.classList.remove('announcing');
      line(response, 0, true);
    };
    const reply = () => {
      if (!canSpeak()) return;
      if (channel) {
        pendingEnd = setTimeout(reply, 170);
        return;
      }
      side?.classList.add('announcing');
      const afterVerdict = () => {
        pendingEnd = setTimeout(reactAfter, 190);
      };
      if (!speak(decision, document.querySelector('.game-verdict'), afterVerdict))
        pendingEnd = setTimeout(reactAfter, 1000);
    };
    clearTimeout(pendingEnd);
    pendingEnd = setTimeout(reply, 350);
  }
  let pendingEnd = 0;
  function reset(full = false) {
    stop();
    clearTimeout(pendingEnd);
    exchange = null;
    lead = 50;
    historyPly = peak = 0;
    lastPly = 0;
    react(true, 'grit', 'grit');
    if (full) {
      spoken.clear();
      lastLine = 0;
    }
  }
  function replay(el) {
    if (!el.dataset.cue) return;
    const playing = el === channel?.element;
    stop();
    if (!playing && soundOn && levels.voice) speak(el.dataset.cue, el);
    else if (!soundOn || !levels.voice) {
      el.querySelector('b').textContent = '语音已关闭';
      setTimeout(() => {
        if (el.isConnected)
          el.querySelector('b').innerHTML = byline(VoiceBook[el.dataset.cue][0], el.dataset.cue);
      }, 1300);
    }
  }
  function control() {
    return `<div class="sound-mix">${[
      ['music', '配乐'],
      ['voice', '对白'],
      ['effects', '音效'],
    ]
      .map(
        ([key, name]) =>
          `<label><b>${name}</b><input type="range" min="0" max="100" step="1" value="${levels[key]}" data-volume="${key}"><output>${levels[key]}</output></label>`,
      )
      .join('')}</div>`;
  }
  function sync() {
    BoardAudio.sync();
    if (!soundOn) {
      stop();
      StageFoley.stop();
    }
    music();
  }
  document.addEventListener('input', (e) => {
    const k = e.target?.dataset?.volume;
    if (!Object.hasOwn(levels, k)) return;
    levels[k] = Number(e.target.value);
    e.target.nextElementSibling.textContent = String(levels[k]);
    localStorage.setItem('kw_vol_' + k, String(levels[k]));
    if (k === 'effects') BoardAudio.sync();
    if (k === 'voice' && channel) channel.audio.volume = levels.voice * 0.01;
    music();
  });
  function unlock() {
    if (!activated) {
      activated = true;
      music();
    }
  }
  document.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('keydown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
      for (const track of underlays) track.pause();
    } else music();
  });
  window.addEventListener('pagehide', () => {
    stop();
    for (const track of underlays) track.pause();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) music();
  });
  return {
    enter,
    score,
    perform,
    playhead,
    hold,
    lines,
    names,
    byline,
    voiceCredit,
    quote,
    control,
    respond,
    swing,
    finish,
    verdict,
    replay,
    reset,
    sync,
    levels,
    line,
    stop,
    face,
    setFace,
    button,
    react,
  };
})();
