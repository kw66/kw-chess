// Game search. Independent from the match clock, contestants and private opponents.
// Files opened locally use the exact same function inside a dedicated Worker.
function createBoardSearch(engine, training, options) {
  'use strict';
  const defaults =
    engine._MODE === 'mixed'
      ? {
          plain: [0, 0, 930, 430, 470, 233, 204, 117],
          awake: [0, 0, 1070, 1155, 843, 610, 455, 265],
          mix: 0.8,
          tempo: 65,
          placement: 1.23,
        }
      : { mix: engine._CLASSIC ? 0.9 : 1.32 };
  options = options ? { ...defaults, ...options } : defaults;
  const K = 1,
    R = 2,
    H = 3,
    C = 4,
    B = 5,
    A = 6,
    P = 7,
    W = 15,
    types = '.KRHCBAP';
  const ort = [1, -1, 16, -16],
    diag = [15, -15, 17, -17],
    horse = [14, -14, 18, -18, 31, -31, 33, -33, 2, -2, 32, -32];
  const sq = (x, y) => 35 + (y << 4) + x,
    col = (s) => (s & 15) - 3,
    row = (s) => (s >> 4) - 2;
  const bd = new Uint16Array(256).fill(W),
    king = new Int32Array(16),
    nh = new Int32Array(16);
  const squares = [],
    jumps = [],
    step = [],
    blast = [],
    waves = [],
    pal = new Uint8Array(256);
  for (let i = 0; i < 90; i++) {
    let s = sq(i % 9, (i / 9) | 0);
    bd[s] = 0;
    squares.push(s);
    if (Math.abs(col(s) - 4) <= 1) pal[s] = row(s) < 3 ? 2 : row(s) > 6 ? 1 : 0;
  }
  for (let s of squares) {
    let cells = (ds) => ds.map((d) => d + s).filter((t) => bd[t] != W);
    jumps[s] = cells(horse);
    for (let side of [0, 8]) {
      let own = (t) => pal[t] === (side ? 2 : 1);
      step[((side + K) << 8) + s] = own(s) ? cells(ort.concat(diag)).filter(own) : cells(ort);
      step[((side + B) << 8) + s] = cells(diag.map((d) => d * 2));
      step[((side + A) << 8) + s] = cells(diag);
      step[((side + P) << 8) + s] = cells(ort);
    }
    for (let l of [1, 2]) {
      for (let t of [A, B]) {
        let ds = t === A ? diag : ort;
        waves[(t << 12) + (l << 8) + s] = cells(l === 1 ? ds : ds.concat(ds.map((d) => 2 * d)));
      }
    }
    for (let l = 1; l <= 5; l++)
      blast[(l << 8) + s] = squares.filter(
        (t) => t !== s && Math.max(Math.abs(col(s) - col(t)), Math.abs(row(s) - row(t))) <= l,
      );
  }
  // piece: color bit 3, type bits 0..2, layers bits 4..8, separate groups bit 9, traditional moves bit 10
  const DORMANT = 1024;
  const L = (p) => (p >> 4) & 31,
    top = (p) => (p & 512 ? 1 : L(p));
  const value = options.awake || [0, 0, 1130, 1170, 835, 500, 300, 165];
  const plain =
    options.plain ||
    (engine._CLASSIC ? [0, 0, 990, 448, 482, 223, 210, 112] : [0, 0, 910, 457, 501, 203, 195, 102]);
  const net = new Int16Array(524288);
  let cage = 0;
  const mixedModel = engine._MODE === 'mixed' && training.mixed;
  const model = engine._CLASSIC ? training.classic : mixedModel || training.model;
  const useNet = !!model;
  // A matched pair of hidden units represents a file and its mirror.
  // The two outputs have equal weight, preserving whole-board symmetry.
  const mirror = model?.[4];
  const odd = mirror?.[0].length || 0;
  const standard = model?.[2].length || 0;
  const hidden = standard + odd;
  const outputs = model?.[3].slice();
  for (let i = standard - odd; i < standard; i++) {
    outputs[i] *= 0.5;
    outputs.push(outputs[i]);
  }
  const count = hidden * 2;

  const netRow = new Uint32Array(2048);
  let rowCount = 0;
  // Clipped ReLU with tied perspectives. Each table row is a piece state on a square.
  // Skip invalid codes and avoid allocating a large sparse table for each worker.
  const shape = new Int16Array(useNet ? 256 * 256 * count : 0),
    linear = new Int16Array(useNet ? 256 * 256 : 0),
    acc = new Int32Array((count + 1) * 8192);
  const firstBias = model?.[2].map((x) => Math.round(x * 4096));
  if (odd) firstBias.push(...firstBias.slice(-odd));
  const width = model?.[0].length;
  const span = mixedModel ? width / 2 : width;
  if (useNet && span !== 484 && span !== 396) throw Error('Incompatible evaluation layout');
  // Horizontally mirrored files share a weight. Ten ranks times five
  // files take 50 features per type. Material starts after all 350 squares.
  function encode(p, k, x, y) {
    const t = p & 7,
      n = L(p);
    const f = [(t - 1) * 50 + y * 5 + x, 350 + t - 1];
    if (n > 1) f.push(357 + (t - 1) * 3 + (p & 512 ? 0 : n === 2 ? 1 : 2));
    if (t !== 1 && x >= 3) f.push(378 + t - 2);
    if (t !== 1 && y >= 6) f.push(384 + t - 2);
    if (t !== 1 && y < 3) f.push(390 + t - 2);
    if (span === 484) {
      if (n > 1) {
        f.push(396 + (t - 1) * 10 + y);
        if (!(p & 512)) f.push(466 + t - 1);
      }
      if (y >= 7 && x >= 3) f.push(473 + t - 1);
      if (t === 1 && n >= 3) f.push(480);
      if (t === 1 && n >= 4) f.push(481);
      if (t === R || t === H || t === C) f.push(482);
      if (t !== K) f.push(483);
    }
    if (mixedModel && p & DORMANT) for (let i = 0; i < f.length; i++) f[i] += span;
    let v = 0;
    for (const col of f) {
      v += model[0][col];
      for (let side = 0; side <= 1; side++) {
        const c = col + (!!(p & 8) !== !!side ? width : 0);
        const pos = k * count + side * hidden;
        for (let h = 0; h < standard - odd; h++) shape[pos + h] += Math.round(4096 * model[1][c][h]);
        const file = (k & 15) - 3;
        for (let h = 0; h < odd; h++) {
          const plus = model[1][c][standard - odd + h],
            minus = mirror[c][h];
          const mean = (plus + minus) * 0.5;
          shape[pos + standard - odd + h] += Math.round((file < 4 ? plus : file > 4 ? minus : mean) * 4096);
          shape[pos + standard + h] += Math.round((file > 4 ? plus : file < 4 ? minus : mean) * 4096);
        }
      }
    }
    linear[k] = Math.round((p & 8 ? -1 : 1) * v * 1200);
  }
  function addAtRoot(index) {
    acc[count] += linear[index];
    const start = index * count;
    for (let h = 0; h < count; h++) acc[h] += shape[start + h];
  }
  // Save accumulators only for positions that are actually evaluated.
  // Each cache entry points back to its last evaluated ancestor. Undo
  // discards the child and all of its changes without recomputing the net.
  let evaluatedAt = 0;
  const parentIndex = new Uint16Array(8192),
    newPieces = new Uint16Array(8192);
  function syncAccumulator() {
    const w = sp * (count + 1);
    if (evaluatedAt === sp) return w;
    const i = evaluatedAt,
      u = i * (count + 1);
    parentIndex[sp] = i;
    evaluatedAt = sp;
    if (i + 2 === sp && !newPieces[i] && !oldPieces[i + 1]) {
      const a = netRow[oldPieces[i]] + changedSquare[i],
        b = netRow[newPieces[i + 1]] + changedSquare[i + 1];
      acc[w + count] = acc[u + count] + linear[b] - linear[a];
      const x = a * count,
        y = b * count;
      // Most moves just relocate one piece to an empty square.
      for (let h = 0; h < count; h++) acc[w + h] = acc[u + h] + shape[y + h] - shape[x + h];
      return w;
    }
    let from = u;
    for (let j = i; j < sp; j++) {
      const a = netRow[oldPieces[j]] + changedSquare[j],
        b = netRow[newPieces[j]] + changedSquare[j];
      acc[w + count] = acc[from + count] + linear[b] - linear[a];
      const x = a * count,
        y = b * count;
      for (let h = 0; h < count; h++) acc[w + h] = acc[from + h] + shape[y + h] - shape[x + h];
      from = w;
    }
    return w;
  }
  function accumulator() {
    const index = syncAccumulator();
    return acc.subarray(index, index + count + 1);
  }
  // Preserve some curvature in mirrored pairs when both wings are densely occupied.
  // A hard clip can otherwise give every flipped file the same contribution.
  const shoulder = engine._MODE === 'kw' && odd ? new Int16Array(32768) : null;
  if (shoulder) {
    const scale = 128;
    for (let i = 0; i < shoulder.length; i++) {
      const v = i - 14336,
        extra = v < 0 ? v : v > 4096 ? v - 4096 : 0;
      shoulder[i] =
        Math.min(4096, Math.max(0, v)) +
        Math.sign(extra) * Math.round((scale * Math.abs(extra)) / (2048 + Math.abs(extra)));
    }
  }

  function residual() {
    const offset = syncAccumulator();
    let n = 0;
    for (let h = 0; h < hidden; h++) {
      const x = acc[offset + h] + firstBias[h],
        y = acc[offset + h + hidden] + firstBias[h];
      const use = shoulder && h >= standard - odd;
      const r = use ? shoulder[Math.max(0, Math.min(32767, x + 14336))] : Math.max(0, Math.min(4096, x));
      const b = use ? shoulder[Math.max(0, Math.min(32767, y + 14336))] : Math.max(0, Math.min(4096, y));
      n += (r - b) * outputs[h];
    }
    return n * (1200 / 4096) + acc[offset + count];
  }

  const mat = new Int32Array(2048),
    pst = new Int32Array(524288);
  let seed = 123456789;
  function rand() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed | 0;
  }
  const z1 = new Int32Array(524288),
    z2 = new Int32Array(524288);
  for (let p = 16; p < 2048; p++) {
    let t = p & 7,
      l = L(p);
    if (!t || !l || (l > 5 && t !== K) || (p & 512 && (l !== 2 || t === P || t === K))) continue;
    let v = p & DORMANT ? plain[t] : value[t];
    if (p & DORMANT && l > 2 && t !== P && t !== K) continue;
    if (t === K) v = l === 1 ? 0 : 640 + Math.min(l - 2, 3) * 235;
    else if (l > 1)
      v = Math.round(
        v *
          (l +
            (p & 512
              ? t === B || t === A
                ? 0.34
                : -0.18
              : t === B
                ? 1.2
                : t === A
                  ? 1.35
                  : t === P
                    ? 0.4
                    : t === H
                      ? -0.12
                      : t === R
                        ? 0.42
                        : 0.31)),
      );
    mat[p] = v;
    if (useNet && (!(p & DORMANT) || mixedModel || engine._CLASSIC)) {
      netRow[p] = ++rowCount << 8;
      if (rowCount >= 256) throw Error('Invalid search dimensions');
    }
    for (let s of squares) {
      const y = p & 8 ? row(s) : 9 - row(s),
        x = 4 - Math.abs(col(s) - 4),
        m = 4 - Math.min(Math.abs(y - 4), Math.abs(y - 5));
      let bonus = [
        0,
        (x === 4 ? 15 : 0) - (y === 1 ? 32 : 0),
        7 * m + 8 * x + 4 * y - 29 * (y === 0),
        8 * m + 10 * x + 3 * y,
        5 * m + 4 * x,
        12 * m + 18 * x + 8 * y,
        8 * m + 20 * x + 9 * y,
        5 * m + 15 * x + 10 * y,
      ][t];
      if (p & DORMANT) {
        bonus = [
          0,
          (x === 4 ? 12 : 0) - y * 25,
          4 * x + 6 * m + (y ? 15 : -12),
          11 * x + 8 * m + 3 * y - (y === 0 ? 28 : 0),
          6 * m + 4 * x + (y === 2 ? 10 : 0),
          x * 4,
          x * 3,
          y < 5 ? y * 5 : 60 + 14 * x + 7 * Math.min(3, y - 5) - (y === 9 ? 35 : 0),
        ][t];
        bonus = Math.round(bonus * (options.placement ?? 1));
      }
      let k = (p << 8) + s;
      let attack = 0;
      if (t !== K) {
        let dirs = t === B ? diag.map((d) => 2 * d) : t === H ? horse : t === P ? ort : diag;
        if (t === R) attack = (x >= 3 ? 31 : 0) + (y >= 7 ? 56 : 0);
        else if (t === C) attack = (x >= 3 ? 9 : 0) + (y >= 7 ? 5 : 0);
        else
          for (let d of dirs) if (pal[s + d] === (p & 8 ? 1 : 2)) attack += t === P ? 24 : t === H ? 14 : 17;
      }
      if (netRow[p]) encode(p, netRow[p] + s, x, y);
      if (p & DORMANT) attack = 0;
      net[k] = (p & 8 ? -1 : 1) * attack;
      pst[k] = (p & 8 ? -1 : 1) * (v + bonus);
      z1[k] = rand();
      z2[k] = Math.imul(rand(), 0x5bd1e995);
    }
  }
  const power = new Int16Array(2048),
    strength = new Int16Array(16),
    major = new Int16Array(16),
    weight = new Int16Array(2048);
  for (let p = 16; p < 2048; p++) power[p] = [0, 0, 6, 5, 4, 2, 2, 1][p & 7] * L(p);
  let h1 = 0,
    h2 = 0,
    base = 0,
    sp = 0;
  const changedSquare = new Uint8Array(8192),
    oldPieces = new Uint16Array(8192);
  for (let p = 16; p < 2048; p++) weight[p] = [0, 0, 5, 5, 3, 0, 0, 0][p & 7] * L(p);
  const occupancy = new Int32Array(16);
  const wavePieces = new Int32Array(16),
    waveSquares = new Int32Array(2048);
  const blastCover = new Int8Array(256);
  function coverBlast(s, p, dir) {
    const cells = blast[(L(p) << 8) + s];
    for (let i = 0; i < cells.length; i++) blastCover[cells[i]] += dir;
  }
  function put(s, p) {
    if ((bd[s] & (DORMANT | 7)) === P) coverBlast(s, bd[s], -1);
    if ((p & (DORMANT | 7)) === P) coverBlast(s, p, 1);
    if ((bd[s] & 7) === K && king[bd[s] & 8] === s) king[bd[s] & 8] = 0;
    const word = s >> 5,
      bit = 1 << (s & 31);
    const oldType = bd[s] & (DORMANT | 7),
      newType = p & (DORMANT | 7);
    if (oldType === A || oldType === B) wavePieces[(bd[s] & 8) + word] &= ~bit;
    if (newType === A || newType === B) wavePieces[(p & 8) + word] |= bit;
    if (bd[s]) occupancy[(bd[s] & 8) + word] &= ~bit;
    if (p) occupancy[(p & 8) + word] |= bit;
    let o = bd[s],
      i = (o << 8) + s,
      j = (p << 8) + s;
    h1 ^= z1[i] ^ z1[j];
    h2 ^= z2[i] ^ z2[j];
    base += pst[j] - pst[i];
    cage += net[j] - net[i];

    major[o & 8] -= weight[o];
    major[p & 8] += weight[p];
    strength[o & 8] -= power[o];
    strength[p & 8] += power[p];
    if ((o & 7) === H) nh[o & 8]--;
    if ((p & 7) === H) nh[p & 8]++;
    if ((p & 7) === K) king[p & 8] = s;
    bd[s] = p;
  }
  function change(s, p) {
    newPieces[sp] = p;
    changedSquare[sp] = s;
    oldPieces[sp++] = bd[s];
    put(s, p);
  }
  function undo(n) {
    while (evaluatedAt > n) evaluatedAt = parentIndex[evaluatedAt];
    while (sp > n) {
      sp--;
      put(changedSquare[sp], oldPieces[sp]);
    }
  }
  let hybrid = false;
  function setup(board) {
    blastCover.fill(0);
    wavePieces.fill(0);
    occupancy.fill(0);
    acc.fill(0, 0, count + 1);
    evaluatedAt = 0;
    h1 = h2 = base = cage = sp = 0;
    king.fill(0);
    nh.fill(0);
    strength.fill(0);
    major.fill(0);
    for (let s of squares) {
      bd[s] = 0;
      let p = board[row(s)][col(s)];
      if (p) {
        put(
          s,
          types.indexOf(p.type) +
            (p.owner === 'red' ? 0 : 8) +
            (p.layer << 4) +
            (p.groups?.length > 1 ? 512 : 0) +
            (p.upgraded === false ? DORMANT : 0),
        );
        if (useNet) addAtRoot(netRow[bd[s]] + s);
      }
    }
  }
  const X = 1 << 21,
    M = 2 << 21,
    Q = 3 << 21;
  const pack = (m) =>
    sq(m.srcCol, m.srcRow) +
    (sq(m.col, m.row) << 8) +
    (m.layers << 16) +
    ({ explode: X, merge: M, charge: Q }[m.kind] || 0);
  function format(m) {
    let a = m & 255,
      b = (m >> 8) & 255;
    return (
      types[bd[a] & 7] +
      '' +
      col(a) +
      row(a) +
      ['-', '*', '=', '>'][m >> 21] +
      col(b) +
      row(b) +
      (((m >> 16) & 31) > 1 ? '/' + ((m >> 16) & 31) : '')
    );
  }
  function land(s, p) {
    let d = bd[s];
    if (d) {
      if (!((d ^ p) & 8)) p = (p & 15) + ((L(p) + L(d)) << 4) + ((p & 7) === P ? 0 : 512) + (p & d & DORMANT);
      else if (L(p) < L(d)) p = (d & (DORMANT | 511)) - (L(p) << 4);
      else if ((p & (DORMANT | 7)) === K) p += 16;
    }
    change(s, p);
  }
  // The current wave is removed together. Do not consume newly triggered
  // pawns until the next round. Death mask 1=red, 2=black, 3=draw.
  const DRAW_GAIN = 29000,
    queue = new Uint16Array(90),
    queued = new Uint8Array(256);
  const hits = new Uint8Array(256),
    targets = new Uint8Array(90);
  function explode(s) {
    let n = 1,
      first = 0,
      dead = 0;
    queue[0] = s + (L(bd[s]) << 8);
    queued[s] = 1;
    while (first < n && !dead) {
      let end = n,
        count = 0;
      for (let j = first; j < end; j++) change(queue[j] & 255, 0);
      for (let j = first; j < end; j++) {
        const cells = blast[queue[j]];
        for (let i = 0; i < cells.length; i++) {
          const t = cells[i],
            p = bd[t];
          if (!p) continue;
          if ((p & (DORMANT | 7)) === P) {
            if (!queued[t]) {
              queued[t] = 1;
              queue[n++] = t + (L(p) << 8);
            }
          } else if (hits[t]++ === 0) targets[count++] = t;
        }
      }
      for (let j = 0; j < count; j++) {
        const t = targets[j],
          v = bd[t],
          lost = hits[t];
        hits[t] = 0;
        if (L(v) > lost) change(t, (v & (DORMANT | 511)) - (lost << 4));
        else {
          if ((v & 7) === K) dead |= 1 << ((v & 8) >> 3);
          change(t, 0);
        }
      }
      first = end;
    }
    for (let j = 0; j < n; j++) queued[queue[j] & 255] = 0;
    return dead;
  }
  // Read-only prediction. Count each affected non-pawn once even when
  // effects overlap. The board is changed only when we play the candidate.
  function blastGain(s, kingsOnly) {
    const p = bd[s],
      owner = p & 8,
      opponent = owner ^ 8;
    let n = 1,
      first = 0,
      count = 0,
      dead = 0,
      gain = -mat[p];
    queue[0] = s + (L(p) << 8);
    queued[s] = 1;
    while (first < n && !dead) {
      const end = n;
      for (let j = first; j < end; j++) {
        const cells = blast[queue[j]];
        for (let i = 0; i < cells.length; i++) {
          const t = cells[i],
            q = bd[t];
          if (!q) continue;
          if ((q & (DORMANT | 7)) === P) {
            if (queued[t]) continue;
            queued[t] = 1;
            queue[n++] = t + (L(q) << 8);
            gain += (p ^ q) & 8 ? mat[q] : -mat[q];
          } else if (!kingsOnly || (q & 7) === K) {
            if (!hits[t]++) targets[count++] = t;
          }
        }
      }
      if (king[owner] && hits[king[owner]] >= L(bd[king[owner]])) dead |= 1;
      if (king[opponent] && hits[king[opponent]] >= L(bd[king[opponent]])) dead |= 2;
      first = end;
    }
    for (let j = 0; j < n; j++) queued[queue[j] & 255] = 0;
    for (let j = 0; j < count; j++) {
      const t = targets[j],
        v = bd[t];
      if (!dead && !kingsOnly) gain += ((p ^ v) & 8 ? 1 : -1) * damage(v, hits[t]);
      hits[t] = 0;
    }
    return dead === 3 ? DRAW_GAIN : dead === 1 ? -50000 : dead === 2 ? 50000 : gain;
  }
  function chargeEnd(b, d) {
    let c = b + d;
    while (!bd[c]) c += d;
    let p = bd[c];
    return p === W || (!((p ^ bd[b]) & 8) && (p & 7) !== (bd[b] & 7)) ? c - d : c;
  }
  function make(m) {
    let a = m & 255,
      b = (m >> 8) & 255,
      p = bd[a],
      l = (m >> 16) & 31,
      t = p & 7,
      k = m >> 21;
    if (k === 1) {
      explode(a);
      return;
    }
    if (k === 2) {
      change(a, p & (DORMANT | 511));
      return;
    }
    change(a, L(p) === l ? 0 : (p & (DORMANT | 511)) - (l << 4));
    let u = (p & (DORMANT | 15)) + (l << 4);
    if (k === 3) {
      let d = b > a ? (b - a >= 16 ? 16 : 1) : a - b >= 16 ? -16 : -1,
        v = bd[b],
        c = chargeEnd(b, d);
      change(b, v & 512 ? (v & (DORMANT | 15)) + 16 : 0);
      change(b - d, u);
      land(c, v & 512 ? (v & (DORMANT | 15)) + 16 : v);
      return;
    }
    let tar = bd[b];
    land(b, u);
    if (!(p & DORMANT) && (t === A || t === B) && (!tar || ((tar ^ p) & 8 && L(tar) <= l))) {
      let arr = waves[(t << 12) + (l << 8) + b];
      for (let i = 0; i < arr.length; i++) {
        let s = arr[i],
          v = bd[s];
        if (!v || !((v ^ p) & 8)) continue;
        if (L(v) > l) change(s, (v & (DORMANT | 511)) - (l << 4));
        else change(s, 0);
      }
    }
  }

  // Reverse lookup of legal landing sites for both wave skills.
  // Layer checks include the landing combat and the king itself.
  const reverseWave = [];
  for (const k of squares) {
    const table = (reverseWave[k] = []);
    for (const t of [A, B])
      for (let l = 1; l <= 2; l++) {
        const sites = waves[(t << 12) + (l << 8) + k];
        for (const dst of sites) {
          if (l === 2 && waves[(t << 12) + (1 << 8) + k].includes(dst)) continue;
          for (const src of step[(t << 8) + dst])
            if (src !== k) {
              table.push(src, dst, t, l);
              waveSquares[(k << 3) + (src >> 5)] |= 1 << (src & 31);
            }
        }
      }
  }
  // In mixed games the quickest test starts at the king. Check each ray once.
  // Dormant and awakened pieces of the same kind can coexist after a handicap.
  function mixedDirect(s, atk, need) {
    const palace = 1 + (atk >> 3);
    for (let i = 0; i < 4; i++) {
      const d = ort[i];
      let a = s + d;
      while (!bd[a]) a += d;
      let p = bd[a];
      if (p === W) continue;
      if ((p & 8) === atk && top(p) >= need) {
        const t = p & 7;
        if (t === R) return true;
        if (t === K && Math.abs(d) === 16 && bd[s] & DORMANT) return true;
        if (a === s + d) {
          if (t === K && (p & DORMANT ? pal[s] === palace : pal[a] !== palace || pal[s] === palace))
            return true;
          if (t === P && (!(p & DORMANT) || stepsTraditional[((p & 15) << 8) + a].includes(s))) return true;
        }
      }
      // A traditional cannon requires exactly one screen. An awakened cannon
      // can also clear a contiguous run of screens adjacent to the victim.
      // Charge and cannon use the same second blocker. A charge needs a
      // friendly non-rook first blocker, and a gap before the attacking rook.
      const push = (p & 8) === atk && (p & 7) !== R && top(p) >= need && !bd[a + d];
      a += d;
      let count = 1;
      while (bd[a] && bd[a] !== W) {
        p = bd[a];
        if ((p & 15) === atk + C && top(p) >= need && (count === 1 || !(p & DORMANT))) return true;
        a += d;
        count++;
      }
      while (!bd[a]) a += d;
      p = bd[a];
      if (push && (p & (DORMANT | 15)) === atk + R) return true;
      if ((p & 15) === atk + C && top(p) >= need && (count === 1 || !(p & DORMANT))) return true;
    }
    for (let i = 0; i < 4; i++) {
      const d = diag[i],
        p = bd[s + d],
        q = bd[s + 2 * d];
      if ((p & 15) === atk + A && top(p) >= need && (!(p & DORMANT) || pal[s] === palace)) return true;
      if ((p & (DORMANT | 15)) === atk + K && pal[s] === palace && pal[s + d] === palace && top(p) >= need)
        return true;
      if (
        (q & 15) === atk + B &&
        top(q) >= need &&
        (!(q & DORMANT) || (!p && (atk ? row(s) < 5 : row(s) >= 5)))
      )
        return true;
    }
    if (!nh[atk] || need > 2) return false;
    // Only a horse at the origin can be blocked by its leg. A relay can
    // use any friendly piece, independent of its own awakening status.
    beginRelay();
    fifo[0] = s;
    let n = 1;
    for (let i = 0; i < n; i++) {
      const js = jumps[fifo[i]];
      for (let j = 0; j < js.length; j++) {
        const a = js[j],
          p = bd[a];
        if (!p || (p & 8) !== atk || seen[a] === stamp) continue;
        if ((p & 7) === H && top(p) >= need) {
          if (!(p & DORMANT)) return true;
          if (i === 0) {
            const dx = col(s) - col(a),
              dy = row(s) - row(a);
            if (dx && dy && !bd[a + (Math.abs(dx) === 2 ? Math.sign(dx) : 16 * Math.sign(dy))]) return true;
          }
        }
        seen[a] = stamp;
        fifo[n++] = a;
      }
    }
    return false;
  }

  function check(side) {
    const k = king[side],
      atk = side ^ 8;
    if (!k) return true;
    if (engine._CLASSIC) return classicDanger(k, atk);
    const need = L(bd[k]);
    if (hybrid ? mixedDirect(k, atk, need) : directCheck(side)) return true;
    // A two-layer wave may arrive through an empty square. Only skip
    // the exact landing test if no awakened emitter can reach the king.
    const z = k << 3;
    if (
      need <= 2 &&
      (waveSquares[z + 1] & wavePieces[atk + 1]) |
        (waveSquares[z + 2] & wavePieces[atk + 2]) |
        (waveSquares[z + 3] & wavePieces[atk + 3]) |
        (waveSquares[z + 4] & wavePieces[atk + 4]) |
        (waveSquares[z + 5] & wavePieces[atk + 5])
    ) {
      const tab = reverseWave[k];
      for (let i = 0; i < tab.length; i += 4) {
        const p = bd[tab[i]];
        if ((p & (DORMANT | 15)) !== atk + tab[i + 2]) continue;
        const l = top(p),
          v = bd[tab[i + 1]];
        if (l >= need && l >= tab[i + 3] && (!v || ((v ^ p) & 8 && L(v) <= l))) return true;
      }
    }
    // Even defending pawns can relay a blast. If no combination can hit the
    // last layer there is no reason to simulate all enemy sources.
    if (blastCover[k] >= need) {
      for (let i = 0; i < squares.length; i++) {
        const a = squares[i];
        if ((bd[a] & (DORMANT | 15)) !== atk + P) continue;
        if (blastGain(a, true) === 50000) return true;
      }
    }
    return false;
  }
  const seen = new Int32Array(256),
    fifo = new Int32Array(128);
  let stamp = 0;
  // All horse searches share marks in a signed 32-bit array. Keep the
  // generation representable even in a worker reused across many games.
  function beginRelay() {
    if (stamp === 0x7fffffff) {
      seen.fill(0);
      stamp = 0;
    }
    stamp++;
  }
  function directCheck(side) {
    let s = king[side],
      need = L(bd[s]),
      atk = side ^ 8;
    for (let i = 0; i < 4; i++) {
      let d = ort[i],
        b = s + d;
      while (!bd[b]) b += d;
      let v = bd[b];
      if (v === W) continue;
      if ((v & 8) === atk && top(v) >= need) {
        if (
          (v & 7) === R ||
          (b === s + d &&
            ((v & 7) === P || ((v & 7) === K && (pal[b] !== 1 + (atk >> 3) || pal[s] === pal[b]))))
        )
          return true;
      }
      const push = (v & 8) === atk && (v & 7) !== R && top(v) >= need && !bd[b + d];
      b += d;
      while (bd[b] && bd[b] !== W) {
        v = bd[b];
        if ((v & 15) === atk + C && top(v) >= need) return true;
        b += d;
      }
      while (!bd[b]) b += d;
      v = bd[b];
      if (push && (v & 15) === atk + R) return true;
      if ((v & 15) === atk + C && top(v) >= need) return true;
    }
    for (let i = 0; i < 4; i++) {
      let d = diag[i],
        v = bd[s + d];
      if (
        ((v & 15) === atk + A ||
          ((v & 15) === atk + K && pal[s] === 1 + (atk >> 3) && pal[s + d] === pal[s])) &&
        top(v) >= need
      )
        return true;
      v = bd[s + 2 * d];
      if ((v & 15) === atk + B && top(v) >= need) return true;
    }
    if (!nh[atk] || need > 2) return false;
    let n = 1;
    fifo[0] = s;
    beginRelay();
    for (let i = 0; i < n; i++) {
      let js = jumps[fifo[i]];
      for (let j = 0; j < js.length; j++) {
        let b = js[j],
          v = bd[b];
        if (!v || (v & 8) !== atk || seen[b] === stamp) continue;
        if ((v & 7) === H && top(v) >= need) return true;
        seen[b] = stamp;
        fifo[n++] = b;
      }
    }
    return false;
  }
  const SZ = 640,
    MAX = 90;
  const moves = new Int32Array(SZ * MAX),
    scores = new Int32Array(SZ * MAX),
    gains = new Int32Array(SZ * MAX);
  let cnt, qo;
  function damage(v, l) {
    if ((v & 7) === K) return l >= L(v) ? 50000 : mat[v] - mat[(v & 15) + ((L(v) - l) << 4)];
    return mat[v] - (L(v) > l ? mat[(v & (DORMANT | 511)) - (l << 4)] : 0);
  }
  function add(a, b, p, k = 0, extra = 0) {
    let v = bd[b],
      t = p & 7,
      hi = top(p),
      lo = !(p & DORMANT) && t !== K ? 1 : hi;
    for (let l = hi; l >= lo; l--) {
      let g = extra;
      if (!k) {
        if (v && !((p ^ v) & 8)) {
          if (qo) continue;
        } else {
          if (v) {
            g = (v & 7) === K && l >= L(v) ? 50000 : damage(v, l);
            if (t === K) g += L(v) > l ? -50000 : p & DORMANT ? 0 : mat[p + 16] - mat[p];
          }
          if (!(p & DORMANT) && (t === A || t === B) && (!v || l >= L(v))) {
            let arr = waves[(t << 12) + (l << 8) + b];
            for (let i = 0; i < arr.length; i++) {
              let o = bd[arr[i]];
              if (o && (p ^ o) & 8) g += damage(o, l);
            }
          }
        }
      }
      if (qo && g <= 0) continue;
      moves[cnt] = a + (b << 8) + (l << 16) + k;
      gains[cnt++] = g;
      if (k === X) break;
    }
  }
  // Cache the fixed geometry once. Each leaper entry has a destination and a possible blocker.
  const legs = [],
    eyes = [],
    stepsTraditional = [];
  for (const a of squares) {
    const leapers = (legs[a] = []);
    for (const b of jumps[a]) {
      const dx = col(b) - col(a),
        dy = row(b) - row(a);
      if (!dx || !dy) continue;
      leapers.push(b, a + (Math.abs(dx) === 2 ? Math.sign(dx) : 16 * Math.sign(dy)));
    }
    for (const side of [0, 8]) {
      const ix = (side << 8) + a;
      const own = (b) => pal[b] === 1 + (side >> 3);
      const links = (eyes[ix] = []);
      for (const d of diag) {
        const b = a + 2 * d;
        if (bd[b] === 0 && (side ? row(b) < 5 : row(b) >= 5)) links.push(b, a + d);
      }
      stepsTraditional[((side + A) << 8) + a] = diag.map((d) => a + d).filter(own);
      stepsTraditional[((side + K) << 8) + a] = ort.map((d) => a + d).filter(own);
      const crossed = side ? row(a) >= 5 : row(a) <= 4;
      stepsTraditional[((side + P) << 8) + a] = [
        a + (side ? 16 : -16),
        ...(crossed ? [a - 1, a + 1] : []),
      ].filter((b) => bd[b] === 0);
    }
  }
  function flying(a, p, side) {
    const b = king[side ^ 8];
    if (!b || !(bd[b] & DORMANT) || col(a) !== col(b)) return;
    if (
      Math.abs(b - a) === 16 &&
      (p & DORMANT ? pal[b] === 1 + (side >> 3) : pal[a] !== 1 + (side >> 3) || pal[b] === pal[a])
    )
      return;
    const d = b > a ? 16 : -16;
    for (let s = a + d; s !== b; s += d) if (bd[s]) return;
    add(a, b, p);
  }
  function ordinary(a, p, t, side, only) {
    if (t === R || t === C) {
      for (const d of ort) {
        let b = a + d;
        while (!bd[b]) {
          if (!only) add(a, b, p);
          b += d;
        }
        if (bd[b] === W) continue;
        if (t === C) {
          b += d;
          while (!bd[b]) b += d;
        }
        if (bd[b] !== W && (bd[b] ^ p) & 8) add(a, b, p);
      }
    } else if (t === H || t === B) {
      const pairs = t === H ? legs[a] : eyes[(side << 8) + a];
      for (let i = 0; i < pairs.length; i += 2) {
        const b = pairs[i];
        if (!bd[pairs[i + 1]] && (bd[b] ? (bd[b] ^ p) & 8 : !only)) add(a, b, p);
      }
    } else {
      const targets = stepsTraditional[((p & 15) << 8) + a];
      for (const b of targets) if (bd[b] ? (bd[b] ^ p) & 8 : !only) add(a, b, p);
      if (t === K) flying(a, p, side);
    }
  }
  function classicDanger(k, atk) {
    for (const d of ort) {
      let s = k + d;
      while (!bd[s]) s += d;
      if (bd[s] === W) continue;
      const p = bd[s] & 15;
      if (
        p === atk + R ||
        (p === atk + K && (Math.abs(d) === 16 || (s === k + d && pal[k] === 1 + (atk >> 3))))
      )
        return true;
      if (p === atk + P && s === k + d && stepsTraditional[(p << 8) + s].includes(k)) return true;
      s += d;
      while (!bd[s]) s += d;
      if ((bd[s] & 15) === atk + C) return true;
    }
    for (const a of jumps[k]) {
      if ((bd[a] & 15) !== atk + H) continue;
      const dx = col(k) - col(a),
        dy = row(k) - row(a);
      if (dx && dy && !bd[a + (Math.abs(dx) === 2 ? Math.sign(dx) : 16 * Math.sign(dy))]) return true;
    }
    for (const d of diag) {
      if ((bd[k + d] & 15) === atk + A && pal[k] === 1 + (atk >> 3)) return true;
      if ((bd[k + 2 * d] & 15) === atk + B && !bd[k + d] && (atk ? row(k) < 5 : row(k) >= 5)) return true;
    }
    return false;
  }

  function gen(side, ply, only) {
    cnt = ply * SZ;
    qo = only;
    for (let word = 1; word <= 5; word++)
      for (let group = occupancy[side + word]; group; group &= group - 1) {
        let a = (word << 5) + 31 - Math.clz32(group & -group),
          p = bd[a];
        let t = p & 7;
        if (p & DORMANT) {
          ordinary(a, p, t, side, only);
          continue;
        }
        if (t === R || t === C) {
          for (let i = 0; i < 4; i++) {
            let d = ort[i],
              b = a + d;
            while (!bd[b]) {
              if (!only) add(a, b, p);
              b += d;
            }
            let v = bd[b];
            if (v === W) continue;
            if (t === R) {
              if ((v ^ p) & 8 || (v & 7) === R) add(a, b, p);
              else if (b !== a + d) {
                let c = chargeEnd(b, d),
                  u = bd[c],
                  g = 0;
                if (u && (u ^ p) & 8) {
                  g = damage(u, top(v));
                  if ((v & 7) === K) g += L(u) > L(v) ? -50000 : v & DORMANT ? 0 : mat[v + 16] - mat[v];
                }
                if (!only || g > 0) add(a, b, p, Q, g);
              }
            } else {
              if ((v & 15) === side + C && !only) add(a, b, p);
              b += d;
              while (bd[b] && bd[b] !== W) {
                v = bd[b];
                if ((p ^ v) & 8 || (v & 7) === C) add(a, b, p);
                b += d;
              }
              while (!bd[b]) {
                if (!only) add(a, b, p);
                b += d;
              }
              v = bd[b];
              if (v !== W && ((p ^ v) & 8 || (v & 7) === C)) add(a, b, p);
            }
          }
        } else if (t === H) {
          beginRelay();
          let n = 1;
          fifo[0] = a;
          seen[a] = stamp;
          for (let i = 0; i < n; i++) {
            let js = jumps[fifo[i]];
            for (let j = 0; j < js.length; j++) {
              let b = js[j],
                v = bd[b];
              if ((only && !v) || seen[b] === stamp) continue;
              seen[b] = stamp;
              if (v && !((p ^ v) & 8)) {
                fifo[n++] = b;
                if ((v & 7) !== H) continue;
              }
              add(a, b, p);
            }
          }
        } else {
          let js = step[((p & 15) << 8) + a];
          for (let i = 0; i < js.length; i++) {
            let b = js[i],
              v = bd[b];
            if (!v ? !only || t === A || t === B : (v ^ p) & 8 || (v & 7) === t) add(a, b, p);
          }
          if (t === K) flying(a, p, side);
          if (t === P) {
            let cells = blast[(L(p) << 8) + a],
              potential = false;
            for (let j = 0; j < cells.length; j++) {
              let v = bd[cells[j]];
              if (v && ((v ^ p) & 8 || (v & 7) === P || (v & 7) === K)) {
                potential = true;
                break;
              }
            }
            if (potential) {
              const g = blastGain(a, false);
              if (!only || g >= -80) add(a, a, p, X, g === -50000 ? g : Math.max(g, 1));
            } else if (!only) add(a, a, p, X, 0);
          }
        }
        if (!only && p & 512 && !(p & DORMANT)) {
          moves[cnt] = a + (a << 8) + (2 << 16) + M;
          gains[cnt++] = 0;
        }
      }
    return cnt;
  }
  function decode(s) {
    let p = bd[s];
    return !p ? null : [types[p & 7], p & 8 ? 'black' : 'red', L(p), p & 512 ? [1, 1] : [L(p)]];
  }
  const MATE = 30000,
    INF = 32000,
    TB = 29000;
  const previous = new Uint16Array(MAX),
    reply = new Int32Array(4096),
    toHist = new Int32Array(4096),
    chist = new Int32Array(65536);
  const hist = new Int32Array(131072),
    killers = new Int32Array(MAX * 2),
    path1 = new Int32Array(2048),
    path2 = new Int32Array(2048);
  const TTsize = 1 << 18,
    mask = TTsize - 1;
  const lock = new Int32Array(TTsize),
    ttm = new Int32Array(TTsize),
    ttv = new Int16Array(TTsize),
    ttd = new Int8Array(TTsize),
    ttf = new Int8Array(TTsize);
  let nodes = 0,
    qnodes = 0,
    stopTime = 0,
    halt = false,
    limit = 0,
    gamePly = 0,
    rootBest = 0,
    rootScore = 0,
    done = 0;
  const sign = (s) => (s ? -1 : 1);
  // Round magnitudes, not signed shifts. Reversing colors must reverse
  // the value of palace pressure as well as all material terms.
  const symmetricRound = (v) => (v < 0 ? -Math.round(-v) : Math.round(v));
  function evaluate(side) {
    if (engine._CLASSIC) {
      const bonus = useNet ? symmetricRound(options.mix * residual()) : 0;
      return sign(side) * (base + bonus) + (options.tempo ?? 24);
    }
    const mix = useNet ? options.mix : 0;
    let sum = base;
    if (mix) sum += symmetricRound(mix * residual() * Math.min(1, (strength[0] + strength[8] + 12) / 50));
    let r = strength[0],
      b = strength[8];
    let phase = Math.max(0, 65 - r - b);
    let diff = major[0] - major[8];
    sum +=
      Math.trunc(((diff * (options.major ?? 9) - (r - b) * 2) * phase) / 4) +
      Math.trunc((cage * (phase + (options.pressure ?? 13))) / 32);
    if (r + b <= 31) {
      let strong = sum > 0 ? 0 : 8,
        adv = Math.abs(sum),
        m = major[strong],
        k = king[strong ^ 8];
      if (m < 6) {
        let slack =
          m === 0 ? Math.max(0, 1950 - strength[strong] * 90) : Math.max(0, 820 - strength[strong] * 45);
        adv -= Math.min((adv * 3) >> 2, slack);
      }
      if (L(bd[k]) >= 2 && m < 10) adv -= Math.min(adv >> 1, 260);
      sum = strong ? -adv : adv;
    }
    return sign(side) * sum + (options.tempo ?? (hybrid ? 39 : 56));
  }
  function storett(i, d, v, flag, m, ply) {
    if (!ttf[i] || lock[i] !== h2 || d >= ttd[i] - 2 || flag === 3) {
      lock[i] = h2;
      ttm[i] = m;
      ttd[i] = d;
      ttf[i] = flag;
      ttv[i] = v > TB ? v + ply : v < -TB ? v - ply : v;
    }
  }
  // Quiet-move ordering from training games. The score is relative to how
  // often this piece could choose this destination, not the raw play count.
  // Five action classes each have 32 slots for type, awakening and layers.
  const pref = new Int8Array(160 * 256 * 2),
    role = new Uint16Array(2048);
  const freq = training.order?.[engine._MODE] || new Int8Array(160 * 50);
  for (let p = 0; p < 2048; p++)
    role[p] = ((p & 7) + (p & DORMANT ? 8 : 0) + (L(p) > 1 ? 16 : 0) + (p & 8 ? 160 : 0)) << 8;
  for (let c = 0; c < 160; c++)
    for (let side of [0, 8])
      for (const b of squares) {
        const y = side ? row(b) : 9 - row(b),
          x = Math.min(col(b), 8 - col(b));
        pref[((c + (side ? 160 : 0)) << 8) + b] = freq[c * 50 + y * 5 + x];
      }
  function prefScore(p, m, b, v) {
    const base = m >> 21 === 3 ? 2 : m >> 21 === 2 ? 3 : m >> 21 === 1 ? 4 : v ? 1 : 0;
    return pref[role[p] + (base << 13) + b];
  }
  function order(start, end, side, ply, hash) {
    const kk = ply << 1,
      offset = side << 13;
    for (let i = start; i < end; i++) {
      let m = moves[i],
        p = bd[m & 255],
        v = bd[(m >> 8) & 255],
        g = gains[i];
      let b = (m >> 8) & 255,
        key = ((p & 15) << 8) + b;
      let sc = hist[offset + (m & 65535)] + (toHist[key] >> 1);
      if (m === hash) sc = 2000000;
      else if (g > 0) {
        const victim = m >> 21 === 3 ? v : p,
          expense = (victim & 7) === K ? 0 : mat[victim];
        const recapture = b === (previous[ply] & 255);
        sc =
          200000 +
          g * 16 -
          (m >> 21 === 1 ? 0 : expense * 6) +
          (recapture ? 3900 : 0) +
          chist[(key << 4) + (v & 15)];
      } else if (g < 0) sc = -1000000;
      else if (m === killers[kk]) sc = 100000;
      else if (m === killers[kk + 1]) sc = 90000;
      else if (m === reply[previous[ply]]) sc = 80000;
      else {
        sc += prefScore(p, m, b, v) * 14;
        sc += sign(side) * (pst[(p << 8) + ((m >> 8) & 255)] - pst[(p << 8) + (m & 255)]) * 5;
        let dx = Math.abs((b & 15) - (king[side ^ 8] & 15)),
          dy = Math.abs((b >> 4) - (king[side ^ 8] >> 4));
        if (
          ((p & 7) === R && (!dx || !dy)) ||
          ((p & 7) === H && Math.max(dx, dy) === 2 && Math.min(dx, dy) < 2)
        )
          sc += 480;
        if (m >> 21 === 2) sc += 5000;
        else if (m >> 21 === 1) sc -= 4000;
        else if (v && (p & 7) === B) sc += 1300;
        else if (v && (p & 7) === A) sc += 600;
      }
      scores[i] = sc;
    }
  }
  function pick(i, end) {
    let best = i;
    for (let j = i + 1; j < end; j++) if (scores[j] > scores[best]) best = j;
    if (best !== i) {
      let m = moves[best],
        g = gains[best];
      moves[best] = moves[i];
      gains[best] = gains[i];
      scores[best] = scores[i];
      moves[i] = m;
      gains[i] = g;
    }
    return moves[i];
  }
  function updateHistory(i, bonus) {
    hist[i] += bonus - ((hist[i] * Math.abs(bonus)) >> 14);
  }
  function reward(arr, i, b) {
    arr[i] += b - ((arr[i] * Math.abs(b)) >> 13);
  }
  const past = new Uint8Array(8192);
  function loadHistory(entry, i) {
    let a = entry.turn === 'red' ? 0 : 0x35bc87df,
      b = 0;
    for (let j = 0; j < 90; j++) {
      const p = entry.board[(j / 9) | 0][j % 9];
      if (!p) continue;
      const piece =
        types.indexOf(p.type) +
        (p.owner === 'red' ? 0 : 8) +
        (p.layer << 4) +
        (p.groups?.length > 1 ? 512 : 0) +
        (p.upgraded === false ? DORMANT : 0);
      const k = (piece << 8) + squares[j];
      a ^= z1[k];
      b ^= z2[k];
    }
    path1[i] = a;
    path2[i] = b;
    past[a & 8191] = 1;
  }
  function thirdOccurrence(side, ply) {
    // Only timed matches adjudicate repetitions. A repeated live position
    // does not shield either king from a capture on the next turn.
    if (cap === Infinity) return false;
    let hits = 0,
      key = h1 ^ (side ? 0x35bc87df : 0);
    for (let j = gamePly + ply - 2; j >= 0; j -= 2)
      if (path1[j] === key && path2[j] === h2 && ++hits === 2) return true;
    return false;
  }
  function repeat(key, ply) {
    let n = 0;
    // A cycle of safe positions makes no progress. The caller has already
    // discarded exposed moves, except for draws under actual match rules.
    const stop = past[key & 8191] ? 0 : gamePly;
    for (let i = gamePly + ply - 2; i >= stop; i -= 2) {
      if (path1[i] === key && path2[i] === h2 && ++n >= 2) return true;
    }
    return false;
  }
  const rd = new Int8Array(32 * SZ);
  for (let i = 1; i < 32; i++)
    for (let j = 1; j < SZ; j++) rd[i * SZ + j] = Math.max(0, (Math.log(i) * Math.log(j) * 0.58 + 0.43) | 0);
  // A displaced ordinary king may have no palace step at all.
  // A single available king step proves that a candidate exists, even
  // when it is unsafe. Otherwise query the full set in a scratch slot.
  function noReplies(side) {
    const k = king[side],
      p = bd[k],
      ix = ((p & 15) << 8) + k;
    const dst = p & DORMANT ? stepsTraditional[ix] : step[ix];
    for (let i = 0; i < dst.length; i++) {
      const q = bd[dst[i]];
      if (!q || (q ^ side) & 8) return false;
    }
    return gen(side, MAX - 1, false) === (MAX - 1) * SZ;
  }
  let drawingChoices = null;
  function search(side, d, alpha, beta, ply, checked, canNull) {
    if (++nodes >= limit || ((nodes & 127) === 0 && Date.now() >= stopTime)) {
      halt = true;
      return 0;
    }
    let key = h1 ^ (side ? 0x35bc87df : 0),
      index = key & mask,
      at = ply + gamePly;
    if (ply) {
      if (at >= cap || repeat(key, ply)) return 0;
      alpha = Math.max(alpha, ply - MATE);
      beta = Math.min(beta, MATE - 1 - ply);
      if (alpha >= beta) return alpha;
    }
    path1[at] = key;
    path2[at] = h2;
    let pv = alpha + 1 < beta,
      orig = alpha,
      hash = 0,
      hit = lock[index] === h2 && ttf[index] !== 0;
    if (hit) {
      hash = ttm[index];
      if (!pv && ttd[index] >= Math.max(0, d)) {
        let v = ttv[index];
        if (v > TB) v -= ply;
        else if (v < -TB) v += ply;
        if (ttf[index] & (v >= beta ? 1 : 2)) return v;
      }
    }
    if (ply && (d <= 0 || !pv || ply >= MAX - 2) && noReplies(side)) return 0;
    let ev = evaluate(side),
      best = -INF,
      bm = 0,
      q = d <= 0;
    if (ply >= MAX - 2 || d <= -16) return ev;
    if (q) {
      qnodes++;
      if (!checked) {
        best = ev;
        if (best >= beta) return best;
        if (best > alpha) alpha = best;
      }
    } else if (!pv && !checked && Math.abs(beta) < TB) {
      if (d <= 4 && ev - 183 * d >= beta) return Math.round((ev + beta) / 2);
      if (canNull && d >= 3 && ev >= beta && strength[side] > 6) {
        let r = 3 + ((d / 4) | 0) + Math.min(2, ((ev - beta) / 440) | 0);
        let v = -search(side ^ 8, d - r, -beta, -beta + 1, ply + 1, false, false);
        if (halt) return 0;
        if (v >= beta) return v > TB ? beta : v;
      }
    }
    if (!q && d >= 5 && !hash && ply) d--;
    let start = ply * SZ,
      end = gen(side, ply, q && !checked);
    if (start === end) return best === -INF ? 0 : best;
    order(start, end, side, ply, hash);
    let tried = 0,
      quiets = 0,
      escape = false;
    for (let i = start; i < end; i++) {
      let m = pick(i, end),
        g = gains[i];
      if (g < 0 || (!ply && drawingChoices && !drawingChoices.has(m))) continue;
      if (g === DRAW_GAIN) {
        tried++;
        if (best < 0) {
          best = 0;
          bm = m;
          if (!ply) {
            rootBest = m;
            rootScore = 0;
          }
        }
        if (alpha < 0) alpha = 0;
        if (alpha >= beta) break;
        continue;
      }
      if (g > 30000) {
        if (!ply) {
          rootBest = m;
          rootScore = MATE - 1;
        }
        return MATE - ply - 1;
      }
      if (q && !checked && !probeEndings && ev + g + 180 < alpha && g < 1200) continue;
      let a = m & 255,
        b = (m >> 8) & 255,
        p = bd[a],
        t = p & 7,
        k = king[side],
        n = sp;
      let dest = ((p & 15) << 8) + b,
        captureKey = (dest << 4) + (bd[b] & 15);
      let quiet = !g,
        hi = (side << 13) + (m & 65535);
      if (quiet && !pv && !checked && best > -TB && d > 0 && d <= 3 && quiets > 5 + d * d * 2) break;
      make(m);
      escape = true;
      if (at + 1 < cap && check(side) && !thirdOccurrence(side ^ 8, ply + 1)) {
        undo(n);
        continue;
      }
      let gives = check(side ^ 8);
      if (
        quiet &&
        !gives &&
        !checked &&
        !pv &&
        tried &&
        d === 1 &&
        best > -TB &&
        ev + 230 <= alpha &&
        m >> 21 !== 2
      ) {
        undo(n);
        continue;
      }
      previous[ply + 1] = dest;
      let nd = d - 1;
      if (gives && d > 0 && ply < done * 2 + 4 && d < 6) nd++;
      let val;
      const exact =
        probeEndings && (lastUnits ? g > 0 : captureKey & 15) ? afterExchange(side ^ 8, ply + 1) : undefined;
      if (exact !== undefined) val = exact ? -exact : 0;
      else if (!tried) val = -search(side ^ 8, nd, -beta, -alpha, ply + 1, gives, true);
      else {
        let r = 0;
        if (quiet && !gives && !checked && d >= 3 && tried >= 3) {
          r = rd[Math.min(31, d) * SZ + tried] - (pv ? 1 : 0);
          if (
            hist[hi] + (toHist[dest] >> 1) > 2400 ||
            m >> 21 === 2 ||
            m === killers[ply << 1] ||
            m === reply[previous[ply]]
          )
            r--;
          if (hist[hi] < -3000) r++;
          const f = prefScore(p, m, b, captureKey & 15);
          if (f < -29 && tried >= 6 && !pv) r++;
          else if (f > 42 && d >= 4) r--;
          r = Math.max(0, Math.min(d - 2, r));
        } else if (!quiet && !gives && !checked && d >= 4 && tried >= 6 && t !== K && g < mat[p] / 3 && !pv) {
          r = 1;
        }
        val = -search(side ^ 8, nd - r, -alpha - 1, -alpha, ply + 1, gives, true);
        if (!halt && r && val > alpha) val = -search(side ^ 8, nd, -alpha - 1, -alpha, ply + 1, gives, true);
        if (!halt && pv && val > alpha && val < beta)
          val = -search(side ^ 8, nd, -beta, -alpha, ply + 1, gives, true);
      }
      undo(n);
      if (halt) return 0;
      tried++;
      if (quiet) quiets++;
      if (val > best) {
        best = val;
        bm = m;
        if (val > alpha) {
          alpha = val;
          if (!ply) {
            rootBest = m;
            rootScore = val;
          }
          if (alpha >= beta) {
            if (quiet && !q) {
              let z = ply << 1;
              if (killers[z] !== m) {
                killers[z + 1] = killers[z];
                killers[z] = m;
              }
              reply[previous[ply]] = m;
              let bonus = Math.min(1700, d * d * 32);
              reward(toHist, dest, bonus);
              updateHistory(hi, bonus);
              for (let j = start; j < i; j++)
                if (!gains[j]) {
                  let z = moves[j];
                  updateHistory((side << 13) + (z & 65535), -bonus);
                  reward(toHist, ((bd[z & 255] & 15) << 8) + ((z >> 8) & 255), -bonus >> 1);
                }
            } else if (!quiet && !q) reward(chist, captureKey, Math.min(1200, d * d * 30));
            break;
          }
        }
      }
    }
    // All immediate self-captures lose on this ply, even at the move limit.
    // A king left exposed can only be captured on the opponent’s next ply.
    if (best === -INF) best = ply + (escape ? 2 : 1) - MATE;
    storett(index, Math.max(d, 0), best, best >= beta ? 1 : best > orig ? 3 : 2, bm, ply);
    return best;
  }
  // Bounded AND/OR proof. The attacker may set up a threat. The defender
  // can play every move, including growth, pushes and blasts.
  // A cutoff is never evidence of a forced win.
  let probeEnd = 0,
    probeLimit = 0,
    probeCount = 0,
    probeAborted = false;
  function stepProbe() {
    ++probeCount;
    if (probeCount > probeLimit || ((probeCount & 63) === 0 && Date.now() >= probeEnd)) {
      probeAborted = true;
      return false;
    }
    return true;
  }
  function drawnAfter(s, ply) {
    const at = gamePly + ply;
    if (at >= cap) return true;
    const key = h1 ^ (s ? 0x35bc87df : 0);
    path1[at] = key;
    path2[at] = h2;
    let hits = 0;
    for (let j = at - 2; j >= (cap === Infinity ? gamePly : 0); j -= 2)
      if (path1[j] === key && path2[j] === h2 && ++hits === 2) return true;
    return false;
  }
  function forced(s, ply, left) {
    const begin = ply * SZ,
      end = gen(s, ply, false);
    for (let i = begin; i < end; i++) if (gains[i] > 30000) return moves[i];
    if (left <= 1 || gamePly + ply + 3 > cap) return 0;
    const other = s ^ 8;
    for (let i = begin; i < end; i++) {
      if (gains[i] < 0 || gains[i] === DRAW_GAIN) continue;
      if (!stepProbe()) return 0;
      const m = moves[i],
        n = sp;
      make(m);
      if (check(s) || drawnAfter(other, ply + 1)) {
        undo(n);
        continue;
      }
      const first = (ply + 1) * SZ,
        last = gen(other, ply + 1, false);
      let won = last > first;
      for (let j = first; j < last; j++) {
        if (!stepProbe()) {
          won = false;
          break;
        }
        if (gains[j] > 30000 || gains[j] === DRAW_GAIN) {
          won = false;
          break;
        }
        if (gains[j] < 0) continue;
        const back = sp;
        make(moves[j]);
        if (drawnAfter(s, ply + 2) || (!check(other) && (left === 3 || !forced(s, ply + 2, left - 2))))
          won = false;
        undo(back);
        if (!won || probeAborted) break;
      }
      undo(n);
      if (probeAborted) return 0;
      if (won) return m;
    }
    return 0;
  }
  let proofLength = 0,
    cap = Infinity;
  function forcingLine(s, start) {
    probeCount = proofLength = 0;
    probeAborted = false;
    if (strength[0] + strength[8] > 34 || !strength[s]) return 0;
    probeEnd = start + Math.min(45, Math.max(1, Math.trunc((stopTime - start) * 0.035)));
    probeLimit = Math.max(20, Math.min(160000, Math.floor(limit * 0.075)));
    path1[gamePly] = h1 ^ (s ? 0x35bc87df : 0);
    path2[gamePly] = h2;
    // Prefer mate in three to any five-ply sequence. Allow a quiet setup at
    // either attacking turn. A longer forced line is left to the regular search.
    for (let d = 1; d <= Math.min(5, cap - gamePly); d += 2) {
      const m = forced(s, 0, d);
      if (m && !probeAborted) {
        proofLength = d;
        return m;
      }
      if (probeAborted || Date.now() >= probeEnd) break;
    }
    return 0;
  }

  // Traditional endings with both kings, up to two guards or elephants,
  // and at most one rook, horse, cannon or pawn. Each byte stores signed
  // plies to capture. Positions with zero have no forced win for either side.
  // Map color and vertical mirror so the only attacking piece, if present, belongs to red.
  // With two attackers, put the first one (R, H, C, P order) on red's side.
  // Fold the two palaces horizontally together, preserving the files of both attackers.
  function pairFamily(a, b) {
    if ('RHCP'.indexOf(a.type) > 'RHCP'.indexOf(b.type)) return pairFamily(b, a);
    return a.type + (a.owner === b.owner ? b.type : b.type.toLowerCase());
  }
  function pairIndex(kr, kb, a, b, turn, all) {
    if (
      'RHCP'.indexOf(a.type) > 'RHCP'.indexOf(b.type) ||
      (a.type === b.type && a.owner === 'black' && b.owner === 'red')
    )
      return pairIndex(kr, kb, b, a, turn, all);
    const type = pairFamily(a, b);
    if (!all[type]) return;
    const reverse = a.owner === 'black';
    const flip = (i) => 81 + (i % 9) - 9 * ((i / 9) | 0);
    let x = reverse ? flip(a.s) : a.s,
      y = reverse ? flip(b.s) : b.s;
    if (reverse) [kr, kb] = [flip(kb), flip(kr)];
    const i = [66, 67, 68, 75, 76, 77, 84, 85, 86].indexOf(kr);
    const j = [3, 4, 5, 12, 13, 14, 21, 22, 23].indexOf(kb);
    if (i < 0 || j < 0) return;
    let files = (i % 3) * 3 + (j % 3);
    if (files > 4) {
      files = 8 - files;
      x += 8 - 2 * (x % 9);
      y += 8 - 2 * (y % 9);
    }
    if (type[0] === type[1] && x < y) [x, y] = [y, x];
    const palace = ((i / 3) | 0) * 15 + ((j / 3) | 0) * 5 + files;
    return { type, index: ((palace * 90 + x) * 90 + y) * 2 + Number((turn === 'black') !== reverse) };
  }
  function tableIndex(board, turn, all) {
    const flip = (i) => 81 + (i % 9) - 9 * ((i / 9) | 0);
    let attacker = -1,
      black = false,
      type = '-',
      kr = -1,
      kb = -1;
    const guards = [];
    let second;
    for (let r = 0; r < 10; r++)
      for (let c = 0; c < 9; c++) {
        const p = board[r][c];
        if (!p) continue;
        if (p.layer !== 1 || p.upgraded !== false) return;
        const s = r * 9 + c;
        if (p.type === 'K') {
          if (p.owner === 'red') kr = s;
          else kb = s;
        } else if (p.type === 'B' || p.type === 'A') {
          if (guards.length === 2) return;
          guards.push({ s, id: (p.owner === 'black' ? 2 : 0) + (p.type === 'B' ? 1 : 0) });
        } else {
          if (second || !'RHCP'.includes(p.type)) return;
          if (attacker >= 0) {
            second = { s, owner: p.owner, type: p.type };
            continue;
          }
          attacker = s;
          black = p.owner === 'black';
          type = p.type;
        }
      }
    if (kr < 0 || kb < 0) return;
    if (second) {
      if (guards.length) return;
      return pairIndex(kr, kb, { s: attacker, owner: black ? 'black' : 'red', type }, second, turn, all);
    }
    if (black) {
      [kr, kb] = [flip(kb), flip(kr)];
      attacker = flip(attacker);
      for (const g of guards) {
        g.s = flip(g.s);
        g.id ^= 2;
      }
    }
    const redIndex = [66, 67, 68, 75, 76, 77, 84, 85, 86].indexOf(kr),
      blackIndex = [3, 4, 5, 12, 13, 14, 21, 22, 23].indexOf(kb);
    if (redIndex < 0 || blackIndex < 0) return;
    let index = redIndex * 9 + blackIndex;
    if (attacker >= 0) index = 90 * index + attacker;
    guards.sort((a, b) => a.id - b.id || b.s - a.s);
    let key = '';
    for (const g of guards) {
      const list = g.id & 1 ? [2, 6, 18, 22, 26, 38, 42] : [3, 5, 13, 21, 23];
      const at = list.indexOf(g.id < 2 ? flip(g.s) : g.s);
      if (at < 0) return;
      key += 'ABab'[g.id];
      index = index * list.length + at;
    }
    const offset = all[type]?.at[key];
    if (offset === undefined) return;
    return { type, index: offset + index * 2 + Number((turn === 'black') !== black) };
  }

  // A WebKit worker on file: cannot always read a second Blob. Passing the
  // bytes directly also avoids materializing an array of one-character strings.
  async function inflateTable(base64) {
    const encoded = atob(base64);
    const raw = new Uint8Array(encoded.length);
    for (let i = 0; i < raw.length; i++) raw[i] = encoded.charCodeAt(i);
    const source = new ReadableStream({
      start(controller) {
        controller.enqueue(raw);
        controller.close();
      },
    });
    const unpacked = source.pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(unpacked).arrayBuffer();
  }
  const endings = engine._CLASSIC && training.endings;
  const lastUnits = engine._MODE === 'kw' && training.lastUnits;
  const endCache = new Map();
  const knownBad = new Set();
  async function prepareEndgames(board, turn, deadline) {
    const library = lastUnits || endings;
    if (!library || typeof DecompressionStream === 'undefined') return;
    if (Date.now() >= deadline) return;
    const men = [],
      needed = new Set(['-']);
    let count = 0;
    for (const row of board)
      for (const p of row) {
        if (!p || p.type === 'K') continue;
        if (lastUnits) {
          if (++count > 4 || p.upgraded !== true) return;
          needed.add(p.type);
          if (p.type !== 'R') {
            if (p.layer > 1) needed.add(p.type + p.type);
            for (const other of men) {
              const [a, b] = types.indexOf(p.type) < types.indexOf(other.type) ? [p, other] : [other, p];
              needed.add(a.type + (a.owner === b.owner ? b.type : b.type.toLowerCase()));
            }
            men.push(p);
          }
          continue;
        }
        if (++count > 6 || p.upgraded !== false || p.layer !== 1) return;
        if (!'RHCP'.includes(p.type)) continue;
        if (men.length === 3) return;
        for (const other of men) needed.add(pairFamily(other, p));
        men.push(p);
        needed.add(p.type);
      }
    await loadEndings(library, needed);
  }
  // The spectator can jump between games and material classes on every frame.
  // Only its neutral evaluator keeps all awakened tables in memory.
  async function prepareAnalysis() {
    if (!lastUnits || typeof DecompressionStream === 'undefined') return;
    await loadEndings(lastUnits, new Set(Object.keys(lastUnits)));
  }
  async function loadEndings(library, needed) {
    for (const id of endCache.keys()) if (!needed.has(id)) endCache.delete(id);
    await Promise.all(
      [...needed].map(async (id) => {
        if (!library[id] || endCache.has(id) || knownBad.has(id)) return;
        try {
          const { bytes, size } = library[id];
          const result = new Int8Array(await inflateTable(bytes));
          if (result.length !== size) throw Error('Unexpected endgame table size');
          endCache.set(id, result);
        } catch {
          knownBad.add(id);
        }
      }),
    );
  }
  // Fully awakened three-man endings: the remaining piece may be a rook
  // which can launch its king out of the palace. A defending king that eats
  // that rook gains a layer, so the adjacent two-king tables are required.
  function lastUnitIndex(type, red, black, rHP, bHP, at, redPiece, turnBlack) {
    // The side with the last unit is normalized to red. After it disappears,
    // the king that was pushed out must retain the free board coordinate.
    const home = (i) => i >= 0 && i < 27 && i % 9 >= 3 && i % 9 <= 5;
    const flip = (i) => 81 + (i % 9) - 9 * ((i / 9) | 0);
    if (red < 0 || black < 0) return;
    if (type === '-') redPiece = home(black) && !(rHP > 3 && home(flip(red)));
    if (!redPiece) {
      [red, black] = [flip(black), flip(red)];
      [rHP, bHP] = [bHP, rHP];
      if (type !== '-') at = flip(at);
      turnBlack = !turnBlack;
    }
    const free = type === 'R' || type === '-';
    const heights = type === '-' ? 4 : 3;
    if (rHP < 1 || rHP > 3 || bHP < 1 || bHP > heights || !home(black) || (!free && !home(flip(red)))) return;
    const i = free ? red : (((red / 9) | 0) - 7) * 3 + (red % 9) - 3;
    const j = ((black / 9) | 0) * 3 + (black % 9) - 3;
    let index = ((rHP - 1) * heights + bHP - 1) * (free ? 90 : 9) + i;
    index = index * 9 + j;
    if (type !== '-') index = index * 90 + at;
    return index * 2 + Number(turnBlack);
  }

  // Two non-royal layers with single-layer kings inside their home palaces.
  // A rook could launch a king out of its palace, so we leave it to search.
  // Normalize ownership and fold the 81 king pairs into 45 by reflection.
  function pairDistance(red, black, first, at, second, to, turnBlack) {
    const flip = (i) => 81 + (i % 9) - 9 * ((i / 9) | 0);
    const mirror = (i) => i + 8 - 2 * (i % 9);
    const home = (i) => i >= 0 && i < 27 && i % 9 >= 3 && i % 9 <= 5;
    if (!home(black) || !home(flip(red)) || (first & 7) <= R || (second & 7) <= R) return;
    if ((first & 7) > (second & 7) || ((first & 7) === (second & 7) && first & 8 && !(second & 8))) {
      [first, second] = [second, first];
      [at, to] = [to, at];
    }
    const a = types[first & 7],
      b = types[second & 7];
    const id = a + ((first ^ second) & 8 ? b.toLowerCase() : b);
    const table = endCache.get(id);
    if (!table) return;
    if (first & 8) {
      [red, black] = [flip(black), flip(red)];
      at = flip(at);
      to = flip(to);
      turnBlack = !turnBlack;
    }
    let i = (((red / 9) | 0) - 7) * 3 + (red % 9) - 3;
    let j = ((black / 9) | 0) * 3 + (black % 9) - 3;
    if (i % 3 === 2 || (i % 3 === 1 && j % 3 === 2)) {
      i += 2 - 2 * (i % 3);
      j += 2 - 2 * (j % 3);
      at = mirror(at);
      to = mirror(to);
    }
    const kings = ((i / 3) | 0) * 15 + (i % 3 === 0 ? j : 9 + ((j / 3) | 0) * 2 + (j % 3));
    // Each unordered pair of different squares takes a triangular slot.
    // A joined stack and two separate groups on one square stay distinct.
    const hi = Math.max(at, to);
    const loc =
      at === to
        ? 4005 + at + (first & 512 ? 90 : 0)
        : id[0] === id[1]
          ? (hi * (hi - 1)) / 2 + Math.min(at, to)
          : at * 90 + to;
    return table[(45 * loc + kings) * 2 + Number(turnBlack)];
  }

  function lastUnitDistance(board, turn) {
    let red = -1,
      black = -1,
      rHP = 0,
      bHP = 0,
      first = 0,
      second = 0,
      at = -1,
      to = -1;
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 9; x++) {
        const p = board[y][x];
        if (!p) continue;
        if (p.upgraded !== true) return;
        const square = y * 9 + x;
        if (p.type === 'K') {
          if (p.owner === 'red') {
            red = square;
            rHP = p.layer;
          } else {
            black = square;
            bHP = p.layer;
          }
        } else {
          if (second || p.layer > 2 || (first && p.layer > 1)) return;
          const unit =
            types.indexOf(p.type) + (p.owner === 'black' ? 8 : 0) + (p.groups?.length > 1 ? 512 : 0);
          if (first || p.layer === 2) {
            second = unit;
            to = square;
          }
          if (!first) {
            first = unit;
            at = square;
          }
        }
      }
    if (second) {
      if (rHP === 1 && bHP === 1) return pairDistance(red, black, first, at, second, to, turn === 'black');
      return;
    }
    const type = first ? types[first & 7] : '-';
    const ix = lastUnitIndex(type, red, black, rHP, bHP, at, !(first & 8), turn === 'black');
    if (ix !== undefined) return endCache.get(type)?.[ix];
  }

  // A capture reduces the number of units or layers. Restoring a king
  // layer requires another capture. Earlier boards cannot recur.
  // Quiet moves and root positions with prior repetitions use the usual search.
  const leaf = Array.from({ length: 10 }, () => Array(9).fill(null));
  const leafPieces = Array.from({ length: 16 }, (_, p) => ({
    owner: p & 8 ? 'black' : 'red',
    type: types[p & 7],
    layer: 1,
    upgraded: false,
  }));
  const occupied = new Uint8Array(5);
  let fillCount = 0,
    probeEndings = false;
  function afterExchange(side, ply) {
    if (lastUnits) {
      if (strength[0] + strength[8] > 10) return;
      let piece = 0,
        at = -1,
        second = 0,
        to = -1;
      for (let word = 1; word <= 5; word++)
        for (let bits = occupancy[word] | occupancy[word + 8]; bits; bits &= bits - 1) {
          const square = word * 32 + 31 - Math.clz32(bits & -bits);
          const p = bd[square];
          if ((p & 7) === K) continue;
          if (second || L(p) > 2 || (piece && L(p) > 1) || p & DORMANT) return;
          const cell = row(square) * 9 + col(square);
          if (piece || L(p) === 2) {
            second = p;
            to = cell;
          }
          if (!piece) {
            piece = p;
            at = cell;
          }
        }
      const a = king[0],
        b = king[8],
        type = piece ? types[piece & 7] : '-';
      if (!a || !b || (bd[a] | bd[b]) & DORMANT) return;
      if (second) {
        if (L(bd[a]) !== 1 || L(bd[b]) !== 1) return;
        return distanceScore(
          pairDistance(row(a) * 9 + col(a), row(b) * 9 + col(b), piece, at, second, to, !!side),
          ply,
        );
      }
      const ix = lastUnitIndex(
        type,
        row(a) * 9 + col(a),
        row(b) * 9 + col(b),
        L(bd[a]),
        L(bd[b]),
        at,
        !(piece & 8),
        !!side,
      );
      if (ix === undefined) return;
      return distanceScore(endCache.get(type)?.[ix], ply);
    }
    if (major[0] + major[8] > 10 || strength[0] + strength[8] > 12) return;
    while (fillCount) {
      const a = occupied[--fillCount];
      leaf[row(a)][col(a)] = null;
    }
    for (let word = 1; word <= 5; word++)
      for (let bits = occupancy[word] | occupancy[8 + word]; bits; bits &= bits - 1) {
        if (fillCount === 5) return;
        const a = (word << 5) + 31 - Math.clz32(bits & -bits),
          p = bd[a];
        if (!(p & DORMANT) || L(p) !== 1) return;
        occupied[fillCount++] = a;
        leaf[row(a)][col(a)] = leafPieces[p & 15];
      }
    const pos = tableIndex(leaf, ownerFor(side), endings);
    if (!pos) return;
    return distanceScore(endCache.get(pos.type)?.[pos.index], ply);
  }
  function distanceScore(distance, ply) {
    if (distance == null) return;
    const total = ply + Math.abs(distance);
    return !distance || gamePly + total > cap ? 0 : Math.sign(distance) * (MATE - total);
  }

  // Signed distances count plies through the actual capture. They never
  // adjudicate a game. An optimal winning line strictly decreases in distance
  // even after a suboptimal defence, so only a prior double occurrence could
  // create a repetition draw before the indicated finish.
  function tablePlan(board, turn, choices, history, remaining) {
    if (!endCache.size) return;
    function read(b, t) {
      if (lastUnits) return lastUnitDistance(b, t);
      const key = tableIndex(b, t, endings);
      return key && endCache.get(key.type)?.[key.index];
    }
    const d = read(board, turn);
    if (d == null || d === 1 || d === -2) return;
    // If the losing side can outlast the match clock, its longest defence
    // secures a draw. A win exactly on the final ply still counts.
    const limited = Math.abs(d) > remaining;
    // Repetition can shorten a forced win into a draw. A line that already
    // guarantees a draw cannot be spoiled by an earlier draw.
    if ((d || !lastUnits) && !limited && remaining !== Infinity) {
      const visited = new Set();
      for (let i = history.length - 1; i >= 0; i--) {
        const x = history[i];
        if (!x?.board) return;
        // A stack can separate again, so count layers, not occupied cells.
        if (lastUnits && x.board.flat().reduce((n, p) => n + (p && p.type !== 'K' ? p.layer : 0), 0) > 2)
          continue;
        const key =
          x.turn +
          x.board
            .flat()
            .map((p) =>
              p
                ? (p.owner === 'red' ? p.type : p.type.toLowerCase()) +
                  (lastUnits ? p.layer + (p.groups?.length > 1 ? 's' : '') : '')
                : '.',
            )
            .join('');
        if (visited.has(key)) return;
        visited.add(key);
      }
    }
    const allowed = new Set();
    const other = engine.enemy(turn);
    for (const z of choices) {
      const r = engine.applyMove(board, z.srcCol, z.srcRow, z);
      if (r.kingCaptured) {
        if (r.kingCaptured === other) return;
        if (!d && r.kingCaptured === 'draw') allowed.add(pack(z));
        continue;
      }
      const q = read(r.board, other);
      if (q == null) return;
      if (d && q === Math.sign(d) - d) {
        if (limited) return { allowed: new Set([pack(z)]) };
        return { code: pack(z), score: Math.sign(d) * (MATE - Math.abs(d)) };
      }
      if (!d && q === 0) allowed.add(pack(z));
    }
    if (!d && allowed.size) return { allowed, exactDraw: !!lastUnits };
  }

  // A file-local policy for a lone defending king. Each entry contains a
  // distance and a proposed action. It is NEVER accepted by value alone:
  // replay the policy against every defense using the public rules, accounting
  // for the actual side, extra pieces, previous positions and remaining clock.
  const libraryKeys = 'RHCBAP',
    NT = 63 * 63 * 9;
  const loadedTables = new Map();
  // A table lookup is a candidate, never a ruling. Verify it against actual pieces and legal replies.
  async function preparePalace(board, turn, deadline) {
    if (endings || lastUnits) await prepareEndgames(board, turn, deadline);
    if (engine._CLASSIC) return;
    if (!training.tables || typeof DecompressionStream === 'undefined') return;
    const active = [],
      def = [];
    for (const row of board)
      for (const p of row)
        if (p) {
          if (p.upgraded === false) return;
          if (p.owner !== turn) def.push(p);
          else if (p.type !== 'K' && p.groups.length === 1) active.push(p);
        }
    if (def.length !== 1 || def[0].type !== 'K' || def[0].layer !== 1) return;
    active.sort((a, b) => libraryKeys.indexOf(a.type) - libraryKeys.indexOf(b.type));
    for (let i = 0; i < active.length; i++)
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i],
          b = active[j],
          id = a.type + b.type + ((a.layer > 1 ? 1 : 0) + (b.layer > 1 ? 2 : 0));
        if (Date.now() >= deadline) return;
        if (loadedTables.has(id) || !training.tables[id]) continue;
        try {
          const data = new Uint8Array(await inflateTable(training.tables[id]));
          if (data.length === 2 * NT) loadedTables.set(id, data);
        } catch {
          /* Older browsers can fall back to the bounded proof search. */
        }
      }
  }
  function storedTable(key) {
    return loadedTables.get(key);
  }

  function palacePlan(input, cap, deadline) {
    const us = input.turn,
      flip = us === 'black',
      them = flip ? 'red' : 'black';
    const code = (r, c) => (flip ? 9 - r : r) * 9 + c,
      rowFor = (n) => (flip ? 9 - Math.floor(n / 9) : Math.floor(n / 9));
    const attackers = [];
    let kingIndex = -1;
    for (let r = 0; r < 10; r++)
      for (let c = 0; c < 9; c++) {
        const p = input.board[r][c];
        if (!p) continue;
        if (p.upgraded !== true) return;
        if (p.owner === them) {
          if (p.type !== 'K' || p.layer !== 1 || c < 3 || c > 5 || code(r, c) >= 27) return;
          kingIndex = Math.floor(code(r, c) / 9) * 3 + c - 3;
        } else if (p.type !== 'K' && code(r, c) < 63 && p.groups?.length === 1) {
          attackers.push({ z: code(r, c), piece: p });
        }
      }
    if (kingIndex < 0 || attackers.length < 2) return;
    attackers.sort((a, b) => libraryKeys.indexOf(a.piece.type) - libraryKeys.indexOf(b.piece.type));
    const pairs = [];
    for (let i = 0; i < attackers.length; i++)
      for (let j = i + 1; j < attackers.length; j++) {
        const a = attackers[i],
          b = attackers[j];
        const id = a.piece.type + b.piece.type + ((a.piece.layer > 1 ? 1 : 0) + (b.piece.layer > 1 ? 2 : 0));
        const table = storedTable(id);
        if (!table) continue;
        const d = table[(a.z * 63 + b.z) * 9 + kingIndex];
        if (d && d + input.history.length <= cap) pairs.push({ a, b, table, d });
      }
    if (!pairs.length) return;
    const e = engine;
    const key = (b, s) =>
      s +
      JSON.stringify(b.map((row) => row.map((p) => p && [p.owner, p.type, p.upgraded, p.layer, p.groups])));
    const counts = new Map();
    const add = (b, s) => {
      const k = key(b, s);
      counts.set(k, (counts.get(k) || 0) + 1);
    };
    if (cap !== Infinity)
      for (const { board, turn } of input.history) {
        if (Date.now() >= deadline) return;
        add(board, turn);
      }
    add(input.board, us);
    let visits = 0;
    for (const { a, b, table, d } of pairs.sort((a, b) => a.d - b.d)) {
      // For a fixed pair all extra pieces are stationary. A successful branch
      // strictly decreases distance, so no new position repeats on that path.
      const seen = new Map();
      function certify(board, i, j, k, remaining, at, root) {
        if (++visits > 24000 || Date.now() >= deadline) return null;
        const state = (i * 63 + j) * 9 + k,
          n = table[state],
          mv = table[NT + state] - 1;
        if (!n || n > remaining || mv < 0 || at + n > cap) return null;
        if (seen.has(state)) return seen.get(state);
        const start = mv < 63 ? i : j,
          to = mv % 63;
        const candidates = root ? input.choices : e.genAll(board, us);
        const index = candidates.findIndex(
          (v) =>
            code(v.srcRow, v.srcCol) === start &&
            code(v.row, v.col) === to &&
            (v.kind === 'move' || v.kind === 'eat') &&
            v.layers === board[v.srcRow][v.srcCol].layer,
        );
        if (index < 0) return null;
        const move = candidates[index];
        const sim = e.applyMove(board, move.srcCol, move.srcRow, move);
        const valid = () => {
          seen.set(state, index);
          return index;
        };
        if (sim.kingCaptured === them) return valid();
        if (sim.kingCaptured || at + 1 >= cap || n < 3 || counts.get(key(sim.board, them)) >= 2) return null;
        const nextI = mv < 63 ? to : i,
          nextJ = mv < 63 ? j : to;
        const replies = e.genAll(sim.board, them);
        if (!replies.length) return null;
        for (const v of replies) {
          const r = e.applyMove(sim.board, v.srcCol, v.srcRow, v);
          if (r.kingCaptured === them) continue;
          if (r.kingCaptured || v.kind !== 'move' || at + 2 >= cap || counts.get(key(r.board, us)) >= 2)
            return null;
          const nextK = Math.floor(code(v.row, v.col) / 9) * 3 + v.col - 3;
          if (certify(r.board, nextI, nextJ, nextK, n - 2, at + 2, false) === null) return null;
        }
        return valid();
      }
      const index = certify(input.board, a.z, b.z, kingIndex, d, input.history.length, true);
      if (index !== null) return { index, distance: d, visits };
      if (Date.now() >= deadline) return;
    }
  }

  let lastStats = {},
    cancelled = false;
  const idx = (owner) => (owner === 'red' ? 0 : 8);
  const ownerFor = (i) => (i === 0 ? 'red' : 'black');
  function setPosition(board) {
    hybrid = !engine._CLASSIC && board.some((row) => row.some((p) => p?.upgraded === false));
    setup(board);
  }
  function hashBoard(board, turn) {
    setPosition(board);
    return (h1 ^ (turn === 'red' ? 0 : 0x35bc87df)) + ':' + h2;
  }
  function valueFor(board, owner) {
    setPosition(board);
    const side = idx(owner);
    if (!king[side] || !king[side ^ 8]) return king[side] ? 100000 : king[side ^ 8] ? -100000 : 0;
    return Math.trunc((evaluate(side) - evaluate(side ^ 8)) / 2);
  }
  function display(board, next = 'red') {
    const baseScore = valueFor(board, 'red');
    if (Math.abs(baseScore) >= 90000 || !king[0] || !king[8]) return baseScore;
    const side = idx(next);
    if (check(side ^ 8)) return sign(side) * 95000;
    const end = gen(side, 0, false);
    let best = -Infinity;
    // Stabilize the gauge with one actual reply, including waves and friendly blast casualties.
    for (let i = 0; i < end; i++) {
      const m = moves[i],
        g = gains[i];
      if (g < 0) continue;
      if (g === DRAW_GAIN) {
        best = Math.max(best, 0);
        continue;
      }
      const n = sp;
      make(m);
      if (!check(side)) {
        const k = gen(side ^ 8, 1, true);
        let loss = 0;
        for (let j = SZ; j < k; j++) if (gains[j] !== DRAW_GAIN) loss = Math.max(loss, gains[j]);
        best = Math.max(best, -evaluate(side ^ 8) - Math.min(2000, loss) * 0.56);
      }
      undo(n);
    }
    return Number.isFinite(best) ? Math.round(baseScore * 0.35 + sign(side) * best * 0.65) : baseScore;
  }
  function tactics(board, side) {
    setPosition(board);
    const end = gen(idx(side), 0, true),
      keep = new Set();
    for (let i = 0; i < end; i++) if (gains[i] > 0) keep.add(moves[i]);
    return engine.genAll(board, side).filter((m) => {
      if (!keep.has(pack(m))) return false;
      if (m.kind !== 'charge' && m.kind !== 'explode') return true;
      const result = engine.applyMove(board, m.srcCol, m.srcRow, m);
      if (result.kingCaptured) return result.kingCaptured !== side;
      const n = sp,
        prev = base;
      make(pack(m));
      const delta = sign(idx(side)) * (base - prev);
      undo(n);
      return delta > 0;
    });
  }
  // The rules still require a move if every line loses the king next turn.
  // Keep the most practical defence. Prefer fewer finishes for the opponent,
  // then a counter-threat and a better board if the opponent misses the win.
  function resist(side, end, choices, fallback) {
    let choice = fallback,
      best = Infinity;
    for (let i = 0; i < end; i++) {
      if (Date.now() >= stopTime) break;
      const code = moves[i];
      if (gains[i] < 0 || !choices.has(code)) continue;
      const start = sp;
      make(code);
      const last = gen(side ^ 8, 1, true);
      let finishes = 0;
      for (let j = SZ; j < last; j++) if (gains[j] > 30000 && gains[j] !== DRAW_GAIN) finishes++;
      const cost = finishes * 100000 - (check(side ^ 8) ? 40000 : 0) + evaluate(side ^ 8);
      undo(start);
      if (cost < best) {
        choice = code;
        best = cost;
      }
    }
    return choice;
  }
  function choose(board, turn, ms = 3000, history = [], opt = {}) {
    const start = Date.now(),
      budget = Math.max(1, Math.trunc(ms) || 1);
    stopTime = start + budget;
    limit = opt.nodes || Infinity;
    cancelled = halt = false;
    nodes = qnodes = done = 0;
    rootBest = rootScore = 0;
    previous.fill(0);
    hist.fill(0);
    toHist.fill(0);
    chist.fill(0);
    reply.fill(0);
    killers.fill(0);
    if (!opt.warm) ttf.fill(0);
    const side = idx(turn),
      choices = engine.genAll(board, turn);
    history = history.slice(-360);
    gamePly = history.length;
    past.fill(0);
    for (let i = 0; i < gamePly; i++) loadHistory(history[i], i);
    setPosition(board);
    cap = opt.matchLimit || Infinity;
    drawingChoices = null;
    probeEndings =
      endCache.size > 0 && (endings || (lastUnits && !hybrid)) && strength[0] + strength[8] <= 25;
    const guide =
      (lastUnits || endings) && choices.length && tablePlan(board, turn, choices, history, cap - gamePly);
    const byCode = new Map(choices.map((m) => [pack(m), m]));
    const finish = (code, score, reason) => {
      lastStats = { depth: done, nodes, qnodes, elapsed: Date.now() - start, score, reason };
      return byCode.get(code) || choices[0] || null;
    };
    if (!choices.length) return finish(0, 0, 'empty');
    if (guide?.code && byCode.has(guide.code)) return finish(guide.code, guide.score, 'endgame');
    drawingChoices = guide?.allowed || null;
    if (drawingChoices && (opt.analyze || drawingChoices.size === 1))
      return finish(drawingChoices.values().next().value, 0, 'hold');
    // Choose between proven holds without consuming a full thinking turn.
    // Unknown or contested positions keep the entire search budget.
    if (guide?.exactDraw) {
      limit = Math.min(limit, 4096);
      stopTime = Math.min(stopTime, start + 35);
    }
    const checked = check(side),
      end = gen(side, 0, false);
    let safe = 0,
      survive = 0,
      fallback = 0,
      first = -Infinity;
    for (let i = 0; i < end; i++) {
      const code = moves[i],
        gain = gains[i];
      if (!byCode.has(code) || (drawingChoices && !drawingChoices.has(code))) continue;
      if (gain > 30000) return finish(code, MATE - 1, 'capture');
      if (gain < 0) continue;
      if (gain === DRAW_GAIN) {
        safe++;
        if (first < 0) {
          fallback = code;
          first = 0;
        }
        continue;
      }
      // The referee resolves the actual move before the opponent gets to play.
      // An exposed king is still on the board when the draw takes effect.
      survive ||= code;
      const n = sp;
      make(code);
      const draw = gamePly + 1 >= cap || (gamePly >= 3 && thirdOccurrence(side ^ 8, 1));
      if (draw || !check(side)) {
        safe++;
        const q = draw || noReplies(side ^ 8) ? 0 : -evaluate(side ^ 8);
        if (q > first) {
          first = q;
          fallback = code;
        }
      }
      undo(n);
    }
    if (!safe)
      return finish(
        survive ? resist(side, end, byCode, survive) : 0,
        -MATE + (survive ? 2 : 1),
        'forced-loss',
      );
    if (gamePly + 1 >= cap) return finish(fallback, 0, 'limit');
    // A player may take the sole reply immediately. A spectator needs its continuation
    // as well, otherwise the static material count can hide a forced loss.
    if (safe === 1 && !opt.analyze) return finish(fallback, first, 'only');
    // No opening shortcut for hybrid boards or deep analysis.
    if (
      !drawingChoices &&
      opt.book &&
      !checked &&
      history.length < 6 &&
      !hybrid &&
      training.book?.[engine._MODE]
    ) {
      const signature =
        turn[0] +
        board
          .flat()
          .map((p) =>
            !p
              ? '.'
              : (p.owner === 'red' ? p.type : p.type.toLowerCase()) +
                p.layer +
                (p.groups.length > 1 ? 's' : ''),
          )
          .join('');
      const entries = training.book[engine._MODE][signature];
      const line = entries?.[Math.floor(Math.random() * entries.length)];
      const choice =
        line &&
        choices.find(
          (z) =>
            z.srcCol === line[0] &&
            z.srcRow === line[1] &&
            z.col === line[2] &&
            z.row === line[3] &&
            z.kind === line[4] &&
            z.layers === line[5],
        );
      if (choice && byCode.has(pack(choice))) {
        const result = engine.applyMove(board, choice.srcCol, choice.srcRow, choice);
        if (!engine.wouldLeaveOwnerUnsafe(result.board, turn, result.kingCaptured))
          return finish(pack(choice), 0, 'book');
      }
    }
    const proof = !drawingChoices && limit >= 512;
    const force = proof ? forcingLine(side, start) : 0;
    if (proof) nodes += probeCount;
    if (force && byCode.has(force)) return finish(force, MATE - proofLength, 'proof');
    if (!drawingChoices && !hybrid && !engine._CLASSIC && loadedTables.size) {
      const plan = palacePlan(
        { board, turn, choices, history },
        cap,
        Math.min(stopTime, start + Math.min(310, Math.max(5, budget * 0.18))),
      );
      if (plan) return finish(pack(choices[plan.index]), MATE - plan.distance, 'palace');
    }
    let score = first,
      best = fallback,
      stable = 0;
    for (let d = 1; d <= Math.min(MAX - 3, opt.depth || 64); d++) {
      if (Date.now() >= stopTime || nodes >= limit) break;
      // Center a narrow initial window on the completed line. A bound
      // cannot replace the last completed iteration without a re-search.
      let delta = d >= 5 ? (engine._CLASSIC ? 38 : 92) : INF * 2;
      let alpha = Math.max(-INF, score - delta),
        beta = Math.min(INF, score + delta),
        v;
      for (;;) {
        v = search(side, d, alpha, beta, 0, checked, true);
        if (halt || (v > alpha && v < beta)) break;
        delta *= 2;
        if (v <= alpha) alpha = Math.max(-INF, v - delta);
        else beta = Math.min(INF, v + delta);
      }
      if (halt) break;
      if (byCode.has(rootBest) && (!drawingChoices || drawingChoices.has(rootBest))) {
        stable = best === rootBest && Math.abs(v - score) < 95 ? stable + 1 : 0;
        best = rootBest;
        score = v;
        done = d;
        opt.report?.(byCode.get(best), {
          depth: done,
          nodes,
          qnodes,
          elapsed: Date.now() - start,
          score: drawingChoices ? 0 : score,
        });
        // Only the neutral meter requests a reserve. Until the base budget
        // expires, the last completed iteration may add or release it. Never
        // restart the search, extend the deadline or change a player's clock.
        if (opt.analyze && opt.analysisReserve && !guide && nodes < opt.nodes) {
          limit = opt.nodes + opt.analysisReserve();
        }
      }
      if (Math.abs(v) > TB || gamePly + d >= cap) break;
      if (
        opt.adaptive &&
        budget >= 450 &&
        !checked &&
        d >= 6 &&
        stable >= 3 &&
        Date.now() - start >= Math.max(320, budget * 0.19)
      )
        break;
    }

    return drawingChoices ? finish(best, 0, 'hold') : finish(best, score, 'search');
  }
  async function chooseAsync(board, turn, ms, history, active = () => true, options = {}) {
    const startedAt = Date.now();
    if (!active()) return null;
    await preparePalace(board, turn, startedAt + Math.min(200, Math.max(1, ms * 0.18)));
    if (!active()) return null;
    const onPage = typeof document !== 'undefined';
    const budget = Math.max(1, ms - (Date.now() - startedAt));
    const move = choose(board, turn, onPage ? Math.min(220, budget) : budget, history, options);
    return active() && !cancelled ? move : null;
  }
  function clearTT() {
    ttf.fill(0);
    hist.fill(0);
    lastStats = {};
  }
  return {
    prepareEndgames,
    prepareAnalysis,
    prepareClassic: prepareEndgames,
    bestMove: choose,
    bestMoveAsync: chooseAsync,
    clearTT,
    abortPonder: () => {
      cancelled = true;
    },
    evaluate: valueFor,
    quickEval: display,
    displayEval: display,
    searchStats: () => ({ ...lastStats }),
    _debugHashBoard: hashBoard,
    _debugTacticalMoves: tactics,
    _debugGenAll: engine.genAll,
    _simulator: {
      setup: setPosition,
      pack,
      bd,
      L,
      gen,
      moves,
      gains,
      king,
      squares,
      make,
      undo,
      check,
      format,
      decode,
      evalParts: () => [base, useNet ? residual() : 0, strength[0] + strength[8]],
      stat: () => [
        h1,
        h2,
        base,
        sp,
        king[0],
        king[8],
        nh[0],
        nh[8],
        cage,
        ...accumulator(),
        ...strength,
        ...major,
      ],
    },
  };
}
if (typeof module !== 'undefined') module.exports = createBoardSearch;
