// Exhibition matches and read-only replay of local tournament files.
function loadExhibitionAssets(mode = 'kw', analysisOnly = false) {
  return loadSearchAssets(mode, analysisOnly);
}
// A replay and a practice copy use the same checked sequence of canonical moves.
function readDuelRecord(data) {
  if (
    data.format !== 'kw-duel-1' ||
    !['kw', 'classic'].includes(data.mode) ||
    data.players?.length !== 2 ||
    !data.players.every((s) => typeof s === 'string' && s.length <= 48) ||
    ![1, 2].includes(data.games?.length)
  )
    throw Error();
  const legacyReplay = data.rules === undefined || data.rules === 'legacy';
  const rules = createXiangqi('?mode=' + data.mode, {
    legacyReplay,
    priorSeason: data.rules === 'skill-rounds-1',
  });
  if (!legacyReplay && data.rules !== rules.rulesVersion) throw Error();
  const loaded = data.games.map((g, i) => {
    if (g.red !== i || g.black !== 1 - i || !Array.isArray(g.moves) || g.moves.length > rules.matchLimit)
      throw Error();
    const match = createMatch(rules);
    for (const move of g.moves) {
      const index = findMoveIndex(match.choices(), move);
      if (index < 0) throw Error();
      match.play(index);
    }
    if (!match.result && ['超时', '非法着法', '程序错误'].includes(g.result?.reason))
      match.lose(g.result.reason);
    if (
      (g.result?.winner ?? null) !== (match.result?.winner ?? null) ||
      g.result?.reason !== match.result?.reason ||
      g.result?.explosionRound !== match.result?.explosionRound
    )
      throw Error();
    return match;
  });
  if (loaded.length === 2 && !loaded[0].result) throw Error();
  const points = matchScores(loaded.map((m, i) => m.record(i, 1 - i)));
  if (
    data.scores !== undefined &&
    (!Array.isArray(data.scores) ||
      data.scores.length !== 2 ||
      !data.scores.every((s, i) => s === points[i]))
  )
    throw Error();
  const extra = {};
  if (data.timeout !== undefined) {
    if (!Number.isSafeInteger(data.timeout) || data.timeout < 1) throw Error();
    extra.timeout = data.timeout;
  }
  if (data.training === true) {
    if (loaded.length !== 1) throw Error();
    extra.training = true;
    if (data.practice) extra.practice = TrainingRoom.recordDetails(data.mode,loaded[0].moves.length,data.practice);
  }
  if (data.openingPlies !== undefined) {
    const n = data.openingPlies;
    if (
      !Number.isSafeInteger(n) ||
      n < 0 ||
      n % 2 ||
      loaded.some(
        (m) =>
          m.moves.length < n ||
          JSON.stringify(m.moves.slice(0, n)) !== JSON.stringify(loaded[0].moves.slice(0, n)),
      )
    )
      throw Error();
    extra.openingPlies = n;
  }
  if (data.clocks !== undefined) {
    const clocks = data.clocks;
    if (!Array.isArray(clocks) || clocks.length !== loaded.length || !extra.timeout) throw Error();
    for (const [i, a] of clocks.entries()) {
      const m = loaded[i],
        reason = m.result?.reason;
      const fault = ['超时', '程序错误', '非法着法'].includes(reason);
      if (
        !Array.isArray(a) ||
        a.length !== m.moves.length - (extra.openingPlies || 0) + Number(fault) ||
        (reason === '超时' && a.at(-1) < extra.timeout) ||
        a.some(
          (t, j) =>
            !Number.isFinite(t) ||
            t < 0 ||
            (t > extra.timeout && !(reason === '超时' && j === a.length - 1)),
        )
      )
        throw Error();
    }
    extra.clocks = clocks;
  }
  // Only old practice exports used the built-in seat name. Keep tournament names intact.
  const players = extra.training
    ? data.players.map(name => name === '弈衡' ? ChessRoster.story.name : name)
    : data.players;
  return {rules, loaded, extra, players};
}

