// Turn a real position into a small, non-interactive notation diagram.
// File/rank coordinates are shared by the story, coach and puzzle previews.
const Folio = (() => {
  function diagram(board, move, side = 'red') {
    const X = (x) => 18 + 36 * (side === 'red' ? x : 8 - x),
      Y = (y) => 18 + 36 * (side === 'red' ? y : 9 - y);
    const line = (a, b, c, d) => `M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}`;
    let ink = '',
      men = '',
      trail = '';
    for (let y = 0; y < 10; y++) ink += line(0, y, 8, y);
    for (let x = 0; x < 9; x++)
      ink += x === 0 || x === 8 ? line(x, 0, x, 9) : line(x, 0, x, 4) + line(x, 5, x, 9);
    for (const y of [0, 7]) ink += line(3, y, 5, y + 2) + line(3, y + 2, 5, y);
    for (const [y, row] of board.entries())
      for (const [x, p] of row.entries()) {
        if (!p) continue;
        const text = MatchAlbum.glyph(p),
          col = p.owner === 'red' ? '#aa3621' : '#173f47';
        men += `<g transform="translate(${X(x)} ${Y(y)})" fill="${col}"><circle r="15" stroke="${col}" fill="#fff3d0" stroke-width="2"/><text y="7" font-size="22">${text}</text>${p.layer > 1 ? `<circle cx="11" cy="11" r="8"/><text x="11" y="15" font-size="12" fill="white">${p.layer}</text>` : ''}</g>`;
      }
    if (move) {
      const m = MatchAlbum.endpoints(move);
      const dest = board[m.toRow]?.[m.toCol],
        color = dest?.owner === 'black' ? '#1e655d' : '#b92c17';
      trail = `<g stroke="${color}" fill="none"><circle cx="${X(m.fromCol)}" cy="${Y(m.fromRow)}" r="11" stroke-width="3" stroke-dasharray="5 3"/><path d="${line(m.fromCol, m.fromRow, m.toCol, m.toRow)}" stroke-width="4" stroke-dasharray="6 4"/><circle cx="${X(m.toCol)}" cy="${Y(m.toRow)}" r="18" stroke-width="4"/></g>`;
    }
    return `<svg viewBox="-3 -3 330 366" aria-hidden="true" class="folio-board" text-anchor="middle"><path d="${ink}" stroke="#9a6b3a" stroke-width="1.3" fill="none"/><text x="162" y="187" font-size="20" fill="#875634">楚河　　　汉界</text>${trail}${men}</svg>`;
  }

  function memento(scene, beat, number) {
    // A flashback is shown only when the saved score sheet has that move.
    let day, ply;
    if (scene.id === 'after-loss' && !beat.cue && scene.quote) {
      day = 1;
      ply = Chronicle.read(1)?.moves.findLastIndex((m) => m.side === 'red') + 1;
    } else if (beat.cue === 'log') {
      day = 2;
      ply = Chronicle.read(2)?.moves.length;
    } else if (beat.cue === 'threats') {
      day = 3;
      ply = Chronicle.read(3)?.highlight?.ply;
    } else if (beat.cue === 'turn' || beat.cue === 'reverse' || beat.cue === 'stands') {
      day = beat.cue === 'stands' ? 7 : 6;
      ply = Chronicle.read(day)?.highlight?.ply;
    }
    if (day && ply) {
      const reel = Chronicle.read(day),
        m = reel.moves[ply - 1],
        before = scene.id === 'after-loss';
      const view =
        beat.cue === 'turn' || beat.cue === 'reverse' ? (reel.side === 'red' ? 'black' : 'red') : reel.side;
      return `<div class="slip replay-slip"><small>第 ${day} 局 ・ 第 ${ply} 手${before ? '前' : ''}</small>${diagram(reel.frames[ply - (before ? 1 : 0)].board, before ? null : m.played, view)}<b>${escapeHtml(m.label)}</b></div>`;
    }
    if (beat.cue === 'invitation' || beat.cue === 'clause')
      return `<div class="slip invitation"><small>棋　院　邀　约</small><b>十五番棋</b><span>八冠王　对　大肥鱼</span><em>${beat.cue === 'clause' ? '赛后开放棋谱' : '每日一局　先得八胜'}</em></div>`;
    if (beat.cue === 'judgeStart' || beat.cue === 'today')
      return `<div class="duel-pair"><b>八冠王</b><i>${beat.cue === 'today' ? '决胜局' : '第一局'}</i><b>大肥鱼</b></div>`;
    if (scene.kind === 'match' && number === 0 && scene.day <= 9) {
      const score = getScoreAfterDay(scene.day);
      return `<div class="duel-pair"><b>八冠王</b><i>${score.playerWins} ∶ ${score.aiWins}</i><b>大肥鱼</b></div>`;
    }
    return '';
  }
  function render(host, scene, beat, number) {
    const paper = host.querySelector('.memory-cut');
    const tag = scene.id + '/' + number;
    if (!paper || paper.dataset.passage === tag) return;
    paper.dataset.passage = tag;
    paper.innerHTML = memento(scene, beat, number);
    paper.hidden = !paper.firstChild;
  }
  return { diagram, render };
})();
