// All boards share the same effects. Direct file opens also work without fetch.
// Maintain a few independent tails for consecutive footsteps and blasts.
const BoardAudio = (() => {
  const gainByKey = {
    lift: 0.22,
    wood: 0.57,
    take: 0.61,
    hoof: 0.42,
    dash: 0.39,
    ram: 0.68,
    fire: 0.53,
    fuse: 0.5,
    blast: 0.7,
    blade: 0.6,
    quake: 0.56,
    stack: 0.51,
    join: 0.45,
    rise: 0.48,
  };
  const samples = new Map(),
    live = new Map(),
    timers = new Set();
  let bus;
  const enabled = () => soundOn && SceneSound.levels.effects > 0 && !document.hidden;
  const level = () => SceneSound.levels.effects / 100;
  const path = (key) => './assets/audio/board/' + key + '.mp3';
  function prepare() {
    if (!enabled() || !window.AudioContext || window.location.protocol === 'file:') return;
    audioContext ??= new AudioContext();
    const ctx = audioContext;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (bus) return;
    bus = ctx.createGain();
    bus.gain.value = level();
    bus.connect(ctx.destination);
    // Each sample can become available independently. If an action is
    // triggered before decoding completes, let a media element play it once.
    for (const key of Object.keys(gainByKey)) {
      fetch(path(key))
        .then((r) => r.arrayBuffer())
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then((buffer) => samples.set(key, buffer))
        .catch(() => {
          /* playMedia also covers browsers without an MP3 decoder in Web Audio. */
        });
    }
  }
  function stopOne(node) {
    if (live.get(node)?.media) node.pause();
    else node.stop();
    live.delete(node);
  }
  function stop() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const node of live.keys()) stopOne(node);
  }
  function sync() {
    if (!enabled()) stop();
    if (bus) bus.gain.setTargetAtTime(level(), audioContext.currentTime, 0.008);
    for (const [node, info] of live) if (info.media) node.volume = info.amount * level();
  }
  function watch(node, media = false, amount = 1) {
    if (live.size >= 10) stopOne(live.keys().next().value);
    live.set(node, { media, amount });
    node.onended = () => {
      live.delete(node);
      if (!media) node.disconnect();
    };
  }
  // Some WebKit ports can play MP3 but expose no AudioContext.
  function playMedia(key, amount, rate) {
    if (typeof Audio === 'undefined') return;
    const clip = new Audio();
    clip.src = path(key);
    clip.volume = level() * amount;
    clip.preservesPitch = false;
    clip.playbackRate = rate;
    watch(clip, true, amount);
    clip.onerror = clip.onended;
    clip.play().catch(() => live.delete(clip));
  }
  function play({ key, col = 4, gain = 1, rate = 1 }) {
    if (!Object.hasOwn(gainByKey, key) || ![col, gain, rate].every(Number.isFinite) || !enabled()) return;
    const amount = gainByKey[key] * Math.max(0, Math.min(1, gain));
    const speed = Math.max(0.7, Math.min(1.55, rate));
    prepare();
    const buffer = samples.get(key);
    const ctx = audioContext;
    if (!buffer || ctx?.state !== 'running') return playMedia(key, amount, speed);
    const player = ctx.createBufferSource(),
      volume = ctx.createGain();
    player.buffer = buffer;
    player.playbackRate.value = speed;
    volume.gain.value = amount;
    player.connect(volume);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.36, Math.min(0.36, (col - 4) * 0.085));
      volume.connect(pan).connect(bus);
    } else volume.connect(bus);
    watch(player);
    player.start();
  }
  function receive(e) {
    if (e.data?.type !== 'board-foley') return;
    // An open replay owns the sound even if the live AI is still moving.
    const host = document.querySelector('dialog[open]') || document;
    const frame = host.querySelector('iframe[data-story-game-frame],iframe[data-sound-board]');
    if (frame?.contentWindow && e.source === frame.contentWindow) play(e.data);
  }
  function drill(f, flight, arrival) {
    const track = MoveAudio.track(f, play, !flight);
    if (!flight) {
      track.end();
      return;
    }
    function at(ms, fn) {
      const id = setTimeout(() => {
        timers.delete(id);
        if (flight.isConnected && enabled()) fn();
      }, ms);
      timers.add(id);
    }
    track.start();
    if (f.kind === 'explode') {
      track.ignite();
      f.sources.forEach(({ round }, i, list) => {
        if (i && round === list[i - 1].round) return;
        at(130 + (round - 1) * 520, () =>
          track.blast(
            round - 1,
            list.filter((v) => v.round === round),
          ),
        );
      });
    } else {
      if (f.kind === 'charge') at(260, track.ram);
      if (f.origin === 'H')
        f.path.slice(1, -1).forEach((_, i) => at(335 * (i + 1) - 50, () => track.hop(i + 1)));
      at(arrival - 46, () => {
        if (f.wave.length) track.wave();
        track.end();
      });
    }
  }
  for (const k of ['pointerdown', 'keydown'])
    document.addEventListener(k, prepare, { once: true, capture: true });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
  window.addEventListener('message', receive);
  return { play, drill, stop, sync };
})();
