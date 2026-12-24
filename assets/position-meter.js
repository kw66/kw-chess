// The booth always uses a neutral engine. Player strength and thinking time do not enter this calculation.
const PositionMeter = (() => {
  function fraction(score, board, classic) {
    let scale = 600;
    if (!classic) {
      let remaining = 0,
        mixed = false;
      for (const row of board)
        for (const p of row)
          if (p) {
            remaining += p.type === 'K' ? 1 : p.layer;
            mixed ||= p.upgraded === false;
          }
      scale += 1.5 * Math.min(24, Math.max(0, 32 - remaining)) ** 2;
      if (mixed) scale *= 1.25;
      // In full awakening the first exchanges can swing hundreds of points.
      // Taper uncertainty with the surviving material. Do not average past moves.
      else scale += 300 * Math.min(1, Math.max(0, (remaining - 16) / 16));
    }
    return 1 / (1 + Math.exp(-score / scale));
  }
  function report(board, classic, score, best, depth, terminal = false) {
    const pct = Math.round(100 * fraction(score, board, classic));
    return { score, best, depth, redPct: terminal ? pct : Math.min(99, Math.max(1, pct)) };
  }
  function fromSearch(board, turn, classic, move, stats) {
    if (!move || !Number.isFinite(stats?.score)) return;
    const score = stats.score * (turn === 'red' ? 1 : -1);
    if (stats.depth >= 2 || Math.abs(score) >= 29000 || stats.reason === 'limit' || stats.reason === 'hold') {
      const info = report(board, classic, score, move, stats.depth);
      info.reason = stats.reason;
      if (stats.reason === 'endgame') info.distance = 30000 - Math.abs(score);
      if (stats.reason === 'hold') info.distance = 0;
      return info;
    }
  }
  function measure(ai, board, turn, classic, opening, result, context) {
    let score;
    if (result) score = result.winner ? (result.winner === 'red' ? 100000 : -100000) : 0;
    else if (opening && !context) score = ai.evaluate(board, 'red');
    else {
      // Even the sole safe move can be the start of a forced combination. Inspect
      // its continuation, without book shortcuts or any warm spectator state.
      if (context) {
        const move = ai.bestMove(board, turn, 60, context.history, {
          matchLimit: context.limit,
          nodes: 8192,
          analyze: true,
        });
        const result = fromSearch(board, turn, classic, move, ai.searchStats());
        if (result) return result;
      }
      score = ai.displayEval(board, turn);
    }
    return report(board, classic, score, undefined, 0, !!result);
  }
  return { fraction, measure, fromSearch };
})();
