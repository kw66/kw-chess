// Original, short physical cues for the optional illustrated performance.
// No recordings, microphone, downloads, or independent global volume setting.
const StageFoley = (() => {
  let active;
  const buffers = new WeakMap();
  function noise(ctx) {
    let buffer = buffers.get(ctx);
    if (!buffer) {
      buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2.3), ctx.sampleRate);
      const a = buffer.getChannelData(0);
      let s = 36167;
      for (let i = 0; i < a.length; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        a[i] = s / 2147483648 - 1;
      }
      buffers.set(ctx, buffer);
    }
    return buffer;
  }
  function score(ctx, shot, gain = 1) {
    const at = ctx.currentTime + 0.01,
      bus = ctx.createGain(),
      nodes = [];
    bus.gain.value = gain;
    bus.connect(ctx.destination);
    function strike(source, filter, offset, attack, hold, decay, volume) {
      const t = at + offset,
        env = ctx.createGain(),
        v = env.gain;
      v.setValueAtTime(0.000001, t);
      v.linearRampToValueAtTime(volume, t + attack);
      if (hold) v.setValueAtTime(volume, t + attack + hold);
      v.exponentialRampToValueAtTime(0.000001, t + attack + hold + decay);
      (filter ? source.connect(filter) : source).connect(env).connect(bus);
      source.start(t);
      source.stop(t + attack + hold + decay + 0.01);
      nodes.push(source);
    }
    function metal(t, hz, v, decay, bend = 1) {
      const tone = ctx.createOscillator();
      tone.frequency.setValueAtTime(hz, at + t);
      if (bend !== 1) tone.frequency.exponentialRampToValueAtTime(hz * bend, at + t + decay * 0.5);
      strike(tone, null, t, 0.003, 0, decay, v);
    }
    function air(t, hz, amplitude, decay, swish = 0.005, hold = 0, q = 0.85) {
      const hiss = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      hiss.buffer = noise(ctx);
      hiss.loop = true;
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = q;
      strike(hiss, filter, t, swish, hold, decay, amplitude);
    }
    function tap(t, hz = 393, k = 1) {
      air(t, 2080, 0.063 * k, 0.057);
      metal(t + 0.024, hz * 0.49, 0.013 * k, 0.27, 0.95);
      metal(t, hz, 0.072 * k, 0.155, 0.87);
      metal(t, hz * 1.64, 0.052 * k, 0.085, 0.9);
      metal(t, hz * 3.6, 0.031 * k, 0.078);
    }
    function bell(t, hz, k = 1) {
      metal(t, hz, 0.042 * k, 1.13);
      metal(t, hz * 1.006, 0.018 * k, 0.75);
      metal(t, hz * 2.45, 0.017 * k, 0.77);
      metal(t, hz * 3.38, 0.008 * k, 0.44);
    }
    function shutter(t, k) {
      air(t, 2215, 0.11 * k, 0.1);
      tap(t, 677, 0.43 * k);
      air(t + 0.038, 1250, 0.148 * k, 0.085);
      tap(t + 0.042, 420, 0.46 * k);
    }
    switch (shot) {
      case 'champion':
        bell(0.14, 987);
        bell(0.39, 1318, 0.45);
        break;
      case 'morning':
      case 'call':
        metal(0.1, 784, 0.044, 0.52);
        metal(0.24, 1175, 0.037, 0.64);
        break;
      case 'ai':
      case 'midnight':
        bell(0.07, 659, 0.68);
        bell(0.33, 784, 0.73);
        bell(0.6, 988, 0.58);
        break;
      case 'broadcast':
      case 'interview':
        shutter(0.09, 0.85);
        shutter(0.48, 0.61);
        shutter(0.72, 0.44);
        break;
      case 'contract':
      case 'chalk':
        air(0.08, 2760, 0.064, 0.27, 0.04, 0.065, 1.3);
        air(0.27, 2240, 0.065, 0.33, 0.03, 0.1, 1.4);
        air(0.6, 3660, 0.044, 0.22, 0.04, 0.08, 1.6);
        if (shot === 'contract') tap(0.89, 243, 0.94);
        break;
      case 'rain':
        // The loop crosses short grains of filtered rain. Sparse drops hit a sill.
        air(0, 2600, 0.012, 1.5, 0.38, 60, 0.68);
        air(0, 540, 0.027, 1.3, 0.65, 60, 0.63);
        for (let i = 0; i < 24; i++) {
          const t = 0.32 + i * 0.97 + Math.sin(i * 19) * 0.46;
          air(t, 2050 + (i % 4) * 400, 0.036, 0.27, 0.001);
          metal(t, 650 + ((i * 297) % 660), 0.012, 0.25, 1.65);
        }
        break;
      case 'awaken':
        tap(0.1, 474);
        tap(0.38, 416);
        tap(0.5, 602, 0.7);
        break;
      case 'supper':
      case 'debate':
        tap(0.12, 264, 0.64);
        bell(0.13, 1552, 0.55);
        bell(0.163, 2270, 0.31);
        break;
      case 'club':
      case 'opening-duel':
        tap(0.15, 440);
        tap(0.49, 330, 0.85);
        break;
      case 'final':
        air(0.07, 510, 0.13, 0.85, 0.24);
        metal(0.36, 155, 0.085, 0.93, 0.64);
        bell(0.48, 784, 0.61);
        break;
      case 'promise':
        tap(0.17, 210, 0.5);
        bell(0.18, 784);
        bell(0.43, 1175, 0.45);
        break;
      case 'victory':
        for (const [i, hz] of [587, 740, 880, 1175].entries()) bell(0.1 + i * 0.172, hz, 0.86);
        break;
    }
    return () => {
      const t = ctx.currentTime;
      bus.gain.setTargetAtTime(0, t, 0.007);
      for (const source of nodes) source.stop(t + 0.04);
    };
  }
  function stop() {
    active?.();
    active = undefined;
  }
  function play(shot) {
    stop();
    if (!soundOn || !SceneSound.levels.effects || document.hidden || !audioContext) return;
    active = score(audioContext, shot, SceneSound.levels.effects * 0.01);
  }
  return { stop, play, score };
})();
