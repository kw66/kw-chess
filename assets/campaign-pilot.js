// Shared by file:// and HTTP workers. The game keeps authority over moves and results.
function StreamPlayer(kernel, weights, options = {}) {
  const now = () => performance.now();
  const distances = [], duels = [];
  const offPalace = [];
  const endDistance = (slot, index) => {
    if (index >= 0) return (slot >= 136 ? duels : distances)[slot]?.[index] ?? 512;
    const rows = offPalace[slot], wanted = -1 - index;
    let left = 0, right = rows?.length || 0;
    while (left < right) {
      const mid = (left + right) >>> 1;
      const value = rows[mid], code = value & 0xffffff;
      if (code === wanted) return value >> 24;
      if (code < wanted) left = mid + 1;
      else right = mid;
    }
    return 512;
  };
  const { exports: api } = new WebAssembly.Instance(new WebAssembly.Module(kernel), { clock: { now, endDistance } });
  if (weights.length !== api.sizeOfNet()) throw Error('Network dimension mismatch');
  const input = new Uint8Array(api.memory.buffer, api.inputPtr(), 90);
  new Uint8Array(api.memory.buffer, api.netPtr(), weights.length).set(weights);
  api.start(options.bits || 20, options.scale ?? 100);
  api.tune?.(options.flags || 0);
  api.setPlan?.(options.plan || 0);
  const types = '.KRHCBAP', kinds = ['move', 'eat', 'stack', 'merge', 'charge', 'explode'];

  function state(board) {
    let s = 0;
    for (const row of board) for (const p of row) {
      if (!p) { input[s++] = 0; continue; }
      const t = types.indexOf(p.type), n = p.layer;
      if (t < 1 || !Number.isInteger(n) || n < 1 || n > (t === 1 ? 34 : t === 7 ? 5 : 2))
        throw Error('Invalid piece');
      const unit = n === 1 ? t : t === 1 ? 28 + n : t === 7 ? 22 + n :
        p.groups?.length > 1 ? 16 + t : 8 + t;
      input[s++] = (p.owner === 'black' ? 64 : 0) | (p.upgraded === false ? 128 : 0) | unit;
    }
    if (s !== 90) throw Error('Invalid board');
  }
  function encode(m) {
    return (9 * m.srcRow + m.srcCol) | ((9 * m.row + m.col) << 7)
      | (m.layers << 14) | (kinds.indexOf(m.kind) << 20);
  }
  function choose(board, turn, choices, h, ms, opts = {}) {
    const started = now(), until = started + ms;
    if (h.length > 512) throw Error('History too long');
    if (opts.cold) api.cold();
    for (let j = 0; j < h.length; j++) {
      state(h[j].board);
      api.history(j, h[j].turn === 'red' ? 0 : 1);
    }
    state(board);
    const code = api.setup(turn === 'red' ? 0 : 1, h.length, opts.limit || 600, opts.nodes || 2147483647, until);
    const ids = choices.map(encode);
    let best = ids.indexOf(code), depth = 0, score = 0, stable = 0;
    if (best < 0) throw Error('Unknown root move');
    // A matching, completed search from the player's turn can go straight
    // to the next depth. Never let a shallow restart replace that answer.
    let resumedDepth = 0;
    const carried = opts.carried;
    if (carried && api.resumeIteration && carried.stats?.reason === 'campaign') {
      const m = encode(carried.response), index = ids.indexOf(m);
      const d = carried.stats.depth, v = carried.stats.score;
      if (index >= 0 && Number.isInteger(d) && d > 0 && d <= 65 &&
          Number.isInteger(v) && Math.abs(v) < 32000) {
        api.resumeIteration(m, d, v);
        best = index;
        depth = resumedDepth = d;
        score = v;
      }
    }
    // Publish completed iterations only. The host can cancel at any point.
    for (let d = depth + 1; d <= 65 && now() < until; d++) {
      const r = api.iterate(d);
      if (!r) break;
      const i = ids.indexOf(r);
      if (i < 0) throw Error('Move outside public candidate set');
      const next = api.score();
      stable = best === i && Math.abs(score - next) < 70 ? stable + 1 : 0;
      depth = d;
      score = next;
      best = i;
      opts.report?.(choices[best], { depth, resumedDepth, nodes: api.visited(), score, elapsed: now() - started });
      if (Math.abs(score) > 28000 || (opts.limit && d + h.length >= opts.limit)) break;
      if (ms > 40 && now() - started > ms * (stable >= 5 ? 0.67 : 0.92)) break;
    }
    return { index: best, move: choices[best], depth, resumedDepth, score, nodes: api.visited(), elapsed: now() - started };
  }
  return { choose, api, state, encode, distances, duels, offPalace };
}

