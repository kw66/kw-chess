// All boards share one decoded sample bank, including offline games.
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
  const live = new Set(),
    timers = new Set();
  let ready,
    bus,
    revision = 0;
  const enabled = () => soundOn && SceneSound.levels.effects > 0 && !document.hidden;
  function prepare() {
    if (!enabled() || !window.AudioContext) return;
    if (!audioContext) audioContext = new AudioContext();
    const ctx = audioContext;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!ready) {
      bus = ctx.createGain();
      bus.gain.value = SceneSound.levels.effects / 100;
      bus.connect(ctx.destination);
      const bytes = Uint8Array.from(atob(BoardBank.mp3), (c) => c.charCodeAt(0));
      ready = ctx.decodeAudioData(bytes.buffer).catch(() => null);
    }
    return ready;
  }
  function stop() {
    revision++;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const node of live) node.stop();
    live.clear();
  }
  function sync() {
    if (!enabled()) stop();
    if (bus) bus.gain.setTargetAtTime(SceneSound.levels.effects / 100, audioContext.currentTime, 0.008);
  }
  function play({ key, col = 4, gain = 1, rate = 1 }) {
    if (!Object.hasOwn(gainByKey, key) || ![col, gain, rate].every(Number.isFinite) || !enabled()) return;
    const current = revision;
    prepare()?.then((buffer) => {
      if (current !== revision || !enabled()) return;
      if (!buffer) {
        playStone(key === 'take');
        return;
      }
      const ctx = audioContext;
      if (ctx.state !== 'running') return;
      const player = ctx.createBufferSource(),
        volume = ctx.createGain();
      const [offset, duration] = BoardBank.clips[key];
      player.buffer = buffer;
      player.playbackRate.value = Math.max(0.7, Math.min(1.55, rate));
      volume.gain.value = gainByKey[key] * Math.max(0, Math.min(1, gain));
      player.connect(volume);
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.36, Math.min(0.36, (col - 4) * 0.085));
        volume.connect(pan).connect(bus);
      } else volume.connect(bus);
      if (live.size >= 10) live.values().next().value.stop();
      live.add(player);
      player.onended = () => {
        live.delete(player);
        player.disconnect();
        volume.disconnect();
      };
      player.start(0, offset, duration);
    });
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
