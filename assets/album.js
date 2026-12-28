// A finished campaign game stores eight characters per ply. Rebuild every
// position with the ordinary game rules. Saved data never supplies a board.
const MatchAlbum = (() => {
  const letters = 'mesucx',
    kinds = ['move', 'eat', 'stack', 'merge', 'charge', 'explode'];
  const glyphs = { red: '帅车马炮相仕兵', black: '将車馬砲象士卒' };
  const types = 'KRHCBAP';
  const glyph = (p) => glyphs[p.owner][types.indexOf(p.type)];
  const sq = (x, y) => String(x) + String(y);
  function encode(history, finalRed) {
    if (!history?.length) return '';
    const rows = [];
    for (let i = 0; i < history.length; i++) {
      const z = history[i].played;
      if (!z) return '';
      const p = history[i].board[z.srcRow]?.[z.srcCol];
      if (!p) return '';
      const group = z.kind === 'merge' || z.kind === 'explode' ? p.layer : z.layers;
      const pct = Math.max(0, Math.min(100, Math.round(history[i + 1]?.lastRedPct ?? finalRed ?? 50)));
      const code = letters[kinds.indexOf(z.kind)];
      if (!code || !Number.isInteger(group) || group < 1 || group > 31) return '';
      rows.push(
        sq(z.srcCol, z.srcRow) +
          sq(z.col, z.row) +
          code +
          group.toString(36) +
          pct.toString(36).padStart(2, '0'),
      );
    }
    return rows.join('');
  }
  function caption(piece, last, kind, layers) {
    const red = piece.owner === 'red';
    const numeral = (n) => (red ? '零一二三四五六七八九'[n] : String(n));
    const file = (c) => numeral(red ? 9 - c : c + 1);
    const { fromCol: x, fromRow: y, toCol: u, toRow: v } = last;
    const name = glyph(piece) + file(x);
    if (kind === 'explode') return name + '自爆';
    if (kind === 'merge') return name + '合体';
    const dir = v === y ? '平' : v < y === red ? '进' : '退';
    const dest = u === x ? numeral(Math.abs(v - y)) : file(u);
    const effect = { charge: '冲撞', stack: '叠层' }[kind];
    const extra = [
      layers < piece.layer && (piece.groups.length > 1 ? '移上层' : '拆' + layers + '层'),
      effect,
    ].filter(Boolean);
    return name + dir + dest + (extra.length ? ' · ' + extra.join(' · ') : '');
  }
  function endpoints(z) {
    return {
      fromCol: z.srcCol,
      fromRow: z.srcRow,
      toCol: z.col - (z.kind === 'charge' ? z.dc : 0),
      toRow: z.row - (z.kind === 'charge' ? z.dr : 0),
    };
  }
  function lostLayers(b, next) {
    const sums = {};
    for (const [board, d] of [
      [b, 1],
      [next, -1],
    ])
      for (const row of board)
        for (const p of row)
          if (p) {
            const k = (p.owner === 'red' ? '红' : '黑') + glyph(p);
            sums[k] = (sums[k] || 0) + p.layer * d;
          }
    return Object.keys(sums)
      .filter((k) => sums[k] > 0)
      .map((k) => k + ' −' + sums[k])
      .join('　');
  }
  const jumps = [
    [1, 2],
    [1, -2],
    [-1, 2],
    [-1, -2],
    [2, 1],
    [2, -1],
    [-2, 1],
    [-2, -1],
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ];
  // A jump can have several routes. Use one shortest legal path for playback.
  function trail(b, z) {
    const owner = b[z.srcRow][z.srcCol].owner,
      paths = [[[z.srcCol, z.srcRow]]],
      seen = new Set([9 * z.srcRow + z.srcCol]);
    for (let i = 0; i < paths.length; i++) {
      const path = paths[i],
        [x, y] = path[path.length - 1];
      for (const [dx, dy] of jumps) {
        const a = x + dx,
          c = y + dy,
          id = c * 9 + a;
        if (a < 0 || a >= 9 || c < 0 || c >= 10 || seen.has(id)) continue;
        if (a === z.col && c === z.row) return path.concat([[a, c]]);
        if (b[c][a]?.owner === owner) {
          seen.add(id);
          paths.push(path.concat([[a, c]]));
        }
      }
    }
    return [];
  }
  function skill(b, z, next, rounds = 0) {
    const p = b[z.srcRow][z.srcCol],
      to = next[z.row][z.col];
    if (!p.upgraded) return null;
    const dx = Math.abs(z.srcCol - z.col),
      dy = Math.abs(z.srcRow - z.row);
    if (z.kind === 'charge') {
      const q = b[z.row][z.col],
        stacked = q.groups.at(-1) > 1 && q.type !== 'K';
      return { kind: 'charge', name: '车推' + (stacked ? '叠' : '') + glyph(q), power: stacked ? 6 : 4 };
    }
    if (z.kind === 'explode') {
      return {
        kind: 'explode',
        name: rounds > 1 ? '连爆 ' + rounds + ' 轮' : '点燃爆竹',
        power: rounds > 1 ? 6 : 4,
      };
    }
    if (z.kind === 'merge') return { kind: 'merge', name: '双魂合体', power: 2 };
    if (z.kind === 'stack')
      return { kind: 'stack', name: p.type === 'P' ? '叠兵合体' : '同类叠层', power: 1 };
    if (p.type === 'H') {
      const path = trail(b, z);
      if (path.length > 2)
        return { kind: 'jump', name: '借子连跳 ' + (path.length - 1) + ' 次', power: 5, path };
      if (!dx || !dy) return { kind: 'jump', name: '直跳两格', power: 3 };
      const x = z.srcCol + (dx === 2 ? Math.sign(z.col - z.srcCol) : 0),
        y = z.srcRow + (dy === 2 ? Math.sign(z.row - z.srcRow) : 0);
      if (b[y][x]) return { kind: 'jump', name: '越过马腿', leg: true, power: 3 };
    }
    if (p.type === 'K') {
      if (to?.owner === p.owner && to.layer > p.layer)
        return { kind: 'grow', name: '吃子长至 ' + to.layer + ' 层', power: 5 };
      if (dx && dy) return { kind: 'diagonal', name: '宫内斜行', power: 2 };
    }
    if (p.type === 'B' || p.type === 'A') {
      let n = 0;
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 9; x++) {
          const q = b[y][x];
          if (!q || q.owner === p.owner || (x === z.col && y === z.row)) continue;
          if ((next[y][x]?.layer || 0) < q.layer) n++;
        }
      if (n)
        return {
          kind: 'wave',
          name: (p.type === 'A' ? '斜波' : '震波') + '击中 ' + n + ' 枚',
          power: 4 + Math.min(3, n),
        };
      if (p.type === 'B' && z.srcRow < 5 !== z.row < 5) return { kind: 'cross', name: '飞越楚河', power: 3 };
      if (
        p.type === 'A' &&
        Math.abs(z.srcCol - 4) <= 1 &&
        (p.owner === 'red' ? z.srcRow >= 7 : z.srcRow <= 2) &&
        (Math.abs(z.col - 4) > 1 || (p.owner === 'red' ? z.row < 7 : z.row > 2))
      )
        return { kind: 'leave', name: '一步出宫', power: 3 };
    }
    if (p.type === 'C') {
      const a = Math.sign(z.col - z.srcCol),
        c = Math.sign(z.row - z.srcRow);
      let n = 0;
      for (let i = 1; i < Math.max(dx, dy); i++) if (b[z.srcRow + c * i][z.srcCol + a * i]) n++;
      if (n && (n > 1 || z.kind !== 'eat'))
        return { kind: 'shoot', name: '越过 ' + n + ' 枚炮架', power: n > 1 ? 5 : 3 };
    }
    if (p.type === 'P') {
      if (p.owner === 'red' ? z.row > z.srcRow : z.row < z.srcRow)
        return { kind: 'back', name: '回身退兵', power: 3 };
      if (dx && (p.owner === 'red' ? z.srcRow >= 5 : z.srcRow <= 4))
        return { kind: 'side', name: '河前横行', power: 2 };
    }
    if (z.layers < p.layer && p.groups.length === 1) return { kind: 'split', name: '拆层出动', power: 2 };
    return null;
  }
  function rebuild(rules, line, side, focus) {
    if (typeof line !== 'string' || !line.length || line.length % 8 || !/^[0-9a-z]+$/.test(line)) return null;
    const moves = [],
      frames = [],
      moments = [];
    let board = rules.initBoard(),
      turn = 'red',
      lastRedPct = 50;
    frames.push({ board, turn, lastMove: null, lastRedPct });
    for (let i = 0; i < line.length; i += 8) {
      const x = +line[i],
        y = +line[i + 1],
        u = +line[i + 2],
        v = +line[i + 3],
        kind = kinds[letters.indexOf(line[i + 4])];
      const layers = parseInt(line[i + 5], 36),
        pct = parseInt(line.slice(i + 6, i + 8), 36);
      if (pct > 100 || !kind || !layers) return null;
      const z = rules
        .genAll(board, turn)
        .find(
          (m) =>
            m.srcCol === x &&
            m.srcRow === y &&
            m.col === u &&
            m.row === v &&
            m.layers === layers &&
            m.kind === kind,
        );
      if (!z) return null;
      const p = board[y][x],
        after = rules.applyMove(board, x, y, z);
      if (after.kingCaptured && i + 8 < line.length) return null;
      const lastMove = endpoints(z),
        label = caption(p, lastMove, kind, layers);
      const losses = lostLayers(board, after.board);
      const move = { label, side: turn, losses, played: z, piece: p.type };
      moves.push(move);
      const skillInfo = skill(board, z, after.board, after.explosionRound);
      if (skillInfo) move.skill = skillInfo;
      if (turn === side) {
        const own = p.type === focus,
          decisive = after.kingCaptured === rules.enemy(turn);
        const priority =
          (own ? 100 : 0) +
          (skillInfo ? 20 + skillInfo.power : 0) +
          (decisive ? 10 : 0) +
          (z.kind === 'eat' ? 1 : 0);
        moments.push({ own, decisive, priority, skill: skillInfo, ply: moves.length, move });
      }
      board = after.board;
      turn = rules.enemy(turn);
      lastRedPct = pct;
      frames.push({ board, lastMove, lastRedPct, turn });
    }
    const highlight = moments.sort((a, b) => b.priority - a.priority || b.ply - a.ply)[0] || null;
    return { frames, moves, side, classic: rules._CLASSIC, over: true, archived: true, highlight };
  }
  // A restored move already has a rounded score in its final two characters.
  // Keep its breakdown for display only. No board or search state is restored.
  function resumeMeter(value, redPct) {
    if (typeof value !== 'string' || !Number.isInteger(redPct) || redPct<1 || redPct>99 ||
        !/^(?:\d{1,3},){4}(?:search|static|attack|draw)$/.test(value)) return;
    const parts=value.split(',');
    const [red,draw,black,depth]=parts.slice(0,4).map(Number);
    if (red+draw+black!==100 || depth>200 || Math.abs(red+draw/2-redPct)>1) return;
    return {redPct,wdl:{red,draw,black},depth,signal:parts[4]};
  }
  return { encode, rebuild, caption, trail, skill, endpoints, glyph, lostLayers, resumeMeter };
})();
if (typeof module !== 'undefined') module.exports = MatchAlbum;
