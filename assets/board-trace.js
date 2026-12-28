// The same marks explain an action before a tap and after it in a recording.
// Draw paths underneath the pieces. Only short corner marks sit on top.
function createTracePainter(ctx, px, py, cell) {
  const tau = Math.PI * 2;
  const colors = {
    R: '#aa4915',
    H: '#006d61',
    C: '#aa4318',
    B: '#176597',
    A: '#853775',
    P: '#b6441e',
    K: '#895417',
  };
  const turnInk = ['#a13117', '#be5616', '#8c3e68', '#674480', '#2a6586', '#1e6453'];
  const X = (p) => px(p.col),
    Y = (p) => py(p.row);
  const ink = (f) => (f.kind === 'stack' ? '#145f9a' : colors[f.origin]);
  function outline(path, color, width = 2.5, dash = []) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    ctx.lineWidth = width + 2.5;
    ctx.strokeStyle = '#fff8cc';
    ctx.stroke(path);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.stroke(path);
    ctx.setLineDash([]);
  }
  function ring(p, color, r = 31, dash = []) {
    const a = new Path2D();
    a.arc(X(p), Y(p), r, 0, tau);
    outline(a, color, 2.35, dash);
  }
  function badge(p, text, color, edge = -1, down = 1) {
    ctx.save();
    const radius = text.length > 2 ? 18 : text.length > 1 ? 13 : 10;
    const x = Math.max(radius + 2, Math.min(598 - radius, X(p) + 19 * edge)),
      y = Y(p) + down * 19;
    ctx.beginPath();
    ctx.roundRect(x - radius, y - 10, 2 * radius, 20, 10);
    ctx.lineWidth = 1.7;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fff8d2';
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 14px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#fffbe1';
    ctx.fillText(text, x, y + 0.3, radius * 2 - 2);
    ctx.restore();
  }
  function path(points, color, arc = false, short = false) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      const x = X(a),
        y = Y(a),
        dx = X(b) - x,
        dy = Y(b) - y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) continue;
      // On a straight two-cell leap the square in the middle can be
      // occupied. Arc around that piece so the arrowhead stays readable.
      const straight = arc && (!dx || !dy);
      const bend =
        straight && !dy ? (y < 80 ? -67 : 67) : arc && dy && dx ? Math.min(36, distance * 0.27) : 0;
      const side = straight && !dx ? (x > 520 ? -67 : 67) : 0;
      const p = new Path2D();
      p.moveTo(x, y);
      p.quadraticCurveTo(x + dx * 0.5 + side, y + dy * 0.5 - bend, x + dx, y + dy);
      outline(p, color, 3, [7, 4]);
      if (distance < cell * 1.6 && !short) continue;
      ctx.save();
      ctx.translate(x + dx * 0.5 + side * 0.5, y + dy * 0.5 - bend * 0.5);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.strokeStyle = '#fffcda';
      ctx.lineWidth = 1.3;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  function tile(p, color, alpha = 0.14) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(X(p) - cell * 0.46, Y(p) - cell * 0.46, 0.92 * cell, 0.92 * cell, 8);
    ctx.fill();
    ctx.restore();
  }
  function blast(f) {
    for (const p of f.area || []) tile(p, turnInk[(p.round - 1) % turnInk.length], 0.115);
    for (const s of f.sources) {
      const d = cell * (s.radius + 0.44),
        color = turnInk[(s.round - 1) % turnInk.length];
      const a = Math.max(13, X(s) - d),
        b = Math.max(13, Y(s) - d);
      const p = new Path2D();
      p.roundRect(a, b, Math.min(587, X(s) + d) - a, Math.min(651, Y(s) + d) - b, 9);
      outline(p, color, 1.9, s.round === 1 ? [] : [6, 4]);
      ring(s, color, 30);
    }
  }
  function paintUnder(f) {
    if (!f) return;
    ctx.save();
    const color = ink(f);
    if (f.kind === 'explode') blast(f);
    else {
      if (f.wave.length) {
        const size = f.origin === 'A' ? Math.PI / 4 : 0;
        for (const c of f.wave) {
          tile(c, color, 0.12);
          ctx.save();
          ctx.translate(X(c), Y(c));
          ctx.rotate(size);
          const w = size ? 18 : 21;
          ctx.strokeStyle = color + 'a1';
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.roundRect(-w, -w, 2 * w, 2 * w, 4);
          ctx.stroke();
          ctx.restore();
        }
      }
      path(f.path, color, f.origin === 'H');
      if (f.kind === 'charge') {
        for (const p of f.push) tile(p, color, 0.19);
        if (f.push.length) path([f.target, f.push.at(-1)], color, false, true);
        ring(f.target, color, 30, [4, 4]);
        if (f.push.length) ring(f.push.at(-1), f.join ? '#185d9b' : color, 30);
      }
      for (const p of f.screens) ring(p, '#955315', 30, [3, 4]);
      for (const p of f.path.slice(1, -1)) ring(p, color, 31);
      ring(f.to, color, 30);
      if (f.path.length && f.kind !== 'charge') {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(X(f.to), Y(f.to), 6.5, 0, tau);
        ctx.fill();
      }
    }
    for (const h of f.impact) {
      if (h.moving) continue;
      ring(h, '#ab371e', 30, h.gone ? [] : [5, 4]);
    }
    ctx.restore();
  }
  function paintOver(f, after = false) {
    if (!f) return;
    ctx.save();
    for (const p of f.screens) badge(p, '架', '#805122');
    f.path.slice(1, -1).forEach((p, i) => badge(p, String(i + 1), colors.H));
    const sacrifice = f.impact.find((h) => h.moving);
    if (f.kind === 'charge') {
      if (sacrifice) badge(f.target, '推−' + sacrifice.lost, '#9c3018', 0);
      else badge(f.target, '推', '#a34618');
    }
    if (f.join)
      badge(f.kind === 'charge' ? f.push.at(-1) : f.target, f.join === 'P' ? '合' : '叠', '#125e9d');
    if (f.growth) badge(f.kind === 'charge' ? f.push.at(-1) : f.to, '+1', '#7d3e87');
    if (f.left) badge(f.from, '留' + f.left, '#126355');
    for (const h of f.impact) {
      if (h.moving) {
        if (f.kind !== 'charge') badge(f.from, '−' + h.lost, '#9c3018', f.left ? 0 : -1, f.left ? -1 : 1);
      } else if (f.kind !== 'explode' || !f.sources.some((p) => p.col === h.col && p.row === h.row)) {
        const clash = f.growth && ((h.col === f.to.col && h.row === f.to.row) || f.kind === 'charge');
        // The attacker may now occupy the victim's square. In a replay,
        // name the captured piece so it never looks like the survivor lost a layer.
        const gone = after && h.gone;
        const color = gone && h.owner === 'black' ? '#23484d' : '#9c3018';
        badge(h, _CLASSIC ? '吃' + h.name : (gone ? h.name : '') + '−' + h.lost, color, clash ? 1 : -1, clash ? -1 : 1);
      }
    }
    for (const s of f.sources) {
      badge(s, String(s.round), turnInk[(s.round - 1) % turnInk.length]);
      if (after) {
        ctx.fillStyle = '#a44319';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText('✦', X(s), Y(s));
      }
    }
    ctx.restore();
  }
  function source(f) {
    ctx.save();
    ring(f.from, '#af301a', 31, [8, 3]);
    ctx.restore();
  }
  return { under: paintUnder, above: paintOver, badge, source };
}