function showArena() {
  SceneSound.enter(null, true);
  const roster = ChessRoster.arena;
  const lineup = [roster[0], roster[1]];
  const card = (player) => `<div class="player-card" data-id="${player.id}">
    ${ChessRoster.face(player)}
    <strong>${player.name}</strong><small>${player.edition}</small>
    <div class="take-side">${['执红', '执黑']
      .map((label, i) => `<button data-side="${i}" aria-label="${player.name} ${label}">${label}</button>`)
      .join('')}</div>
  </div>`;
  app.innerHTML = `<main class="arena shell is-playing">
    <header class="mast"><button class="back" id="leave">${icon('back')}首页</button>
      <strong>AI 棋圣争霸赛</strong>${toolsBar(true)}</header>
    <div class="arena-grid">
      <div class="theater">
        <div class="board-port">
        <div class="board-pending" role="status"><b>棋</b><span>正在布棋</span></div>
        <iframe data-sound-board title="比赛棋盘" tabindex="-1" src="./index-legacy.html?spectate&mode=kw&ui=training1"></iframe>
        </div>
        <div class="transport">
          <button id="prev" aria-label="上一手">${icon('back')}上一手</button>
          <button id="playback" aria-label="自动复盘">播放</button>
          <div class="arena-seek">
            <div id="seek-label"><span></span><b></b></div>
            <input id="seek" type="range" aria-label="复盘进度" aria-describedby="seek-label" min="0" max="0" value="0">
          </div>
          <button id="next" aria-label="下一手">${icon('next')}下一手</button>
        </div>
      </div>
      <aside>
        <div class="arena-heading">${icon('crown')}<span id="phase">双局表演赛</span><small id="mode">七魂全开</small></div>
        <div class="vs" aria-label="选择两位棋手">
          ${roster.map(card).join('')}
          <div id="pairing" aria-live="polite"></div>
          <fieldset class="arena-clock">
            <legend>每手用时</legend>
            <div><button type="button" aria-pressed="false" data-ms="500">0.5 秒</button><button type="button" aria-pressed="false" data-ms="1000">1 秒</button><button type="button" aria-pressed="true" data-ms="2000">2 秒</button><button type="button" aria-pressed="false" data-ms="3000">3 秒</button><button type="button" aria-pressed="false" data-ms="5000">5 秒</button></div>
          </fieldset>
        </div>
        <div class="duel">
          <div class="seat"><div class="seat-face"></div><b id="sideA"></b><span id="nameA"></span></div>
          <strong id="score" aria-label="比赛总分"></strong>
          <div class="seat"><div class="seat-face"></div><b id="sideB"></b><span id="nameB"></span></div>
        </div>
        <div class="games"><button id="g0">第一局</button><button id="g1">第二局</button><span id="ply"></span></div>
        <div id="verdict" role="status"></div>
        <section class="booth-meter" aria-label="胜和负预测与红方得分率">
          <div class="meter-keys" title="按同等棋力估计当前局面，未计入两位棋手的个人实力。">
            <b class="red-odds">红胜 <span></span></b><b class="draw-odds">和棋 <span></span></b><b class="black-odds"><span></span> 黑胜</b>
          </div>
          <div class="booth-bar" aria-hidden="true"><i></i><em></em></div>
          <small class="meter-quick" hidden></small>
          <div class="chart-line">
            <svg viewBox="0 0 280 54" preserveAspectRatio="none" aria-label="红方得分率曲线，和棋计半，点选可回看">
              <defs><linearGradient id="odds-tint" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#be4d23" stop-opacity=".35"/><stop offset="1" stop-color="#f4b451" stop-opacity=".04"/></linearGradient></defs>
              <path d="M0 27 H280" fill="none" stroke="#b9a984" stroke-dasharray="4 4"/>
              <polygon fill="url(#odds-tint)"/>
              <polyline fill="none" stroke="#a53b23" stroke-width="2" stroke-linejoin="round"/>
              <line y1="0" y2="54" stroke="#215548"/><circle r="3.7" stroke="#fff9df" stroke-width="1.6" fill="#9e341d"/>
            </svg>
            <button id="turning">最大转折</button>
          </div>
          <small class="meter-note">曲线显示红方得分率，和棋计半。</small>
        </section>
        <section class="desk" aria-label="豆包解说">
          <div class="desk-top">
            <button id="repeat-booth" title="重听这一手" aria-label="重听这一手">${SceneSound.face('裁', 'smile')}${icon('sound')}</button>
            <div><strong>豆包解说</strong><small id="swing"></small></div>
            <button id="study" title="暂停比赛，分别深算落子前后的局面" hidden>深算这手</button>
            <select id="narrate" aria-label="解说声音">
              <option value="talk">现场解说</option><option value="moves">只报棋谱</option><option value="silent">静音解说</option>
            </select>
          </div>
          <div class="desk-text" aria-live="polite"><b id="spoken"></b><p id="reason"></p></div>
          <div id="study-note" role="status"></div>
        </section>
        <ol id="moves" aria-label="最近着法"></ol>
        <div id="match-load" role="status" hidden></div>
        <div class="contest-controls"><button class="action" id="run">开始比赛</button><button id="fresh">${icon('restart')}重新配对</button></div>
        <div class="contest-controls"><button id="kit">${icon('load')}下载参赛包</button><button id="train-here" hidden>${icon('training')}从这里练</button><button id="save">${icon('load')}导出棋谱</button><button id="load">${icon('upload')}导入复盘</button>
          <input type="file" accept=".json" hidden></div>
      </aside>
    </div>
  </main>`;
  const root = app.querySelector('.arena'),
    $ = (s) => root.querySelector(s);
  let engine,
    matches,
    players,
    running = false,
    view = 0,
    cursor = 0,
    timer,
    version = 0,
    replay = false;
  let playing = false,
    replayInfo = null;
  const frame = $('iframe');
  const seatName = (i) => ChessRoster.seats({ name: players[0] }, { name: players[1] })[i];
  let boardMode = '',
    boardTimer,
    boardFailed = false,
    queued = false;
  const availability = new Map();
  function prepareSeats(retry = false) {
    // Only fetch the two selected engines. In a mirror match the download
    // is shared, but the two workers and their clocks remain independent.
    for (const player of lineup) {
      const key = player.id;
      if (availability.has(key) && !(retry && availability.get(key) === 'error')) continue;
      availability.set(key, 'loading');
      const ready = key === 'story'
        ? Promise.all([loadExhibitionAssets('kw'), loadCampaignParts('kw')])
        : ChessRoster.prepare(key);
      ready.then(() => {
        availability.set(key, 'ready');
        readiness();
      }, () => {
        availability.set(key, 'error');
        readiness();
      });
    }
  }
  function readiness() {
    if (!root.isConnected || replay || seated) return;
    const failed = lineup.find(p => availability.get(p.id) === 'error');
    const pending = lineup.find(p => availability.get(p.id) !== 'ready');
    const broken = boardFailed || loadError || failed;
    const waiting = !boardMode ? '正在布棋'
      : !analysis.has(engine) ? '正在准备局势分析'
      : pending ? pending.name + ' 正在入席' : '';
    if (broken) queued = false;
    const note = $('#match-load');
    note.textContent = failed ? failed.name + ' 未能入席，请重试' : broken ? '载入中断，请重试' : waiting;
    note.hidden = !broken && !waiting;
    buttonLabel(
      $('#run'),
      broken ? 'restart' : queued ? 'pause' : 'play',
      broken ? '重新载入' : queued ? '取消开赛' : '开始比赛',
    );
    if (!waiting && !broken && queued) {
      queued = false;
      $('#run').click();
    }
  }
  function awaitBoard() {
    clearTimeout(boardTimer);
    boardMode = '';
    boardFailed = false;
    $('.board-pending').hidden = false;
    $('.board-pending span').textContent = '正在布棋';
    boardTimer = setTimeout(() => {
      if (!root.isConnected || boardMode) return;
      boardFailed = true;
      $('.board-pending span').textContent = '棋盘加载较慢';
      readiness();
    }, 15000);
  }
  function onBoardReady(event) {
    if (
      event.source !== frame.contentWindow ||
      event.data?.type !== 'game-ready' ||
      event.data.mode !== engine?._MODE
    )
      return;
    clearTimeout(boardTimer);
    boardMode = event.data.mode;
    boardFailed = false;
    boardAtCursor();
    $('.board-pending').hidden = true;
    readiness();
  }
  window.addEventListener('message', onBoardReady);
  awaitBoard();
  let sweep = 0,
    studyTimer,
    studyStatus = '';
  const workers = new Map(),
    analysis = new WeakMap(),
    clocks = new WeakMap();
  let moveMs = 2000;
  const STUDY_MS = 3000;
  $('.arena-clock').onclick = event => {
    const option = event.target.closest('button[data-ms]');
    if (!option || seated || replay) return;
    moveMs = Number(option.dataset.ms);
    for (const btn of $('.arena-clock').querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', String(btn === option));
    }
    draw();
  };
  let watchdog,
    seated = false;
  let current = null,
    loadError = false;
  const voice = $('#narrate');
  const choice = localStorage.getItem('kw_booth');
  if (['talk', 'moves', 'silent'].includes(choice)) voice.value = choice;
  else if (SceneSound.setting === 'off') voice.value = 'silent';
  const plot = $('.chart-line svg');
  function fillChart(m, get) {
    clearTimeout(sweep);
    // A complete import can have 200 moves. Analyse the visible pair first,
    // then fill the remaining chart in short slices without blocking navigation.
    function chunk() {
      if (!root.isConnected || root.hidden || matches[view] !== m || analysis.get(engine) !== get) return;
      const start = performance.now();
      let row = get(m, cursor);
      while (!row.complete && performance.now() - start < 12) row = get(m, row.next);
      if (row.complete) drawDesk();
      else {
        $('.meter-note').textContent = '正在复核棋谱 · ' + (row.next - 1) + ' / ' + m.moves.length + ' 手';
        sweep = setTimeout(chunk, 8);
      }
    }
    sweep = setTimeout(chunk, 10);
  }
  function analyze(rules) {
    if (rules.rulesVersion !== 'skill-rounds-2') return;
    loadExhibitionAssets(rules._MODE, true)
      .then(async () => {
        if (!root.isConnected || engine !== rules) return;
        const neutral = rules.createAI();
        await neutral.prepareAnalysis();
        if (!root.isConnected || engine !== rules) return;
        analysis.set(rules, ArenaDesk.scores(rules, neutral));
        drawDesk();
        readiness();
      })
      .catch(() => {
        if (root.isConnected && engine === rules) {
          loadError = true;
          readiness();
          $('.meter-note').textContent = '局势分析未能载入';
        }
      });
  }
  function drawMeter(values, match, complete, reports, studied) {
    const red = values[cursor],
      swing = ArenaDesk.swing(values, match.result, reports);
    const odds = reports[cursor]?.wdl;
    for (const side of ['red', 'draw', 'black']) {
      $('.' + side + '-odds span').textContent = odds ? odds[side] + '%' : '—';
    }
    $('.booth-bar i').style.width = (odds?.red ?? 0) + '%';
    $('.booth-bar em').style.width = (odds?.draw ?? 0) + '%';
    $('.booth-bar').hidden = !odds;
    $('.chart-line').hidden = !complete || values.length <= 1;
    const here = reports[cursor];
    const quick = here?.quick;
    const compare = $('.meter-quick');
    compare.hidden = !quick;
    compare.textContent = quick
      ? (quick.depth ? `快算 ${quick.depth} 手` : '初估') +
        `　红胜 ${quick.wdl.red}%　和棋 ${quick.wdl.draw}%　黑胜 ${quick.wdl.black}%`
      : '';
    const estimate =
      match.result && cursor === match.moves.length
        ? '终局 · ' + match.result.reason
        : Math.abs(here?.score) >= 29000
          ? (here.score > 0 ? '红' : '黑') + '方有连续杀棋机会'
          : here?.depth
            ? (studied?.has(cursor) || studied?.has(cursor + 1) ? '深算' : here.rawScore != null ? '多层快算' : '快算') +
              ' ' +
              here.depth +
              ' 手 · ' +
              (!cursor && here.best
                ? '引擎首选「' + ArenaDesk.label(ArenaDesk.at(match, 0), here.best) + '」'
                : '和棋计半')
            : '局面估分 · 和棋计半';
    $('.meter-note').textContent =
      red != null
        ? reports[cursor]?.distance === 0
          ? '残局库 · 双方均可守和'
          : reports[cursor]?.distance
            ? '残局库 · ' + (red > 50 ? '红' : '黑') + '方可在 ' + reports[cursor].distance + ' 手内取胜'
            : estimate
        : engine.rulesVersion !== 'skill-rounds-2'
          ? '旧版规则棋谱，仅回放着法。'
          : loadError
            ? '局势分析未能载入'
            : '正在估算局势…';
    if (red != null) {
      const note = $('.meter-note');
      note.textContent = '红方得分率 ' + red + '%　' + note.textContent;
      note.title = '红方得分率等于红胜概率加一半和棋概率。曲线和加减点数均按红方得分率计算。' +
        (here?.rawScore != null ? '多层快算综合同一局面最近三层的搜索结果。' : '');
    }
    if (!complete || values.length < 2) return;
    const x = (i) => 3 + (274 * i) / (values.length - 1),
      y = (i) => 50 - 0.46 * values[i];
    const points = values.map((_, i) => x(i) + ',' + y(i)).join(' ');
    plot.querySelector('polygon').setAttribute('points', '3,54 ' + points + ' 277,54');
    plot.querySelector('polyline').setAttribute('points', points);
    for (const a of ['x1', 'x2']) plot.querySelector('line').setAttribute(a, x(cursor));
    plot.querySelector('circle').setAttribute('cx', x(cursor));
    plot.querySelector('circle').setAttribute('cy', y(cursor));
    $('#turning').disabled = !swing;
    const phase = Math.abs(reports?.[swing]?.score) >= 29000 ? '杀机' : '转折';
    $('#turning').textContent = swing ? phase + ' · 第 ' + swing + ' 手' : '暂无转折';
    $('#turning').dataset.at = swing;
  }
  function describeTime(i) {
    const imported = recordedTime(i);
    if (imported) return imported;
    const stats = clocks.get(matches[view])?.[i - 1];
    if (!stats) return '';
    const why = {
      book: '开局库',
      capture: '一步胜',
      only: '唯一安全着',
      proof: '短杀',
      palace: '残局库',
      endgame: '残局库',
      hold: '残局库 · 守和',
      limit: '末手',
      'forced-loss': '无安全着',
    }[stats.reason];
    const time = stats.elapsed < 1000 ? stats.elapsed + 'ms' : (stats.elapsed / 1000).toFixed(1) + 's';
    return [why || (stats.depth ? stats.depth + ' 层' : ''), time].filter(Boolean).join(' · ');
  }
  function drawDesk(trace) {
    if (root.hidden) return;
    const m = matches[view];
    const get = analysis.get(engine),
      result = get?.(m, cursor);
    const values = result?.values || [];
    drawMeter(values, m, result?.complete, result?.reports || [], result?.studied);
    if (result && !result.complete) fillChart(m, get);
    current = ArenaDesk.inspect(engine, m, cursor, values, view, trace);
    const final = m.result && cursor === m.moves.length;
    const delta = current.delta;
    $('#swing').textContent = final
      ? '终局'
      : delta == null
        ? ''
        : delta === 0
          ? '较上手持平'
          : '红方得分率 ' + (delta > 0 ? '+' : '−') + Math.abs(delta) + '点';
    $('#swing').dataset.up = String(delta > 0);
    // Do not repeat a stock reaction every other move. The visible headline
    // always follows the actual take, including the fallback to notation.
    const recent = spokenAt.get(view + ':' + current.line);
    if (current.label && (voice.value === 'moves' || (cursor > recent && cursor - recent < 6))) {
      current.line = null;
      current.quote = current.title.replace(' · ', '，') + '。';
    }
    $('#spoken').textContent = current.quote;
    const studied = result?.studied.has(cursor);
    $('#study').hidden = !result || !cursor || !!final || !window.Worker;
    $('#study').disabled = workers.has('study');
    $('#study').textContent = workers.has('study') ? '分析中…' : studied ? '重新深算' : '深算这手';
    const parts = [current.detail || (current.line ? current.title : '')];
    const report = result?.reports[cursor],
      previous = result?.reports[cursor - 1];
    const drop = cursor % 2 ? -delta : delta;
    const counter =
      !final &&
      cursor &&
      (drop >= 12 || studied || m.moves[cursor - 1].kind === 'charge') &&
      ArenaDesk.counterplay(engine, m, cursor, report);
    $('#study-note').textContent =
      studyStatus || (studied ? ArenaDesk.studyText(m, cursor, result, !!counter) : '');
    if (
      !studied &&
      !final &&
      report?.best &&
      Math.abs(report.score) >= 29000 &&
      Math.abs(report.score) < 29999
    ) {
      const lead = report.score > 0 ? '红' : '黑';
      const reply = ArenaDesk.label(ArenaDesk.at(m, cursor), report.best);
      parts.push(
        (cursor % 2 ? '黑' : '红') === lead
          ? lead + '方可试「' + reply + '」连续追杀'
          : lead + '方有连续杀棋的机会',
      );
    } else if (!counter && !studied && !final && previous?.best && drop >= 12) {
      const alternative = ArenaDesk.label(ArenaDesk.at(m, cursor - 1), previous.best);
      if (alternative !== current.label) parts.push('可比较「' + alternative + '」');
    }
    const reason = $('#reason');
    reason.textContent = parts.filter(Boolean).join('　');
    if (counter) {
      if (reason.textContent) reason.append(document.createElement('br'));
      reason.append(counter);
    }
    $('#repeat-booth').disabled = !root.classList.contains('started') || !SceneSound.levels.voice || !soundOn;
    const rows = $('#moves');
    rows.replaceChildren();
    rows.hidden = !cursor;
    for (let i = Math.max(0, cursor - 3); i < cursor; i++) {
      const z = m.moves[i],
        before = ArenaDesk.at(m, i);
      const row = document.createElement('li'),
        btn = document.createElement('button');
      btn.type = 'button';
      const move = ArenaDesk.label(before, z);
      row.className = i % 2 ? 'black-log' : 'red-log';
      const last = values[i + 1],
        delta = last != null && values[i] != null ? last - values[i] : null;
      const result = i + 1 === m.moves.length && m.result;
      const mark = result
        ? '终局'
        : delta == null || !Number.isFinite(delta)
          ? ''
          : (delta > 0 ? '+' : '') + delta;
      for (const text of [i + 1, i % 2 ? '黑' : '红', move, describeTime(i + 1), mark]) {
        const part = document.createElement('span');
        part.textContent = text;
        btn.append(part);
      }
      btn.title =
        '回看第 ' +
        (i + 1) +
        ' 手 · ' +
        move +
        (delta == null || result ? '' : ' · 红方得分率变化 ' + mark + ' 点');
      btn.onclick = () => seek(i + 1, true);
      row.append(btn);
      rows.append(row);
    }
  }
  const spokenAt = new Map();
  function announce(manual = false) {
    if (
      !current ||
      !root.isConnected ||
      !soundOn ||
      !SceneSound.levels.voice ||
      document.hidden ||
      document.querySelector('dialog[open]')
    )
      return;
    if (voice.value === 'silent' && !manual) return;
    const { line, label } = current;
    const key = view + ':' + line;
    if (line) {
      spokenAt.set(key, cursor);
      SceneSound.perform(line, $('.desk'));
    } else if (label) SceneSound.readMove(label, $('.desk'));
  }
  function afterSpeech(action, ms = 70) {
    const ticket = version;
    const wait = () => {
      if (ticket !== version || !root.isConnected) return;
      if (SceneSound.busy()) timer = setTimeout(wait, 75);
      else action();
    };
    timer = setTimeout(wait, ms);
  }
  $('#repeat-booth').onclick = () => announce(true);
  voice.onchange = () => {
    localStorage.setItem('kw_booth', voice.value);
    SceneSound.stop();
    drawDesk();
    if ((seated || replay) && voice.value !== 'silent') announce();
  };
  plot.onclick = (e) => {
    const rect = plot.getBoundingClientRect(),
      n = matches[view].moves.length;
    seek(Math.round((n * (e.clientX - rect.left)) / rect.width));
  };
  $('#turning').onclick = () => seek(Number($('#turning').dataset.at), true);
  function closeWorkers() {
    for (const w of workers.values()) w.terminate();
    workers.clear();
  }
  const rate = addReplayRate($('.games'), null);
  const live = () => matches[matches.length - 1];
  function stop() {
    version++;
    queued = running = playing = false;
    clearTimeout(timer);
    clearTimeout(sweep);
    clearTimeout(studyTimer);
    clearTimeout(watchdog);
    studyStatus = '';
    closeWorkers();
    SceneSound.stop();
  }
  function updatePairing() {
    players = lineup.map((p) => p.name);
    for (const card of root.querySelectorAll('.player-card')) {
      const red = lineup[0].id === card.dataset.id;
      const black = lineup[1].id === card.dataset.id;
      card.dataset.seat = red && black ? 'both' : red ? 'red' : black ? 'black' : '';
      for (const b of card.querySelectorAll('button'))
        b.setAttribute('aria-pressed', b.dataset.side === '0' ? red : black);
    }
    $('#pairing').innerHTML =
      players[0] === players[1]
        ? `<b>${seatName(0)}</b><span>对</span><b>${seatName(1)}</b><small>自弈 · 次局换边</small>`
        : `<b>${players[0]} 先手</b><span>对</span><b>${players[1]} 后手</b><small>第二局自动换边</small>`;
    prepareSeats();
    readiness();
  }
  function init() {
    stop();
    engine = createXiangqi('?mode=kw');
    seated = loadError = false;
    spokenAt.clear();
    analyze(engine);
    $('#mode').textContent = '七魂全开';
    matches = [createMatch(engine)];
    replay = false;
    updatePairing();
    replayInfo = null;
    view = cursor = 0;
    draw();
  }
  function record(exportClocks = false) {
    const games = matches.map((m, i) => m.record(i, 1 - i));
    return {
      format: 'kw-duel-1',
      rules: engine.rulesVersion,
      mode: engine._MODE,
      players,
      games,
      scores: matchScores(games),
      ...(exportClocks && !replay
        ? {
            timeout: moveMs,
            clocks: matches.map((m) => (clocks.get(m) || []).map((s) => s.elapsed)),
          }
        : replayInfo),
    };
  }
  function recordedTime(ply) {
    if (!ply || !replayInfo) return '';
    const skip = replayInfo.openingPlies || 0;
    if (ply <= skip) return '预置着法';
    const ms = replayInfo.clocks?.[view]?.[ply - skip - 1];
    return ms == null ? '' : ms < 1000 ? Math.round(ms) + ' 毫秒' : (ms / 1000).toFixed(2) + ' 秒';
  }
  function boardAtCursor(duration = 0) {
    const m = matches[view],
      move = m.moves[cursor - 1];
    const board = ArenaDesk.at(m, cursor);
    const lastMove = move ? MatchAlbum.endpoints(move) : null;
    const trace = ArenaDesk.traceAt(engine, m, cursor);
    BoardAssist.position(
      frame,
      board,
      lastMove,
      trace,
      m.history[cursor - 1]?.board,
      !!(trace?.action || trace?.impact.length),
      duration,
    );
    return trace;
  }
  function draw(duration) {
    const mode = engine._CLASSIC ? 'classic' : 'kw';
    if (!frame.getAttribute('src').includes('mode=' + mode + '&')) {
      awaitBoard();
      frame.src = './index-legacy.html?spectate&mode=' + mode + '&ui=training1';
    }
    const trace = boardAtCursor(duration);
    const m = matches[view],
      end = m.result;
    const { games } = record(),
      score = matchScores(games);
    const done = matches.length === 2 && live().result;
    const started = replay || seated;
    for (const [i, key] of ['A', 'B'].entries()) {
      const name = $('#name' + key),
        side = $('#side' + key);
      const red = i === view;
      const face = side.parentNode.querySelector('.seat-face');
      const participant = roster.find((p) => p.name === players[i] || p.replayAlias === players[i]);
      if (face.dataset.guest !== (participant?.id || '')) {
        face.dataset.guest = participant?.id || '';
        face.innerHTML = participant ? ChessRoster.face(participant) : '';
        face.hidden = !participant;
        face.parentNode.classList.toggle('with-photo', !!participant);
      }
      name.textContent = seatName(i);
      name.title = participant ? seatName(i) + ' · ' + participant.edition : seatName(i);
      name.classList.toggle('mirror-seat', players[0] === players[1]);
      name.classList.toggle('long-name', !participant && players[i].length > 5);
      side.textContent = red ? '红' : '黑';
      side.parentNode.classList.toggle('red-seat', red);
      side.parentNode.classList.toggle(
        'on-turn',
        (!end || cursor < m.moves.length) && red === (cursor % 2 === 0),
      );
    }
    $('#score').textContent = score.join(' : ');
    $('#phase').textContent = replay
      ? engine.rulesVersion === 'legacy'
        ? '旧版复盘'
        : replayInfo?.training ? '练习复盘' : '棋谱复盘'
      : done
        ? '比赛结束'
        : running
          ? '正在比赛'
          : started
            ? '已暂停'
            : '双局表演赛';
    $('#ply').textContent = cursor + ' / ' + m.moves.length + ' 手';
    root.classList.toggle('live', running);
    root.classList.toggle('started', started);
    $('.replay-rate').disabled = running || !m.moves.length;
    setReplayCursor($('#seek'), cursor, m.moves.length);
    const liveEdge = seated && !replay && !done && m === live() && cursor === m.moves.length;
    $('#seek-label span').textContent =
      (view ? '第二局' : '第一局') + ' · ' + cursor + '/' + m.moves.length + ' 手';
    $('#seek-label b').textContent = liveEdge
      ? running ? '实时' : '已暂停'
      : playing ? '回放中' : cursor < m.moves.length ? '回看' : '末手';
    const pause = running || playing;
    buttonLabel($('#playback'), pause ? 'pause' : 'play', pause ? '暂停' : liveEdge ? '继续' : '播放');
    $('#playback').setAttribute('aria-label', running ? '暂停比赛' : liveEdge ? '继续比赛' : playing ? '暂停复盘' : '自动复盘');
    $('#playback').disabled = !liveEdge && !m.moves.length;
    $('#prev').disabled = !cursor;
    $('#next').disabled = cursor === m.moves.length;
    $('#g1').disabled = matches.length === 1;
    for (let i = 0; i < 2; i++) $('#g' + i).setAttribute('aria-pressed', view === i);
    buttonLabel($('#fresh'), 'restart', started ? '重新配对' : '交换先手');
    $('.games').hidden = $('.booth-meter').hidden = $('#save').hidden = !started;
    $('#kit').hidden = started || location.protocol === 'file:';
    $('#train-here').hidden = !started || engine.rulesVersion !== 'skill-rounds-2';
    $('.desk-text').hidden = $('.transport').hidden = !started;
    $('#verdict').hidden = !started;
    $('.vs').hidden = started;
    $('.duel').hidden = !started;
    $('#mode').textContent =
      (engine._CLASSIC ? '传统象棋' : '七魂全开') +
      (started && !replay ? ' · 每手 ' + moveMs / 1000 + ' 秒' : '');
    const turn = cursor % 2 === 0 ? '红' : '黑';
    const outcome = end
      ? (end.winner ? (end.winner === 'red' ? '红' : '黑') + '方胜' : '和棋') +
        ' · ' +
        (end.explosionRound ? `第 ${end.explosionRound} 轮` : '') +
        end.reason
      : '';
    const leader = Number(score[1] > score[0]);
    const winner =
      players[leader].length > 12
        ? leader === view
          ? '本局执红的棋手'
          : '本局执黑的棋手'
        : seatName(leader);
    const verdict = done ? (score[0] === score[1] ? '总分战平' : winner + '赢得比赛') : '';
    const currentTime = recordedTime(cursor);
    $('#verdict').textContent =
      cursor < m.moves.length
        ? ['复盘 · 轮到' + turn + '方', currentTime].filter(Boolean).join('　')
        : end
          ? [outcome, verdict].filter(Boolean).join(' ｜ ')
          : running
            ? turn + '方 · ' + seatName(cursor % 2 ? 1 - view : view) + ' 思考中'
            : turn + '方' + (cursor ? '行棋' : '先行');
    buttonLabel(
      $('#run'),
      running ? 'pause' : done || replay ? 'end' : 'play',
      running ? '暂停比赛' : done || replay ? '跳到末手' : started ? '继续比赛' : '开始比赛',
    );
    $('#run').disabled = !!(done || replay) && cursor === m.moves.length;
    $('#save').disabled = !started;
    if (started) $('#match-load').hidden = true;
    else readiness();
    drawDesk(trace);
  }
  function step() {
    if (!running || !root.isConnected) return;
    if (live().result) {
      if (matches.length === 2) {
        stop();
        draw();
        return;
      }
      closeWorkers();
      matches.push(createMatch(engine));
      view = 1;
      cursor = 0;
      draw();
      announce();
    }
    const m = live(),
      list = m.choices(),
      token = version,
      ply = m.moves.length;
    const id = m.turn === 'red' ? view : 1 - view;
    const player = lineup[id];
    const valid = () =>
      running && token === version && m === live() && ply === m.moves.length && root.isConnected;
    const failed = () => {
      if (!valid()) return;
      stop();
      draw();
      $('#verdict').textContent = player.name + ' 未能完成计算，点「继续比赛」重试。';
    };
    let accepted = false;
    function accept(move, stats) {
      if (accepted || !valid()) return;
      const index = findMoveIndex(list, move);
      if (index < 0 || !Number.isSafeInteger(stats.elapsed) || stats.elapsed < 0 || stats.elapsed > moveMs)
        return failed();
      clearTimeout(watchdog);
      accepted = true;
      afterSpeech(() => {
        if (!valid()) return;
        if (!clocks.has(m)) clocks.set(m, []);
        clocks.get(m).push(stats);
        m.play(index);
        cursor = m.moves.length;
        if (m.result && view === 1) stop();
        draw(m.result ? 760 : 400);
        announce();
        if (running) {
          if (m.result) afterSpeech(step, 1500);
          else timer = setTimeout(step, 380);
        }
      }, 10);
    }
    try {
      // Side changes never transfer the opponent's search state, even during self-play.
      const story = player.id === 'story';
      let worker = workers.get(id);
      if (!worker) {
        worker = story ? startSearchWorker('?mode=kw&aiStrength=story') : ChessRoster.worker(player.id);
        workers.set(id, worker);
      }
      const ticket = token + ':' + view + ':' + ply;
      worker.onerror = () => {
        if (!accepted) failed();
      };
      worker.onmessage = ({ data }) => {
        if (data?.id !== ticket || accepted || !valid()) return;
        if (story && data.kind === 'iteration') return;
        if (data.kind !== 'play' || !data.stats || (!story && data.stats.player !== player.id))
          return failed();
        accept(data.move, data.stats);
      };
      // A browser exhibition uses a per-move search budget.
      // Allow message delivery on busy devices, but never swap in another AI.
      watchdog = setTimeout(failed, moveMs + 1500);
      worker.postMessage({
        kind: 'play',
        id: ticket,
        board: m.board,
        turn: m.turn,
        time: moveMs,
        until: Date.now() + moveMs - (story ? 65 : 0),
        ...(story ? { history: m.history, matchLimit: engine.matchLimit } : { played: m.moves }),
      });
    } catch {
      failed();
    }
  }
  $('#study').onclick = async () => {
    if (!cursor || workers.has('study') || !analysis.has(engine)) return;
    stop();
    const m = matches[view],
      n = cursor,
      ticket = version,
      row = analysis.get(engine)(m, n);
    const sampled = [];
    let worker;
    let settled = false;
    const active = () =>
      !settled && version === ticket && root.isConnected && matches[view] === m && cursor === n;
    const finish = (error) => {
      if (!active()) return;
      settled = true;
      clearTimeout(studyTimer);
      closeWorkers();
      studyStatus = error ? '深算中断，保留原估计。' : '';
      if (!error) {
        // Apply the pair together. A paused or superseded run cannot overwrite a curve.
        for (const [at, info] of sampled) {
          const previous = row.reports[at];
          // Re-running a study must still compare against the original quick search.
          row.reports[at] = { ...info, quick: previous.quick || previous };
          row.values[at] = info.redPct;
        }
        row.studied.add(n);
      }
      drawDesk();
    };
    const next = (i) => {
      if (!active()) return;
      studyStatus = i < n ? '正在比较落子前的候选走法…' : '正在计算对方的应手…';
      drawDesk();
      worker.postMessage({
        kind: 'analyze',
        id: i,
        board: ArenaDesk.at(m, i),
        turn: i % 2 ? 'black' : 'red',
        history: m.history.slice(0, i),
        time: STUDY_MS,
        matchLimit: engine.matchLimit,
      });
    };
    try {
      if (location.protocol === 'file:') {
        studyStatus = '正在准备深算…';
        draw();
        await loadExhibitionAssets(engine._MODE);
        if (!active()) return;
      }
      worker = startSearchWorker('?exhibition=analysis&mode=' + engine._MODE);
      workers.set('study', worker);
      worker.onerror = () => finish(true);
      worker.onmessage = ({ data }) => {
        if (!active() || data.kind !== 'analyze' || data.id !== n - 1 + sampled.length) return;
        const i = data.id,
          board = ArenaDesk.at(m, i),
          turn = i % 2 ? 'black' : 'red';
        const report = PositionMeter.fromSearch(board, turn, engine._CLASSIC, data.move, data.stats, {
          history: m.history.slice(0, i),
          limit: engine.matchLimit,
          mode: engine._MODE,
        });
        if (!report || findMoveIndex(engine.genAll(board, turn), report.best) < 0) return finish(true);
        sampled.push([i, report]);
        if (i < n) next(n);
        else finish(false);
      };
      studyTimer = setTimeout(() => finish(true), 2 * STUDY_MS + 6500);
      draw();
      next(n - 1);
    } catch {
      draw();
      finish(true);
    }
  };
  $('#run').onclick = () => {
    if (!seated && !replay) {
      if (boardFailed) {
        awaitBoard();
        frame.src = frame.src;
      }
      if (loadError) {
        loadError = false;
        analyze(engine);
      }
      prepareSeats(true);
      if (!boardMode || !analysis.has(engine) || lineup.some(p => availability.get(p.id) !== 'ready')) {
        queued = !queued;
        readiness();
        return;
      }
    }
    if (running) {
      stop();
      draw();
      return;
    }
    stop();
    if (!replay && !(matches.length === 2 && live().result)) view = matches.length - 1;
    cursor = matches[view].moves.length;
    if (replay || (matches.length === 2 && live().result)) {
      draw();
      return;
    }
    if (!seated) $('.arena-grid').scrollTop = $('aside').scrollTop = 0;
    running = seated = true;
    draw();
    if (!cursor) announce();
    step();
  };
  $('#leave').onclick = () => {
    window.removeEventListener('message', onBoardReady);
    clearTimeout(boardTimer);
    stop();
    renderHome();
  };
  $('#fresh').onclick = () => {
    if (seated || replay) {
      init();
      $('.arena-grid').scrollTop = $('aside').scrollTop = 0;
      return;
    }
    lineup.reverse();
    updatePairing();
  };
  $('.vs').onclick = (event) => {
    const button = event.target.closest('button[data-side]');
    if (!button || seated || replay) return;
    const player = roster.find((p) => p.id === button.closest('.player-card').dataset.id);
    const side = Number(button.dataset.side);
    lineup[side] = player;
    updatePairing();
  };
  const seek = (n, read = false) => {
    stop();
    cursor = Math.max(0, Math.min(matches[view].moves.length, Number(n) || 0));
    draw(read ? 520 : 0);
    if (read && voice.value !== 'silent') announce();
  };
  $('#playback').onclick = () => {
    if (running || (!playing && !replay && seated && matches[view] === live() &&
        cursor === live().moves.length && !(matches.length === 2 && live().result))) {
      $('#run').click();
      return;
    }
    const paused = playing;
    stop();
    if (paused) {
      draw();
      return;
    }
    const moves = matches[view].moves;
    if (cursor === moves.length) cursor = 0;
    playing = true;
    draw();
    function advance() {
      if (!playing) return;
      cursor++;
      playing = cursor < moves.length;
      draw(620 / rate());
      announce();
      if (playing) afterSpeech(advance, 760 / rate());
    }
    if (!cursor) announce();
    afterSpeech(advance, 500 / rate());
  };
  $('#prev').onclick = () => seek(cursor - 1, true);
  $('#next').onclick = () => seek(cursor + 1, true);
  $('#seek').oninput = (e) => seek(e.target.value);
  for (let i = 0; i < 2; i++)
    $('#g' + i).onclick = () => {
      view = i;
      seek(matches[i].moves.length);
    };
  $('#train-here').onclick = () => {
    stop();
    const game = matches[view];
    TrainingRoom.open({
      origin: root,
      mode: engine._MODE,
      moves: game.moves,
      cursor,
      practice: replayInfo?.practice,
      players: [players[view],players[1-view]],
      back() {
        draw();
        $('#train-here').focus({preventScroll:true});
      }
    });
  };
  $('#kit').onclick = () => {
    // Download on this origin without leaving the board or triggering navigation.
    const a = document.createElement('a');
    a.href = './assets/ai-chess-challenge.zip';
    a.download = 'ai-chess-challenge.zip';
    document.body.append(a);
    a.click();
    a.remove();
  };
  $('#save').onclick = () => {
    const a = document.createElement('a');
    a.download = (replayInfo?.training ? 'kw-training-' : 'kw-duel-') + Date.now() + '.json';
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(record(true), null, 2)], { type: 'application/json' }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const file = $('input[type=file]');
  $('#load').onclick = () => {
    stop();
    draw();
    file.click();
  };
  file.onchange = async () => {
    const token = version;
    try {
      const selected = file.files[0];
      if (!selected) return;
      if (selected.size > 1048576) throw Error();
      const data = JSON.parse(await selected.text());
      if (version !== token || !root.isConnected) return;
      const {rules, loaded, extra, players: replayPlayers} = readDuelRecord(data);
      stop();
      replayInfo = extra;
      engine = rules;
      players = replayPlayers;
      matches = loaded;
      view = cursor = 0;
      replay = true;
      loadError = false;
      spokenAt.clear();
      analyze(engine);
      $('#mode').textContent = data.mode === 'kw' ? '七魂全开' : '传统象棋';
      draw();
    } catch {
      $('#verdict').hidden = false;
      $('#verdict').textContent = '无法读取，请选择有效的争霸赛或换手练习棋谱。';
    }
    file.value = '';
  };
  init();
}
