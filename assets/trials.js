// All puzzles are played under the same full-awakening rules. The first
// five also appear in the piece guide. The allowed trade is labelled in it.
const Trials = (() => {
  const extras = {
    fuse: {
      art: 'pawn',
      title: '借火引雷',
      team: '兵卒连爆',
      goal: '三手擒将',
      task: '让黑卒成为第二个爆点',
      men: [
        [7, 0, 'P'],
        [5, 1, 'P', 1, 'black'],
        [4, 9, 'K'],
      ],
      black: [5, 0],
      example: [1, 0, 3],
      clue: '爆炸不分敌我。想想怎样把黑卒也卷进来。',
      finish: '第一声引燃黑卒，第二声才是杀招。',
    },
    bridge: {
      art: 'horse',
      title: '凌空借力',
      team: '马借双桥',
      goal: '三手擒将',
      task: '用帅和仕给马搭桥',
      men: [
        [3, 3, 'A'],
        [5, 7, 'K'],
        [4, 9, 'H'],
      ],
      black: [5, 2],
      example: [14, 2, 23],
      clue: '先借帅，再借仕。直接点马这一手最后要到的格子。',
      finish: '一匹马，两座桥。只走两次，就从底线追进了九宫。',
    },
    returner: {
      art: 'bishop',
      title: '退一步海阔',
      team: '兵相封路',
      goal: '五手擒将',
      task: '用相的十字波打进九宫',
      men: [
        [2, 0, 'P'],
        [1, 5, 'B'],
        [4, 8, 'K'],
      ],
      black: [5, 1],
      example: [5, 3, 2, 0, 6],
      clue: '兵走到底也能回头。先让相过河，再想想哪里需要兵看住。',
      finish: '兵退一步，给相腾出了收尾的机会。',
    },
    battery: {
      art: 'cannon',
      title: '隔马架炮',
      team: '马炮合围',
      goal: '五手擒将',
      task: '让炮借红马越过九宫一侧',
      men: [
        [2, 2, 'H'],
        [0, 8, 'C'],
        [5, 8, 'K'],
      ],
      black: [3, 2],
      example: [13, 1, 26, 1, 27],
      clue: '过炮架后可以落在空位。红马先别走，它还有第二个用处。',
      finish: '炮借马过河，马借炮回身。两枚棋子都成了对方的跳板。',
    },
    monarch: {
      art: 'king',
      title: '以身为饵',
      team: '帅相接力',
      goal: '七手擒将',
      task: '先解除身边的威胁，再用相收尾',
      men: [
        [4, 5, 'B'],
        [4, 7, 'K'],
        [5, 7, 'A', 1, 'black'],
      ],
      black: [5, 2],
      example: [4, 0, 1, 0, 4, 0, 3],
      clue: '帅吃子也能长一层。有时静待黑将走进震波里，比急着追更好。',
      finish: '吃士、调帅、等将。相一落地，九宫里的退路就断了。',
    },
    twins: {
      art: 'bishop',
      title: '分象镇河',
      team: '双相拆层',
      goal: '九手擒将',
      task: '把合体的双相送过河',
      men: [
        [4, 7, 'K'],
        [0, 9, 'B', 2],
      ],
      black: [5, 0],
      example: [5, 0, 2, 2, 2, 4, 1, 2, 3],
      clue: '整叠能打得更远。到了对岸，再找机会让一枚相留下。',
      finish: '两枚相一进一退，原位留下的那一枚守住了相路。',
    },
    beacon: {
      art: 'cannon',
      title: '一线穿宫',
      team: '兵炮长途',
      goal: '十五手擒将',
      task: '把敌方底线的炮调回兵后方',
      men: [
        [4, 0, 'C'],
        [3, 7, 'K'],
        [4, 8, 'P'],
      ],
      black: [3, 0],
      example: [14, 1, 4, 1, 4, 1, 3, 1, 3, 1, 3, 2, 3, 0, 23],
      clue: '一开始，炮离敌将太近了。让它退回底线，把前线交给兵。',
      finish: '炮退回了自家底线。隔着赶来的小兵，它终于打到了黑将。',
    },
  };
  const list = [
    'bridge',
    'fuse',
    'horse',
    'battery',
    'returner',
    'monarch',
    'pawn',
    'advisor',
    'twins',
    'bishop',
    'beacon',
    'rook',
  ];
  const saveKey = 'kw.trials.v1';
  function stars() {
    let data;
    try {
      data = JSON.parse(localStorage.getItem(saveKey));
    } catch {}
    return Object.fromEntries(list.map((key) => [key, [1, 2, 3].includes(data?.[key]) ? data[key] : 0]));
  }
  function score(steps, ideal, help, shown) {
    return shown || steps > ideal + 4 ? 0 : steps > ideal ? 1 : help ? 2 : 3;
  }
  function earned(key, starsNow) {
    const prior = stars();
    if (!list.includes(key) || !starsNow || prior[key] >= starsNow) return;
    prior[key] = starsNow;
    try {
      localStorage.setItem(saveKey, JSON.stringify(prior));
    } catch {}
    sync();
    Honors.sync();
  }
  const count = () => Object.values(stars()).reduce((n, x) => n + x, 0);
  const badges = (n) =>
    `<span class="trial-stars" aria-label="${n} 星">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'lit' : ''}">★</i>`).join('')}</span>`;
  const problem = (k) => extras[k] || endgameStudies[k];
  function sync() {
    const total = app.querySelector('[data-trial-total]');
    if (total) total.textContent = '★ ' + count() + ' / 36';
  }
  function menu(sheet) {
    const saved = stars(),
      n = Object.values(saved).filter(Boolean).length;
    const extra = sheet.querySelector('.trial-atlas');
    extra.hidden = false;
    extra.innerHTML = `<div class="trial-banner"><div><b>七魂十二局</b><span>红先 · 双方各走一步算两手</span></div>
      <strong>★ ${count()} / 36</strong></div>
      <div class="trial-path">${list
        .map((id, i) => {
          const p = problem(id),
            locked = i > 0 && !saved[list[i - 1]],
            active = !locked && !saved[id];
          return `<button type="button" class="trial-tile ${active ? 'up-next' : ''}" data-study="${id}" ${locked ? 'disabled' : ''}>
         <img src="./assets/story-art/q-jade-${p.art || id}.webp" alt="">
         <span><small>第 ${i + 1} 关 · ${p.example.length} 手</small><b>${p.title}</b>${locked ? `<em>${icon('lock')}过第${i}关解锁</em>` : badges(saved[id])}</span></button>`;
        })
        .join('')}</div>
      <p>限步内独立完成得三星。用提示得两星，最多多走四手得一星。看完解法可重来挑战。</p>`;
    extra.querySelectorAll('[data-study]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!b.disabled) showConvoy({ entry: b, series: true });
        }),
    );
    sheet.querySelector('h2').textContent = '残局挑战 · 已过 ' + n + ' / ' + list.length + ' 关';
    sheet.setAttribute('aria-label', '残局挑战');
  }
  function open() {
    const sheet = openSheet('残局挑战', '<section class="trial-atlas"></section>');
    menu(sheet);
  }
  return { open, menu, earned, score, count, stars, badges, list, problem };
})();
