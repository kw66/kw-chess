// The score, hand notation and memories come from completed campaign games.
// Older save files have the same story route but no recorded moves.
const Chronicle = (() => {
  const places = {
    1: ['opening-duel','第一局 · 散场','八冠王和小鲸坐在棋盘两侧'],
    2: ['post','发送之前','八冠王的手指停在键盘上，小鲸从屏幕后探出头'],
    3: ['chalk','棋院门口','八冠王和两个孩子蹲在石板路上，用粉笔拆棋'],
    4: ['fold','还你一匹马','小鲸在掌心里托着一匹折纸小马'],
    5: ['interview','记者席','八冠王朝围上来的记者竖起一根手指'],
    6: ['club','换边','三个年轻棋手围着一块磁性棋盘拆棋'],
    7: ['lamp','最后一个位置','看台空了，八冠王手掌上立着那匹纸马'],
    8: ['midnight','第七缕光','月光下，小鲸从棋盒中轻轻牵起一缕金光'],
    9: ['promise','剩下六盘','朝阳照进来，八冠王与小鲸隔着棋盒碰拳'],
    10: ['final','加赛','棋手和小鲸隔着晨光相望，战马与青龙迎面相逢'],
  };
  function art(day) {
    const [name, place, alt] = places[day];
    return { name, place, src: './assets/story-art/q-' + name + '.webp', alt };
  }
  function passage(day, key) {
    const soul=PIECE_BY_KEY[key]?.title;
    switch (day) {
      case 2:
        return [
          {cue:'post'}, {cue:'send'},
          {cue:'appendix'},
          {cue:'reply'}, {cue:'winfair'},
        ];
      case 3:
        return [
          {cue:'chalk'},
          {cue:'chalkLine'},
          {cue:'side'}, {cue:'answer'},
          {cue:'switchLine'},
        ];
      case 4:
        return [
          {cue:'fold'}, {cue:'why'},
          {cue:'paper'},
          {cue:'debt'}, {cue:'lesson'},
          {cue:'foldBack'},
        ];
      case 5:
        return [
          {cue:'press'},
          {cue:'finger'},
          {cue:'fair'},
          {cue:'wish'},
        ];
      case 6:
        return [
          {cue:'turn'}, {cue:'otherSide'},
          {cue:'three'},
          {cue:'seat'}, {cue:'prove'},
          '「他们把照片发群里啦。你坐我那边，怎么连眉毛都跟我皱得一样？」',
        ];
      case 7: {
        const last=ALL_PIECE_KEYS.find(k=>!state.selected.slice(0,6).includes(k));
        const name=PIECE_BY_KEY[last]?.name||'棋子';
        return [
          {cue:'ear'},
          {cue:'empty'},
          `我把纸马的耳朵捋直，放到还没醒的${name}旁边。「明天我能不能赢，就看咱俩了。」`,
        ];
      }
      case 8:
        return [
          {cue:'passBox'},
          `最后一缕金光绕上她的指尖。是${soul}。从明天起，我俩的棋子就一模一样了。`,
          {cue:'night'}, {cue:'scared'}, {cue:'fear'}, {cue:'true'},
        ];
      case 9:
        return [
          {cue:'eight'}, {cue:'fist'},
          {cue:'promise'},
          {cue:'tomorrow'},
        ];
    }
  }
  // Retain at most one decoded game. A save contains just coordinates, action,
  // layers and score per ply. Each new match is replayed under its own setup.
  let memo;
  const summaries = new WeakMap();
  function signatureFor(day, result) {
    return JSON.stringify([day, state.selected.slice(0, day - 1), result.handicapDisabled]);
  }
  function read(day) {
    if (!Number.isInteger(day) || day < 1 || day > 10 || !isDayCompleted(day)) return null;
    const result = getMatchResultForDay(day);
    if (!result?.reel || typeof result.reel !== 'string' || result.reel.length !== 8 * result.plies)
      return null;
    const pieceKey = day >= 2 && day <= 8 ? state.selected[day - 2] : null;
    const signature = signatureFor(day, result);
    if (memo?.result === result && memo.line === result.reel && memo.signature === signature)
      return memo.replay;
    const config = getMatchConfig({ day, slot: day - 2, handicapDisabled: result.handicapDisabled });
    const rules = createXiangqi('?' + gameRuleParams(config).toString());
    const focus = Object.keys(TYPE_TO_PIECE_KEY).find((t) => TYPE_TO_PIECE_KEY[t] === pieceKey);
    const replay = MatchAlbum.rebuild(rules, result.reel, config.playerSide, focus);
    if (replay) replay.day = day;
    memo = { signature, result, line: result.reel, replay };
    const summary = replay
      ? { count: replay.moves.length, side: replay.side, highlight: replay.highlight }
      : null;
    summaries.set(result, { signature, line: result.reel, summary });
    return replay;
  }
  function response(day, h) {
    if (!h) return '这盘棋，给我再摆一遍吧。';
    if (day === 1 && getDayWinner(1) === 'player') return '这一手，我想再接一次。';
    if (day === 1 && getDayWinner(1) === 'draw') return '要是从这里换一步，还会是和棋吗？';
    if (day === 1) return '我把棋摆好了。我们从这一步再来？';
    if (day === 9) return '这盘多留一份棋谱吧。我要带回去给他们看。';
    if (day === 10) return '再少一枚棋魂，你还会这么下吗？';
    const name = PIECE_BY_KEY[state.selected[day - 2]]?.title;
    if (!h.own) return name + '这次没出手。我想先看这一步。';
    if (!h.skill) return '这步我认得。' + name + '还留了什么绝招？';
    return (
      {
        charge: '我光盯着车了，谁知道它还带了乘客！',
        explode: '欸，等等！我要倒回去数数响了几声。',
        jump: h.skill.path ? '原来还能踩着它拐弯！' : '这马怎么跑到那儿去的？再看一次！',
        merge: '合到一起，下一步能拆开走吗？',
        stack: name === '兵魂' ? '两顶小头盔，怎么只听见一个脚步声？' : '我还在数棋子，你就把它们摞起来了。',
        grow: '这顶王冠又紧了吧？',
        diagonal: '这条斜线，我也要走一遍！',
        wave: '等会儿，让我看看落点旁边的棋子。',
        cross: '我在河这边等它，没想到它真过来了。',
        leave: '我得把九宫外面也画进棋谱了。',
        shoot: '这排炮架，能借我摆一遍吗？',
        back: '兵还能回头？这步得圈起来！',
        side: '还没过河就能横着走啦？',
        split: '咦，原地怎么还有棋子？',
      }[h.skill.kind] || '刚才这一步，我想再看一遍。'
    );
  }
  function card(day) {
    const reel = read(day);
    if (!reel) return '';
    const h = reel.highlight;
    const title = h ? `第 ${h.ply} 手 · ${h.move.label}` : '开局 · 红方先行';
    return `<button type="button" class="reel-card" data-action="read-game" data-day="${day}">
      ${SceneSound.face('机', h?.skill ? 'wonder' : 'smile')}
      <span><strong>${title}</strong><span>${response(day, h)}</span></span>
      <b>${icon('review')}复盘</b>
    </button>`;
  }
  function learned(scene) {
    const key = state.selected[scene.slot - 1];
    if (!key) return SceneSound.quote(scene);
    const title = PIECE_BY_KEY[key].title;
    const h = read(scene.day - 1)?.highlight;
    const note =
      h?.own && h.skill
        ? `我的${title}也醒了。昨天第 ${h.ply} 手，换我来走会怎样？`
        : `昨天你选了${title}。今天，它也能替我出场了。`;
    return `<blockquote class="learned">${SceneSound.face('机', 'smile')}<span>${note}</span></blockquote>`;
  }
  function summary(day) {
    const result = getMatchResultForDay(day);
    if (!result?.reel || result.reel.length !== 8 * result.plies) return null;
    const known = summaries.get(result);
    if (!known || known.line !== result.reel || known.signature !== signatureFor(day, result)) read(day);
    return summaries.get(result)?.summary;
  }
  function days() {
    const available = getDayWinner(1) === 'player' ? [1] : state.completedDays;
    return [...new Set(available)].filter((day) => summary(day)).sort((a, b) => a - b);
  }
  function shelfButton() {
    return `<button type="button" class="shelf-open" data-action="reel-shelf">${icon('review')}棋谱册</button>`;
  }
  function shelf(button, focus) {
    const saved = days();
    if (!saved.length) return;
    button?.closest('dialog')?.close();
    SceneSound.stop();
    const items = [...saved].reverse().map((day) => {
      const { count, side, highlight } = summary(day);
      const thumb = art(day),
        winner = getDayWinner(day);
      const title =
        day === 1
          ? '旧棋对决'
          : day === 9
            ? '全魂对决'
            : day === 10
              ? '让魂挑战'
              : PIECE_BY_KEY[state.selected[day - 2]]?.actTitle;
      const tag = winner === 'draw' ? '和' : winner === 'player' ? '胜' : '负';
      const feat = highlight?.skill?.name || highlight?.move.label || '开局';
      return `<button class="reel-item" data-action="read-game" data-day="${day}">
        <span class="reel-photo"><img src="${thumb.src}" alt=""><i class="${winner}">${tag}</i></span>
        <span class="reel-label"><small>第 ${day} 局　${side === 'red' ? '执红' : '执黑'} · ${count} 手</small>
          <strong>${title}</strong>
          <span>${highlight ? '第 ' + highlight.ply + ' 手 · ' : ''}${feat}</span>
        </span>${icon('next')}
      </button>`;
    });
    const el = openSheet('棋谱册', `<div class="reel-shelf">${items.join('')}</div>`);
    el.querySelector('.sheet-head h2').insertAdjacentHTML(
      'beforeend',
      '<small>共 ' + saved.length + ' 局</small>',
    );
    const index = focus || saved[saved.length - 1];
    el.querySelector('[data-day="' + index + '"]')?.focus();
  }
  function open(day, button) {
    const saved = read(day);
    if (!saved) return;
    const fromShelf = button?.closest('.reel-shelf');
    if (fromShelf) button.closest('dialog').close();
    SceneSound.stop();
    const sheet = showReview(saved);
    if (fromShelf && sheet) sheet.addEventListener('close', () => shelf(null, day), { once: true });
  }
  return { art, passage, read, card, open, learned, response, days, shelfButton, shelf };
})();
