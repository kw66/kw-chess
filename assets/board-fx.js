// Effects receive settled cells from the board. They never decide damage or movement.
function boardEffects(surface, px, py, cell, quiet) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;border:0;box-shadow:none;background:none';
  canvas.width = surface.width;
  canvas.height = surface.height;
  surface.after(canvas);
  const g = canvas.getContext('2d'),
    tau = Math.PI * 2;
  g.scale(2, 2);
  const colors = {
    R: '#e26828',
    H: '#008779',
    C: '#d14f19',
    B: '#2578af',
    A: '#a2467d',
    P: '#d85117',
    K: '#ad7110',
  };
  const gold = '#fff2a0';
  let queue = [],
    raf = 0;
  function tick(now) {
    g.clearRect(0, 0, canvas.width / 2, canvas.height / 2);
    queue = queue.filter((effect) => {
      const t = (now - effect.start) / effect.ms;
      if (t >= 1) return false;
      if (t >= 0) {
        g.save();
        effect.draw(t);
        g.restore();
      }
      return true;
    });
    raf = queue.length ? requestAnimationFrame(tick) : 0;
  }
  function add(ms, draw, delay = 0) {
    if (quiet()) return;
    queue.push({ ms, draw, start: performance.now() + delay });
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function clear() {
    queue = [];
    cancelAnimationFrame(raf);
    raf = 0;
    g.clearRect(0, 0, canvas.width / 2, canvas.height / 2);
  }
  function arc(x, y, r, start, end, color, w = 2) {
    g.lineWidth = w;
    g.strokeStyle = color;
    g.beginPath();
    g.arc(x, y, r, start, end);
    g.stroke();
  }
  function spark(x, y, r) {
    g.fillStyle = '#fffae3';
    g.beginPath();
    g.moveTo(x, y - r);
    g.lineTo(x + 0.2 * r, y - 0.16 * r);
    g.lineTo(x + r * 0.78, y);
    g.lineTo(x + 0.2 * r, y + 0.16 * r);
    g.lineTo(x, y + r);
    g.lineTo(x - 0.2 * r, y + 0.16 * r);
    g.lineTo(x - r * 0.78, y);
    g.lineTo(x - 0.2 * r, y - 0.16 * r);
    g.fill();
  }
  function ring(c, r, type, major = false, delay = 0) {
    const x = px(c),
      y = py(r),
      color = colors[type] || '#26836c';
    add(
      major ? 940 : 450,
      (t) => {
        const a = 1 - (1 - t) ** 3,
          radius = 25 + a * (major ? 17 : 9);
        g.globalAlpha = Math.sin(Math.PI * t) ** 0.58;
        g.shadowColor = color;
        g.shadowBlur = 9;
        arc(x, y, radius, 0, tau, color, 3);
        arc(x, y, radius - 1, 0, tau, gold, 1.5);
        for (let i = 0; i < 4; i++) {
          const d = (i * tau) / 4 + a * 1.3;
          arc(x, y, radius + 4, d, d + 0.8, '#fff9ce', 2.1);
          spark(x + Math.cos(d) * (radius + 4), y + Math.sin(d) * (radius + 4), major ? 7 : 4);
        }
      },
      delay,
    );
  }
  function beam(a, b, color, ms = 350, bend = 0, protect = []) {
    const x = px(a.col),
      y = py(a.row),
      u = px(b.col),
      v = py(b.row);
    const holes = protect.map(({ col, row }) => [px(col), py(row)]);
    add(ms, (t) => {
      if (holes.length) {
        g.beginPath();
        g.rect(0, 0, canvas.width / 2, canvas.height / 2);
        for (const [sx, sy] of holes) {
          g.moveTo(sx + 20, sy);
          g.arc(sx, sy, 20, 0, tau);
        }
        g.clip('evenodd');
      }
      const k = 1 - (1 - Math.min(1, t * 1.48)) ** 2;
      const midX = (u + x) * 0.5,
        midY = (v + y) * 0.5 - bend,
        ex = x * (1 - k) ** 2 + midX * 2 * k * (1 - k) + u * k * k,
        ey = y * (1 - k) ** 2 + midY * 2 * k * (1 - k) + v * k * k;
      g.lineCap = 'round';
      g.globalAlpha = Math.min(1, (1 - t) * 2.6);
      g.shadowBlur = 9;
      g.shadowColor = color;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (midX - x) * k, y + (midY - y) * k, ex, ey);
      for (const [w, ink] of [
        [7, color + '8a'],
        [3, color],
        [1.5, '#fffccb'],
      ]) {
        g.lineWidth = w;
        g.strokeStyle = ink;
        g.stroke();
      }
      spark(ex, ey, 8);
    });
  }
  function wave(m, cells, type, board) {
    const ink = colors[type];
    const protect = [m, ...cells.filter((p) => board?.[p.row]?.[p.col])];
    for (const target of cells) {
      const d = Math.max(Math.abs(m.col - target.col), Math.abs(m.row - target.row));
      if (d === 1 || d === m.layers) beam(m, target, ink, 360 + d * 45, 0, protect);
      if (board?.[target.row]?.[target.col]) {
        ring(target.col, target.row, type, false, 45 * d);
        continue;
      }
      add(
        360,
        (t) => {
          const a = px(target.col),
            b = py(target.row);
          g.globalAlpha = Math.sin(Math.PI * t) * 0.85;
          g.translate(a, b);
          g.rotate(type === 'A' ? Math.PI / 4 : 0);
          g.strokeStyle = ink;
          g.lineWidth = 2.2;
          g.shadowBlur = 6;
          g.shadowColor = ink;
          const n = 12 + 14 * t;
          g.strokeRect(-n, -n, 2 * n, 2 * n);
        },
        45 * d,
      );
    }
    ring(m.col, m.row, type);
  }
  function blast(round) {
    for (const { col, row, radius } of round.sources) {
      const x = px(col),
        y = py(row);
      add(470, (t) => {
        const k = 1 - (1 - t) ** 3,
          h = (radius + 0.43) * cell * k;
        g.globalAlpha = Math.min(1, (1 - t) * 2.1);
        g.shadowColor = '#e97018';
        g.shadowBlur = 12;
        g.strokeStyle = '#cb6025';
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(x - h, y - h, 2 * h, 2 * h, Math.min(12, h));
        g.stroke();
        g.strokeStyle = '#fff3a1';
        g.lineWidth = 2;
        g.stroke();
        arc(x, y, k * cell * 0.81, 0, tau, '#fff097', 4);
        for (let i = 0; i < 16; i++) {
          const rad = k * cell * (i % 3 === 0 ? 1.12 : 0.73);
          spark(
            x + Math.cos((i * tau) / 16) * rad,
            y + Math.sin((i * tau) / 16) * rad + 13 * t * t,
            7 * (1 - t),
          );
        }
      });
    }
  }
  function label(c, r, text, good) {
    const x = Math.min(560, Math.max(40, px(c) + 19)),
      y = py(r);
    add(640, (t) => {
      g.globalAlpha = Math.min(1, (1 - t) * 3.2);
      g.translate(x, y + (y < 75 ? 31 : -24) + (y < 75 ? 1 : -1) * 17 * t);
      g.fillStyle = good ? '#136452' : '#953618';
      g.strokeStyle = '#fff4bc';
      g.lineWidth = 1.6;
      g.beginPath();
      g.roundRect(-18, -10, 36, 21, 9);
      g.fill();
      g.stroke();
      g.fillStyle = '#fffceb';
      g.font = 'bold 15px system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 0, 0);
    });
  }
  function hitMap(before, after, cells) {
    for (const { row: r, col: c } of cells) {
      const p = before[r][c],
        q = after[r][c];
      if (!p) continue;
      const lost = p.layer - (q && q.owner === p.owner && p.type === q.type ? q.layer : 0);
      if (lost > 0) label(c, r, '−' + lost, false);
    }
  }
  function reveal(piece) {
    if (!piece || !queue.length) return;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(piece.x, piece.y, 25, 0, tau);
    g.fill();
    g.restore();
  }
  return {
    clear,
    ring,
    wave,
    blast,
    label,
    hitMap,
    reveal,
    trail: (a, b, type, duration) => {
      beam(a, b, colors[type], duration, type === 'H' ? 28 : 0, [a, b]);
    },
  };
}