// A quick tap still plays. Holding a legal destination pins the preview. When
// the optional tap-to-preview mode is on, the first tap does the same thing.
function boardInspection(surface) {
  const training = _urlParams.has('spectate') && _urlParams.has('training') && parent !== window;
  let pinned = null,
    timer = 0,
    held,
    suppress = false,
    last = null,
    wasPinned = false;
  let enabled = _urlParams.get('preview') === '1',
    replay = null;
  const here = () =>
    game.phase === 'pickTarget' && game.selected && !anim.playing && !game.gameOver && !isAITurn();
  function send(trace, isPinned) {
    if (!trace && last === null) return;
    if (trace === last && isPinned === wasPinned) return;
    last = trace;
    wasPinned = isPinned;
    if ((!_LEVEL_ID && !training) || parent === window) return;
    const { label, title, text, changes, verdict, result, danger, origin, action, links } = trace || {};
    parent.postMessage(
      {
        type: 'move-preview',
        ...(training ? {ticket:trainingTicket} : {}),
        preview: trace
          ? { label, title, text, changes, verdict, result, danger, origin, action, links, pinned: isPinned }
          : null,
      },
      '*',
    );
  }
  function current() {
    if (_urlParams.has('spectate') && !(training && game.selected)) return replay;
    if (pinned && !game.legalMoves.includes(pinned)) pinned = null;
    const trace = here() ? (pinned || game.legalMoves[game.hoveredMoveIdx])?.trace : null;
    send(trace || null, !!pinned);
    const blast = game.selected?.blast;
    return trace || blast?.selection || blast?.trace || null;
  }
  function pin(move) {
    if (!here() || !move || !game.legalMoves.includes(move)) return;
    pinned = move;
    game.hoveredMoveIdx = null;
    render();
  }
  function reset() {
    pinned = null;
    game.hoveredMoveIdx = null;
    render();
  }
  function confirm() {
    if (!pinned || !here() || !game.legalMoves.includes(pinned)) return;
    const move = pinned;
    pinned = null;
    game.hoveredMoveIdx = null;
    executeMove({ ...move, layers: game.chosenLayers });
  }
  // Teach the new rule using one of the player's current moves. This is
  // a preview, never a call to the search worker or an automatic turn.
  function example() {
    if(!spotlight||isAITurn()||anim.playing||game.gameOver||awaitingEntry)return;
    const candidates=[];
    for (let y=0;y<10;y++)for(let x=0;x<9;x++){
      const p=game.board[y][x];
      if(p?.owner!==game.turn||p.type!==spotlight||!p.upgraded)continue;
      for(const m of calcLegalMoves(x,y,getDefaultMoveLayers(p))){
        const f=m.trace;
        if(m.danger!=='safe'||!f.action||['loss','draw'].includes(f.result))continue;
        const cost=f.impact.filter(h=>h.owner===p.owner).reduce((n,h)=>n+h.lost,0);
        if(cost)continue;
        const score=(f.result==='win'?100:0)+(f.action==='stack'?1:7)+
          (f.ability?.power||0)+f.impact.length*3+Math.min(3,f.path.length-2)+f.push.length*.1;
        candidates.push({x,y,m,score});
      }
    }
    candidates.sort((a,b)=>b.score-a.score);
    const best=candidates[0];
    if(!best){
      parent.postMessage({type:'lesson-unavailable'},'*');
      return;
    }
    threatView=null;
    selectPiece(best.x,best.y);
    const picked=game.legalMoves.find(m=>m.col===best.m.col&&m.row===best.m.row&&m.kind===best.m.kind);
    if(picked)pin(picked);
  }
  function play(move) {
    if (move === pinned) return confirm();
    if (enabled || pinned) return pin(move);
    executeMove({ ...move, layers: game.chosenLayers });
  }
  function pick(e) {
    if (!here()) return;
    const { px, py } = canvasXY(e),
      { col, row } = pointToBoard(px, py);
    if (!inBoard(col, row) || Math.hypot(px - cx(col), py - cy(row)) > CELL * 0.55) return;
    return game.legalMoves.find((m) => m.col === col && m.row === row);
  }
  function release() {
    clearTimeout(timer);
    timer = 0;
    held = null;
  }
  surface.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    release();
    suppress = false;
    const move = pick(e);
    if (!move) return;
    held = { move, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    timer = setTimeout(() => {
      if (!held || !here() || !game.legalMoves.includes(move)) return;
      suppress = true;
      pin(move);
    }, 310);
  });
  surface.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.pointer) return;
    if (suppress) {
      const next = pick(e);
      if (next && next !== pinned) pin(next);
    } else if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > 12) release();
  });
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('pointerleave', () => {
    if (held) release();
    if (!pinned && game.hoveredMoveIdx !== null) {
      game.hoveredMoveIdx = null;
      render();
    }
  });
  window.addEventListener('pointerup', release, true);
  window.addEventListener('blur', release);
  surface.addEventListener(
    'click',
    (e) => {
      if (!suppress) return;
      suppress = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  surface.addEventListener(
    'contextmenu',
    (e) => {
      if (!suppress && !held) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!pinned || e.ctrlKey || e.altKey || e.metaKey || !['Escape', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') reset();
      else if (!e.repeat) confirm();
    },
    true,
  );
  return {
    current,
    releaseSelection() {
      release();
      suppress = wasPinned = false;
      pinned = last = replay = null;
    },
    example,
    play,
    confirm,
    reset,
    pinned: () => !!pinned,
    enable(flag) {
      enabled = !!flag;
      reset();
      parent.postMessage({ type: 'preview-ready', enabled }, '*');
    },
    review(f) {
      replay = f || null;
    },
    round(n) {
      const b = game.selected?.blast;
      if (game.phase !== 'pickLayer' || !b || !Number.isInteger(n) || n < 0 || n > b.trace.rounds) return;
      game.selected.noWheel = true;
      const r = b.sim.explosionRounds[n - 1];
      b.selection = n
        ? {
            ...b.trace,
            area: r.cells.map((p) => ({ ...p, round: n })),
            sources: b.trace.sources.filter((h) => h.round === n),
            impact: b.trace.hits.filter((h) => h.round === n),
          }
        : null;
      b.view = b.sim.explosionRounds[n - 2]?.board || null;
      render();
    },
  };
}

// A replay owns only a disposable display board. Seeking always drops the
// current animation synchronously. game.board stays at the recorded position.
function createSpectator() {
  let raf = 0,
    image = null;
  function position(data) {
    cancelAnimationFrame(raf);
    fx.clear();
    anim.playing = false;
    anim.slide = null;
    anim.overlays = [];
    image = null;
    game.board = data.board;
    game.lastMove = data.lastMove;
    const f = data.trace,
      before = data.previous;
    const marks = data.marks === false ? null : f;
    const ms = data.animateMs;
    const instant = !f || !before || !(ms > 0) || quietMotion();
    const sound = f && data.audible ? MoveAudio.track(f, MoveAudio.board, instant || ms < 225) : null;
    if (instant) {
      sound?.end();
      inspection.review(marks);
      render();
      return;
    }
    sound?.start();
    const { from, to, origin, kind, target } = f;
    const piece = before[from.row][from.col];
    const n = kind === 'merge' ? piece.groups[0] : piece.layer - (f.left || 0);
    const moving = { ...piece, layer: n, groups: [n] };
    const protect = [];
    before.forEach((row, r) =>
      row.forEach((piece, c) => {
        if (piece) protect.push({ col: c, row: r });
      }),
    );
    const steps = [];
    let length = 0;
    function part(weight, begin, paint) {
      steps.push({ weight, start: length, begin, paint });
      length += weight;
    }
    function slide(a, b, p, lift, type, weight, begin) {
      part(
        weight,
        (duration) => {
          begin?.();
          if (type) fx.wake(a, b, type, duration, lift, protect);
        },
        (t) => {
          const k = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
          const height = 4 * t * (1 - t) * lift;
          anim.slide = {
            piece: p,
            x: cx(a.col) + (cx(b.col) - cx(a.col)) * k,
            y: cy(a.row) + (cy(b.row) - cy(a.row)) * k - height,
            height,
          };
        },
      );
    }
    image = before.map((row) => row.slice());
    if (kind === 'explode') {
      if (f.slices.length)
        part(0.42, () => {
          sound?.ignite();
          fx.ignite(f.slices[0].sources);
        });
      for (const [i, round] of f.slices.entries()) {
        part(1, () => {
          sound?.blast(i, round.sources);
          fx.blast(round);
          fx.hitMap(image, round.board, round.cells);
          image = round.board;
          anim.overlays = round.cells;
        });
      }
    } else {
      function lift() {
        const rest = piece.layer - n;
        image[from.row][from.col] = rest
          ? {
              ...piece,
              layer: rest,
              groups: piece.groups.length > 1 ? piece.groups.slice(1) : [rest],
            }
          : null;
        if (f.screens.length) {
          fx.recoil(from, to, 'C');
          f.screens.forEach((v, i) => fx.ring(v.col, v.row, 'C', false, i * 32));
        }
      }
      if (kind === 'merge') {
        slide(from, to, moving, 23, null, 1, () => {
          lift();
          fx.ring(from.col, from.row, origin, true);
        });
      } else if (kind === 'charge') {
        slide(from, to, moving, 0, 'R', 1, lift);
        part(0.36, () => {
          image[to.row][to.col] = moving;
          sound?.ram();
          fx.recoil(to, target, 'R');
          anim.overlays = f.push;
        });
        if (f.push.length) {
          const p = before[target.row][target.col],
            layers = f.passenger.layers;
          const end = f.push.at(-1);
          slide(target, end, { ...p, layer: layers, groups: [layers] }, 9, 'R', 1.2, () => {
            image[target.row][target.col] =
              p.layer > layers ? { ...p, layer: p.layer - layers, groups: p.groups.slice(0, -1) } : null;
          });
        }
      } else {
        const apex = origin === 'H' ? 21 : kind === 'stack' ? 17 : f.screens.length ? 14 : 0;
        const color = f.awake && ['H', 'C', 'R'].includes(origin) ? origin : null;
        for (let i = 1; i < f.path.length; i++) {
          const a = f.path[i - 1];
          slide(
            a,
            f.path[i],
            moving,
            apex,
            color,
            1,
            i === 1
              ? lift
              : () => {
                  sound?.hop(i - 1);
                  fx.hoof(a, i - 1);
                },
          );
        }
        if (f.wave.length)
          part(0.9, () => {
            image[to.row][to.col] = data.board[to.row][to.col];
            sound?.wave();
            fx.wave({ ...to, layers: f.range }, f.wave, origin, image);
            fx.hitMap(image, data.board, f.wave);
            anim.overlays = f.wave;
          });
      }
    }
    const duration = Math.min(3900, ms);
    const start = performance.now();
    let index = -1;
    anim.playing = true;
    inspection.review();
    function step(now) {
      const u = Math.max(0, (now - start) / duration) * length;
      if (u >= length || quietMotion()) {
        image = null;
        anim.playing = false;
        anim.slide = null;
        anim.overlays = [];
        inspection.review(marks);
        sound?.end();
        fx.impact(f);
        render();
        return;
      }
      while (index + 1 < steps.length && steps[index + 1].start <= u) {
        const next = steps[++index];
        anim.slide = null;
        next.begin?.((duration * next.weight) / length);
      }
      const part = steps[index];
      part.paint?.((u - part.start) / part.weight);
      render();
      fx.reveal(anim.slide);
      raf = requestAnimationFrame(step);
    }
    step(start);
  }
  return { position, board: () => image };
}
