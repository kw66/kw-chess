// Two-syllable calls use the same notation as the move log, independent of board rotation.
const MoveReader = (() => {
  const same = { 車: '车', 馬: '马', 砲: '炮', 仕: '士', 相: '象' };
  function tokens(label) {
    const [base, ...extra] = (label || '')
      .replace(/[一二三四五六七八九]/g, (n) => '零一二三四五六七八九'.indexOf(n))
      .split(' · ');
    if (!/^[车車马馬炮砲相象仕士将帅兵卒][1-9](?:[进退平][1-9]|合体|自爆)$/.test(base)) return [];
    if (extra.some((t) => !/^(冲撞|叠层|移上层|拆[1-4]层)$/.test(t))) return [];
    return [(same[base[0]] || base[0]) + base[1], base.slice(2), ...extra];
  }
  const heads = {
    车: 'r',
    马: 'h',
    炮: 'c',
    象: 'b',
    士: 'a',
    兵: 'p',
    卒: 'z',
    帅: 'k',
    将: 'j',
    进: 'in',
    退: 'out',
    平: 'across',
  };
  const extra = { 合体: 'merge', 自爆: 'blast', 冲撞: 'charge', 叠层: 'stack', 移上层: 'top' };
  function file(key) {
    const stem = extra[key] || (key.startsWith('拆') ? 'split' : heads[key[0]]) + key[1];
    return './assets/audio/calls/' + stem + '.mp3';
  }
  let active;
  const decoded = new Map();
  function prepare() {
    if (!window.AudioContext || window.location.protocol === 'file:') return;
    audioContext ??= new AudioContext();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  }
  function stop() {
    if (!active) return;
    const old = active;
    active = null;
    clearTimeout(old.timer);
    for (const node of old.players) {
      node.onended = node.onerror = null;
      if (old.gain) {
        node.stop();
        node.disconnect();
      } else node.pause();
    }
    old.gain?.disconnect();
    old.el?.classList.remove('reading-move');
    old.done();
  }
  function volume(level) {
    if (!active) return;
    active.volume = level / 100;
    if (active.gain) active.gain.gain.value = active.volume;
    else for (const clip of active.players) clip.volume = active.volume;
  }
  function playMedia(turn, keys) {
    for (const key of keys) {
      const clip = new Audio();
      clip.preload = 'auto';
      clip.src = file(key);
      clip.volume = turn.volume;
      turn.players.push(clip);
    }
    let index = 0;
    function next() {
      if (turn !== active) return;
      const clip = turn.players[index++];
      if (!clip) return stop();
      clip.onended = next;
      clip.onerror = turn.end;
      clip.play().catch(turn.end);
    }
    next();
  }
  function decode(ctx, key) {
    if (!decoded.has(key)) {
      const data = fetch(file(key))
        .then((res) => {
          if (!res.ok) throw Error('missing recording');
          return res.arrayBuffer();
        })
        .then((buffer) => ctx.decodeAudioData(buffer))
        .catch((error) => {
          decoded.delete(key);
          throw error;
        });
      decoded.set(key, data);
    }
    return decoded.get(key);
  }
  async function play(turn, keys) {
    prepare();
    if (document.hidden) return stop();
    turn.el?.classList.add('reading-move');
    const ctx = audioContext;
    if (window.location.protocol === 'file:' || ctx?.state !== 'running') return playMedia(turn, keys);
    let buffers;
    try {
      buffers = await Promise.all(keys.map((k) => decode(ctx, k)));
    } catch {
      if (turn === active) playMedia(turn, keys);
      return;
    }
    if (turn !== active) return;
    const gain = (turn.gain = ctx.createGain());
    gain.gain.value = turn.volume;
    gain.connect(ctx.destination);
    let time = ctx.currentTime + 0.02;
    for (const buffer of buffers) {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      turn.players.push(node);
      node.start(time, 0, buffer.duration);
      time += buffer.duration;
    }
    turn.players.at(-1).onended = turn.end;
  }
  function read(label, el, level, done) {
    const keys = tokens(label);
    if (!keys.length || !level) return false;
    stop();
    const turn = (active = { el, volume: level / 100, players: [], done });
    turn.end = () => {
      if (active === turn) stop();
    };
    turn.timer = setTimeout(turn.end, 4800);
    play(turn, keys).catch(turn.end);
    return true;
  }
  return { tokens, file, read, prepare, volume, stop, busy: () => !!active };
})();