// Inspect only on request. Red danger marks still leave every player's move available.
let threatView = null;
function cycleThreat() {
  if (game.gameOver || anim.playing || isAITurn() || game.kingDanger === 'safe') return;
  if (!threatView) {
    const target = findKing(game.board, game.turn);
    if (!target) return;
    const owner = enemy(game.turn),
      lines = [],
      ids = new Set();
    for (const move of genAll(game.board, owner)) {
      const piece = game.board[move.srcRow][move.srcCol];
      const out = applyMove(game.board, move.srcCol, move.srcRow, move, move.kind === 'explode');
      const fatal = out.kingCaptured === game.turn;
      if (
        game.kingDanger === 'fatal'
          ? !fatal
          : out.kingCaptured === 'draw' || out.board[target.row][target.col]?.layer >= target.layer
      )
        continue;
      const id = [move.srcCol, move.srcRow, move.col, move.row, move.kind].join('/');
      if (ids.has(id)) continue;
      ids.add(id);
      const actor = CHARS[owner][piece.type],
        a = { col: move.srcCol, row: move.srcRow };
      const path = [a, move],
        areas = [],
        rings = [a];
      let label = actor + '可直接进攻';
      if (move.kind === 'explode') {
        label =
          out.explosionRound > 1
            ? actor + '自爆 · 第 ' + out.explosionRound + ' 轮波及将帅'
            : actor + '可自爆';
        for (const wave of out.explosionRounds) {
          areas.push(...wave.sources);
          rings.push(...wave.sources);
        }
        path.length = 0;
      } else if (move.kind === 'charge') {
        const ally = game.board[move.row][move.col];
        path.push(target);
        rings.push(move);
        label = actor + '冲撞 · 推' + CHARS[owner][ally.type] + '撞将';
      } else if (move.col !== target.col || move.row !== target.row) {
        path.push(target);
        rings.push(move);
        label = actor + '落地 · ' + (piece.type === 'A' ? '斜线光波' : '十字地震');
      } else if (piece.type === 'H' && piece.upgraded) {
        const steps = findHorsePath(game.board, a.col, a.row, move.col, move.row);
        if (steps.length > 2) {
          label = actor + '借力连跳';
          path.splice(0, 2, ...steps);
          rings.push(...steps.slice(1, -1));
        }
      } else if (piece.type === 'C') label = actor + '可隔子进攻';
      else if (piece.type === 'K' && Math.abs(a.row - move.row) > 1) label = '将帅照面 · 飞将';
      lines.push({ path, areas, rings, label });
    }
    if (!lines.length) return;
    game.phase = 'select';
    game.selected = null;
    game.hoveredMoveIdx = null;
    game.specialMode = false;
    game.chosenLayers = null;
    game.legalMoves = [];
    clearPieceHint();
    threatView = { index: 0, lines };
  } else if (++threatView.index >= threatView.lines.length) threatView = null;
  render();
  postGameStatus();
}
function drawThreat() {
  const { lines, index } = threatView,
    { path, rings, areas } = lines[index];
  ctx.save();
  const ink = game.kingDanger === 'fatal' ? '#bb3c1e' : '#a37305';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of areas) {
    const d = (s.radius + 0.42) * CELL;
    ctx.fillStyle = '#fa853419';
    ctx.strokeStyle = '#d46128b0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx(s.col) - d, cy(s.row) - d, 2 * d, 2 * d, 8);
    ctx.fill();
    ctx.stroke();
  }
  if (path.length) {
    ctx.beginPath();
    for (const p of path) ctx.lineTo(cx(p.col), cy(p.row));
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#fff0b8';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = ink;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const p of rings) {
    const x = cx(p.col),
      y = cy(p.row);
    ctx.beginPath();
    ctx.arc(x, y, 31, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fff0b8';
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ink;
    ctx.stroke();
    if (!game.board[p.row][p.col]) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
