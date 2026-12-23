// The score, hand notation and memories come from completed campaign games.
// Older save files have the same story route but no recorded moves.
const Chronicle = (() => {
  const places = {
    1: ['opening-duel','第一局 · 散场','八冠王和大肥鱼坐在棋盘两侧'],
    2: ['post','屏幕一角','八冠王的手指停在键盘上，大肥鱼从屏幕后探出头'],
    3: ['chalk','棋院门口','八冠王和两个孩子蹲在石板路上，用粉笔拆棋'],
    4: ['fold','纸马里的棋谱','大肥鱼在掌心里托着一匹折纸小马'],
    5: ['interview','记者席','八冠王朝围上来的记者竖起一根手指'],
    6: ['club','换一边想','三个年轻棋手围着一块磁性棋盘拆棋'],
    7: ['lamp','最后一枚','看台空了，八冠王手掌上立着那匹纸马'],
    8: ['midnight','第七缕光','月光下，大肥鱼从棋盒中轻轻牵起一缕金光'],
    9: ['promise','第八胜','朝阳照进来，八冠王与大肥鱼隔着棋盒碰拳'],
    10: ['final','加赛','棋手和大肥鱼隔着晨光相望，战马与青龙迎面相逢'],
  };
  function art(day) {
    const [name, place, alt] = places[day];
    return { name, place, src: './assets/story-art/q-' + name + '.webp', alt };
  }
  // Only the new soul and the remaining one vary with the chosen route.
  function passage(day, key) {
    const soul = PIECE_BY_KEY[key]?.title;
    switch (day) {
      case 2:
        return [
          { cue: 'cheers' }, { cue: 'log' },
          `「第 2 局棋谱已收录。正在学习${soul}。」`,
        ];
      case 3:
        return [{ cue: 'chalk' }, { cue: 'kids' }, { cue: 'outrun' }];
      case 4:
        return [{ cue: 'fold' }, { cue: 'threats' }, { cue: 'anticipate' }];
      case 5:
        return [{ cue: 'press' }, { cue: 'fair' }];
      case 6:
        return [{ cue: 'lights' }, { cue: 'turn' }, { cue: 'reverse' }];
      case 7: {
        const last = ALL_PIECE_KEYS.find(k => !state.selected.slice(0, 6).includes(k));
        return [
          { cue: 'stands' },
          `纸上最后一处空白，你留给了唯一还没醒的${PIECE_BY_KEY[last].name}。`,
        ];
      }
      case 8:
        return [
          { cue: 'oneLeft' },
          `午夜，${soul}在大肥鱼的棋盘上亮了起来。你摸了摸棋盒，里面已经空了。`,
          { cue: 'caught' },
        ];
      case 9:
        return [{ cue: 'clock' }, { cue: 'fist' }, { cue: 'newMove' }];
    }
    return [];
  }
  // Retain at most one decoded game. A save contains just coordinates, action,
  // layers and score per ply. Each new match is replayed under its own setup.
  let memo;
  const summaries = new WeakMap();
  function signatureFor(day, result) {
    return JSON.stringify([day, state.selected.slice(0, day - 1), result.handicapDisabled]);
  }
  // Only completed earlier chapters inform the next scene. Never inspect
  // a later branch or count moves played by the opponent as the player's.
  function collect(moves,side){
    const own=moves.filter(m=>m.side===side);
    const notes={};
    moves.forEach((m,i)=>{
      if(m.side!==side||!m.skill)return;
      let technique=m.skill.kind;
      if(technique==='jump')technique=m.skill.path?'relay':m.skill.leg?'leg':'straight';
      if(technique==='explode'&&m.skill.power===6)technique='chain';
      if(technique==='shoot'&&m.skill.power===5)technique='battery';
      if(technique==='charge'&&m.skill.power===6)technique='ride';
      const key=m.piece+':'+technique;
      const row=notes[key]??={ply:i+1,label:m.label,name:m.skill.name,piece:m.piece,count:0};
      row.count++;
    });
    return {notes,first:own[0]?.piece};
  }
  function notebook(scene){
    const memory=new Map(),starts={},hits={};
    if(!scene?.day||scene.practice)return {memory};
    for(const day of days()){
      if(day>=scene.day)continue;
      const {notes,first}=summary(day).book;
      if(first)starts[first]=(starts[first]||0)+1;
      for(const [key,note] of Object.entries(notes)){
        hits[key]=(hits[key]||0)+note.count;
        memory.set(key,{...note,day});
      }
    }
    const best=table=>Object.keys(table).sort((a,b)=>table[b]-table[a])[0];
    const code=best(hits),first=best(starts),focus=memory.get(code);
    const habit=first&&starts[first]>1?`你有 ${starts[first]} 局，第一手都动了${PIECE_BY_KEY[TYPE_TO_PIECE_KEY[first]].name}。`:'';
    return {memory,focus,habit,total:hits[code]||0};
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
    if (replay) {
      replay.day = day;
      if (Number.isInteger(result.openingRedPct))
        replay.frames[0].lastRedPct = Math.max(1,Math.min(99,result.openingRedPct));
    }
    memo = { signature, result, line: result.reel, replay };
    const summary = replay
      ? { count: replay.moves.length, side: replay.side, highlight: replay.highlight, book:collect(replay.moves,replay.side) }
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
    const book=notebook(scene);
    const note =
      h?.own && h.skill
        ? `第 ${h.ply} 手，${h.move.label}。我把这一页折了个角。今天，轮到我的${title}了。`
        : book.habit ? book.habit+`这回，我会盯着它的。`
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
  return { art, passage, read, collect, notebook, card, open, learned, response, days, shelfButton, shelf };
})();
