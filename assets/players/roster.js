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
  const opus = Object.freeze({
    id: 'opus',
    name: 'Claude',
    edition: 'Opus 5.6',
    replayAlias: 'Opus 5.6',
    avatar: './assets/players/opus.webp',
  });
  const story = Object.freeze({
    id: 'story',
    name: '大肥鱼',
    edition: '剧情 AI · 持续迭代',
    replayAlias: '大肥鱼·长线',
    avatar: './assets/story-art/q-ai.webp',
  });
  const arena = Object.freeze([...list, opus, story]);
  let opusLoad;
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
    const p = arena.find((x) => x.id === key && x.id !== 'story');
    if (!p) throw Error('未知棋手');
    if (p.id === 'opus') {
      if (typeof createOpusChooser !== 'function') throw Error('Opus 选手模块尚未载入');
      const source = [
        createXiangqi.toString(),
        'const createOpusChooser=' + createOpusChooser.toString() + ';',
        "const chooseOpus=createOpusChooser(createXiangqi('?mode=kw'));",
        '(' + install.toString() + ')(' + JSON.stringify(p.id) + ',chooseOpus);',
      ].join('\n');
      return createBlobWorker(source);
    }
    return createBlobWorker(
      [
        createXiangqi.toString(),
        `(${install.toString()})(${JSON.stringify(p.id)},${p.choose.toString()});`,
      ].join('\n'),
    );
  }
  function prepare(key) {
    if (key !== 'opus' || typeof createOpusChooser === 'function') return Promise.resolve();
    if (!opusLoad) {
      opusLoad = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './assets/players/opus.js?v=contestant1';
        script.onload = () =>
          typeof createOpusChooser === 'function'
            ? resolve()
            : reject(Error('Opus 选手模块加载不完整'));
        script.onerror = () => reject(Error('Opus 选手模块载入失败'));
        document.head.append(script);
      }).catch((error) => {
        opusLoad = null;
        throw error;
      });
    }
    return opusLoad;
  }
  return Object.freeze({ list, arena, house, seats, get, worker, prepare, face });
})();