function campaignComputer(mode) {
  const file = mode === 'horse' ? horseCampaignNet() : mode === 'mixed' ? mixedCampaignNet()
    : mode === 'classic' ? classicCampaignNet() : awakeCampaignNet();
  function bytesOf(b64) {
    if (ArrayBuffer.isView(b64)) return b64;
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(b64);
    const raw = atob(b64), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; ++i) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }
  const kernel = bytesOf(file.code);
  // Signed one-byte weights use a two-byte escape for outliers.
  const data = bytesOf(file.bytes), out = new Uint8Array(file.size);
  // A family uses only the input planes its starting position can reach.
  // Reinsert the unused rows as zeros so the WASM layout and heads remain identical.
  const missing = [];
  if (file.omit) {
    const [a,b] = file.omit;
    if (mode !== 'kw' || !(a > 0 && b > a && b < out.length) || (a & 1) || (b & 1))
      throw Error('Invalid feature range');
    missing.push([a,b]);
  } else if (file.compact) {
    const width = file.width;
    if (![128,224,320].includes(width) || file.size < (37 * 180 + 9) * width * 2 + 16)
      throw Error('Invalid input width');
    if (mode === 'classic' && file.compact === 'classic') missing.push([0,30]);
    // The only active pieces here are horses, single (2), fused (8) or stacked (13).
    else if (mode === 'mixed' && file.compact === 'solo') missing.push([0,2],[3,8],[9,13],[14,30]);
    else throw Error('Unsupported piece set');
    for (const pair of missing) {
      pair[0] *= 360 * width;
      pair[1] *= 360 * width;
    }
  }
  let j = 0, gap = 0, skip = missing[0]?.[0] ?? -1;
  for (let i = 0; i < data.length;) {
    if (j === skip) {
      j = missing[gap++][1];
      skip = missing[gap]?.[0] ?? -1;
    }
    const x = data[i++];
    if (x === 128) {
      if (i + 2 > data.length) throw Error('Truncated parameter');
      out[j++] = data[i++];
      out[j++] = data[i++];
    } else {
      out[j++] = x;
      out[j++] = x & 128 ? 255 : 0;
    }
  }
  if (j !== out.length) throw Error('Network size mismatch');
  const machine = StreamPlayer(kernel, out, { flags: file.flags, plan: file.plan, scale: file.scale });
  if (file.compact) {
    const solo = file.compact === 'solo';
    // Manually composed boards may carry skills outside this family.
    machine.accepts = board => !board.some(row => row.some(p =>
      p && p.upgraded !== false && !(solo && p.type === 'H')));
  }
  // Only a small rook ending can use the extra proof data. Leave it compressed until then.
  if (file.rook && machine.api.tbPtr && typeof DecompressionStream === 'function') {
    let request;
    machine.prepare = () => request ??= (async () => {
      let data;
      if (typeof campaignRookTable === 'function') {
        data = campaignRookTable();
      } else {
        // In a web worker the optional file is fetched as inert data. No dynamic code execution.
        const url = new URL('./campaign-rook.js?v=tactic2', location.href);
        const reply = await fetch(url);
        if (!reply.ok) return;
        const literal = (await reply.text()).match(/'([A-Za-z0-9+/=]+)'/);
        if (!literal) return;
        data = literal[1];
      }
      let output;
      if (ArrayBuffer.isView(data)) output = data;
      else {
        const bytes = bytesOf(data);
        const stream = new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } });
        output = await new Response(stream.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
      }
      if (output.byteLength !== 2187000) return;
      new Uint8Array(machine.api.memory.buffer, machine.api.tbPtr(), output.byteLength).set(new Uint8Array(output));
      machine.api.setTable(1);
      machine.probe = (b, turn) => {
        machine.state(b);
        return machine.api.probeEnding(turn === 'red' ? 0 : 1);
      };
    })().catch(() => {});
  }
  // The regular JS player already ships these tables. Share their compressed
  // representation and inflate only families still reachable after a trade.
  if (machine.api.enableEndings && typeof DecompressionStream === 'function') {
    let library, loadedKey, pending, denied = false;
    const order = '.KRHCBAP';
    const id = name => {
      if (name === '-') return 0;
      if (name.length === 1) return order.indexOf(name);
      const k = name[1].toUpperCase();
      return 8 + 16 * order.indexOf(name[0]) + order.indexOf(k) + (k === name[1] ? 0 : 8);
    };
    machine.arm = men => {
      if (denied || men.length > 4 || men.length < 1 || !men.every(p => p.upgraded)) return;
      const names = new Set(['-']);
      for (let i = 0; i < men.length; i++) {
        const p = men[i];
        names.add(p.type);
        if (p.type === 'R') continue;
        if (p.layer > 1) names.add(p.type + p.type);
        for (const u of men.slice(0,i)) {
          if (u.type === 'R') continue;
          const [a,b] = order.indexOf(p.type) <= order.indexOf(u.type) ? [p,u] : [u,p];
          names.add(a.type + (a.owner === b.owner ? b.type : b.type.toLowerCase()));
        }
      }
      const signature = [...names].sort().join(',');
      if (pending?.key === signature) return pending.promise;
      if (loadedKey === signature) return;
      const req = { key: signature };
      pending = req;
      req.promise = (async () => {
        library ??= typeof gameAwakeData === 'function' ? gameAwakeData().lastUnits :
          typeof gameSearchData === 'function' ? gameSearchData().lastUnits : null;
        if (!library) { denied = true; return; }
        const next = [];
        await Promise.all([...names].map(async name => {
          const entry = library[name], slot = id(name);
          if (!entry) return;
          const existing = machine.distances[slot];
          if (existing) { next[slot] = existing; return; }
          const payload = entry.bytes;
          if (ArrayBuffer.isView(payload)) {
            if (payload.byteLength === entry.size)
              next[slot] = new Int8Array(payload.buffer, payload.byteOffset, payload.byteLength);
            return;
          }
          const input = bytesOf(payload);
          const source = new ReadableStream({ start(s) {s.enqueue(input);s.close();}});
          const raw = await new Response(source.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
          if (raw.byteLength === entry.size) next[slot] = new Int8Array(raw);
        }));
        if (pending !== req) return;
        machine.distances.length = 0;
        for (let i=0;i<next.length;i++) if (next[i]) machine.distances[i] = next[i];
        loadedKey = signature;
        machine.api.enableEndings();
      })().catch(() => { denied = true; }).finally(() => { if (pending === req) pending = null; });
      return req.promise;
    };
  }


  // Optional rook duels include displaced kings from the advisor ending.
  // Never block the ordinary opening on fetching or decoding an endgame.
  if (file.duels && machine.api.probeDistance && typeof DecompressionStream === 'function') {
    let pending;
    machine.prepareDuels = () => pending ??= (async () => {
      let data;
      if (typeof campaignDuelTable === 'function') data = campaignDuelTable();
      else {
        const url = new URL('./campaign-duels.js?v=tactic2', location.href);
        const reply = await fetch(url);
        if (!reply.ok) return;
        const value = (await reply.text()).match(/'([A-Za-z0-9+/=]+)'/);
        if (!value) return;
        data = value[1];
      }
      let raw;
      if (ArrayBuffer.isView(data)) raw = data;
      else {
        const pack = bytesOf(data);
        const source = new ReadableStream({ start(s) { s.enqueue(pack); s.close(); } });
        raw = new Int8Array(await new Response(source.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
      }
      const width = 1749600;
      if (raw.byteLength !== 8406156) return;
      const dataView = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      let at = 4 * width;
      for (let slot = 139; slot <= 143; slot++) {
        const count = dataView.getUint32(at, true);
        at += 4;
        if (at + 4 * count > raw.byteLength) return;
        const rows = new Uint32Array(count);
        let code = 0;
        for (let j=0;j<count;j++,at+=4) {
          const packed = dataView.getUint32(at, true);
          code += packed & 0xffffff;
          rows[j] = code | (packed & 0xff000000);
        }
        machine.offPalace[slot] = rows;
      }
      if (at !== raw.byteLength) return;
      [139, 140, 141, 143].forEach((slot, i) => {
        machine.duels[slot] = new Int8Array(raw.buffer, raw.byteOffset + width * i, width);
      });
      machine.api.enableEndings();
      machine.distance = (board, turn) => {
        machine.state(board);
        return machine.api.probeDistance(turn === 'black' ? 1 : 0);
      };
    })().catch(() => {});
  }


  return machine;
}

// A missing model, unsupported SIMD or an unexpected move falls back to the regular player.
// Analysis requests keep their existing independent evaluation and calibration.
function createCampaignPilot(rules, base, mode = rules._MODE) {
  if (!['kw', 'mixed', 'classic', 'horse'].includes(mode)) return base;
  // A board with a usable campaign network usually needs no second player.
  // Keep one fallback on demand. Charge its initialization against this move.
  if (typeof base === 'function') {
    const build = base;
    let fallback;
    function call(name, board, turn, ms, ...rest) {
      const started = performance.now();
      fallback ??= build();
      const left = Math.max(1, ms - (performance.now() - started));
      return fallback[name](board, turn, left, ...rest);
    }
    base = {
      bestMove: (...args) => call('bestMove', ...args),
      bestMoveAsync: (...args) => call('bestMoveAsync', ...args),
      searchStats: () => fallback?.searchStats() || {},
      clearTT() { fallback?.clearTT(); }
    };
  }
  let machine, unavailable = false, last;
  const now = () => performance.now();
  const remaining = deadline => Math.max(1, deadline - now());
  // A positive probe supplies a winning distance, twice the plies plus the side.
  // It is a move hint only. Only applying a move under the public rules can end the game.
  // Distances here are signed for the side about to move. A successor must
  // validate the move under the public rules before we follow a winning line.
  function rookDuel(board, turn, history, opts, proposed) {
    if (!machine?.distance || opts.analyze || opts.nodes || board.flat().filter(Boolean).length > 4)
      return null;
    machine.state(board);
    if (machine.api.probeFamily(turn === 'black' ? 1 : 0) < 136) return null;
    const d = machine.distance(board, turn);
    if (d === 512 || (d === 0) !== !!proposed) return null;
    const next = rules.enemy(turn), seen = new Map();
    for (const h of history) {
      if (h.board.flat().filter(Boolean).length > 4) continue;
      const signature = h.turn + JSON.stringify(h.board);
      const n = (seen.get(signature) || 0) + 1;
      if (n > 1 && d > 0) return null;
      seen.set(signature, n);
    }
    const cap = opts.matchLimit || Infinity;
    function successor(m) {
      const after = rules.applyMove(board, m.srcCol, m.srcRow, m);
      if (after.kingCaptured === next) return -1000;
      if (after.kingCaptured === 'draw') return 0;
      if (after.kingCaptured === turn) return 1000;
      if (history.length + 1 >= cap || seen.get(next + JSON.stringify(after.board)) >= 2) return 0;
      const v = machine.distance(after.board, next);
      if (v === 512) return null;
      return history.length + Math.abs(v) + 1 > cap ? 0 : v;
    }
    if (proposed) {
      const v = successor(proposed);
      if (v !== null && v <= 0) return null;
    }
    let delay;
    for (const m of rules.genAll(board,turn)) {
      const v = successor(m);
      if (v === null) continue;
      if (v === -1000) return m;
      if (d > 0 && history.length + d <= cap && v === 1 - d && d > 1) return m;
      if (d <= 0 && v === 0) return m;
      if (d < 0 && v === -1 - d) delay = m;
    }
    return delay || null;
  }


  function endingMove(board, turn, history, opts) {
    if (!machine?.probe || opts.analyze || opts.nodes || board.flat().filter(Boolean).length > 4) return null;
    const tag = machine.probe(board, turn);
    if (tag < 2 || (tag & 1)) return null;
    const distance = tag >> 1;
    if (opts.matchLimit && history.length + distance > opts.matchLimit) return null;
    const next = rules.enemy(turn);
    // Under a winning strategy distances decrease. An old, twice-visited
    // position with smaller distance could allow an earlier draw.
    if (distance > 1 && history.length >= 4) {
      const seen = new Set();
      for (const h of history) {
        if (h.board.flat().filter(Boolean).length > 4) continue;
        const prior = machine.probe(h.board, h.turn);
        if (prior < 2 || (prior >> 1) >= distance) continue;
        const key = h.turn + JSON.stringify(h.board);
        if (seen.has(key)) return null;
        seen.add(key);
      }
    }
    for (const m of rules.genAll(board, turn)) {
      const r = rules.applyMove(board, m.srcCol, m.srcRow, m);
      if (r.kingCaptured === next) return m;
      if (r.kingCaptured || distance <= 1) continue;
      if (machine.probe(r.board, next) === 2 * (distance - 1) + 1 &&
          !rules.wouldLeaveOwnerUnsafe(r.board, turn)) return m;
    }
    return null;
  }
  function preserveDefence(board, turn, proposed, opts, history) {
    if (proposed) {
      const defended = rookDuel(board, turn, history, opts, proposed);
      if (defended) {
        last = { ...base.searchStats(), reason: 'hold', score: 0 };
        return defended;
      }
    }
    if (!proposed || !machine?.probe || opts.analyze || opts.nodes ||
        board.flat().filter(Boolean).length !== 4 || machine.probe(board,turn) !== -2) return proposed;
    const next = rules.enemy(turn);
    const isUnsafe = m => {
      const r = rules.applyMove(board,m.srcCol,m.srcRow,m);
      if (r.kingCaptured) return r.kingCaptured === turn;
      if (history.length + 1 >= opts.matchLimit) return false;
      const key = JSON.stringify(r.board);
      if (history.filter(h => h.turn === next && JSON.stringify(h.board) === key).length >= 2) return false;
      if (rules.wouldLeaveOwnerUnsafe(r.board,turn)) return true;
      return machine.probe(r.board,next) > 1;
    };
    if (!isUnsafe(proposed)) return proposed;
    const alternative = rules.genAll(board,turn).find(m => !isUnsafe(m));
    if (alternative) {
      last = { ...base.searchStats(), reason: 'hold', score: 0 };
      return alternative;
    }
    return proposed;
  }
  function usable(board, time, history, opts) {
    return !unavailable && !opts.analyze && !opts.nodes && history.length <= 512 &&
      (mode !== 'kw' || !board.some(row => row.some(p => p && p.upgraded === false))) &&
      time >= 30 && board.flat().filter(Boolean).length > (mode === 'classic' ? 5 : 4);
  }
  function fast(board, turn, ms, history, opts) {
    last = null;
    const precise = rookDuel(board, turn, history, opts, null);
    if (precise) {
      const d = machine.distance(board, turn);
      const canFinish = !opts.matchLimit || history.length + Math.abs(d) <= opts.matchLimit;
      last = { nodes: 0, depth: 0, score: canFinish ? Math.sign(d) * (22000 - Math.abs(d)) : 0,
        elapsed: 0, reason: d < 0 ? 'hold' : 'endgame' };
      return precise;
    }
    const hint = endingMove(board, turn, history, opts);
    if (hint) {
      last = { nodes: 0, depth: 0, score: 22000, elapsed: 0, reason: 'endgame' };
      return hint;
    }
    if (!usable(board, ms, history, opts)) return null;
    const start = now();
    if (mode === 'classic' && opts.book && history.length < 6 && ms >= 150) {
      const early = base.bestMove(board, turn, Math.min(25, ms / 10), history,
        { book: true, matchLimit: opts.matchLimit });
      if (early && ['book','only','capture','endgame','hold'].includes(base.searchStats().reason)) return early;
    }
    const moves = rules.genAll(board, turn);
    if (!moves.length) return null;
    function allowed(m) {
      if (!moves.includes(m)) return false;
      const r = rules.applyMove(board, m.srcCol, m.srcRow, m);
      if (r.kingCaptured) return r.kingCaptured === rules.enemy(turn) || r.kingCaptured === 'draw';
      return history.length + 1 >= opts.matchLimit || !rules.wouldLeaveOwnerUnsafe(r.board, turn);
    }
    try {
      machine ??= campaignComputer(mode);
      if (machine.accepts && !machine.accepts(board)) return null;
      const budget = remaining(start + ms - Math.min(38, ms * 0.08));
      const result = machine.choose(board, turn, moves, history, budget, {
        limit: opts.matchLimit,
        carried: opts.carried,
        report: opts.report ? (m, stats) => {
          if (allowed(m)) opts.report(m, { ...stats, reason: 'campaign' });
        } : undefined
      });
      if (!allowed(result.move)) return null;
      const { nodes, depth, score, resumedDepth } = result;
      last = { nodes, depth, score, resumedDepth, elapsed: Math.round(now() - start), reason: 'campaign' };
      return result.move;
    } catch {
      machine = null;
      unavailable = true;
      return null;
    }
  }
  function bestMove(board, turn, ms = 3000, history = [], opts = {}) {
    const deadline = now() + ms;
    return fast(board, turn, ms, history, opts) ||
      preserveDefence(board, turn, base.bestMove(board, turn, remaining(deadline), history, opts), opts, history);
  }
  async function bestMoveAsync(board, turn, ms = 3000, history = [], active = () => true, opts = {}) {
    if (!active()) return null;
    const deadline = now() + ms;
    if (mode === 'kw' && !unavailable && !opts.analyze && !opts.nodes && ms >= 55) {
      const pieces = board.flat().filter(Boolean);
      const enemies = pieces.filter(p => p.owner !== turn);
      if (ms >= 140 && pieces.length > 4 && enemies.length === 1 &&
          enemies[0].type === 'K' && enemies[0].layer === 1 &&
          !opts.carried && typeof base.bestMoveAsync === 'function') {
        const forced = await base.bestMoveAsync(board, turn, Math.min(160, ms * .18),
          history, active, { matchLimit: opts.matchLimit });
        if (!active()) return null;
        const stats = base.searchStats();
        if (forced && ['capture','proof','palace'].includes(stats.reason)) {
          last = { ...stats };
          return forced;
        }
      }
      const rook = pieces.length <= 11 && pieces.some(p => p.type === 'R');
      const displaced = pieces.length === 3 && board.some((row,y) => row.some((p,x) =>
        p?.type === 'K' && (x < 3 || x > 5 || (p.owner === 'red' ? y < 7 : y > 2))));
      const duel = displaced || (rook && pieces.length >= 4 && pieces.length <= 7 &&
        pieces.some(p => 'HCBAP'.includes(p.type) && pieces.some(q => q.type === 'R' && p.owner !== q.owner)));
      const small = (pieces.length >= 5 || duel) && pieces.length <= 6;
      if (rook || small) {
        try {
          machine ??= campaignComputer(mode);
          const requests = [];
          if (rook && machine.prepare && !machine.probe) requests.push(machine.prepare());
          if (duel && machine.prepareDuels && !machine.distance)
            requests.push(machine.prepareDuels());
          if (small && machine.arm) {
            const r = machine.arm(pieces.filter(p => p.type !== 'K'));
            if (r) requests.push(r);
          }
          if (requests.length) {
            const all = Promise.all(requests);
            if (typeof campaignRookTable === 'function' && typeof setTimeout === 'undefined') await all;
            else {
              let timer;
              try {
                await Promise.race([all, new Promise(resolve => {
                  timer = setTimeout(resolve, pieces.length <= 4 ? Math.min(360, ms * .72) : Math.min(120, Math.max(10, ms * .20)));
                })]);
              } finally { clearTimeout(timer); }
            }
          }
        } catch { unavailable = true; }
      }
    }
    if (!active()) return null;
    const move = fast(board, turn, remaining(deadline), history, opts);
    if (!active()) return null;
    if (move) return move;
    const chosen = await base.bestMoveAsync(board, turn, remaining(deadline), history, active, opts);
    return preserveDefence(board, turn, chosen, opts, history);
  }
  return {
    ...base, bestMove, bestMoveAsync,
    searchStats: () => last ? { ...last } : base.searchStats(),
    clearTT() {
      machine?.api.cold();
      last = null;
      base.clearTT();
    }
  };
}
