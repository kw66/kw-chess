// A browser can restore a canvas with an empty bitmap and an identity transform.
// Repaint from the current position, including when playback is paused.
function watchBoardCanvas(surface, scale, invalidate, redraw) {
  const context = surface.getContext('2d');
  let pending = false;
  const restoreScale = () => context.setTransform(scale, 0, 0, scale, 0, 0);
  restoreScale();
  function recover() {
    invalidate();
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!context.isContextLost?.()) redraw();
    });
  }
  surface.addEventListener('contextlost', invalidate);
  surface.addEventListener('contextrestored', recover);
  return {
    begin() {
      if (context.isContextLost?.()) return false;
      // Also cover a reset without a restore event, e.g. resetting canvas.width.
      const m = context.getTransform();
      if (m.a !== scale || m.d !== scale || m.b || m.c || m.e || m.f) {
        restoreScale();
        invalidate();
      }
      return true;
    },
    cache(layer) {
      // Each off-screen canvas can lose its backing store independently.
      layer.addEventListener('contextlost', recover, { once: true });
      const pen = layer.getContext('2d');
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      return pen;
    },
  };
}

// Effects receive settled cells from the board. They never decide damage or movement.
function boardEffects(surface, px, py, cell, quiet, boardAt, scale = 2) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;border:0;box-shadow:none;background:none';
  canvas.width = surface.width;
  canvas.height = surface.height;
  surface.after(canvas);
  const g = canvas.getContext('2d'),
    tau = Math.PI * 2;
  function clearFrame() {
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, canvas.width / scale, canvas.height / scale);
  }
  canvas.addEventListener('contextrestored', clear);
  clearFrame();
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
    if (quiet()) return clear();
    clearFrame();
    const labels = [];
    queue = queue.filter((effect) => {
      const t = (now - effect.start) / effect.ms;
      if (t >= 1) return false;
      if (t >= 0) {
        if (effect.top) labels.push([effect, t]);
        else {
          g.save();
          effect.draw(t);
          g.restore();
        }
      }
      return true;
    });
    if (queue.length > labels.length) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      const board = boardAt();
      for (let row = 0; row < 10; row++)
        for (let col = 0; col < 9; col++) {
          if (!board?.[row]?.[col]) continue;
          const x = px(col),
            y = py(row);
          g.moveTo(x + 18, y);
          g.arc(x, y, 18, 0, tau);
        }
      g.fill();
      g.restore();
    }
    for (const [effect, t] of labels) {
      g.save();
      effect.draw(t);
      g.restore();
    }
    raf = queue.length ? requestAnimationFrame(tick) : 0;
  }
  function add(ms, draw, delay = 0, top = false) {
    if (quiet()) return;
    queue.push({ ms, draw, top, start: performance.now() + delay });
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function clear() {
    queue = [];
    bump?.cancel();
    cancelAnimationFrame(raf);
    raf = 0;
    clearFrame();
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
        g.rect(0, 0, canvas.width / scale, canvas.height / scale);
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
  // Draw a broad coloured silhouette, a hot edge and a white core. Leave the
  // discs and damage numbers above these strokes, including during replays.
  const inks = {
    H: ['#075552', '#12cfb4', '#a2ffdd'],
    A: ['#6e145b', '#ff47ad', '#ffbde5'],
    B: ['#133572', '#358de8', '#74efff'],
    R: ['#75250f', '#ff6915', '#ffdb51'],
    C: ['#651453', '#e33a27', '#ffbf3f'],
    P: ['#722317', '#ee4513', '#ffcf36'],
    K: ['#7d390b', '#ffa718', '#fff886'],
  };
  const white = '#fffee4',
    out = (t) => 1 - (1 - t) ** 3;
  function haze(x, y, r, color, alpha) {
    const aura = g.createRadialGradient(x, y, 0, x, y, r);
    aura.addColorStop(0, color);
    aura.addColorStop(0.6, color + '87');
    aura.addColorStop(1, color + '00');
    g.save();
    g.globalAlpha *= alpha;
    g.fillStyle = aura;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }
  function polygon(points, fill) {
    g.beginPath();
    for (const [a, b] of points) g.lineTo(a, b);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  // A crescent has a cutting edge and two thinner air trails. Its normal is
  // parallel to the direction of travel, even when the board is flipped.
  function edge(x, y, theta, scale, ink, progress) {
    g.save();
    g.translate(x, y);
    g.rotate(theta);
    g.scale(scale, scale);
    g.globalAlpha *= Math.min(1, (1 - progress) * 2.2);
    const sweep = out(Math.min(1, progress * 2.7));
    g.rotate((sweep - 0.92) * 0.75);
    g.translate(14 * sweep, 0);
    for (const [w, c] of [
      [25, ink[0] + 'bf'],
      [21, ink[1]],
      [14, ink[2]],
      [7, white],
    ]) {
      g.beginPath();
      g.moveTo(-23, -55);
      g.quadraticCurveTo(39, -19, 0, 55);
      g.quadraticCurveTo(39 - w, -19, -23, -55);
      g.fillStyle = c;
      g.fill();
    }
    g.strokeStyle = ink[1];
    g.lineWidth = 1.9;
    g.beginPath();
    g.moveTo(-12, -57);
    g.quadraticCurveTo(43, -15, 13, 41);
    g.stroke();
    g.beginPath();
    g.moveTo(-27, -33);
    g.quadraticCurveTo(4, -18, -11, 25);
    g.strokeStyle = white;
    g.stroke();
    spark(11, -22, 10 * (1 - progress));
    g.restore();
  }
  function splinters(t, ink, n, d, phase = 0) {
    const k = out(t);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + phase,
        distance = (0.44 + ((i * 17) % 23) / 35) * d;
      const x = Math.cos(a) * distance * k,
        y = Math.sin(a) * distance * k - t * 18 + t * t * 47;
      const w = (1 - t) * (2 + (i % 4)),
        length = (1 - k) * d * 0.38 + w;
      g.save();
      g.translate(x, y);
      g.rotate(a + t * ((i % 3) - 1) * 2);
      polygon(
        [
          [-length, 0],
          [0, -w],
          [w * 2, 0],
          [0, w * 0.7],
        ],
        i % 4 === 0 ? ink[0] : ink[1],
      );
      polygon(
        [
          [-length * 0.82, 0],
          [0, -w * 0.45],
          [w * 1.5, 0],
          [0, w * 0.42],
        ],
        i % 3 ? white : ink[2],
      );
      if (i % 5 === 0) spark(2, 0, w * 1.9);
      g.restore();
    }
  }
  // Isolate shake to the board. Keep the surrounding HUD and input mapping still.
  let bump;
  function kick(dx, dy, power) {
    if (quiet() || !surface.parentElement?.animate) return;
    const norm = Math.hypot(dx, dy) || 1;
    const x = (dx / norm) * power,
      y = (dy / norm) * power;
    bump?.cancel();
    bump = surface.parentElement.animate(
      [0, 1, -0.65, 0.34, -0.14, 0].map((k) => ({ translate: x * k + 'px ' + y * k + 'px' })),
      { duration: 175, easing: 'ease-out' },
    );
  }
  function flame(x, y, r, t, n, ink) {
    const k = out(Math.min(1, t * 1.7));
    g.save();
    g.translate(x, y);
    g.globalAlpha *= Math.min(1, (1 - t) * 2.5);
    haze(0, 0, r * 1.34, ink[0], 0.65);
    // Overlapping smoke lobes roll up and separate as the core collapses.
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        l = r * k * (0.48 + (i % 4) * 0.09),
        size = r * (0.1 + 0.24 * Math.sin(Math.PI * (t * 0.95 + 0.04))) * (1 - (i % 3) * 0.11);
      const u = Math.cos(a) * l,
        v = Math.sin(a) * l - r * t * t * 0.48;
      for (const [color, ratio, off] of [
        ['#632139bb', 1, 0.12],
        ['#a6352c', 0.93, 0],
        [ink[1], 0.75, -0.16],
        [ink[2], 0.52, -0.26],
      ]) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(u, v + off * size, size * ratio, 0, tau);
        g.fill();
      }
    }
    const width = r * (0.36 + 1.12 * k) * (1 - t);
    for (const [factor, color] of [
      [1.04, ink[0]],
      [0.98, ink[1]],
      [0.81, ink[2]],
      [0.59, white],
    ]) {
      const v = [];
      for (let i = 0; i < 28; i++) {
        const a = (i * tau) / 28 + t * 0.23,
          l = width * factor * (i % 2 ? 0.34 : 0.63 + (i % 5) * 0.14);
        v.push([Math.cos(a) * l, Math.sin(a) * l]);
      }
      polygon(v, color);
    }
    g.globalAlpha *= 1 - t;
    haze(0, 0, r * 0.9, '#fff89f', 0.8);
    spark(0, 0, width * 0.75);
    g.restore();
  }
  function burst(p, type, angle, large = false, delay = 0) {
    const ink = inks[type],
      x = px(p.col),
      y = py(p.row);
    add(
      large ? 540 : 390,
      (t) => {
        g.translate(x, y);
        g.globalAlpha = Math.min(1, 2.2 * (1 - t));
        const k = out(t),
          r = large ? 91 : 60;
        haze(0, 0, r, ink[0], 0.6 * (1 - t));
        if (type === 'C') flame(0, 0, large ? 59 : 44, t, 8, ink);
        else {
          const s = large ? 1.27 : 0.91;
          edge(0, 0, angle + 0.85, s, ink, t);
          if (large) edge(0, 0, angle - 0.85, s * 0.9, ink, t);
        }
        const radius = 12 + r * k * 0.8;
        arc(0, 0, radius, angle - 0.85, angle + 1.72, ink[1], 6 * (1 - t));
        arc(0, 0, radius, angle - 0.7, angle + 1.35, white, 2 * (1 - t));
        splinters(t, ink, large ? 19 : 10, r, angle);
      },
      delay,
    );
  }
  function wave(m, cells, type, board) {
    const x = px(m.col),
      y = py(m.row),
      ink = inks[type],
      blade = type === 'A';
    const rays = new Map();
    for (const target of cells) {
      const a = px(target.col) - x,
        b = py(target.row) - y;
      const angle = Math.atan2(b, a),
        length = Math.hypot(a, b);
      rays.set(angle, Math.max(rays.get(angle) || 0, length));
      const victim = board[target.row][target.col];
      if (victim && victim.owner !== board[m.row][m.col]?.owner) {
        burst(target, type, angle, false, 45 + (length / (cell * m.layers)) * 70);
      }
    }
    if (!blade) kick(0, 1, 3);
    add(510, (t) => {
      const k = out(Math.min(1, t * 1.86));
      g.globalAlpha = Math.min(1, (1 - t) * 2);
      haze(x, y, 96, ink[0], 0.57);
      for (const [angle, distance] of rays) {
        const reach = distance * k;
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        if (blade) {
          // Petal-pink sword with a pointed tip. Stops at the last legal square.
          for (const [sz, color] of [
            [18, ink[0] + 'cf'],
            [15, ink[1]],
            [9, ink[2]],
            [4, white],
          ]) {
            polygon(
              [
                [0, 0],
                [reach * 0.65, -sz],
                [reach + 16, 0],
                [reach * 0.65, sz],
              ],
              color,
            );
          }
          edge(reach - 12, 0, 0, 0.59, ink, t);
          for (let i = 0; i < 8; i++) {
            const a = reach * (1 - i / 10),
              b = (i % 2 ? 1 : -1) * (15 + t * 30);
            g.save();
            g.translate(a, b);
            g.rotate(t * 6 + i * 2);
            polygon(
              [
                [-6, 0],
                [3, -3],
                [7, 0],
                [0, 3],
              ],
              i % 3 ? ink[1] : white,
            );
            g.restore();
          }
        } else {
          // Physical fault line and quartz spikes, propagated cell by cell.
          const offsets = [0, 4, -8, -1, 7, -3, 6, -6, 0],
            points = [];
          for (let j = 0; j <= Math.ceil(reach / 8); j++)
            points.push([Math.min(j * 8, reach), offsets[j % offsets.length]]);
          g.lineJoin = 'round';
          g.beginPath();
          for (const a of points) g.lineTo(...a);
          for (const [w, c] of [
            [25, ink[0] + '7c'],
            [13, ink[0]],
            [8, ink[1]],
            [4, ink[2]],
            [1.6, white],
          ]) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.stroke();
          }
          for (let j = 28; j < reach; j += 22) {
            const l = (j % 4 ? 1 : -1) * Math.min(1, (reach - j) / 20) * (26 + 7 * Math.sin(j + t * 9));
            polygon(
              [
                [j - 10, 3],
                [j + 13, l],
                [j + 9, 0],
              ],
              ink[0],
            );
            polygon(
              [
                [j - 7, 2],
                [j + 12, l * 0.92],
                [j + 4, 1],
              ],
              ink[2],
            );
            polygon(
              [
                [j - 5, 1],
                [j + 11, l * 0.8],
                [j + 1, 1],
              ],
              white,
            );
          }
          edge(reach - 19, 0, 0, 0.62, ink, t);
        }
        spark(reach, 0, 15 * (1 - t));
        g.restore();
      }
      arc(x, y, 16 + 34 * k, 0, tau, ink[2], 7 * (1 - t));
      arc(x, y, 16 + 34 * k, 0, tau, white, 2 * (1 - t));
    });
  }
  function ignite(sources) {
    for (const p of sources) {
      const x = px(p.col),
        y = py(p.row);
      add(138, (t) => {
        const r = 22 + (1 - t) * 29;
        haze(x, y, r + 22, inks.P[1], 0.68);
        arc(x, y, r, 0, tau, inks.P[0], 3);
        arc(x, y, r - 1, 0, tau, white, 2);
        for (let i = 0; i < 7; i++) {
          const a = (i * tau) / 7 + t * 0.87;
          spark(x + r * Math.cos(a), y + r * Math.sin(a), 3 + t * 6);
        }
      });
    }
  }
  function blast(round) {
    const ink = inks.P;
    kick(0.22, 1, round.sources.length > 1 ? 5 : 3.4);
    for (const { col, row, radius } of round.sources) {
      const x = px(col),
        y = py(row),
        r = Math.min(112, 52 + radius * 20);
      add(490, (t) => {
        const k = out(Math.min(1, t * 1.7));
        g.globalAlpha = Math.min(1, (1 - t) * 2.5);
        g.save();
        g.translate(x, y);
        const h = (radius + 0.42) * cell * k;
        g.beginPath();
        g.roundRect(-h, -h, 2 * h, 2 * h, Math.min(h, 20));
        g.fillStyle = '#d0391124';
        g.fill();
        for (const [w, c] of [
          [12, ink[0] + '8c'],
          [8, ink[1]],
          [4, ink[2]],
          [1.7, white],
        ]) {
          g.strokeStyle = c;
          g.lineWidth = w * (1 - t);
          g.stroke();
        }
        const ripple = r * (0.33 + k * 0.98);
        arc(0, 0, ripple, 0, tau, ink[1], 7 * (1 - t));
        arc(0, 0, ripple, 0, tau, white, 3 * (1 - t));
        flame(0, 0, r, t, round.sources.length > 3 ? 7 : 12, ink);
        splinters(t, ink, round.sources.length > 3 ? 12 : 24, 1.53 * r, col);
        g.restore();
      });
    }
  }
  // A short, tapered wake behind a piece. Offsets are perpendicular to
  // travel, so flipping the camera never reverses impact direction.
  function wake(a, b, type, ms, lift, protect = []) {
    const x = px(a.col),
      y = py(a.row),
      dx = px(b.col) - x,
      dy = py(b.row) - y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;
    const ink = colors[type],
      nx = -dy / dist,
      ny = dx / dist;
    const point = (u, shift) => {
      const e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;
      return [x + e * dx + nx * shift, y + e * dy + ny * shift - 4 * u * (1 - u) * lift];
    };
    add(ms + 150, (t) => {
      const v = (t * (ms + 150)) / ms,
        k = Math.min(1, v),
        tail = Math.max(0, v - 0.59);
      if (tail >= k) return;
      g.globalAlpha = Math.min(1, t * 8, (1 - t) * 2.3);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.rect(0, 0, 600, 664);
      for (const p of protect) {
        const u = px(p.col),
          v = py(p.row);
        g.moveTo(u + 20, v);
        g.arc(u, v, 20, 0, tau);
      }
      g.clip('evenodd');
      // Brushstroke afterimage: a dark outer silhouette under a tapered light ribbon.
      const palette = inks[type];
      const [frontX, frontY] = point(k, 0);
      haze(frontX, frontY, 47, palette[1], 0.8);
      for (const [width, color] of [
        [23, palette[0] + 'b8'],
        [19, palette[1]],
        [13, palette[2]],
        [6, white],
      ]) {
        const pts = [];
        for (const dir of [1, -1])
          for (let i = 0; i <= 16; i++) {
            const u = dir === 1 ? i / 16 : 1 - i / 16;
            pts.push(point(tail + (k - tail) * u, dir * width * Math.sqrt(u)));
          }
        polygon(pts, color);
      }
      if (type === 'H' || type === 'R') edge(frontX, frontY, Math.atan2(dy, dx), 0.71, palette, t);
      for (const j of [-1, 1]) {
        g.beginPath();
        for (let i = 0; i <= 14; i++) {
          const progress = i / 14,
            u = tail + (k - tail) * progress;
          const width = j * (10 + 9 * progress) + Math.sin(u * 6 + j) * 3.5;
          const [a, b] = point(u, width);
          g.lineTo(a, b);
        }
        g.shadowColor = ink;
        g.shadowBlur = 9;
        g.lineWidth = j ? 3 : 7;
        g.strokeStyle = ink + (j ? 'aa' : 'a0');
        g.stroke();
        g.strokeStyle = gold;
        g.lineWidth = j ? 1.3 : 2.25;
        g.stroke();
      }
      g.shadowBlur = 3;
      for (let j = 0; j < 5; j++) {
        const [a, b] = point(tail + (k - tail) * j * 0.2, (j % 2 ? 1 : -1) * (4 + j * 3));
        spark(a, b, 1.5 + (j % 3) * 1.4);
      }
    });
  }

  function scatter(c, r, type, large = false) {
    const x = px(c),
      y = py(r),
      ink = colors[type],
      n = large ? 15 : 9;
    add(large ? 470 : 330, (t) => {
      g.globalAlpha = Math.min(1, (1 - t) * 2);
      for (let i = 0; i < n; i++) {
        const angle = (tau * i) / n + 0.33;
        const reach = 15 + (1 - (1 - t) ** 2) * (19 + (i % 4) * 5);
        const a = x + reach * Math.cos(angle),
          b = y + reach * Math.sin(angle) - 14 * t + 24 * t * t;
        g.save();
        g.translate(a, b);
        g.rotate(angle + 4 * t);
        const w = (1 - t * 0.9) * (large ? 4.3 : 3.3);
        if (i % 3 === 0) spark(0, 0, w * 1.75);
        else {
          g.fillStyle = i % 2 ? ink : gold;
          g.beginPath();
          g.moveTo(-w * 1.8, 0);
          g.quadraticCurveTo(0, -w * 1.4, w * 1.3, 0);
          g.quadraticCurveTo(0, w, -w * 1.8, 0);
          g.fill();
        }
        g.restore();
      }
    });
  }

  // Each new soul has a brief seal on the board, outside the glyph.
  function seal(c, r, type, delay = 0) {
    const x = px(c),
      y = py(r),
      ink = colors[type];
    const n = { B: 4, A: 4, P: 6, H: 5, K: 8, R: 6, C: 8 }[type];
    add(
      1080,
      (t) => {
        g.translate(x, y);
        const k = 1 - (1 - t) ** 3,
          q = 27 + 9 * Math.sin(Math.PI * t);
        g.rotate((type === 'A' ? Math.PI / 4 : 0) + 0.75 * (1 - k));
        g.globalAlpha = Math.sin(Math.PI * t) ** 0.55;
        g.lineWidth = 1.45;
        g.shadowColor = ink;
        g.shadowBlur = 10;
        for (let i = 0; i < n; i++) {
          g.rotate(tau / n);
          g.beginPath();
          g.moveTo(q - 4, 0);
          g.quadraticCurveTo(q + 5, -6, q + 12, 0);
          g.quadraticCurveTo(q + 5, 6, q - 4, 0);
          g.strokeStyle = ink;
          g.fillStyle = gold;
          g.fill();
          g.stroke();
          if (i % 2 === 0) spark(q + 15, 0, 3 + 3 * Math.sin(Math.PI * t));
        }
      },
      delay,
    );
  }

  // Short bursts tag contact points, not the whole screen.
  function recoil(from, to, type) {
    const x = px(from.col),
      y = py(from.row),
      dx = px(to.col) - x,
      dy = py(to.row) - y;
    if (!dx && !dy) return;
    const angle = Math.atan2(dy, dx);
    if (type === 'R') kick(dx, dy, 3.3);
    add(365, (t) => {
      const k = out(t),
        ink = inks[type];
      g.translate(x, y);
      g.rotate(angle);
      g.globalAlpha = Math.min(1, (1 - t) * 2.2);
      if (type === 'C') flame(28, 0, 36, t, 7, ink);
      else {
        haze(35, 0, 75, ink[0], 0.6);
        edge(19 + 49 * k, 0, 0, 1.2, ink, t);
        edge(10 + 23 * k, 0, 0, 0.85, ink, t);
        g.translate(33, 0);
        splinters(t, ink, 16, 74);
      }
    });
  }
  function crown(p) {
    const x = px(p.col),
      y = py(p.row);
    add(790, (t) => {
      g.translate(x, y);
      const k = out(t);
      g.globalAlpha = Math.min(1, 3 * (1 - t));
      haze(0, 0, 89, inks.K[1], 0.69);
      for (let i = 0; i < 13; i++) {
        const u = 42 * Math.sin(i * 2.4),
          h = (40 + (i % 5) * 13) * k;
        const paint = g.createLinearGradient(0, 0, 0, -h - 1);
        paint.addColorStop(0, '#ffac10bd');
        paint.addColorStop(1, '#fffbac08');
        g.fillStyle = paint;
        g.fillRect(u - 4, -h, 8, h);
        spark(u, -h, 2 + (i % 5));
      }
      g.translate(0, -20 - 14 * k);
      if (y < 70) g.translate(-7, 77 + 14 * k);
      g.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
      polygon(
        [
          [-17, 5],
          [-22, -14],
          [-9, -5],
          [0, -20],
          [9, -5],
          [22, -14],
          [17, 5],
        ],
        inks.K[0],
      );
      polygon(
        [
          [-15, 3],
          [-19, -9],
          [-8, -2],
          [0, -16],
          [8, -2],
          [19, -9],
          [15, 3],
        ],
        inks.K[1],
      );
      polygon(
        [
          [-15, 3],
          [0, -10],
          [15, 3],
        ],
        inks.K[2],
      );
      spark(0, -10, 7);
    });
  }
  function hoof(p, i) {
    const x = px(p.col),
      y = py(p.row);
    add(310, (t) => {
      g.translate(x, y);
      g.globalAlpha = 1 - t;
      g.rotate(t * 0.72 + (i % 2 ? 1.3 : -1.3));
      g.beginPath();
      g.ellipse(0, 17 + 5 * t, 23 + 14 * t, 7 + 6 * t, 0, 0, Math.PI);
      g.strokeStyle = '#0d7460';
      g.lineWidth = 5;
      g.stroke();
      g.strokeStyle = '#fff2ae';
      g.lineWidth = 2;
      g.stroke();
      spark(25 + t * 9, 18, 6);
      spark(-25 - t * 9, 18, 6);
    });
  }
  // Two crescents close on the rim. Only a completed fusion releases the gold ring.
  function joinAt(p, type, fused) {
    const x = px(p.col), y = py(p.row);
    const ink = inks[type] || inks.R;
    add(fused ? 840 : 510, (t) => {
      const toward = out(Math.min(1, t / .43));
      const away = Math.max(0, (t - .41) / .59);
      const r = 24 + (fused ? 40 : 19) * (1 - toward);
      g.translate(x, y);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.globalAlpha = Math.min(1, t * 11) * (1 - away);
      g.shadowBlur = 8;
      g.shadowColor = ink[1];
      for (let j=0; j<2; j++) {
        const a = Math.PI * j + toward * 2.2 + away * .9;
        const spread = .38 + toward * (fused ? 1.13 : .54);
        arc(0, 0, r, a-spread, a+spread, ink[0], 5);
        arc(0, 0, r, a-spread, a+spread, ink[2], 3.1);
        arc(0, 0, r, a-spread, a+spread, white, 1.15);
        spark(r*Math.cos(a+spread),r*Math.sin(a+spread),fused?7:4);
      }
      if (!fused || !away) return;
      const radius = 24 + 37 * out(away);
      haze(0,0,74,ink[2],.8);
      arc(0,0,radius,0,tau,'#bb600d',2.8);
      arc(0,0,radius-1,0,tau,gold,2.2);
      for (let i=0;i<10;i++) {
        const a=tau*i/10+.25*t;
        const d=radius + (i%2===0?10:0)*away;
        spark(Math.cos(a)*d,Math.sin(a)*d,2+6*Math.sin(away*Math.PI));
      }
    });
  }
  // Relay afterimages make the path legible even after the last jump.
  // All coordinates come from MoveTrace (including the flipped board).
  function relay(trace) {
    if (quiet() || !trace.awake) return;
    const t=trace.origin;
    const points=t==='H' && trace.path.length>2?trace.path:
      t==='R'&& trace.push.length?[trace.from,trace.to,trace.target,...trace.push]:
      t==='C'&&trace.screens.length?[trace.from,...trace.screens,trace.to]:null;
    if(!points)return;
    const ink=inks[t], span=t==='H'?Math.min(1030,(points.length-1)*165)+180:t==='R'?620:260;
    const pts=points.map(p=>[px(p.col),py(p.row)]);
    const length=pts.length-1;
    add(span+470,ratio=>{
      const ms=ratio*(span+470);
      const cursor=Math.min(1,ms/span);
      const fade=1-Math.max(0,(ms-span)/470);
      g.lineCap='round';
      for(let j=0;j<length;j++){
        const [x,y]=pts[j],[u,v]=pts[j+1];
        const k=Math.min(1,Math.max(0,t==='R'?(j===0?ms/250:1+(ms-400)*(length-1)/220-j):cursor*length-j));
        if(!k)continue;
        const dx=(u-x)*k,dy=(v-y)*k;
        g.save();
        g.translate(x,y);
        g.rotate(Math.atan2(dy,dx));
        const w=Math.hypot(dx,dy);
        g.globalAlpha=fade*.83;
        // Rails behind a charging chariot, a constellation behind a horse.
        for(const shift of t==='R'?[-12,12]:[0]){
          g.beginPath();g.moveTo(0,shift);g.lineTo(w,shift);
          g.strokeStyle=ink[0];g.lineWidth=t==='R'?5:6;g.stroke();
          g.strokeStyle=ink[1];g.lineWidth=3;g.stroke();
          g.strokeStyle=white;g.lineWidth=1.2;g.stroke();
          if(t==='H')spark(w*.5,0,4);
        }
        g.restore();
      }
      if(t==='R')return;
      for(let j=1;j<length;j++){
        const [x,y]=pts[j],a=(ms-j*span/length)/340;
        if(a<-.16||a>1)continue;
        const d=24+5*a;
        g.globalAlpha=fade*Math.min(1,1-a);
        if(t==='C') {
          const angle=Math.atan2(pts[length][1]-y,pts[length][0]-x);
          g.save();g.translate(x,y);g.rotate(angle);
          for(const sign of [-1,1]){
            const edge=sign*29;
            polygon([[-15,edge-sign*4],[2,edge],[14,edge],[-2,edge+sign*9]],ink[0]);
            polygon([[-9,edge],[8,edge+sign*2],[0,edge+sign*6]],gold);
          }
          g.restore();
        } else {
          arc(x,y,d,0,tau,ink[0],4);
          arc(x,y,d,0,tau,ink[2],2);
          spark(x+Math.cos(a*tau)*d,y+Math.sin(a*tau)*d,6);
        }
      }
    });
  }
  function fuse(previous, next) {
    if(quiet())return;
    for(const p of next) {
      const start=previous.find(q=>Math.max(Math.abs(p.col-q.col),Math.abs(p.row-q.row))<=q.radius);
      if(!start)continue;
      const x=px(start.col),y=py(start.row),dx=px(p.col)-x,dy=py(p.row)-y;
      add(255,t=>{
        const k=Math.min(1,2*t);
        const u=x+dx*k,v=y+dy*k;
        g.globalAlpha=Math.min(1,(1-t)*2);
        g.beginPath();g.moveTo(x,y);g.lineTo(u,v);
        g.lineWidth=7;g.strokeStyle=inks.P[0];g.stroke();
        g.lineWidth=3;g.strokeStyle=inks.P[2];g.stroke();
        haze(u,v,25,inks.P[1],1);
        spark(u,v,12);
      });
    }
  }
  function verdict(trace,king) {
    if(quiet())return;
    const lost=trace.result;
    if(!lost&&!king)return;
    const color=lost==='draw'?'#284f48':lost?'#821f18':'#b04020';
    const inscription=lost==='draw'?'同归':lost==='loss'?'失将':lost?
      ({explode:'爆破擒将',charge:'冲阵擒将',shoot:'炮火擒将',wave:'震波擒将',jump:'飞马擒将'}[trace.action]||'擒将'):'将军';
    if(king){
      const x=px(king.col),y=py(king.row);
      add(lost?1000:630,t=>{
        g.translate(x,y);g.globalAlpha=Math.min(1,(1-t)*3);
        const k=out(t),r=lost?32+73*k:51-19*k;
        for(let i=0;i<4;i++){
          const a=Math.PI*.5*i+k*.52;
          arc(0,0,r,a,a+1.22,color,4*(1-t)+1.2);
          arc(0,0,r-1,a,a+1.22,gold,1.5);
          spark(Math.cos(a)*r,Math.sin(a)*r,7*(1-t));
        }
        if(lost){
          const ink=inks[trace.origin]||inks.K;
          edge(0,0,-.6,1.8,ink,t);
          splinters(t,ink,20,115,-.2);
        }
      });
    }
    // Ink stamp on the river. It never intercepts clicks or hides a glyph.
    add(lost?1110:610,t=>{
      const k=out(Math.min(1,t*5)),w=inscription.length*18+22;
      g.translate(300,332);g.rotate(-.055);
      g.globalAlpha=Math.min(1,t*12,(1-t)*4);
      g.scale(1.3-.3*k,1.3-.3*k);
      const bg=g.createLinearGradient(-w,0,w,0);
      for(const [v,c]of [[0,color+'00'],[.18,color],[.8,color],[1,color+'00']])bg.addColorStop(v,c);
      g.fillStyle=bg;g.fillRect(-w,-18,w*2,36);
      g.fillStyle='#fff5bc';g.fillRect(-w*.64,-18,w*1.28,1.6);g.fillRect(-w*.64,17,w*1.28,1.6);
      g.font='28px Brush, KaiTi, serif';g.textBaseline='middle';g.textAlign='center';
      g.fillText(inscription,0,1);spark(-w*.7,0,6);spark(w*.7,0,6);
    },lost?60:0);
  }
  function impact(trace) {
    if (!trace || quiet()) return;
    const { to, origin, kind } = trace;
    if (kind === 'explode') return;
    const dest = trace.push.at(-1) || to;
    if (trace.growth) crown(dest);
    const dx = px(dest.col) - px(trace.from.col),
      dy = py(dest.row) - py(trace.from.row);
    if (
      !trace.wave.length &&
      (kind === 'eat' ||
        (trace.awake && trace.screens.length && kind !== 'stack') ||
        (origin === 'H' && trace.path.length > 2 && kind !== 'stack') ||
        (kind === 'charge' && trace.impact.length))
    ) {
      const heavy = !!trace.result || (trace.awake && kind === 'eat');
      if (heavy) kick(dx, dy, trace.result ? 4 : 2.1);
      if (trace.awake) burst(dest, origin, Math.atan2(dy, dx), heavy);
      else if (!trace.impact.some((h) => h.gone)) scatter(dest.col, dest.row, origin);
    }
    if (trace.join || kind === 'merge') {
      joinAt(dest, trace.join || origin, kind === 'merge' || trace.join === 'P');
    } else if (trace.growth) seal(dest.col, dest.row, 'K');
    for (const h of trace.impact) {
      if (!h.moving && (h.row !== to.row || h.col !== to.col) && kind !== 'charge') continue;
      const s = h.moving ? (kind === 'charge' ? trace.target : trace.from) : h;
      if (h.gone) scatter(s.col, s.row, origin, !!trace.result);
      if (!h.gone || h.lost > 1 || h.moving) label(s.col, s.row, '−' + h.lost, false);
    }
  }

  function label(c, r, text, good, delay = 0) {
    const x = Math.min(560, Math.max(40, px(c) + 19)),
      y = py(r);
    add(
      640,
      (t) => {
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
      },
      delay,
      true,
    );
  }
  function hitMap(before, after, cells) {
    for (const { row: r, col: c } of cells) {
      const p = before[r][c],
        q = after[r][c];
      if (!p) continue;
      const lost = p.layer - (q && q.owner === p.owner && p.type === q.type ? q.layer : 0);
      if (lost > 0) {
        label(c, r, '−' + lost, false, 95);
        if (!q) scatter(c, r, p.type);
      }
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
    scatter,
    seal,
    crown,
    wake,
    recoil,
    impact,
    relay,
    fuse,
    verdict,
    hoof,
    ring,
    wave,
    blast,
    ignite,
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
    const lines = MoveTrace.threats(
      { genAll, applyMove, enemy, findKing, _CLASSIC },
      game.board,
      game.turn,
      game.kingDanger,
    );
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
function visibleThreat() {
  return threatView && !anim.playing && !game.gameOver ? threatView.lines[threatView.index] : null;
}
