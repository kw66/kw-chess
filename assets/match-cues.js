// One response per *settled* move. All estimates here are from the player's seat.
const MatchCues = (() => {
  function skill(d) {
    if (d.classic || !d.awake) return [];
    const me = d.mine;
    if (d.join === 'P') return me ? ['myPawns', 'myJoined'] : ['aiPawns'];
    if (d.dormantJoin) return me ? ['myStack', 'stack'] : ['aiStack'];
    if (d.join) return me ? ['myPile', 'stack', 'myStack', 'aiTease'] : ['aiPile', 'aiStack'];
    if (d.skill === 'merge') return me ? ['myJoined', 'myJoin', 'merge'] : ['aiJoined', 'aiJoin'];
    if (d.skill === 'explode') {
      if (d.friendlyFire) return me ? ['blast2'] : ['aiFriendly'];
      if (d.rounds > 1) return me ? ['myChain', 'pawnCall'] : ['aiChain'];
      return me ? ['myBlast', 'pawnCall'] : ['aiBlast'];
    }
    // A normal cannon capture has a screen, and a normal horse also jumps.
    // Neither is a signature move without evidence from the rules.
    if (d.skill === 'charge' && d.pushed) {
      if (!me) return ['aiPush'];
      if (d.ride) return ['ride'];
      return d.capture ? ['myRam', 'myPush'] : d.edge ? ['rookCall', 'myPush'] : ['myPush', 'myWay'];
    }
    if (d.skill === 'jump') {
      if (d.depth > 1) return me ? ['myJump', 'horseCall'] : ['myHorse'];
      if (d.leg) return me ? ['myLeg'] : ['aiLeg'];
    }
    if (d.ability === 'shoot' && d.screens >= 2) {
      if (me) return d.capture ? ['myFire', 'cannonCall'] : ['myScreen'];
      return d.screens === 2 && d.capture ? ['aiFire'] : ['mySurprise'];
    }
    if (d.ability === 'wave') {
      if (d.piece === 'A') return me ? ['mySlice', 'advisorCall'] : ['aiSlice'];
      if (d.piece === 'B') return me ? ['myQuake', 'bishopCall'] : ['aiQuake'];
    }
    if (d.split && !d.capture) return me ? ['mySplit', 'myDivide'] : ['aiSplit', 'aiDivide'];
    switch (d.ability) {
      case 'cross':
        return me ? ['myCross'] : ['aiCross'];
      case 'leave':
        return me ? ['myPalace'] : ['aiPalace'];
      case 'diagonal':
        return me ? ['myDiagonal'] : ['aiDiagonal'];
      case 'grow':
        return me && d.owner === 'red' ? ['myGrow', 'kingCall'] : me ? ['myGrow'] : ['aiGrow'];
      case 'side':
        return me ? ['mySide'] : d.owner === 'red' ? ['aiSoldier', 'aiSide'] : ['aiSide'];
      case 'back':
        return me ? ['myBack'] : d.owner === 'black' ? ['aiPawnBack', 'aiBack'] : ['aiBack'];
      default:
        return [];
    }
  }
  function capture(d, last) {
    const me = d.mine;
    if (!d.taken) {
      if (d.lastLayer && !d.classic) return me ? ['myLayer', 'myChip'] : ['aiLayer'];
      return [];
    }
    if (d.taken > 1)
      return me ? (d.taken === 2 ? ['multi', 'aiSurprise'] : ['aiSurprise']) : ['mySurprise', 'myPraise'];
    if (me && last?.taken && last.to === d.to && d.to && d.direct && last.direct) return ['myRecapture'];
    const victim = d.victims?.[0];
    if (/[马馬]/.test(victim || '')) return me ? ['myTakeH', 'aiLostH'] : ['aiTakeH', 'myLostH'];
    if (/[炮砲]/.test(victim || '')) return me ? ['myTakeC', 'aiLostC'] : ['aiTakeC', 'myLostC'];
    return me
      ? ['myTake', 'aiLost', 'myEat', 'aiTarget', ...(last?.taken ? ['myTurnTake'] : [])]
      : ['aiTake', 'myLost', 'aiEat', 'myPayback', 'aiGift'];
  }
  function recall(d,memory){
    if(d.mine || !d.awake || d.classic || d.friendlyFire || d.dormantJoin || !d.ability)return;
    let key=d.ability;
    if(key==='jump')key=d.depth>1?'relay':d.leg?'leg':'straight';
    if(key==='shoot'&&d.screens>1)key='battery';
    if(key==='explode'&&d.rounds>1)key='chain';
    if(key==='charge'&&d.ride)key='ride';
    return memory.get(d.piece+':'+key);
  }
  function create(memory=new Map()) {
    let last,
      pct,
      priorPct,
      previousLead = 0,
      stable = 0,
      near = 0,
      lastComment = -10,
      lastAction = -10;
    const used = new Map(),
      seen = new Set();
    function pick(list, ply) {
      return (
        list.find((id) => !used.has(id)) ||
        list.filter((id) => ply - used.get(id) >= 12).sort((a, b) => used.get(a) - used.get(b))[0]
      );
    }
    function reset(value) {
      last = null;
      pct = priorPct = value;
      stable = near = 0;
      previousLead = value >= 65 ? 1 : value <= 35 ? -1 : 0;
      lastComment = lastAction = -10;
      used.clear();
      seen.clear();
    }
    function mood(d, value, before, lead, shift) {
      const diff = value - before,
        ply = d.ply;
      if (ply < 4 || ply - lastComment < 5 || value < 4 || value > 96) return [];
      if (shift && lead > 0) return ['aiPassed', 'myLead'];
      if (shift && lead < 0) return ['aiChance', 'mySlip', 'aiSwing'];
      if (before >= 67 && value <= 53) return ['mySlip', 'aiChance'];
      if (before <= 33 && value >= 48) return ['myRecover', 'aiRecount', 'mySwing'];
      if (value >= 65 && diff >= 13) return ['aiFierce', 'aiRecount', 'myHold'];
      if (value <= 35 && diff <= -13)
        return d.mine ? ['myTrouble', 'myHaste', 'aiLead'] : ['myTrouble', 'aiLead'];
      if (stable === 3 || (stable >= 7 && ply - lastComment >= 9)) {
        if (lead > 0) return d.mine ? ['myHold', 'aiCount'] : ['aiCount', 'myHold'];
        if (lead < 0) return ['aiHold', 'myCount', 'myLate'];
      }
      if (d.left <= 9 && ply >= 24 && ply - lastComment >= 9)
        return Math.abs(value - 50) <= 9
          ? ['myFew', 'aiFew']
          : value <= 32
            ? ['aiConfident', 'myLate']
            : ['aiLate'];
      if (near >= 5 && ply >= 17 && ply - lastComment >= 10)
        return d.mine ? ['myTie', 'aiWait'] : ['aiTie', 'myWait'];
      return [];
    }
    function next(d, value) {
      const prior = last,
        before = pct ?? value,
        priorRound = priorPct ?? before;
      priorPct = before;
      pct = value;
      last = d;
      const lead = value >= 65 ? 1 : value <= 35 ? -1 : 0;
      const shift = lead && previousLead === -lead;
      stable = lead ? (lead === previousLead ? stable + 1 : 1) : 0;
      near = Math.abs(value - 50) <= 8 ? near + 1 : 0;
      if (lead) previousLead = lead;
      if (d.ended || value === 0 || value === 100) return;
      const ply = d.ply;
      const offer = (list, priority, kind) => {
        const id = pick(list, ply);
        return id && { id, priority, kind, ply };
      };
      if (d.exposed) return offer(d.mine ? ['myHaste', 'myTrouble'] : ['aiRecount'], 3, 'danger');
      if (d.check)
        return (
          offer(
            d.mine
              ? ['myQuickCheck', 'myFishCheck', 'myCheck', 'myReadCheck']
              : ['aiQuickCheck', 'aiCheck', 'aiWhich'],
            4,
            'check',
          ) || { id: d.mine ? 'myQuickCheck' : 'aiQuickCheck', priority: 4, kind: 'check', ply }
        );
      const memoryMove=recall(d,memory);
      if(memoryMove&&!used.has('myBorrow')){
        return {...offer(['myBorrow'],3,'memory'),memory:memoryMove};
      }
      const action = skill(d);
      if (d.ability && action.length) {
        const code = d.piece + ':' + d.ability;
        if (d.mine) seen.add(code);
        else if (seen.has(code) && !d.join && d.skill !== 'merge') action.push('myBorrow');
      }
      const first = action.length && !used.has(action[0]);
      if (first || d.join || d.skill === 'merge') {
        const cast = offer(action, 3, 'skill');
        if (cast) return cast;
      }
      // The shallow estimate can oscillate when initiative changes hands.
      // For quiet moves compare with the same seat to act one round earlier.
      const reference = !d.capture && !d.ability && prior ? priorRound : before;
      const estimate = mood(d, value, reference, lead, shift && Math.abs(value - reference) >= 20);
      const turning = Math.abs(value - reference) >= 14;
      const sentiment = offer(estimate, turning ? 3 : 2, 'position');
      if (sentiment && turning) return sentiment;
      if (prior?.check && !d.capture) {
        const escape = offer(
          d.mine ? ['mySafe', 'myEscape'] : ['aiDodge', 'aiSafe', 'aiEscape'],
          2,
          'escape',
        );
        if (escape) return escape;
      }
      const take = offer(capture(d, prior), d.taken > 1 ? 3 : 2, 'capture');
      const spell = offer(action, 2, 'skill');
      if (d.ply - lastAction <= 1 && !first && !turning && d.taken <= 1) return sentiment;
      return take || spell || sentiment;
    }
    function mark(cue) {
      used.set(cue.id, cue.ply);
      lastAction = cue.ply;
      if (cue.kind === 'position') lastComment = cue.ply;
    }
    return { reset, next, mark };
  }
  return { create };
})();
