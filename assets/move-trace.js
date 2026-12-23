// A description of one resolved move, used by hints, movement and replay.
// The referee supplies the final position and each completed explosion round.
// This file never writes to a board or decides which moves are allowed.
const MoveTrace = ((album) => {
  const { glyph } = album;
  const xy = (col, row) => ({ col, row });
  const on = (b, p) => b[p.row]?.[p.col];
  const same = (a, b) => a?.type === b?.type && a?.owner === b?.owner;
  const loss = (p, q) => p.layer - (same(p, q) ? q.layer : 0);
  const inBounds = ({ col, row }) => col >= 0 && row >= 0 && col < 9 && row < 10;
  const shifted = (o, a, b, i = 1) => xy(o.col + a * i, o.row + b * i);
  const directions = {
    A: [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ],
    B: [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ],
  };
  function wave(type, origin, range) {
    const cells = [];
    for (const [x, y] of directions[type]) {
      for (let i = 1; i <= range; i++) {
        const p = shifted(origin, x, y, i);
        if (!inBounds(p)) break;
        cells.push(p);
      }
    }
    return cells;
  }
  function push(b, target, dx, dy) {
    const passenger = on(b, target),
      path = [];
    for (let i = 1; i < 10; i++) {
      const p = shifted(target, dx, dy, i);
      if (!inBounds(p)) break;
      const blocker = on(b, p);
      if (blocker?.owner === passenger.owner && (!same(blocker, passenger) || passenger.type === 'K')) break;
      path.push(p);
      if (blocker) break;
    }
    return path;
  }
  function horse(b, z) {
    return album.trail(b, z).map(([x, y]) => xy(x, y));
  }
  function bridges(b, from, to) {
    const dx = to.col - from.col,
      dy = to.row - from.row;
    const screens = [];
    for (let i = 1; i < Math.max(Math.abs(dx), Math.abs(dy)); i++) {
      const p = shifted(from, Math.sign(dx), Math.sign(dy), i);
      if (on(b, p)) screens.push(p);
    }
    return screens;
  }
  function inspect(b, z, out, danger) {
    const after = out.board;
    const from = xy(z.srcCol, z.srcRow),
      target = xy(z.col, z.row);
    const p = on(b, from),
      q = on(b, target),
      landed = on(after, target);
    const origin = p.type,
      kind = z.kind,
      owner = p.owner,
      awake = !!p.upgraded;
    const to = kind === 'charge' ? shifted(target, -z.dc, -z.dr) : target;
    const hits = [],
      sources = [],
      impact = [],
      notes = [];
    const skill = album.skill(b, z, after, out.explosionRound);
    const data = {
      from,
      target,
      to,
      kind,
      owner,
      origin,
      awake,
      hits,
      sources,
      impact,
      name: glyph(p),
      label: album.caption(p, album.endpoints(z), kind, z.layers),
      path: [from, to],
      screens: [],
      push: [],
      wave: [],
      range: 0,
      ability: skill,
      action: skill?.kind || '',
      type: skill?.kind || origin,
      title:
        skill?.name ||
        { move: '移子', eat: '吃子', stack: '叠层', merge: '合体', charge: '冲撞', explode: '自爆' }[kind],
      verdict: '',
      danger: danger || '',
      text: '',
      changes: [],
      rounds: out.explosionRound || 0,
    };
    function hit(pos, before, next, round = 0) {
      if (!before) return;
      const n = loss(before, next);
      if (n > 0)
        hits.push({
          ...pos,
          lost: n,
          owner: before.owner,
          name: glyph(before),
          round,
          gone: !same(before, next),
        });
    }
    function clash(pos, layers, attacker, defender) {
      const standing = on(after, pos);
      hit(pos, defender, standing);
      if (standing?.owner !== owner) {
        hits.push({ ...pos, lost: layers, owner, name: glyph(attacker), round: 0, gone: true, moving: true });
        notes.push(glyph(attacker) + '未站住，' + glyph(defender) + '余 ' + standing.layer + ' 层');
      } else if (standing.type === 'K' && standing.layer > layers) {
        data.growth = standing.layer;
        notes.push(glyph(standing) + '增至 ' + standing.layer + ' 层');
      } else if (layers > 1 && standing.groups?.length > 1) {
        notes.push('吃子后分为 ' + standing.groups.join(' + ') + ' 层');
      }
    }
    if (origin === 'H' && awake) data.path = horse(b, z);
    if (origin === 'C' && kind !== 'merge') {
      data.screens = bridges(b, from, to);
      if (data.screens.length) {
        if (kind !== 'stack') data.action = 'shoot';
        if (kind !== 'stack') data.title = '越过 ' + data.screens.length + ' 枚炮架';
        notes.push('炮架留在原处');
      }
    }
    if (kind === 'explode') {
      data.path = [];
      const cells = new Map();
      let before = b;
      for (const [i, round] of out.explosionRounds.entries()) {
        const n = i + 1;
        for (const source of round.sources) {
          const piece = on(before, source);
          sources.push({ ...source, round: n, name: glyph(piece) });
          hit(source, piece, null, n);
        }
        for (const pos of round.cells) {
          const key = pos.row * 9 + pos.col;
          if (!cells.has(key)) cells.set(key, { ...pos, round: n });
          if (!round.sources.some((s) => s.col === pos.col && s.row === pos.row))
            hit(pos, on(before, pos), on(round.board, pos), n);
        }
        before = round.board;
      }
      data.area = [...cells.values()];
      data.title = out.explosionRound > 1 ? '连爆 ' + out.explosionRound + ' 轮' : '自爆';
    } else if (kind === 'merge') {
      data.path = [];
      notes.push('合为 ' + landed.layer + ' 层，本手结束');
    } else if (kind === 'stack') {
      const pawn = origin === 'P';
      data.join = origin;
      notes.push(
        pawn ? '自动合为 ' + landed.layer + ' 层' : '叠成 ' + landed.groups.join(' + ') + '，合体另用一手',
      );
    } else if (kind === 'charge') {
      data.push = push(b, target, z.dc, z.dr);
      const land = data.push.at(-1) || target;
      const t = on(b, land);
      const layers = q.groups.at(-1);
      data.passenger = { name: glyph(q), type: q.type, layers };
      if (q.groups.length > 1) notes.push('推底组 ' + layers + ' 层，留 ' + (q.layer - layers) + ' 层');
      if (!data.push.length) notes.push(glyph(q) + '原地不动');
      else if (t?.owner === owner) {
        data.join = q.type;
        data.dormantJoin = q.type !== 'P' && on(after,land)?.upgraded === false;
        notes.push(q.type === 'P' ? '落地自动合体' :
          data.dormantJoin ? '只叠层，未觉醒时只能分开走' : '落地只叠层，合体另用一手');
      } else if (t) clash(land, layers, q, t);
      else if (q.groups.length === 1) notes.push(glyph(q) + '前进 ' + data.push.length + ' 格');
    } else {
      if (kind === 'eat') clash(target, z.layers, p, q);
      if (awake && directions[origin] && landed?.owner === owner) {
        // Reach and damage use the landing piece's top group.
        data.range = landed.groups?.[0] ?? landed.layer;
        data.wave = wave(origin, target, data.range);
        for (const pos of data.wave) {
          const victim = on(b, pos);
          if (victim && victim.owner !== owner) hit(pos, victim, on(after, pos));
        }
        data.action = 'wave';
        notes.push('波及' + data.range + '格，每枚敌子受' + data.range + '层伤害');
        data.title = (origin === 'A' ? '斜线光波' : '十字地震') + ' · ' + data.range + ' 格';
        if (!hits.length) notes.push('范围内没有敌子');
      } else if (awake && directions[origin] && kind === 'eat' && landed?.owner !== owner) {
        notes.push('未发波');
      }
    }
    if (data.path.length > 2 && kind === 'stack') notes.unshift('借子连跳 ' + (data.path.length - 1) + ' 次');
    if (z.layers < p.layer && kind !== 'merge' && kind !== 'explode') {
      data.left = p.layer - z.layers;
      notes.push('原位留 ' + data.left + ' 层');
    }
    // Sum overlapping hits per piece. For an explosion, a detonating pawn
    // appears once as a source and never twice as a damaged neighbour.
    const totals = new Map();
    for (const h of hits) {
      const id = [h.col, h.row, h.owner, h.name].join(':');
      const row = totals.get(id);
      if (row) {
        row.lost += h.lost;
        row.gone = h.gone;
        row.round = h.round;
      } else totals.set(id, { ...h });
    }
    impact.push(...totals.values());
    for (const side of ['red', 'black']) {
      const sums = new Map();
      for (const h of impact) if (h.owner === side) sums.set(h.name, (sums.get(h.name) || 0) + h.lost);
      for (const [name, n] of sums) data.changes.push((side === 'red' ? '红' : '黑') + name + ' −' + n);
    }
    const k = out.kingCaptured;
    if (k) {
      data.verdict =
        (data.rounds ? '第 ' + data.rounds + ' 轮 · ' : '') +
        (k === 'draw' ? '双王同归' : (k === 'red' ? '红帅' : '黑将') + '阵亡');
      data.result = k === 'draw' ? 'draw' : k === owner ? 'loss' : 'win';
    } else if (danger === 'fatal') data.verdict = '有失将危险';
    else if (danger === 'hurt') data.verdict = '将帅可能掉层';
    data.links = [];
    const chip = (a) => ({ glyph: glyph(a), owner: a.owner });
    if (data.path.length > 2) data.links = data.path.slice(1, -1).map((pos) => chip(on(b, pos)));
    if (data.screens.length) data.links = data.screens.map((pos) => chip(on(b, pos)));
    if (data.passenger) data.links = [chip(q)];
    if (data.wave.length)
      data.links = impact
        .filter((h) => h.col !== target.col || h.row !== target.row)
        .map((h) => ({ glyph: h.name, owner: h.owner }));
    data.text = notes.join(' · ');
    return data;
  }
  // One actual reply for each distinct line of attack. Show the maximum
  // damage of different splits on the same path, and use the precise round
  // in which the king was hit. This aid never filters the player's replies.
  function threats(rules, b, side, danger) {
    const king = rules.findKing(b, side);
    if (!king || danger === 'safe') return [];
    const lines = new Map();
    const enemy = rules.enemy(side);
    for (const z of rules.genAll(b, enemy)) {
      const out = rules.applyMove(b, z.srcCol, z.srcRow, z, z.kind === 'explode');
      const fatal = out.kingCaptured === side;
      const rest = fatal ? 0 : on(out.board, king)?.layer;
      if (danger === 'fatal' ? !fatal : fatal || out.kingCaptured === 'draw' || !(rest < king.layer))
        continue;
      const id = [z.srcCol, z.srcRow, z.col, z.row, z.kind].join('/');
      const seen = lines.get(id);
      if (seen && seen.rest <= rest) continue;
      const f = inspect(b, z, out);
      const hits = f.hits.filter((p) => p.col === king.col && p.row === king.row && p.owner === side);
      if (!hits.length) continue;
      const actor = f.name,
        rounds = hits.map((p) => p.round).filter(Boolean);
      let label = actor + '可直接进攻';
      if (z.kind === 'explode') label = actor + '自爆 · 第 ' + rounds.join('、') + ' 轮命中';
      else if (z.kind === 'charge') label = actor + '冲撞 · 推' + f.passenger.name + '撞将';
      else if (z.col !== king.col || z.row !== king.row)
        label = actor + '落地 · ' + (f.origin === 'A' ? '斜线光波' : '十字地震');
      else if (f.path.length > 2) label = actor + '借力连跳 ' + (f.path.length - 1) + ' 次';
      else if (f.screens.length) label = actor + '越过 ' + f.screens.length + ' 枚炮架';
      else if (f.origin === 'K' && Math.abs(z.srcRow - z.row) > 1) label = '将帅照面 · 飞将';
      const name = glyph(on(b, king));
      const price = out.kingCaptured === enemy ? '，对方失将' : '';
      const detail = rules._CLASSIC ? '下一手可吃掉' + name : king.layer + ' → ' + rest + ' 层' + (fatal ? '，失' + name : price);
      lines.set(id, { trace: f, label, detail, rest, rounds });
    }
    return [...lines.values()].sort(
      (a, b) =>
        Number(a.trace.result === 'loss') - Number(b.trace.result === 'loss') ||
        a.rest - b.rest ||
        a.rounds.length - b.rounds.length,
    );
  }
  // In-place actions have no target dot. Check the resolved board and name
  // one real reply, without treating a threat as a finished game.
  function specialRisk(rules, sim, side) {
    if (sim.kingCaptured) return null;
    const danger = rules.assessKingDanger(sim.board, side);
    if (danger === 'safe') return null;
    const reply = threats(rules, sim.board, side, danger).find((r) => r.trace.result !== 'loss');
    if (!reply) return null;
    const king = on(sim.board, rules.findKing(sim.board, side));
    const attack = (side === 'red' ? '黑' : '红') + reply.trace.name;
    const target = glyph(king);
    const loss = king.layer - reply.rest;
    const note =
      danger === 'fatal'
        ? attack + '下一手可杀' + target
        : attack + '下一手可令' + target + '掉 ' + loss + ' 层';
    return { danger, note, loss };
  }
  return { inspect, wave, push, horse, threats, specialRisk };
})(typeof module !== 'undefined' ? require('./album.js') : MatchAlbum);
if (typeof module !== 'undefined') module.exports = MoveTrace;
