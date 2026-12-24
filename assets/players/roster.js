// Only fixed, reviewed browser entries are callable. A replay never provides code or a URL.
const ChessRoster = (() => {
  const house = Object.freeze({ id: 'house', name: '弈衡', avatar: './assets/story-art/q-jade-king.webp' });
  const list = Object.freeze(
    [
      { id: 'astra', name: 'GPT', edition: '6.3 Astra', choose: chooseAstra },
      { id: 'deepseek', name: 'DeepSeek', edition: 'V4.1 Flash 1214', choose: chooseDeepSeek },
      { id: 'doubao', name: '豆包', edition: 'Seed Evolving', choose: chooseDoubao },
    ].map((p) => Object.freeze({ ...p, avatar: `./assets/players/${p.id}.webp` })),
  );
  const story = Object.freeze({
    id: 'story',
    name: '大肥鱼',
    edition: '剧情 · 七魂全开',
    avatar: './assets/story-art/q-ai.webp',
  });
  const arena = Object.freeze([...list, story]);
  const seats = (a, b) => (a.name === b.name ? [a.name + ' 甲', b.name + ' 乙'] : [a.name, b.name]);
  const get = (id) => list.find((p) => p.id === id);
  function face(player) {
    return `<picture class="cast-face chess-avatar" data-player-id="${player.id}"><img src="${player.avatar}" alt=""></picture>`;
  }
  // The worker gets just the rules and the selected entry, with a fresh search
  // for each move. Only moves made at this board go into the player's history.
  function install(key, choose) {
    const rules = createXiangqi('?mode=kw');
    self.onmessage = ({ data }) => {
      const { kind, id, board, turn, played, time, until } = data;
      if (kind !== 'play') return;
      try {
        const start = Date.now();
        const deadline = Math.min(start + time, until || Infinity);
        if (!Array.isArray(played) || !(deadline > start)) throw Error('棋局数据不完整或已超时');
        const choices = rules.genAll(board, turn);
        const decision = choose(
          { mode: 'kw', timeout: time, deadline, turn, board, history: played, choices },
          rules,
        );
        const move = Number.isInteger(decision?.index) && choices[decision.index];
        if (!move) throw Error('无效着法');
        postMessage({ kind, id, move, stats: { reason: 'guest', player: key, elapsed: Date.now() - start } });
      } catch {
        postMessage({ kind: 'failed', id });
      }
    };
  }
  function worker(key) {
    const p = get(key);
    if (!p) throw Error('未知棋手');
    return createBlobWorker(
      [
        createXiangqi.toString(),
        `(${install.toString()})(${JSON.stringify(p.id)},${p.choose.toString()});`,
      ].join('\n'),
    );
  }
  return Object.freeze({ list, arena, house, seats, get, worker, face });
})();
