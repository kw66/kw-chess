// The game never waits on an audio file. A scene change invalidates all scheduled lines.
const SceneSound = (() => {
  const names = {
    裁: '裁判 · 豆包',
    心: '八冠王 · 心声',
    我: '八冠王',
    机: '大肥鱼',
    旁: '旁白',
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
    if (!el || el.dataset.playerId) return;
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
  let director,
    arriving,
    queued,
    lastPly = -1,
    lastLine = 0,
    finished = false,
    matchTimer = 0;
  const playlist = [];
  const options = [
    ['mix', '对白穿插报棋'],
    ['all', '逐手报棋'],
    ['talk', '只听对白'],
    ['off', '关闭局内语音'],
  ];
  const guestOptions = [['mix','间隔报棋'], ['all','逐手报棋'], ['off','关闭局内语音']];
  function preference(guest) {
    const normal = localStorage.getItem('kw_match_voice');
    const value = guest ? localStorage.getItem('kw_guest_voice') : normal;
    if ((guest ? guestOptions : options).some(([key])=>key===value)) return value;
    return normal==='off'||normal==='talk'?'off':normal==='all'?'all':'mix';
  }
  let guestActive=false, setting=preference(false);
  const calls = () => setting === 'mix' || setting === 'all';
  const canHear = () => soundOn && activated && levels.voice && !document.hidden;
  const reading = () => typeof MoveReader !== 'undefined' && MoveReader.busy();
  function clearMatch() {
    clearTimeout(matchTimer);
    queued = arriving = null;
    playlist.length = 0;
    if (reading()) MoveReader.stop();
  }
  const underlays = new Set();
  function ramp() {
    if (fade) return;
    const tick = () => {
      fade = 0;
      let moving = false;
      const volume =
        soundOn && !document.hidden
          ? levels.music * 0.01 * (channel?.audio?.paused === false || reading() ? 0.31 : 1)
          : 0;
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
    clearMatch();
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
    audio.src = './assets/audio/voice/' + id + '.mp3?v=novel1';
    audio.volume = levels.voice * 0.01;
    pending = setTimeout(end, Math.max(4800, (VoiceBook[id][3] + 3) * 1000));
    audio.play().catch(end);
    return true;
  }
  function quote(scene) {
    return '<blockquote>' + scene.quote + '</blockquote>';
  }
  function byline(role) {
    return names[role] || '';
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
    // Resume the same take without repeating the beginning of the paragraph.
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
    clearTimeout(pendingEnd);
    chapter = match ? scene : null;
    guestActive=!!(chapter?.practice && document.querySelector('.story-game-side')?.dataset.guest);
    setting=preference(guestActive);
    director = chapter && MatchCues.create(Chronicle.notebook(chapter).memory);
    lastPly = -1;
    lastLine = 0;
    finished = false;
    score(scene, match);
    if (match && calls() && canHear()) MoveReader.prepare();
  }
  function line(id, didMove = 0, force = false, origin = '',memory=null) {
    const card = document.querySelector('.soul-voice');
    if (!card || !chapter || !VoiceBook[id] || document.querySelector('dialog[open]')) return false;
    if (!force && channel) return false;
    stop();
    lastLine = Date.now();
    const [role, text, mood] = VoiceBook[id];
    card.dataset.cue = id;
    card.dataset.mood = mood;
    card.dataset.mark = marks[mood];
    card.dataset.ply = didMove;
    const houseLine = chapter.practice && !guestActive && role === '机';
    const actor = card.querySelector('picture');
    if (houseLine) actor.outerHTML = ChessRoster.face(ChessRoster.house);
    else {
      delete actor.dataset.playerId;
      setFace(actor, role, mood);
    }
    const title = card.querySelector('b');
    title.textContent = houseLine ? ChessRoster.house.name : names[role];
    if (origin) {
      const move = document.createElement('small');
      move.textContent = '第' + didMove + '手 · ' + origin.split(' · ')[0];
      if(memory){
        move.textContent='学自第 '+memory.day+' 局 · 第 '+memory.ply+' 手';
        move.title=memory.label+' · '+memory.name;
        react(false,'star','wry');
      }
      title.append(move);
    }
    card.querySelector('span').textContent = '「' + text + '」';
    const repeat = card.querySelector('button');
    repeat.hidden = finished || !soundOn || !levels.voice;
    repeat.title = '重听' + names[role] + '的这句话';
    if (!SoulStage.reduced())
      card.animate(
        [
          { opacity: 0.7, translate: '0 3px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 214 },
      );
    if (setting !== 'off') speak(id, card);
    return true;
  }
  function opening() {
    if (!chapter || lastPly > 0 || setting === 'all' || setting === 'off') return;
    const side = document.querySelector('.story-game-side');
    if (side?.dataset.guest) return;
    const red = side?.dataset.side === 'red';
    const id =
      chapter.day === 1
        ? 'aiMeet'
        : !red
          ? 'aiFirst'
          : chapter.day === 9
            ? 'myHello'
            : chapter.day === 10
              ? 'aiReady'
              : chapter.day === 5
                ? 'aiYourTurn'
                : 'myFirst';
    line(id);
  }
  function repeat(card) {
    if (!chapter || !card?.dataset.cue || !canHear() || finished) return;
    const inFlight = arriving;
    stop();
    arriving = inFlight;
    speak(card.dataset.cue, card);
  }
  function respond(data, mine) {
    if (!chapter || finished || data.ply <= lastPly) return;
    // A chain has several animation events. Its last round has the final check status.
    arriving = { ...data, mine };
    if (setting !== 'all') {
      queued = null;
      clearTimeout(matchTimer);
    }
    if (data.check || data.taken > 1 || data.ride) react(mine, 'grit', 'shock');
    else if (data.capture) react(mine, 'wry', 'grit');
    else if (data.join || data.skill === 'merge') react(mine, 'smile', 'wry');
    else if (data.ply % 3 === 0) react(mine, 'grit', 'grit');
  }
  function deliver() {
    const item = queued;
    if (!item) return;
    if (finished || item.ply !== lastPly || document.hidden || document.querySelector('dialog[open]')) {
      queued = null;
      return;
    }
    if (channel || reading()) {
      if (Date.now() < item.expires) matchTimer = setTimeout(deliver, 85);
      else queued = null;
      return;
    }
    queued = null;
    if (item.cue) {
      if (line(item.cue.id, item.ply, false, item.label,item.cue.memory)) director.mark(item.cue);
    } else if (canHear() && calls()) {
      const button = document.querySelector('.recent-plies [data-ply="' + item.ply + '"]');
      if (MoveReader.read(item.label, button, levels.voice, ramp)) {
        lastLine = Date.now();
        ramp();
      }
    }
  }
  // Only the dedicated reader queues consecutive moves. A reaction is
  // disposable once a new action has started, a recorded move is not.
  function readNext() {
    if (reading() || !playlist.length) return;
    if (finished || !canHear() || document.querySelector('dialog[open]')) {
      playlist.length = 0;
      return;
    }
    const { ply, label } = playlist.shift();
    const button = document.querySelector('.recent-plies [data-ply="' + ply + '"]');
    const next = () => {
      ramp();
      if (playlist.length) matchTimer = setTimeout(readNext, 25);
    };
    if (MoveReader.read(label, button, levels.voice, next)) ramp();
    else next();
  }
  function swing(value, ply, move, ended = false) {
    if (!chapter || finished || ply === lastPly) return;
    const d = arriving;
    arriving = null;
    if (!ply || ply < lastPly || !d || d.ply !== ply) {
      director.reset(value);
      lastPly = ply;
      return;
    }
    lastPly = ply;
    if (ended || d.ended || setting === 'off') return;
    if (setting === 'all') {
      if (canHear() && move?.label && !document.querySelector('dialog[open]')) {
        playlist.push({ ply, label: move.label });
        clearTimeout(matchTimer);
        matchTimer = setTimeout(readNext, 25);
      }
      return;
    }
    const guest = document.querySelector('.story-game-side')?.dataset.guest;
    const cue = guest ? null : director.next(d, value);
    const since = Date.now() - lastLine;
    if (cue) {
      if (cue.priority < 3 && since < 2050 && cue.kind !== 'capture') return;
      if (cue.priority >= 3 && reading()) MoveReader.stop();
    } else if (!calls() || !move?.label || (setting === 'mix' && (since < 3850 || channel))) return;
    queued = { ply, cue, label: move?.label, expires: Date.now() + (cue?.priority >= 3 ? 2700 : 1450) };
    // Allow the board to publish its matching move buttons before highlighting one.
    if (cue) deliver();
    else matchTimer = setTimeout(deliver, 25);
  }
  function readMove(label, element) {
    if (!canHear() || !label) return;
    if (channel && !channel.held && !finished) stop();
    if (channel && !channel.held) return;
    if (MoveReader.read(label, element, levels.voice, ramp)) ramp();
  }
  function verdict(winner) {
    return winner === 'draw' ? 'judgeDraw' : winner === 'red' ? 'judgeRed' : 'judgeBlack';
  }
  function finish(scene, outcome, plies, showedNewSkill = false) {
    finished = true;
    clearMatch();
    const replay = document.querySelector('.soul-voice button');
    if (replay) replay.hidden = true;
    react(outcome === 'win', outcome === 'draw' ? 'wry' : 'smile', outcome === 'draw' ? 'wry' : 'shock');
    if (setting === 'off' || scene.practice) {
      stop();
      return;
    }
    if (!chapter) return;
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
  function reset() {
    stop();
    clearTimeout(pendingEnd);
    lastPly = -1;
    lastLine = 0;
    finished = false;
    director?.reset(50);
    react(true, 'grit', 'grit');
  }
  function picker(guest=guestActive) {
    const value=preference(guest);
    return (
      `<label class="match-audio">局内语音<select data-match-audio${guest?' data-guest-voice':''}>` +
      (guest?guestOptions:options)
        .map(
          ([key, label]) =>
            '<option value="' + key + '"' + (key === value ? ' selected' : '') + '>' + label + '</option>',
        )
        .join('') +
      '</select></label>'
    );
  }
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el.matches?.('[data-match-audio]')) return;
    const guest=el.hasAttribute('data-guest-voice');
    if (!(guest?guestOptions:options).some(([k]) => k === el.value)) return;
    localStorage.setItem(guest?'kw_guest_voice':'kw_match_voice', el.value);
    if(guest!==guestActive)return;
    setting = el.value;
    if (chapter && !finished) {
      stop();
      SoulStage.resetVoice();
      if (calls() && canHear()) MoveReader.prepare();
    }
  });
  function control() {
    return `<div class="sound-mix">${[
      ['music', '配乐'],
      ['voice', '配音'],
      ['effects', '音效'],
    ]
      .map(
        ([key, name]) =>
          `<label><b>${name}</b><input type="range" min="0" max="100" step="1" value="${levels[key]}" data-volume="${key}" style="--filled:${levels[key]}%"><output>${levels[key]}</output></label>`,
      )
      .join('')}${picker()}</div>`;
  }
  function updateButton() {
    const desk = document.querySelector('.arena #repeat-booth');
    if (desk) desk.disabled = !desk.closest('.started') || !soundOn || !levels.voice;
    const replay = document.querySelector('.soul-voice[data-cue] button');
    if (replay) replay.hidden = finished || !soundOn || !levels.voice;
  }
  function sync() {
    updateButton();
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
    e.target.style.setProperty('--filled', levels[k] + '%');
    e.target.nextElementSibling.textContent = String(levels[k]);
    localStorage.setItem('kw_vol_' + k, String(levels[k]));
    if (k === 'effects') BoardAudio.sync();
    if (k === 'voice') updateButton();
    if (k === 'voice' && channel) channel.audio.volume = levels.voice * 0.01;
    if (k === 'voice' && reading()) MoveReader.volume(levels.voice);
    music();
  });
  function unlock() {
    if (!activated) {
      activated = true;
      if (chapter && calls() && canHear()) MoveReader.prepare();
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
    names,
    byline,
    quote,
    control,
    opening,
    readMove,
    busy: () => !!channel || reading(),
    repeat,
    picker,
    get setting() {
      return setting;
    },
    respond,
    swing,
    finish,
    verdict,
    reset,
    sync,
    levels,
    line,
    stop,
    face,
    setFace,
    react,
  };
})();
