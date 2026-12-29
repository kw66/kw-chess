// Awards store a first, replayable example. Never use puzzle previews,
// an AI action, an undo branch, or an estimated lead as proof of a win.
const Honors = (() => {
  const storageKey = 'kw.honors.v1';
  const cards = [
    ['relay', '马踏连营', '借子连跳至少三次', 'horse'],
    ['escort', '铁骑护送', '用车冲撞，推走已合体的兵卒', 'rook'],
    ['battery', '隔山点火', '让炮越过至少两枚炮架', 'cannon'],
    ['slice', '斜照双星', '一次仕士斜波击中两枚敌子', 'advisor'],
    ['tide', '一石千浪', '用相象震波击中两枚敌子', 'bishop'],
    ['chain', '星火相传', '引爆兵卒，触发第二轮爆炸', 'pawn'],
    ['growth', '王冠加冕', '用将帅吃子长层', 'king'],
    ['merge', '同心两翼', '手动合体，再拆层走子', 'fold'],
    ['classic', '旧日棋王', '按传统走法取胜', 'opening-duel'],
    ['rally', '绝地翻盘', '我方局势曾降至 20% 或以下，最终获胜', 'lamp'],
    ['eighth', '第八座奖杯', '赢下剧情第九局', 'promise'],
    ['first', '初破棋阵', '亲手解开一道残局', 'chalk'],
    ['perfect', '满天星', '十二道残局全部三星', 'midnight'],
  ];
  const names = Object.fromEntries(cards.map(([id, title]) => [id, title]));
  function saved() {
    let raw;
    try {
      raw = JSON.parse(localStorage.getItem(storageKey));
    } catch {}
    const data = {};
    for (const [id] of cards) {
      const r = raw?.[id];
      if (
        r &&
        typeof r.line === 'string' &&
        /^[0-9a-z]+$/.test(r.line) &&
        r.line.length % 8 === 0 &&
        r.line.length <= 64000 &&
        ['red', 'black'].includes(r.side) &&
        typeof r.query === 'string' &&
        /^mode=(classic|kw|mixed)(&[a-z]+=[a-z0-9_%]+)*$/i.test(r.query) &&
        Number.isInteger(r.ply) &&
        r.ply > 0 &&
        r.ply <= r.line.length / 8 &&
        Number.isInteger(r.day) &&
        r.day >= 0 &&
        r.day <= 10
      )
        data[id] = r;
    }
    const stars = Trials.count();
    if (stars) data.first = true;
    if (stars === 36) data.perfect = true;
    return data;
  }
  const count = () => Object.keys(saved()).length + ' / ' + cards.length;
  function detect(replay, day) {
    const { frames, side, moves, classic } = replay;
    const awards = {},
      merged = new Set();
    const mark = (k, n) => {
      awards[k] ??= n;
    };
    moves.forEach((m, i) => {
      if (m.side !== side || classic) return;
      const z = m.played,
        p = m.piece,
        s = m.skill,
        board = frames[i].board;
      if (s?.kind === 'merge') merged.add(p);
      const q = board[z.srcRow][z.srcCol];
      if (merged.has(p) && z.layers < q.layer && q.groups.length === 1 && p !== 'K') mark('merge', i + 1);
      if (!s) return;
      if (s.kind === 'grow') mark('growth', i + 1);
      if (s.kind === 'jump' && s.path?.length >= 4) mark('relay', i + 1);
      if (s.kind === 'charge') {
        const cargo = board[z.row][z.col];
        if (cargo?.type === 'P' && cargo.owner === side && cargo.groups.at(-1) > 1) {
          const after = frames[i + 1].board[z.row][z.col];
          if (!after || after.type !== 'P' || after.layer < cargo.layer) mark('escort', i + 1);
        }
      }
      if (s.kind === 'shoot' && s.power === 5) mark('battery', i + 1);
      if (s.kind === 'wave' && s.power >= 6) mark(p === 'A' ? 'slice' : 'tide', i + 1);
      if (s.kind === 'explode' && s.power === 6) mark('chain', i + 1);
    });
    const kings = frames
      .at(-1)
      .board.flat()
      .filter((p) => p?.type === 'K');
    if (moves.length && kings.length === 1 && kings[0].owner === side) {
      if (classic) mark('classic', moves.length);
      if (day === 9) mark('eighth', moves.length);
      const low = frames.findIndex(
        (f, i) => i > 0 && i < moves.length && (side === 'red' ? f.lastRedPct : 100 - f.lastRedPct) <= 20,
      );
      if (low > 0) mark('rally', low);
    }
    return awards;
  }
  function record(scene, stats, replay) {
    if (!stats?.reel || stats.reel.length !== stats.plies * 8) return [];
    const cfg = getMatchConfig({
      ...scene,
      handicapDisabled: stats.handicapDisabled ?? scene.handicapDisabled,
    });
    const query = gameRuleParams(cfg).toString(),
      side = cfg.playerSide,
      day = scene.practice ? 0 : scene.day;
    if (!replay) replay = MatchAlbum.rebuild(createXiangqi('?' + query), stats.reel, side);
    if (!replay || side !== replay.side) return [];
    const data = saved(),
      earned = [];
    for (const [id, ply] of Object.entries(detect(replay, day)))
      if (!data[id]) {
        data[id] = { query, day, side, line: stats.reel, ply };
        earned.push(names[id]);
      }
    if (earned.length) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch {
        return [];
      }
    }
    return earned;
  }
  function sync() {
    const target = app.querySelector('[data-honor-total]');
    if (target) target.textContent = count();
  }
  function note(scene, stats) {
    const list = record(scene, stats);
    const box = document.querySelector('.game-verdict');
    if (box && list.length) {
      box.dataset.honor = list.length === 1 ? list[0] : '新成就 × ' + list.length;
      box.title = '成就收藏 · ' + list.join('、');
    }
  }
  function replayAt(sheet, id, data) {
    if (!data) return;
    if (data === true) {
      sheet.close();
      Trials.open();
      return;
    }
    const replay = MatchAlbum.rebuild(createXiangqi('?' + data.query), data.line, data.side);
    if (!replay) return;
    const scroll = sheet.scrollTop;
    sheet.close();
    const review = showReview({ ...replay, day: data.day, practiceGame: data.day === 0, guest: data.guest, startPly: data.ply, keepsake: names[id] });
    review?.addEventListener('close', () => open(id, scroll), { once: true });
  }
  let migrated = false;
  function open(focus, scroll = 0) {
    // Older versions already kept the completed story lines.
    if (!migrated) {
      for (const day of Chronicle.days())
        record({ day, slot: day - 2 }, getMatchResultForDay(day), Chronicle.read(day));
      migrated = true;
      sync();
    }
    const data = saved(),
      book = Chronicle.notebook({ day: 11 });
    let text = book.habit;
    const h = book.focus;
    if (h) text += `第 ${h.day} 局第 ${h.ply} 手的「${h.label}」，她给画了个圈。`;
    const sheet = openSheet(
      '成就收藏 · ' + count(),
      `<section class="honor-room">
      <div class="fish-record">${SceneSound.face('机', h ? 'star' : 'wonder')}<div><b>大肥鱼的手记</b><p>${text || '她把棋谱本翻到第一页，给你的第一手棋留了个位置。'}</p></div>
       ${h ? ' <button data-journal>看这手' + icon('next') + '</button>' : ''}</div>
      <div class="badges">${cards
        .map(([id, title, rule, img], i) => {
          const done = data[id];
          const lesson = done ? '' : id === 'merge' ? 'stack' : PIECE_BY_KEY[img] ? img : '';
          const learn = lesson
            ? '<em>去练' + (lesson === 'stack' ? '合体' : PIECE_BY_KEY[lesson].title) + icon('next') + '</em>'
            : '';
          const src = './assets/story-art/q-' + (i < 7 ? 'jade-' : '') + img + '.webp';
          return `<button class="honor" data-medal="${id}" ${lesson ? `data-lesson="${lesson}"` : done ? '' : 'disabled'}>
          <img src="${src}" alt=""><span><b>${title}</b><span>${rule}</span>
          <small>${done ? icon('medal') + (done === true ? '查看关卡' : (done.day ? '第 ' + done.day + ' 局' : '自由对弈') + ' · 第 ' + done.ply + ' 手') + icon('next') : icon('lock') + '待解锁' + learn}</small></span></button>`;
        })
        .join('')}</div>
      <p>剧情和自由对弈结算后，点亮的成就会留下当时的棋谱。仅保存在本机。</p></section>`,
    );
    const journal = sheet.querySelector('[data-journal]');
    if (journal)
      journal.onclick = () => {
        const replay = Chronicle.read(h.day);
        if (replay) {
          sheet.close();
          showReview({ ...replay, startPly: h.ply })?.addEventListener('close', () => open(), { once: true });
        }
      };
    for (const button of sheet.querySelectorAll('[data-medal]:enabled')) {
      const { medal, lesson } = button.dataset;
      button.onclick = () => {
        if (!lesson) return replayAt(sheet, medal, data[medal]);
        const top = sheet.scrollTop;
        sheet.close();
        guide(lesson).addEventListener('close', () => {
          if (app.querySelector('.hall') && !app.querySelector('dialog[open]')) open(medal, top);
        }, { once: true });
      };
    }
    if (focus) {
      sheet.scrollTop = scroll;
      sheet.querySelector('[data-medal="' + focus + '"]')?.focus({ preventScroll: true });
    }
  }
  return { saved, record, note, detect, count, sync, open };
})();
