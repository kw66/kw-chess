// A seat can refer only to one of these local ports. Replays contain moves, never code.
const ChessRoster = (() => {
  const house = Object.freeze({id:'house', name:'弈衡', avatar:'./assets/story-art/q-jade-king.webp'});
  const story = Object.freeze({
    id:'story', name:'大肥鱼', edition:'剧情 AI · 持续迭代', replayAlias:'大肥鱼·长线',
    avatar:'./assets/story-art/q-ai.webp'
  });
  const list = Object.freeze([
    ['astra','GPT','6.3 Astra','kwAstraS2'],
    ['deepseek','DeepSeek','V4.1 Flash','kwDeepSeekS2'],
    ['doubao','豆包','Seed Evolving','kwDoubaoS2'],
    ['opus','Claude','Opus 5.6','kwOpusS2','Opus 5.6']
  ].map(([id,name,edition,factory,replayAlias]) =>
    Object.freeze({id,name,edition,factory,replayAlias,avatar:'./assets/players/'+id+'.webp'})));
  const arena = Object.freeze([...list,story]);
  const get = id => list.find(p => p.id === id);
  const seats = (a,b) => a.name === b.name ? [a.name+' 甲',b.name+' 乙'] : [a.name,b.name];
  const face = p => `<picture class="cast-face chess-avatar" data-player-id="${p.id}"><img src="${p.avatar}" alt=""></picture>`;
  const loads = new Map();
  function prepare(key) {
    const player = get(key);
    if (!player) return Promise.reject(Error('未知棋手'));
    if (typeof globalThis[player.factory] === 'function') return Promise.resolve();
    if (!loads.has(key)) {
      const request = new Promise((resolve,reject) => {
        const script = document.createElement('script');
        const fail = () => {
          script.remove();
          reject(Error(player.name+' 未能入席'));
        };
        script.src = './assets/players/s2-'+player.id+'.js?v=arena1228';
        script.onerror = fail;
        script.onload = () => typeof globalThis[player.factory] === 'function' ? resolve() : fail();
        document.head.append(script);
      }).catch(e => { loads.delete(key); throw e; });
      loads.set(key,request);
    }
    return loads.get(key);
  }

  // Only the selected strategy is instantiated, in a separate worker. Reset
  // its state on every turn, as in the one-process-per-move referee.
  function install(player,create) {
    const rules = createXiangqi('?mode=kw');
    self.onmessage = ({data}) => {
      const {id,kind,board,turn,time,played,until} = data;
      if (kind !== 'play') return;
      try {
        const start = Date.now();
        const deadline = Math.min(start + time,until || Infinity);
        if (!(deadline > start) || !Array.isArray(played)) throw Error();
        const choices = rules.genAll(board,turn);
        const choose = create(createXiangqi);
        const result = choose({mode:'kw',turn,board,choices,history:played,timeout:time,deadline});
        const move = Number.isInteger(result?.index) && choices[result.index];
        if (!move) throw Error();
        const stats = {player,reason:'guest',elapsed:Date.now()-start};
        const depth = (choose.stats || choose.last)?.depth;
        if (Number.isSafeInteger(depth) && depth>0 && depth<90) stats.depth=depth;
        postMessage({kind,id,move,stats});
      } catch {
        postMessage({kind:'failed',id});
      }
    };
  }
  function worker(key) {
    const player = get(key);
    if (!player || typeof globalThis[player.factory] !== 'function') throw Error('棋手尚未就绪');
    const source = [createXiangqi.toString(), '('+install.toString()+')('+
      JSON.stringify(key)+','+globalThis[player.factory].toString()+');'].join('\n');
    return createBlobWorker(source);
  }
  return Object.freeze({house,story,list,arena,get,seats,face,prepare,worker});
})();
