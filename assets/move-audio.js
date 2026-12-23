// Shared by the live board, recorded moves and the small lesson boards.
// Phases are called from the animation itself. The score never drives play.
const MoveAudio = (() => {
  function track(f, emit, compact = false) {
    const landing = f.push.at(-1) || f.to;
    const jumping = f.awake && f.origin === 'H' && (f.path.length > 2 || f.action === 'jump');
    const firing = f.awake && f.screens.length > 0;
    const charge = f.kind === 'charge';
    const send = (key, cell = landing, gain = 1, rate = 1) => emit({ key, col: cell.col, gain, rate });
    let done = false;
    const wave = () => {
      const blade = f.origin === 'A';
      const layers = Math.min(4, f.range || 1);
      send(blade ? 'blade' : 'quake', f.to, f.impact.length ? 1 : 0.74, 1.05 - 0.035 * layers);
    };
    const blast = (n, sources) => {
      // One hit per simultaneous group, weighted by its centre and size.
      const col = sources.reduce((total, p) => total + p.col, 0) / sources.length;
      send('blast', { col }, sources.length > 1 ? 1 : 0.88, 1 + 0.069 * Math.min(n, 4));
    };
    return {
      start() {
        if (compact) return;
        if (charge) send('dash', f.from, 0.76);
        else if (firing) send('fire', f.from, 0.92, 1.03 - Math.min(4, f.screens.length) * 0.037);
        else if (jumping && f.path.length === 2) send('hoof', f.from, 0.63, 0.96);
        else if (f.left || f.kind === 'merge') send('lift', f.from, 0.65, 0.89);
      },
      hop(i) {
        if (jumping && !compact) send('hoof', f.path[i], 0.76, 0.93 + Math.min(7, i) * 0.052);
      },
      ram() {
        if (!compact) send('ram', f.target);
      },
      ignite() {
        if (!compact) send('fuse', f.from, 0.75);
      },
      blast(i, sources) {
        if (!compact) blast(i, sources);
      },
      wave() {
        if (compact) return;
        send(f.kind === 'eat' ? 'take' : 'wood', f.to, 0.54, 0.93);
        wave();
      },
      end() {
        if (done) return;
        done = true;
        if (f.kind === 'explode') {
          if (compact) send('blast', f.from, 0.91);
          return;
        }
        if (f.wave.length) {
          if (compact) wave();
          return;
        }
        if (compact && charge) send('ram', f.target);
        if (f.growth) {
          send('take', landing, 0.73, 0.86);
          send('rise', landing, 0.79);
        } else if (f.join || f.kind === 'merge') {
          if (f.join && f.join !== 'P') send('stack');
          else {
            send('join',landing,1,f.join==='P' ? 1.12 : 1);
            if (!compact) send('join',landing,.42,f.join==='P' ? .84 : .75);
          }
        } else if (compact && (charge || firing || jumping)) {
          if (!charge) send(firing ? 'fire' : 'hoof');
        } else if (!charge || f.push.length) {
          send(f.impact.length ? 'take' : 'wood', landing, 1, charge || firing ? 0.91 : jumping ? 1.08 : 1);
        }
      },
    };
  }
  function board(cue) {
    if (window === parent) return;
    parent.postMessage(
      {
        type: 'board-foley',
        ...cue,
        col: isBoardFlipped() ? 8 - cue.col : cue.col,
      },
      '*',
    );
  }
  return { track, board };
})();
