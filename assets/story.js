const STORAGE_KEY = 'kw_chess_story_progress_v5';
const MANUAL_SAVE_KEY = 'kw_chess_story_manual_save_v1';
const STATS_VISITOR_KEY = 'kw_chess_stats_visitor';
const STATS_LAST_UV_DATE_KEY = 'kw_chess_stats_last_uv_date';
const STATS_COUNTER_RPC_URL = 'https://ypefmpeekfucmarbbdov.supabase.co';
const STATS_COUNTER_RPC_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlwZWZtcGVla2Z1Y21hcmJiZG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU5NTA2NTYsImV4cCI6MjA4MTUyNjY1Nn0.XTOQNFuuwfu9nwDTnO9-NEqlzZnzdCVnEmYEJh0rXf8';
const STATS_COUNTER_IDS = {
  totalPv: 'kw_chess_pv_total',
  totalUv: 'kw_chess_uv_total',
  dailyPvPrefix: 'kw_chess_pv_day',
  dailyUvPrefix: 'kw_chess_uv_day',
};

const PIECES = [
  {
    key: 'rook',
    name: '车',
    title: '车魂',
    actTitle: '铁骑冲阵',
    image: './assets/story-art/q-jade-rook.webp',
    imageAlt: '狮头小战车从车棋上飞驰而出',
    role: '给车和友子留一格空当，点友子，把它推向敌阵。',
    choice: '你最相信突破。路被堵死，就撞开。',
    quote: '「借过！前排那位，坐稳了！」',
    shortHint: '车魂：横竖直线移动；同线隔空遇到己方非车棋子时，可停在其前一格并将其推出。',
    fantasy: '小兵刚要往旁边让，身后那辆狮头车已经冲了过来。只听咚的一声，它连人带盾，一路滑到了对面底线。',
    awakening: '你赶紧去捡。小兵把歪掉的头盔一扶，冲车招了招手。「回程也管送吗？」',
  },
  {
    key: 'horse',
    name: '马',
    title: '马魂',
    actTitle: '马踏飞燕',
    image: './assets/story-art/q-jade-horse.webp',
    imageAlt: '一匹系着红巾的小马从发光的马棋上跃起',
    role: '先找能借力的友子，再直接点马的最后一个落点。',
    choice: '你最相信变化。一步之后，还能再踏一步。',
    quote: '「刚才那一步，你是不是走了两次？」',
    shortHint: '马魂：可走“日”字位置或直线两格位置；不受马腿限制，可以借任意友子继续跳。',
    fantasy: '小马一脸无辜。你把它放回原位，特意在马腿边摆了个兵，示意它再走一遍。',
    awakening: '这回你看清了。它先跳到另一枚兵的盾上，四蹄一蹬，腾空拐了个弯，稳稳落在黑卒的位置。',
  },
  {
    key: 'cannon',
    name: '炮',
    title: '炮魂',
    actTitle: '连珠炮火',
    image: './assets/story-art/q-jade-cannon.webp',
    imageAlt: '小熊猫坐在火炮旁，捂住了耳朵',
    role: '炮架之间别留空隙。排得再长，炮也能一次越过。',
    choice: '你最相信远方的杀意。真正的威胁不必站在眼前。',
    quote: '「你捂耳朵干什么？」',
    shortHint: '炮魂：横竖移动；可选择连续棋子作为炮架，越过炮架后落空点或吃第一枚敌子。',
    fantasy: '炮口前挤着兵和相。你刚教完小熊猫，隔两枚子，炮就打不着。它点点头，把兵往相身边挪了一格。',
    awakening: '轰！对面的卒飞进了茶碗。小熊猫松开爪子，认真地问你。「刚才那句，能再讲一遍吗？」',
  },
  {
    key: 'pawn',
    name: '兵',
    title: '兵魂',
    actTitle: '烽火连营',
    image: './assets/story-art/q-jade-pawn.webp',
    imageAlt: '戴着大头盔的小鸡兵带着爆竹和盾牌',
    role: '先看爆炸会传到哪枚兵卒，再决定要不要引爆。',
    choice: '你最相信不退。最小的棋子，也能炸开局面。',
    quote: '「退后，退后！还有一个要响！」',
    shortHint: '兵魂能上下左右走一格，叠兵自动合体。双击选「爆」，只有觉醒兵卒会连爆。',
    fantasy: '你以为它在招呼别人。没想到这只顶着大头盔的小鸡自己倒退了一步，举着爆竹，恰好挨上对面的卒。',
    awakening: '小鸡捂住耳朵。第一声响，你的兵没了。第二声，旁边的友兵也炸了，连带掀翻一头黑象。你刚想叫好，忽然想起，象旁边好像还有自己的车。',
  },
  {
    key: 'advisor',
    name: '仕',
    title: '仕魂',
    actTitle: '斜光破阵',
    image: './assets/story-art/q-jade-advisor.webp',
    imageAlt: '白狐侍卫交叉双刀，从仕棋上跃起',
    role: '先看落点的四条斜线。仕走到空位也能伤敌。',
    choice: '你最相信守护。不是挡在王前，而是切开杀意。',
    quote: '「出宫办事，劳驾开门。」',
    shortHint: '仕魂：斜向一格，可离宫过河；落点沿四条斜线攻击敌子。',
    fantasy: '你指指九宫外头。「再走一步，可就回不去当贴身侍卫了。」白狐已经把半只爪子迈了出去。',
    awakening: '刀光一闪，斜对角的两枚黑卒同时倒下。它把刀一收。「现在，陛下身边清静多了。」',
  },
  {
    key: 'bishop',
    name: '相',
    title: '相魂',
    actTitle: '撼地惊雷',
    image: './assets/story-art/q-jade-bishop.webp',
    imageAlt: '蓝色小象伸长鼻子，抬起脚掌',
    role: '相落地时震的是上下左右。瞄准两枚敌子之间的空位。',
    choice: '你最相信边界会碎。河界不是命令，只是旧棋盘的伤口。',
    quote: '「相不能过河。这条你总记得吧？」',
    shortHint: '相魂：斜向两格，不受象眼限制，可过河；移动或吃子落点会沿上下左右产生十字地震。',
    fantasy: '小象点点头，伸长鼻子试了试水温。你去找毛巾的工夫，它已经跳到了对岸。',
    awakening: '四只脚一落地，正前方的卒、右手边的炮一齐翻了个跟头。小象眨眨眼，把毛巾递给了它们。',
  },
  {
    key: 'king',
    name: '帅',
    title: '帅魂',
    actTitle: '御驾亲征',
    image: './assets/story-art/q-jade-king.webp',
    imageAlt: '虎帅举起令牌，金甲映着棋盘上的光',
    role: '先挑能吃下的子给将帅加层。吃不动就会直接输棋。',
    choice: '你最相信亲征。王不该永远站在别人身后。',
    quote: '「都让让，本帅也该动一动了。」',
    shortHint: '帅魂：九宫内八向一格，不能主动离宫；吃子后加 1 层，同列无遮挡可远距吃未觉醒敌将帅。',
    fantasy: '一只小老虎从帅印后面探出头，斜着迈了一步，把闯进九宫的黑卒叼走了。头顶的冠冕忽然紧了一圈。',
    awakening: '它往铜镜前一站，左看右看。「拿顶大一号的来。还有，下一枚卒在哪儿？」',
  },
];

const PIECE_BY_KEY = Object.fromEntries(PIECES.map((piece) => [piece.key, piece]));
const ALL_PIECE_KEYS = PIECES.map((piece) => piece.key);
const TYPE_TO_PIECE_KEY = { R: 'rook', H: 'horse', C: 'cannon', P: 'pawn', A: 'advisor', B: 'bishop', K: 'king' };
const HANDICAP_SOUL_SCORES = {
  rook: 12,
  horse: 15,
  cannon: 14,
  pawn: 10,
  advisor: 9,
  bishop: 9,
  king: 16,
};
const HANDICAP_START_PIECES = [
  { id: 'rook-left', key: 'rook', side: '左', col: 0, row: 9 },
  { id: 'rook-right', key: 'rook', side: '右', col: 8, row: 9 },
  { id: 'horse-left', key: 'horse', side: '左', col: 1, row: 9 },
  { id: 'horse-right', key: 'horse', side: '右', col: 7, row: 9 },
  { id: 'bishop-left', key: 'bishop', side: '左', col: 2, row: 9 },
  { id: 'bishop-right', key: 'bishop', side: '右', col: 6, row: 9 },
  { id: 'advisor-left', key: 'advisor', side: '左', col: 3, row: 9 },
  { id: 'advisor-right', key: 'advisor', side: '右', col: 5, row: 9 },
  { id: 'king-main', key: 'king', side: '', col: 4, row: 9 },
  { id: 'cannon-left', key: 'cannon', side: '左', col: 1, row: 7 },
  { id: 'cannon-right', key: 'cannon', side: '右', col: 7, row: 7 },
  { id: 'pawn-1', key: 'pawn', side: '九路', col: 0, row: 6 },
  { id: 'pawn-2', key: 'pawn', side: '七路', col: 2, row: 6 },
  { id: 'pawn-3', key: 'pawn', side: '五路', col: 4, row: 6 },
  { id: 'pawn-4', key: 'pawn', side: '三路', col: 6, row: 6 },
  { id: 'pawn-5', key: 'pawn', side: '一路', col: 8, row: 6 },
];
const HANDICAP_START_BY_ID = Object.fromEntries(HANDICAP_START_PIECES.map((piece) => [piece.id, piece]));
const SOUL_LIVE_HINTS = {
  rook: PIECES[0].shortHint,
  horse: PIECES[1].shortHint,
  cannon: PIECES[2].shortHint,
  pawn: PIECES[3].shortHint,
  advisor: PIECES[4].shortHint,
  bishop: PIECES[5].shortHint,
  king: PIECES[6].shortHint,
};
const app = document.querySelector('#app');
const state = loadState();
let messageListenerBound = false;

const PRACTICE_MATCH_SCENE = {
  id: 'practice-match',
  act: '练习',
  title: '练习模式',
  kind: 'match',
  day: 9,
  practice: true,
  matchTitle: '练习模式：全魂对决',
  objective: '双方七枚棋魂全部觉醒。这里不推进剧情，只用来直接练习科王象棋的完整规则。',
  resultText: '',
  quote: '',
  body: [],
};

const DEFAULT_MATCH_PROGRESS = {
  playerPct: 50,
  aiPct: 50,
  advantage: '均势',
  hint: '选中棋子查看走法。',
  turnText: '红方回合',
  roundText: '第1回合',
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return normalizeState(saved);
  } catch {
    return normalizeState({});
  }
}

function normalizeState(saved) {
  const selected = Array.isArray(saved.selected)
    ? saved.selected.filter((key, index, arr) => PIECE_BY_KEY[key] && arr.indexOf(key) === index).slice(0, 7)
    : [];
  const completedDays = Array.isArray(saved.completedDays)
    ? saved.completedDays.map((day) => Math.trunc(Number(day))).filter((day) => day >= 1 && day <= 10)
    : [];
  const handicapDisabled = sanitizeHandicapIds(saved.handicapDisabled || saved.handicapDisabledPieces || []);
  return {
    currentScene: Math.max(0, Math.trunc(Number(saved.currentScene) || 0)),
    maxScene: Math.max(0, Math.trunc(Number(saved.maxScene) || 0)),
    selected,
    handicapDisabled,
    pendingChoice: {},
    editingSlot: null,
    completedDays,
    // An iframe is a live session. A reload returns to the chapter or its
    // completed game instead of starting a new match behind the menu.
    activeMatch: null,
    matchResults: saved.matchResults && typeof saved.matchResults === 'object' ? saved.matchResults : {},
    achievements: saved.achievements && typeof saved.achievements === 'object' ? saved.achievements : {},
    gameInfoTab: ['author', 'settings', 'stats'].includes(saved.gameInfoTab) ? saved.gameInfoTab : 'author',
    gameInfoOpen: false,
    mobileTrackCollapsed: Boolean(saved.mobileTrackCollapsed),
    globalStats: null,
    globalStatsStatus: '正在读取科王战绩...',
    manualSave: loadManualSave(),
    notice: '',
  };
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      currentScene: state.currentScene,
      maxScene: state.maxScene,
      selected: state.selected,
      handicapDisabled: state.handicapDisabled,
      completedDays: state.completedDays,
      matchResults: state.matchResults,
      achievements: state.achievements,
      mobileTrackCollapsed: state.mobileTrackCollapsed,
    }),
  );
}

function getMatchResultForDay(day) {
  const result = state.matchResults?.[day === 10 ? 'match-handicap' : `match-${day}`];
  return result && typeof result === 'object' ? result : null;
}

function getDayWinner(day) {
  if (!state.completedDays.includes(day)) return null;
  // Days after the opener can only have been completed with a win.
  if (day >= 2 && day <= 10) return 'player';
  const result = getMatchResultForDay(day);
  if (result?.outcome === 'draw') return 'draw';
  if (result && typeof result.win === 'boolean') return result.win ? 'player' : 'ai';
  if (day === 1) return 'ai';
  return null;
}

function getScore() {
  if(getDayWinner(1)==='player')return {playerWins:1,aiWins:0};
  let playerWins = 0;
  let aiWins = 0;
  for (let day = 1; day <= 9; day += 1) {
    const winner = getDayWinner(day);
    if (winner === 'player') playerWins += 1;
    if (winner === 'ai') aiWins += 1;
  }
  return { playerWins, aiWins };
}

function createSaveSnapshot(extra = {}) {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    currentScene: state.currentScene,
    maxScene: state.maxScene,
    selected: [...state.selected],
    handicapDisabled: [...state.handicapDisabled],
    completedDays: [...state.completedDays],
    matchResults: JSON.parse(JSON.stringify(state.matchResults || {})),
    achievements: { ...(state.achievements || {}) },
    ...extra,
  };
}

function restoreProgress(snapshot) {
  const {globalStats, globalStatsStatus,achievements} = state;
  const next=normalizeState(snapshot);
  if(getBestHandicapScore()>(Number(next.achievements.handicapBestScore)||0))next.achievements={...achievements};
  Object.assign(state, next, {globalStats, globalStatsStatus});
}

function applySaveSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  toggleGameInfoPanel(false);
  restoreProgress(snapshot);
  atHome = false;
  state.manualSave = loadManualSave();
  state.notice = '';
  saveState();
  render();
  return true;
}

function loadManualSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(MANUAL_SAVE_KEY) || 'null');
    return saved && typeof saved === 'object' ? saved : null;
  } catch {
    return null;
  }
}

function saveManualProgress() {
  const snapshot = createSaveSnapshot({ kind: 'manual', sceneTitle: buildScenes()[state.currentScene].title });
  localStorage.setItem(MANUAL_SAVE_KEY, JSON.stringify(snapshot));
  state.manualSave = snapshot;
  state.notice = '已经存好，下次可以从这里接着读。';
  updateInfoContent();
}

function loadManualProgress() {
  const snapshot = loadManualSave();
  if (!snapshot) {
    state.notice = '还没有手动存档。';
    updateInfoContent();
    return;
  }
  applySaveSnapshot(snapshot);
}

function getAutoClearanceSaveKey() {
  return `${STORAGE_KEY}_clearance`;
}

function loadAutoClearanceSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(getAutoClearanceSaveKey()) || 'null');
    return saved && typeof saved === 'object' ? saved : null;
  } catch {
    return null;
  }
}

function saveAutoClearanceIfNeeded() {
  if (!isDayCompleted(9)) return;
  const existing = loadAutoClearanceSave();
  if (existing?.selected?.join('|') === state.selected.join('|')&&
      existing.matchResults?.['match-9']?.reel===getMatchResultForDay(9)?.reel)return;
  const snapshot = createSaveSnapshot({ kind: 'clearance' });
  localStorage.setItem(getAutoClearanceSaveKey(), JSON.stringify(snapshot));
}

function getSnapshotProgressText(snapshot) {
  if(snapshot?.matchResults?.['match-1']?.win)return '首局获胜';
  const completed = Array.isArray(snapshot?.completedDays) ? snapshot.completedDays : [];
  if (completed.includes(9)) return '已通关';
  if (completed.includes(8)) return '最终决战前';
  const latest = completed.length ? Math.max(...completed) : 0;
  return latest ? `第${latest}局后` : '序章';
}

function formatSaveTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未知时间';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

async function initGlobalStats() {
  try {
    if (shouldRecordGlobalStats()) {
      await recordGlobalVisit();
      await refreshGlobalStats();
      state.globalStatsStatus = '科王战绩已更新。';
    } else {
      state.globalStatsStatus = '本地预览只显示本机统计。';
    }
  } catch (error) {
    console.warn('科王战绩初始化失败:', error);
    state.globalStatsStatus = '全站统计暂时不可用，已显示本机统计。';
  }
  if (state.gameInfoOpen && state.gameInfoTab === 'stats') updateInfoContent();
}

function shouldRecordGlobalStats() {
  const hostname = window.location.hostname;
  if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return false;
  return window.location.protocol === 'https:' || window.location.protocol === 'http:';
}

async function recordGlobalVisit() {
  const today = getLocalDateKey();
  await incrementStatsCounter(STATS_COUNTER_IDS.totalPv);
  await incrementStatsCounter(makeDailyCounterId(STATS_COUNTER_IDS.dailyPvPrefix, today));
  const isKnownVisitor = localStorage.getItem(STATS_VISITOR_KEY) === 'true';
  const lastUvDate = localStorage.getItem(STATS_LAST_UV_DATE_KEY);
  if (!isKnownVisitor) {
    await incrementStatsCounter(STATS_COUNTER_IDS.totalUv);
    localStorage.setItem(STATS_VISITOR_KEY, 'true');
  }
  if (lastUvDate !== today) {
    await incrementStatsCounter(makeDailyCounterId(STATS_COUNTER_IDS.dailyUvPrefix, today));
    localStorage.setItem(STATS_LAST_UV_DATE_KEY, today);
  }
}

async function refreshGlobalStats() {
  const today = getLocalDateKey();
  const dailyPv = makeDailyCounterId(STATS_COUNTER_IDS.dailyPvPrefix, today);
  const dailyUv = makeDailyCounterId(STATS_COUNTER_IDS.dailyUvPrefix, today);
  const counters = await fetchStatsCounters([
    STATS_COUNTER_IDS.totalPv,
    STATS_COUNTER_IDS.totalUv,
    dailyPv,
    dailyUv,
  ]);
  state.globalStats = {
    totalPv: clampInt(counters[STATS_COUNTER_IDS.totalPv], 0, 99999999),
    totalUv: clampInt(counters[STATS_COUNTER_IDS.totalUv], 0, 99999999),
    todayPv: clampInt(counters[dailyPv], 0, 99999999),
    todayUv: clampInt(counters[dailyUv], 0, 99999999),
  };
}

async function incrementStatsCounter(counterId) {
  return postStatsRpc('increment_counter', { counter_id: counterId });
}

async function fetchStatsCounters(counterIds) {
  const rows = await postStatsRpc('get_counters', { counter_ids: counterIds });
  const result = Object.create(null);
  for (const id of counterIds) result[id] = 0;
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (row?.id) result[row.id] = clampInt(row.count, 0, 99999999);
    }
  }
  return result;
}

async function postStatsRpc(endpoint, payload) {
  const response = await fetch(`${STATS_COUNTER_RPC_URL}/rest/v1/rpc/${endpoint}`, {
    method: 'POST',
    headers: {
      apikey: STATS_COUNTER_RPC_ANON_KEY,
      Authorization: `Bearer ${STATS_COUNTER_RPC_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`统计接口 ${endpoint} 返回 ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function makeDailyCounterId(prefix, dateKey = getLocalDateKey()) {
  return `${prefix}_${dateKey.replaceAll('-', '')}`;
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clampInt(value, min, max) {
  return Math.min(max, Math.max(min, Math.trunc(Number(value) || 0)));
}

function formatCompactCount(value) {
  const count = clampInt(value, 0, 99999999);
  if (count >= 100000) return `${(count / 10000).toFixed(1)}万`;
  return String(count);
}

function buildScenes() {
  const scenes = [
    {
      id: 'prologue',
      act: '序章',
      title: '八冠王 · 上',
      kind: 'story',
      scoreHidden: true,
      image: {
        src: './assets/story-art/q-champion.webp',
        alt: '八冠王举起金杯，窗外飘来几片银杏叶',
      },
      quote: '第八次捧杯，教练只顾着量柜子。',
      body: [
        '十七岁第一次拿全国冠军，老教练拉着你复盘到半夜。',
        '他把那匹马摆回原位。「十二步以前，你就算到这儿了？」',
        '你点头。他沉默了半天，忽然笑了。「坏了。以后上哪儿给你找陪练去？」',
        '十年过去，棋院换了两次奖杯柜。今天，他又带着卷尺来了。',
      ],
    },
    {
      id: 'prologue-future',
      image: {src:'./assets/story-art/q-morning.webp',alt:'八冠王对着手机上的残局出神，窗台上的豆浆还没喝'},
      act: '序章',
      title: '八冠王 · 下',
      kind: 'story',
      scoreHidden: true,
      quote: '第二天一早，教练发来一张残局图。',
      body: [
        '你把刚买的豆浆放在窗台上，给教练回了条语音。「五分钟，等我。」',
        '黑棋只剩一匹马、两枚卒。你随手摆了几步，又把棋子一颗颗退回来。',
        '等你再想起那杯豆浆，窗台上的太阳都晒到桌边了。',
      ],
    },
    {
      id: 'ai-era',
      image: { src: './assets/story-art/q-ai.webp', alt: '机房里，青金色的 AI 正在推演棋路' },
      act: '第一幕',
      title: 'AI 崛起',
      kind: 'story',
      scoreHidden: true,
      quote: '「陪练找到了。你要不要试一盘？」',
      body: [
        '你给教练回了个「和」字。他发来整盘棋谱。',
        '黑方先弃一车，再弃一炮，最后只靠一匹马和两枚卒，把你们一队的队长困了大半个钟头。',
        '「谁下的？」',
        '「昨天刚来。你那杯豆浆还热的时候，它已经把一队全赢了。」',
        '你把棋谱翻到头。黑方的名字只有两个字母，AI。',
      ],
    },
    {
      id: 'human-hope',
      act: '第一幕',
      title: '人机大战',
      kind: 'story',
      scoreHidden: true,
      quote: '「它能连夜学我的棋，我也能连夜学它的吧？」',
      body: [
        '三个月后，棋院把一份对局协议送到你面前。',
        '十五局，先赢八局的获胜。每天只下一盘，给双方留一夜复盘。',
        '你翻到最后一页，看到对手名字旁边有一行小字。每局结束后，允许更新模型。',
        '「它每晚都能变强？」',
        '教练点头。你接过笔，签下了名字。',
      ],
    },
    {
      id: 'match-1-before',
      act: '第二幕',
      title: '第一局',
      kind: 'story',
      scoreHidden: true,
      image: {
        src: './assets/story-art/q-broadcast.webp',
        alt: '白天城市广场的大屏幕直播人类棋手与 AI 机器人进行中国象棋人机大战，观众为人类加油',
      },
      quote: '这一回，对手连眼睛都不会眨。',
      body: [
        '开赛前五分钟，广场上的直播大屏亮了。有人扛着棋盘来看，有人把孩子举上肩头。',
        '场内却安静得出奇。对面的指示灯亮起，青色的光线勾勒出一个人形。',
        '裁判按下棋钟。红方先行。',
        '你把手搭在炮上，忽然有点想笑。上一次这么紧张，还是十七岁那年。',
      ],
    },
    {
      id: 'match-1',
      act: '第二幕',
      title: '旧棋的终点',
      kind: 'match',
      day: 1,
      scoreHidden: true,
      matchTitle: '第一局：旧棋的终点',
      objective: '这一局没有棋魂，也没有新规则。你可以亲自下完，也可以认输进入转折。',
      resultText: getDayWinner(1)==='draw'?'第一局，双方握手言和。':'第一局，AI 先得一分。',
      quote: '裁判按下棋钟。轮到你了。',
      body: [
        '你把棋子一枚枚收回盒里。对面的青光还亮着。',
        {cue:'aiBorrow'},
        '「你想复盘？」它点点头。「明天再见面时，我想知道您会怎么走。」',
        '「行。明早九点，咱们再来。」',
      ],
    },
  ];

  if (!isDayCompleted(1)) return clampScenes(scenes);

  if (getDayWinner(1) === 'player') {
    scenes.push({
      id: 'first-win-ending',
      image: Chronicle.art(9),
      act: '尾声',
      title: '暂时的胜利',
      kind: 'story',
      restartOnly: true,
      quote: '「明天还是这个点？」',
      body: [
        '裁判宣布你获胜。对面的小家伙低头看着空了的将位，过了好一会儿，才问出这句话。',
        '你把它的将摆回九宫。「明天再赛。今晚这步，你想不想再试试？」',
        '天刚亮，你们就来碰拳赴约了。棋盒静静躺在桌角。昨晚，谁也没听见它响。',
      ],
    });
    return clampScenes(scenes);
  }

  const opener=getMatchResultForDay(1);
  const noMove=opener?.plies===0;
  const line=opener?.playerLabel ? escapeHtml(opener.playerLabel) : '';
  scenes.push({
    id: 'after-loss',
    act: '第二幕',
    title: noMove?'没落下的那一手':'凌晨两点的棋局',
    kind: 'story',
    image: {
      src: './assets/story-art/q-rain.webp',
      alt: '雨夜的台灯下，八冠王趴在棋盒旁盯着手机',
    },
    quote: noMove?'凌晨两点，那枚炮还捏在你手里。':
      line?`「${line}。」你把棋子退回原位，又走了一遍。`:'凌晨两点，你又把棋倒回了最后一个岔路口。',
    body: [
      noMove?'棋钟响起来的时候，你没走。你看见对面的光影跟着你的手指，从炮移到马，又从马移回炮。':
        '窗外的雨越下越大。你试了进兵，试了平炮，最后连那匹舍不得丢的马也送了出去。',
      noMove?'那一刻你忽然想知道，要是一步也不走，它今晚能学到什么？':
        getDayWinner(1)==='draw'?'再多走一步，和棋就成了败局。':'三条路，尽头都是同一个死角。',
      noMove?'手机亮了。对局室发来一张图，九十个交叉点上，密密麻麻标满了你没走的第一手。':
        '手机亮了。赛会通知，首局棋谱已导入，模型正在更新。',
      noMove?'「明天，您想从哪一步开始？」':'你在复盘今晚这盘棋。隔壁机房里，它在复盘你。',
    ],
  });

  for (let slot = 0; slot < 7; slot += 1) {
    const day = slot + 2;
    if (slot === 0) scenes.push(makeAwakeningPreludeScene(day));
    scenes.push(makeChoiceScene(day, slot));
    const pieceKey = state.selected[slot];
    if (!pieceKey) break;
    scenes.push(makeAwakeningScene(day, slot, pieceKey));
    scenes.push(makeMatchScene(day, slot, pieceKey));
    if (!isDayCompleted(day)) break;
  }

  if (state.selected.length === 7 && isDayCompleted(8)) {
    scenes.push({
      id: 'before-final',
      act: '终幕',
      title: '决战前夜',
      kind: 'story',
      image: {
        src: './assets/story-art/q-final.webp',
        alt: '棋手和 AI 隔着晨光相望，身后战马与青龙迎面相逢',
        className: 'final-night-visual',
      },
      quote: '「明天，你打算叫谁上场？」',
      body: [
        '教练把棋盒推到你跟前。你从车数到帅，一枚也没落下。盒底空了。',
        `手机震了两下。屏幕里，小家伙举着一枚棋子，笑得眼睛弯成了两道月牙。是你刚刚唤醒的${PIECE_BY_KEY[state.selected[6]].title}。`,
        '「明天，我们有一样多的棋魂了。」',
        '教练看着你。「怕不怕？」你回了一条语音。「明早九点。别迟到。」',
      ],
    });
    scenes.push({
      id: 'match-9',
      act: '终幕',
      title: '最终决战',
      kind: 'match',
      day: 9,
      matchTitle: '最终决战：全魂对决',
      objective: '双方全部觉醒。你必须正面击败 AI，以 8 胜结束十五番棋。',
      resultText: getDayWinner(1)==='draw'?'第九局，你赢了。八胜一和，十五番棋到此结束。':'第九局，你赢了。八胜一负，十五番棋到此结束。',
      quote: '对面的小家伙先开了口。「今天，轮到我出题了。」',
      body: Chronicle.passage(9),
    });
  }

  if (isDayCompleted(9)) {
    scenes.push({
      id: 'ending',
      act: '尾声',
      title: '人类的奖杯',
      kind: 'story',
      image: {
        src: './assets/story-art/victory.svg',
        alt: '金色奖杯正中镶着一枚王字棋子，底座刻着第九冠',
      },
      quote: '第九座奖杯，正好填满最后一格。',
      body: [
        '木匠把卷尺递给你。这回，教练自己搬了把椅子，踩上去量。',
        '手机响了。又是一马两兵。等等，这次怎么有枚红兵？',
        '你伸手把窗台上的豆浆拿回来，趁热喝了一大口。',
        '「等会儿，先腾张桌子。教练，你也来。」',
      ],
    });
    scenes.push({
      id: 'handicap-intro',
      image: {src:PIECE_BY_KEY.horse.image,alt:PIECE_BY_KEY.horse.imageAlt},
      act: '终幕之后',
      title: '让魂挑战',
      kind: 'story',
      quote: '「既然赢了，敢不敢让它一匹马？」',
      body: [
        '教练伸手去拿你的红马。小马赶紧往后缩，差点把身后的车撞翻。',
        '「棋子都留着。」你解下它的玉坠，「这盘，只许你走日字。」',
        '你执红先行，AI 仍然七魂全开。选中的棋子恢复传统走法。赢下这盘，才能记下让魂分。',
      ],
    });
    scenes.push({
      id: 'handicap-choice',
      act: '终幕之后',
      title: '选择让魂',
      kind: 'handicap-choice',
      quote: '点选要让出的棋子。它们仍在盘上，按传统走法行动。',
      body: [
        '你执红先行，AI 七魂全开。金色角标是单枚让分，点选后变成「让」。',
        '同类棋子全部让出有额外加分，帅除外。再点一次可以取消。',
      ],
    });
    scenes.push({
      id: 'match-handicap',
      act: '最终挑战',
      title: '极限让魂',
      kind: 'match',
      day: 10,
      matchTitle: '极限让魂：最终分数',
      objective: '你先手执红。AI 七魂全开，你按选择让出对应棋魂。获胜后记录让魂分。',
      resultText: '让魂挑战成功。教练在棋谱背面记下了这一局的让子。',
      quote: state.handicapDisabled.some(id=>id.startsWith('horse-'))?'「这回，我想看看它怎么对付一匹普通的马。」':'「说好了，这盘谁也不许偷换玉坠。」',
      body: [
        'AI 指着棋盒，一副跃跃欲试的样子。你把盒盖轻轻掀开。',
        {cue:'askPieces'},
        state.handicapDisabled.some(id=>id.startsWith('horse-'))?'你把小马的玉坠系好。它迫不及待地在桌角蹦了两下。「再来！这回，谁来借我个肩膀？」':'刚才还安静的棋盒里又响起一阵嘀咕。大家都忙着研究下一盘该怎么走。',
      ],
    });
    if (isDayCompleted(10)) {
      scenes.push({
        id: 'handicap-ending',
        act: '挑战结算',
        title: '最终分数',
        kind: 'ending',
        quote: '「再让一枚，试试？」',
        body: ['教练把棋盒推回你面前。对面的小家伙也跟着点了点头。'],
      });
    }
  }

  return clampScenes(scenes);
}

function clampScenes(scenes) {
  state.currentScene = clamp(state.currentScene, 0, scenes.length - 1);
  state.maxScene = clamp(Math.max(state.maxScene, state.currentScene), 0, scenes.length - 1);
  return scenes;
}

function makeAwakeningPreludeScene(day) {
  return {
    id: `awakening-prelude-${day}`,
    act: getActLabel(day),
    title: '棋魂觉醒 · 上',
    kind: 'story',
    image: {
      src: './assets/story-art/q-awaken.webp',
      alt: '棋盒突然打开，一匹小马踏着金光跃到你面前',
    },
    quote: '棋盒里，有谁在敲门。',
    body: [
      '嗒。你刚合上棋盒，盒盖又自己弹开了。',
      '一匹巴掌大的小马蹿出来，在盘上跳了个日字，踩着一枚兵，又跳了一次。',
      '「等等，谁教你这么走的？」小马得意地打了个响鼻。',
      '车、炮、兵、仕、相、帅也跟着亮了。你试着同时按住两枚，光却熄了一半。看来，一天只能叫醒一种。',
    ],
  };
}

function makeChoiceScene(day, slot) {
  const selectedKey = state.selected[slot] || null;
  return {
    id: `choice-${day}`,
    act: getActLabel(day),
    title: day === 2 ? '棋魂觉醒 · 下' : '选择棋魂',
    kind: 'choice',
    day,
    slot,
    selectedKey,
    quote: day === 2
      ? '七枚棋魂，今天只能唤醒一种。'
      : '昨天的招数，AI 已经学会。今天轮到谁出场？',
    body: [
      day === 2
        ? '你不能一次把所有变化都亮出来。AI 学得太快，今天暴露的能力，明天就会出现在它的棋谱里。'
        : '赛前的机房整夜未熄。AI 复盘了你昨天展露的棋魂，并把它加入今天的模型。',
      day === 2
        ? '今天选的棋魂，明天对手也能用。'
        : '每天只唤醒一枚，才能一直领先一步。',
    ],
  };
}

function makeAwakeningScene(day, slot, pieceKey) {
  const piece = PIECE_BY_KEY[pieceKey];
  return {
    id: `awakening-${day}`,
    act: getActLabel(day),
    title: piece.actTitle,
    kind: 'awakening',
    day,
    slot,
    pieceKey,
    image: {
      src: piece.image,
      alt: piece.imageAlt,
      className: 'soul-awakening-visual',
    },
    quote: piece.quote,
    body: [
      piece.fantasy,
      piece.awakening,
      day === 8
        ? '棋盒里再没有动静了。明天，对面那七种棋子也会全部醒来。'
        : `你在棋谱的第${day}页写下「${piece.actTitle}」。这一页，今晚才会交到 AI 手里。`,
    ],
  };
}

function makeMatchScene(day, slot, pieceKey) {
  const piece = PIECE_BY_KEY[pieceKey];
  const previous = state.selected.slice(0, slot).map((key) => PIECE_BY_KEY[key].name).join('、') || '无';
  const current = state.selected.slice(0, slot + 1).map((key) => PIECE_BY_KEY[key].name).join('、');
  const resultText = `第${day}局，你赢了。比分来到 ${day - 1} 比 ${getScoreAfterDay(day).aiWins}。`;
  return {
    id: `match-${day}`,
    act: getActLabel(day),
    title: `第${day}局`,
    kind: 'match',
    day,
    slot,
    pieceKey,
    matchTitle: `第${day}局：${piece.title}登场`,
    objective: `你方觉醒：${current}。AI 已掌握：${previous}。必须获胜才能进入下一幕。`,
    resultText,
    quote: `今天只有你能用${piece.title}。明天，它也会出现在对面。`,
    body: Chronicle.passage(day,pieceKey),
  };
}

function getHandicapPairBonus(pieceKey) {
  if (pieceKey === 'king') return 0;
  return Math.ceil((HANDICAP_SOUL_SCORES[pieceKey] || 0) * 0.25);
}

function getHandicapPiecesByKey(pieceKey) {
  return HANDICAP_START_PIECES.filter((piece) => piece.key === pieceKey);
}

function getHandicapSingleScore(pieceId) {
  const piece = HANDICAP_START_BY_ID[pieceId];
  if (!piece) return 0;
  const count = getHandicapPiecesByKey(piece.key).length || 1;
  return Math.ceil((HANDICAP_SOUL_SCORES[piece.key] || 0) / count);
}

function getHandicapScore(ids = state.handicapDisabled) {
  const clean = sanitizeHandicapIds(ids);
  const base = clean.reduce((sum, id) => sum + getHandicapSingleScore(id), 0);
  const combo = ALL_PIECE_KEYS.reduce((sum, key) => {
    const pieces = getHandicapPiecesByKey(key);
    if (pieces.length <= 1) return sum;
    return pieces.every((piece) => clean.includes(piece.id)) ? sum + getHandicapPairBonus(key) : sum;
  }, 0);
  return base + combo;
}

function getBestHandicapScore() {
  return Math.max(0, Math.trunc(Number(state.achievements?.handicapBestScore) || 0));
}

function sanitizeHandicapIds(ids) {
  if (!Array.isArray(ids)) return [];
  const expanded = ids.flatMap((id) => {
    if (HANDICAP_START_BY_ID[id]) return [id];
    if (PIECE_BY_KEY[id]) return getHandicapPiecesByKey(id).map((piece) => piece.id);
    return [];
  });
  return expanded.filter((id, index, arr) => HANDICAP_START_BY_ID[id] && arr.indexOf(id) === index);
}

function getHandicapDisabledKeys(ids = state.handicapDisabled) {
  const clean = sanitizeHandicapIds(ids);
  return ALL_PIECE_KEYS.filter((key) => getHandicapPiecesByKey(key).some((piece) => clean.includes(piece.id)));
}

function getHandicapEnabledKeys(ids = state.handicapDisabled) {
  const clean = sanitizeHandicapIds(ids);
  return ALL_PIECE_KEYS.filter((key) => getHandicapPiecesByKey(key).some((piece) => !clean.includes(piece.id)));
}

function formatHandicapKeys(ids = state.handicapDisabled) {
  const clean = sanitizeHandicapIds(ids);
  if (!clean.length) return '未让魂';
  return clean.map((id) => formatHandicapPiece(id)).join('、');
}

function formatHandicapPiece(id) {
  const item = HANDICAP_START_BY_ID[id];
  if (!item) return '';
  const piece = PIECE_BY_KEY[item.key];
  return `${item.side}${piece.name}`;
}

function formatSoulKeys(keys, emptyText = '无') {
  const clean = Array.isArray(keys)
    ? keys.filter((key, index, arr) => PIECE_BY_KEY[key] && arr.indexOf(key) === index)
    : [];
  if (!clean.length) return emptyText;
  return clean.map((key) => `${PIECE_BY_KEY[key].name}魂`).join('、');
}

function getScoreAfterDay(day) {
  let aiWins = 0;
  let playerWins = 0;
  for (let currentDay = 1; currentDay <= Math.min(9, day); currentDay += 1) {
    const winner = getDayWinner(currentDay) || (currentDay === 1 ? 'ai' : 'player');
    if (winner === 'player') playerWins += 1;
    if (winner === 'ai') aiWins += 1;
  }
  return { aiWins, playerWins };
}

function getActLabel(day) {
  return `第${day}天`;
}

function isDayCompleted(day) {
  return state.completedDays.includes(day);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isCurrentMatchActive(scene) {
  return scene.kind === 'match' && state.activeMatch === scene.id;
}

function getActiveRenderScene(scene) {
  return state.activeMatch === PRACTICE_MATCH_SCENE.id ? PRACTICE_MATCH_SCENE : scene;
}

function isMatchCompleted(scene) {
  if (scene.kind !== 'match' || !isDayCompleted(scene.day)) return false;
  if (scene.day !== 10) return true;
  // Another handicap line still needs its own briefing. Keep the unlocked ending.
  const previous = sanitizeHandicapIds(getMatchResultForDay(10)?.handicapDisabled || []);
  const selected = sanitizeHandicapIds(state.handicapDisabled);
  return previous.length === selected.length && previous.every(id=>selected.includes(id));
}

function completeCurrentScene() {
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  if (!scene) return;
  if (scene.kind === 'match' && !isMatchCompleted(scene)) {
    startMatch(scene);
    return;
  }
  if (scene.kind === 'choice') {
    const editing = isChoiceEditing(scene.slot);
    const pendingKey = state.pendingChoice?.[scene.slot] || null;
    if (!editing) {
      delete state.pendingChoice?.[scene.slot];
      moveToScene(state.currentScene + 1);
      return;
    }
    if (pendingKey) {
      confirmSoulChoice(scene.slot);
      return;
    }
    return;
  }
  if (scene.kind === 'handicap-choice') {
    state.handicapDisabled = sanitizeHandicapIds(state.handicapDisabled);
    saveState();
    moveToScene(state.currentScene + 1);
    return;
  }
  moveToScene(state.currentScene + 1);
}

function moveToScene(index) {
  const scenes = buildScenes();
  state.currentScene = clamp(index, 0, scenes.length - 1);
  state.maxScene = Math.max(state.maxScene, state.currentScene);
  state.activeMatch = null;
  saveState();
  render();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

function goScene(index) {
  if (state.activeMatch) postGameCommand('abort-ai');
  const scenes = buildScenes();
  const currentScene = scenes[state.currentScene];
  const nextIndex = clamp(index, 0, Math.min(state.maxScene, scenes.length - 1));
  const nextScene = scenes[nextIndex];
  if (currentScene?.kind === 'choice' && (!nextScene || nextScene.slot !== currentScene.slot)) {
    delete state.pendingChoice?.[currentScene.slot];
  }
  if (!nextScene || nextScene.kind !== 'choice' || nextScene.slot !== state.editingSlot) {
    state.editingSlot = null;
  }
  state.currentScene = nextIndex;
  state.activeMatch = null;
  saveState();
  render();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

function startMatch(scene) {
  state.activeMatch = scene.id;
  saveState();
  render();
  resetMatchPanel();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

let suspendedMatch = null;
function startPracticeMatch() {
  suspendedMatch = state.activeMatch;
  state.activeMatch = PRACTICE_MATCH_SCENE.id;
  delete state.matchResults[PRACTICE_MATCH_SCENE.id];
  render();
  resetMatchPanel();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

function closeMatch() {
  const scenes = buildScenes();
  const isPractice = state.activeMatch === PRACTICE_MATCH_SCENE.id;
  const scene = isPractice ? PRACTICE_MATCH_SCENE : scenes[state.currentScene];
  const goFirstWinEnding = scene?.id === 'match-1' && isDayCompleted(1) && getMatchResultForDay(1)?.win;
  state.activeMatch = null;
  postGameCommand('abort-ai');
  if (isPractice) {
    state.activeMatch = suspendedMatch;
    atHome = !practiceFromStory;
    practiceFromStory = false;
    delete state.matchResults[PRACTICE_MATCH_SCENE.id];
    render();
    window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
    return;
  }
  if (goFirstWinEnding) {
    moveToScene(state.currentScene + 1);
    return;
  }
  saveState();
  render();
}

function render() {
  if (atHome) return renderHome();
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  const activeScene = getActiveRenderScene(scene);
  const activeMatch = isCurrentMatchActive(activeScene);
  app.innerHTML = `
    <main class="shell${activeMatch ? ' is-playing' : ''}">
      ${activeMatch ? masthead(activeScene.practice ? '自由对弈' : activeScene.matchTitle,true) : renderStoryTrack(scenes)}
      <article class="story-panel kind-${activeMatch ? activeScene.kind : scene.kind}${activeMatch ? ' is-playing' : ''}">
        <div class="story-content">
          ${activeMatch ? renderEmbeddedMatch(activeScene) : renderStoryScene(scene)}
        </div>
      </article>
      ${activeMatch ? '' : renderSceneActions(scene)}
    </main>
  `;
  bindEvents();
  SceneSound.enter(activeMatch?activeScene:scene,activeMatch);
  if (!activeMatch) {
    bindStoryTrack();
    SoulStage.transition(scene);
    Cinema.decorate(scene);
  }
}

function renderSceneActions(scene) {
  const isEnding = scene.kind === 'ending';
  const primaryAction = isEnding ? 'retry-challenge' : scene.restartOnly ? (retainedOpening()?'return-route':'restart') : 'complete';
  const previousAction = state.currentScene > 0 ? 'prev' : 'practice';
  const previousLabel = state.currentScene > 0 ? '上一段' : '自由对弈';
  const previewKey = scene.kind === 'choice' ? getChoicePreviewKey(scene.slot) : null;
  const primaryDisabled = !isEnding
    && !scene.restartOnly
    && scene.kind === 'choice'
    && isChoiceEditing(scene.slot)
    && (!previewKey || !canUseSoulAtSlot(scene.slot, previewKey));
  return `
    <div class="scene-actions">
      <button type="button" class="nav-btn secondary" data-action="${previousAction}">${icon(state.currentScene ? 'previous' : 'practice')}${previousLabel}</button>
      <button type="button" class="nav-btn primary" data-action="${primaryAction}" ${primaryDisabled ? 'disabled' : ''}>${getPrimaryActionLabel(scene)}${icon(primaryAction === 'complete' ? 'arrow' : 'restart')}</button>
    </div>
  `;
}

// The chapter bar keeps the same scene indexes as manual and automatic saves.
function renderStoryTrack(scenes) {
  const scene = scenes[state.currentScene];
  const collapsed = state.mobileTrackCollapsed;
  return `
    <section class="story-track" aria-label="剧情进度">
      <header class="mast">
        <button class="back" data-action="home" aria-label="返回首页">${icon('back')}<span>首页</span></button>
        <h2><span>${scene.act}</span><b>${scene.title}</b></h2>
        <button class="directory" data-action="directory" aria-label="剧情目录，第${state.currentScene+1}段，共${scenes.length}段" title="剧情目录">
          ${icon('list')}<span>${state.currentScene + 1} / ${scenes.length}</span>
        </button>
        ${toolsBar()}
        <button class="track-toggle-button" data-action="toggle-track" aria-controls="story-route" aria-expanded="${!collapsed}" aria-label="${collapsed?'展开':'收起'}剧情进度">
          <span>${collapsed ? '展开' : '收起'}</span>${icon(collapsed?'down':'up')}
        </button>
      </header>
      <div class="track-nav" id="story-route" ${collapsed ? 'hidden' : ''}>
        <button class="track-page" data-scroll="-1" aria-label="向前浏览剧情轴">${icon('back')}</button>
        <div class="track-scroll">
          ${scenes.map((item, index) => renderTrackItem(item, index)).join('')}
        </div>
        <button class="track-page" data-scroll="1" aria-label="向后浏览剧情轴">${icon('next')}</button>
      </div>
    </section>`;
}

// Show only broad milestones for locked sections, never a future result or soul.
function trackLabel(scene,index) {
  if (index <= state.maxScene) return scene.title;
  const previews={'prologue-future':'序章 · 下','ai-era':'第一幕 · 上','human-hope':'第一幕 · 下',
    'match-1-before':'赛前','after-loss':'赛后','before-final':'决战前夜'};
  if (previews[scene.id]) return previews[scene.id];
  if (scene.kind==='match') return `第${scene.day}局`;
  if (scene.kind==='awakening') return '棋魂觉醒';
  if (scene.kind==='choice') return '选择棋魂';
  return scene.act;
}

function renderTrackItem(scene, index) {
  const unlocked = index <= state.maxScene;
  const current = index === state.currentScene;
  const won = scene.kind === 'match' && isDayCompleted(scene.day) && getDayWinner(scene.day)==='player';
  const label = trackLabel(scene,index);
  const symbol = !unlocked ? 'lock' : current ? '' : won ? 'crown' : 'check';
  return `<button type="button" class="track-item${current ? ' current' : ''}${unlocked ? '' : ' locked'}"
    data-action="track" data-index="${index}" ${unlocked ? '' : 'disabled'}
    aria-label="第${index+1}段，${label}${unlocked ? (won?'，已获胜':'') : '，未解锁'}"
    aria-current="${current ? 'step' : 'false'}">
      <span class="track-dot">${symbol?icon(symbol):''}</span>
      <span class="track-label">${label}</span>
    </button>`;
}

function openDirectory() {
  const scenes=buildScenes();
  const el=openSheet('剧情目录', `<nav class="scene-list" aria-label="跳转到已解锁的剧情">
    ${scenes.map((scene,i)=>`<button data-action="track" data-index="${i}" ${i<=state.maxScene?'':'disabled'}
      aria-current="${i===state.currentScene?'step':'false'}">
      <small>${String(i+1).padStart(2,'0')}</small><span>${scene.act}</span>
      <strong>${trackLabel(scene,i)}</strong>${icon(i>state.maxScene?'lock':i===state.currentScene?'check':'next')}
    </button>`).join('')}
  </nav>`);
  if(Chronicle.days().length)el.querySelector('.sheet-head h2').insertAdjacentHTML('afterend',Chronicle.shelfButton());
  const selected=el.querySelector('[aria-current=step]');
  selected.focus({preventScroll:true});
  selected.scrollIntoView({block:'center'});
}

function askInGame(title, message, label, accept) {
  const el = openSheet(title, `<p class="confirm-text">${escapeHtml(message)}</p>
    <div class="confirm-buttons">
      <button data-action="close-sheet">取消</button>
      <button class="action">${escapeHtml(label)}</button>
    </div>`);
  el.querySelector('.action').onclick = () => {
    el.close();
    accept();
  };
}

const infoTabs = [['settings','存档','save'],['stats','战绩','stats'],['author','作者','user']];

function toggleGameInfoPanel(open = !state.gameInfoOpen) {
  const previous = app.querySelector('.game-info-panel');
  if (!open) {
    previous?.close();
    state.gameInfoOpen = false;
    return;
  }
  if (previous?.open) return;
  state.notice = '';
  const dialog = document.createElement('dialog');
  dialog.className = 'game-info-panel';
  dialog.setAttribute('aria-label','信息与设置');
  dialog.innerHTML = `<div class="game-info-dialog">
    <div class="game-info-head">
      <strong>信息与设置</strong>
      <button class="nav-btn secondary compact" data-action="close-info" aria-label="关闭">${icon('close')}</button>
    </div>
    <div class="game-info-tabs" aria-label="信息分类">
      ${infoTabs.map(([key,name,symbol])=>`<button class="game-info-tab" data-action="info-tab" data-tab="${key}">${icon(symbol)}${name}</button>`).join('')}
    </div>
    <div class="game-info-content"></div>
  </div>`;
  dialog.onclose = () => {
    dialog.remove();
    state.gameInfoOpen = !!app.querySelector('.game-info-panel[open]');
  };
  dialog.onclick = e => { if(e.target===dialog) dialog.close(); };
  app.append(dialog);
  state.gameInfoOpen = true;
  updateInfoContent();
  dialog.showModal();
}

function setGameInfoTab(key) {
  state.gameInfoTab = infoTabs.some(([k])=>k===key) ? key : 'settings';
  state.notice = '';
  updateInfoContent();
}

function updateInfoContent() {
  const panel = app.querySelector('.game-info-panel');
  if (!panel) return;
  for (const tab of panel.querySelectorAll('[data-tab]')) {
    const active = tab.dataset.tab===state.gameInfoTab;
    tab.classList.toggle('active',active);
    tab.setAttribute('aria-pressed',active);
  }
  const content = panel.querySelector('.game-info-content');
  const action = content.contains(document.activeElement) && document.activeElement.dataset.action;
  content.innerHTML = state.gameInfoTab==='author' ? renderInfoAuthorPage()
    : state.gameInfoTab==='stats' ? renderInfoStatsPage() : renderInfoSettingsPage();
  content.scrollTop = 0;
  if (action) content.querySelector(`[data-action="${action}"]`)?.focus({preventScroll:true});
}

function renderInfoAuthorPage() {
  const links = [
    ['practice','作者游戏合集','https://kw66.github.io/games/'],
    ['book','项目源码 · GitHub','https://github.com/kw66/kw-chess'],
    ['external','小红书交流与反馈','http://xhslink.com/o/8vKGpeVaZ7a']
  ];
  return `<div class="game-info-page author-page">
    <div class="album-heading"><img src="./assets/story-art/q-champion.webp" alt="">
      <div><small>作者</small><h2><a href="https://kw66.github.io/games/" target="_blank" rel="noreferrer">落星峦</a></h2>
      <p>科王象棋 · 七魂觉醒</p></div>
    </div>
    ${links.map(([symbol,label,url])=>`<a class="about-link" href="${url}" target="_blank" rel="noreferrer">${icon(symbol)}${label}${icon('next')}</a>`).join('')}
  </div>`;
}

function renderSoulOrder(keys) {
  const order = Array.isArray(keys) ? keys.map(k=>PIECE_BY_KEY[k]).filter(Boolean).slice(0,7) : [];
  return `<div class="soul-order" aria-label="觉醒顺序">
    ${Array.from({length:7},(_,i)=>order[i]
      ? `<span class="order-stone" title="第${i+1}枚 · ${order[i].title}">${order[i].name}</span>`
      : `<span class="order-stone empty">${i+1}</span>`).join('')}
  </div>`;
}

function renderInfoSettingsPage() {
  const scene = buildScenes()[state.currentScene];
  const portrait = PIECE_BY_KEY[state.selected.at(-1)] || PIECE_BY_KEY.horse;
  const slot = (name, snapshot, empty,clearance=false) => `<section class="game-info-card save-card">
    <div class="save-card-head">
      <h2>${name}</h2>
      <span>${snapshot ? escapeHtml(formatSaveTime(snapshot.savedAt)) : '空位'}</span>
    </div>
    ${snapshot ? `<p>${escapeHtml(snapshot.sceneTitle || getSnapshotProgressText(snapshot))} · 觉醒顺序</p>${renderSoulOrder(snapshot.selected)}` : `<p>${empty}</p>`}
    ${clearance&&snapshot?`<button class="nav-btn compact restore-clearance" data-action="load-clearance">${icon('load')}读回通关进度</button>`:''}
  </section>`;
  return `<div class="game-info-page settings-page">
    <div class="album-heading">
      <img src="${portrait.image}" alt="">
      <div><small>当前进度 · ${scene.act}</small><h2>${scene.title}</h2><p>已觉醒 ${state.selected.length} / 7</p></div>
      <button data-action="audio" aria-label="切换全部声音" class="nav-btn compact" aria-pressed="${soundOn}" title="切换全部声音">${icon(soundOn?'sound':'mute')}</button>
    </div>
    ${SceneSound.control()}
    <button type="button" class="motion-option" data-action="motion" aria-pressed="${SoulStage.reduced()}" ${SoulStage.prefers()?'disabled':''}>
      ${icon('spark')} 减少动效 <b>${SoulStage.prefers()?'跟随系统':SoulStage.reduced()?'已开启':'已关闭'}</b>
    </button>
    <div class="save-actions">
      <button class="nav-btn compact primary" data-action="manual-save">${icon('save')}存档</button>
      <button class="nav-btn compact" data-action="manual-load" ${state.manualSave?'':'disabled'}>${icon('load')}读档</button>
      <button class="nav-btn compact danger" data-action="restart">${icon('restart')}重开</button>
    </div>
    ${state.notice ? `<div class="storage-notice" role="status">${icon('check')}${escapeHtml(state.notice)}</div>` : ''}
    ${slot('手动存档',state.manualSave,'点「存档」保存当前段落与觉醒顺序。')}
    ${slot('通关存档',loadAutoClearanceSave(),'赢下第九局后，自动保存这条路线。',true)}
    <small>已完成的剧情棋谱随进度保存在当前浏览器。未下完的棋局不会恢复。</small>
  </div>`;
}

function renderInfoStatsPage() {
  const score = getScore();
  const stats = state.globalStats;
  const done = readDrills();
  const chapter = getSnapshotProgressText(state);
  const status = '十五番棋 · '+chapter;
  return `<div class="game-info-page stats-page">
    <div class="album-heading">
      <img src="./assets/story-art/${isDayCompleted(9)?'victory.svg':'q-champion.webp'}" alt="">
      <div><small>${status}</small><h2>你 ${score.playerWins}　·　${score.aiWins} AI</h2><p>最佳让魂分　${getBestHandicapScore()}</p></div>
    </div>
    <section class="game-info-card save-card">
      <div class="save-card-head"><h2>觉醒顺序</h2><span>${state.selected.length} / 7</span></div>
      ${renderSoulOrder(state.selected)}
      ${Chronicle.days().length?Chronicle.shelfButton():''}
    </section>
    <section class="game-info-card save-card">
      <div class="save-card-head"><h2>图鉴演练</h2><span>${done.size} / 7</span></div>
      <div class="drill-collection">${PIECES.map(piece=>`<figure class="${done.has(piece.key)?'earned':''}">
        <img src="${piece.image}" alt=""><figcaption>${piece.name}</figcaption></figure>`).join('')}</div>
      <p>${done.size===7?'七招集齐。带上它们，去下一盘七魂全开吧。':'在图鉴或觉醒页完成试走，就能点亮对应棋魂。'}</p>
    </section>
    ${stats?`<section class="game-info-card save-card"><h2>全站统计</h2><div class="stat-grid">
       <span>访问 ${formatCompactCount(stats.totalPv)} · 今日 ${formatCompactCount(stats.todayPv)}</span>
       <span>访客 ${formatCompactCount(stats.totalUv)} · 今日 ${formatCompactCount(stats.todayUv)}</span>
    </div></section>`:`<small>${escapeHtml(state.globalStatsStatus)}</small>`}
  </div>`;
}

function renderChallengeResult(scene) {
  const ids = sanitizeHandicapIds(state.achievements?.handicapBestSouls || []);
  const bonus = ALL_PIECE_KEYS.map(key=>{
    const group = getHandicapPiecesByKey(key);
    if (group.length<2 || !group.every(piece=>ids.includes(piece.id))) return '';
    return `<span class="extra">${PIECE_BY_KEY[key].name}类全让 +${getHandicapPairBonus(key)}</span>`;
  }).join('');
  const chips = ids.map(id=>`<span>${formatHandicapPiece(id)} +${getHandicapSingleScore(id)}</span>`).join('');
  return `<section class="challenge-result">
    <figure><img src="./assets/story-art/q-champion.webp" alt="棋手在晨光中举起奖杯">
      <figcaption>${icon('crown')}让魂挑战 · 达成</figcaption>
    </figure>
    <div class="record-detail">
      <h2>最佳让魂分 <strong>${getBestHandicapScore()}</strong> 分</h2>
      <h3>最佳组合</h3>
      <div class="score-chips">${chips || '未让出棋子'}${bonus}</div>
      <p>${scene.body[0]}</p>
      ${SceneSound.quote(scene)}
    </div>
  </section>`;
}

function renderStoryScene(scene) {
  if (scene.id==='handicap-ending') return renderChallengeResult(scene);
  if (isMatchCompleted(scene)) return renderAfterMatch(scene);
  return `
    <div class="desktop-heading">
      <div class="scene-heading">
        <p class="scene-act">${scene.act}</p>
        <h1>${scene.title}</h1>
      </div>
      ${scene.kind==='choice'&&scene.slot>0?Chronicle.learned(scene):SceneSound.quote(scene)}
    </div>
    ${shouldShowScoreStrip(scene) ? renderScoreStrip(scene) : ''}
    ${renderSceneImage(scene)}
    ${(scene.kind === 'choice' || scene.kind === 'match' || scene.kind === 'handicap-choice') ? '' : `
      <div class="story-text">
        ${scene.body.map((paragraph) => `<p>${paragraph}</p>`).join('')}
        ${scene.id==='first-win-ending'?Chronicle.card(1):''}
      </div>
    `}
    ${scene.kind === 'choice' ? renderChoice(scene) : ''}
    ${scene.kind === 'handicap-choice' ? renderHandicapChoice(scene) : ''}
    ${scene.kind === 'awakening' ? renderAbility(scene) : ''}
    ${scene.kind === 'match' ? renderMatchBrief(scene) : ''}
    ${scene.kind === 'match' && getRetryText(scene) ? `<p class="retry-text">${getRetryText(scene)}</p>` : ''}
  `;
}

function renderSceneImage(scene) {
  if (scene.id==='ending') return `<figure class="story-visual championship">
    <img src="${scene.image.src}" alt="${scene.image.alt}"><figcaption>第 九 冠</figcaption>
    <button class="nav-btn letter-open" data-action="last-letter">${icon('practice')}打开 AI 的残局图${icon('next')}</button></figure>`;
  if (scene.id==='human-hope') return `<figure class="story-visual contract">
      <span>中国象棋 · 人机邀请赛</span><strong>十五番棋</strong>
      <p>每日一局　八胜为先</p><p>双方轮流执红先行</p>
      <small>每局结束后，允许更新模型。</small><b>棋院</b></figure>`;
  if (!scene.image) return '';
  return `
    <figure class="story-visual ${scene.image.className || ''}">
      <img src="${escapeAttr(scene.image.src)}" alt="${escapeAttr(scene.image.alt || '')}" loading="eager" decoding="async">
    </figure>
  `;
}

function shouldShowScoreStrip(scene) {
  if (scene.scoreHidden) return false;
  if (scene.kind === 'match') return true;
  return scene.id === 'before-final' || scene.id === 'ending';
}

function renderScoreStrip(scene) {
  const day = scene.id === 'before-final' ? 8 : (scene.day || 9);
  const score = getScoreAfterDay(isDayCompleted(day) ? day : day-1);
  return `
    <div class="story-score">
      <span>十五局八胜</span>
      <strong>AI ${score.aiWins} : ${score.playerWins} 你</strong>
      <span>觉醒 ${Math.min(state.selected.length, (scene.day || 9)-1)} / 7</span>
    </div>
  `;
}

function renderChoice(scene) {
  const selectedKey = getChoicePreviewKey(scene.slot);
  const selectedPiece = selectedKey ? PIECE_BY_KEY[selectedKey] : null;
  // Previewing a drill should never commit or preselect a soul for the player.
  const sample = selectedPiece || [PIECE_BY_KEY.horse, ...PIECES].find(p=>canUseSoulAtSlot(scene.slot,p.key));
  const confirmed = state.selected[scene.slot] === selectedKey;
  const editing = isChoiceEditing(scene.slot);
  const usable = !selectedKey || canUseSoulAtSlot(scene.slot, selectedKey);
  const heading = selectedPiece
    ? `${confirmed ? '已选择' : (editing ? '待觉醒' : '预览')} · ${selectedPiece.name}魂`
    : `先试${sample.title}，再点牌选择`;
  const hint = selectedPiece
    ? (confirmed
      ? '下一段进入觉醒'
      : (editing
        ? (usable ? '确认后进入觉醒剧情' : '这枚棋魂已觉醒，请换一枚')
        : '这里只是查看，下一段仍按当前路线继续'))
    : '确认前可以反复试走';
  return `
    <section class="choice-panel" aria-label="选择觉醒棋魂">
      <div class="choice-head">
        <strong>${heading}</strong>
        <span>${hint}</span>
      </div>
      <div class="soul-picker" aria-label="棋魂候选">
        ${PIECES.map((piece) => renderSoulButton(scene, piece, selectedKey)).join('')}
        <button class="jump-trial" data-action="jump-trial">${icon('practice')}试走${sample.name}${icon('down')}</button>
      </div>
      ${lesson(sample)}
    </section>
  `;
}

function renderHandicapChoice(scene) {
  const disabled = sanitizeHandicapIds(state.handicapDisabled);
  const score = getHandicapScore(disabled);
  const bestScore = getBestHandicapScore();
  return `
    <section class="choice-panel handicap-panel" aria-label="选择让魂棋子">
      <div class="choice-head">
        <strong>当前让魂分 ${score}</strong>
        <span>历史最佳 ${bestScore}</span>
      </div>
      <div class="choice-context compact">
        <p>${scene.body[0]}</p>
        <p>${scene.body[1]}</p>
      </div>
      ${renderHandicapBoard(disabled)}
      <div class="handicap-summary" aria-live="polite">
        <strong>${formatHandicapKeys(disabled)}</strong>
        <p>${renderHandicapScoreFormula(disabled)}</p>
      </div>
    </section>
  `;
}

function renderHandicapBoard(disabled) {
  const cells = [];
  for (let row = 5; row < 10; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      const item = HANDICAP_START_PIECES.find((piece) => piece.row === row && piece.col === col);
      cells.push(renderHandicapBoardCell(row, col, item, item ? disabled.includes(item.id) : false));
    }
  }
  return `
    <div class="handicap-board-wrap" aria-label="开局棋盘让魂选择">
      <div class="handicap-board" role="group" aria-label="红方半场，点击棋子切换让魂">
        <svg viewBox="0 0 540 300" aria-hidden="true">
          <path d="M30 30H510V270H30ZM30 90H510M30 150H510M30 210H510M90 30V270M150 30V270M210 30V270M270 30V270M330 30V270M390 30V270M450 30V270M210 150L330 270M330 150L210 270" fill="none" stroke="#956334" stroke-width="1.5"/>
        </svg>
        ${cells.join('')}
      </div>
    </div>
  `;
}

function renderHandicapBoardCell(row, col, item, selected) {
  if (!item) return `<span class="handicap-cell" aria-hidden="true" data-row="${row}" data-col="${col}"></span>`;
  const piece = PIECE_BY_KEY[item.key];
  const single = getHandicapSingleScore(item.id);
  const selectedText = selected ? '已让' : '保留';
  return `
    <button
      type="button"
      class="handicap-cell has-piece${selected ? ' selected' : ''}"
      data-action="toggle-handicap-soul"
      data-piece="${item.id}"
      data-row="${row}"
      data-col="${col}"
      aria-pressed="${selected ? 'true' : 'false'}"
      aria-label="${selectedText}${formatHandicapPiece(item.id)}，${single}分"
    >
      <span class="handicap-piece-glyph">${piece.name}</span>
      <small>${selected ? '让' : single}</small>
    </button>
  `;
}

function renderHandicapScoreFormula(ids) {
  const clean = sanitizeHandicapIds(ids);
  if (!clean.length) return '未让出棋魂，获胜后分数为 0。';
  const baseText = clean.map((id) => `${formatHandicapPiece(id)} ${getHandicapSingleScore(id)}`).join('，');
  const comboText = ALL_PIECE_KEYS.map((key) => {
    const pieces = getHandicapPiecesByKey(key);
    if (pieces.length <= 1 || !pieces.every((piece) => clean.includes(piece.id))) return '';
    return `${PIECE_BY_KEY[key].name}类全让 +${getHandicapPairBonus(key)}`;
  }).filter(Boolean).join('，');
  return comboText ? `${baseText}；${comboText}` : baseText;
}

function renderSoulButton(scene, piece, selectedKey) {
  const usedSlot = state.selected.indexOf(piece.key);
  const usedElsewhere = usedSlot >= 0 && usedSlot !== scene.slot && selectedKey !== piece.key;
  const usedLater = usedSlot > scene.slot;
  const usedEarlier = usedSlot >= 0 && usedSlot < scene.slot;
  const selected = selectedKey === piece.key;
  const confirmed = state.selected[scene.slot] === piece.key;
  const currentRoute = state.selected[scene.slot] === piece.key;
  const disabled = isChoiceEditing(scene.slot) && usedEarlier;
  const status = selected
    ? (confirmed ? '已确认' : '待确认')
    : (currentRoute ? '当前路线' : (usedLater ? '改写后续' : (usedEarlier ? '已觉醒' : piece.actTitle)));
  return `
    <button
      type="button"
      class="soul-button${selected ? ' selected' : ''}${usedElsewhere ? ' used' : ''}"
      data-action="choose-soul" aria-pressed="${selected}"
      data-slot="${scene.slot}"
      data-piece="${piece.key}"
      ${disabled ? 'disabled' : ''}
    >
      <img class="soul-portrait" src="${piece.image}" alt="">
      <span class="soul-button-text">
        <strong>${piece.title}</strong>
        <small>${status}</small>
      </span>
    </button>
  `;
}

function renderAbility(scene) {
  const pieceKey = scene.pieceKey;
  const piece = PIECE_BY_KEY[pieceKey];
  if (!piece) return '';
  return `
    <div class="awakening-actions soul-adjust" aria-label="${piece.name}魂调整">
      <button class="soul-rule" data-action="guide" data-piece="${piece.key}">${icon('spark')}试试${movesGuide[piece.key][0]}</button>
      <button type="button" class="nav-btn secondary compact" data-action="back-choice" data-day="${scene.day}" data-slot="${scene.slot}">${icon('undo')}重新选择棋魂</button>
    </div>
  `;
}

function getMatchResultText(scene) {
  if (scene.day === 10) return `本局让魂分 ${state.matchResults[scene.id]?.handicapScore || 0}，历史最佳 ${getBestHandicapScore()}。`;
  if (scene.id === 'match-1' && getMatchResultForDay(1)?.win) {
    return '第一局，你赢了。你 1 比 0 领先。';
  }
  return scene.resultText;
}

function getMatchBody(scene) {
  if (scene.day===1&&getMatchResultForDay(1)?.plies===0&&!getMatchResultForDay(1)?.win) return [
    '你把手从炮上移开，按停棋钟。对面的指示灯闪了两下。',
    {cue:'aiQuiet'},
    '你合上棋盒。「明早九点，我来出第一步。」',
  ];
  if (scene.id === 'match-1' && getMatchResultForDay(1)?.win) {
    return [
      '你抬头看向教练。他下意识地摸了摸口袋里的卷尺。',
    ];
  }
  return scene.body;
}

function renderAfterMatch(scene) {
  const result = state.matchResults[scene.id] || {};
  const won = getDayWinner(scene.day)==='player';
  const artwork = Chronicle.art(scene.day);
  const side = getPlayerSideForDay(scene.day)==='red' ? '执红' : '执黑';
  const moves = result.plies ? ` · 共 ${result.plies} 手` : '';
  const caption = scene.day===10 ? '让魂挑战' : `第 ${scene.day} 局`;
  return `<section class="after-match">
    <div class="after-art"><div class="after-still" data-shot="${artwork.name}">
      <img src="${artwork.src}" alt="${artwork.alt}"><span class="shot-place">${artwork.place}</span>
    </div></div>
    <div class="after-copy">
      <div class="after-top">
        <span class="outcome-seal ${won?'win':''}">${icon(won?'crown':'flag')}${won?'胜局':result.outcome==='draw'?'和局':'负局'}</span>
        <span>${caption} · ${side}${moves}</span>
      </div>
      <h2>${getMatchResultText(scene)}</h2>
      ${result.lastLabel && result.detail && !String(result.detail).includes('认输') ? `<p class="last-stroke">${icon('stats')} ${escapeHtml(result.lastLabel)}　${escapeHtml(result.detail)}</p>`:''}
      <div class="story-text">${getMatchBody(scene).map(line=>line.cue?SceneSound.button(line.cue):`<p>${line}</p>`).join('')}</div>
      ${Chronicle.card(scene.day)}
      <button type="button" class="nav-btn compact" data-action="replay-match">${icon('restart')}重下本局</button>
    </div>
  </section>`;
}

function renderMatchBrief(scene) {
  const brief = getMatchBrief(scene);
  const art = PIECE_BY_KEY[scene.pieceKey]?.image || './assets/story-art/q-final.webp';
  return `
    <section class="match-brief${scene.day === 1 ? ' first-duel' : ''}" aria-label="本局提示">
      ${scene.day === 1 ? '<img class="first-duel-art" src="./assets/story-art/q-opening-duel.webp" width="2508" height="1412" alt="首局开场，系红发带的棋手在左侧执红，青玉 AI 在右侧执黑，双方隔着棋盘相对而坐。">' : `
      <div class="duel-art ${scene.pieceKey?'soul-duel':'opening-duel'}" style="--art:url('${escapeAttr(new URL(art,document.baseURI).href)}')">
        <span>第 ${'一二三四五六七八九十'[scene.day-1]} 局</span>
        <strong>${getPlayerSideForDay(scene.day)==='red'?'你执红 · 先行':'你执黑 · 后手'}</strong>
      </div>`}
      <div class="match-brief-title">
        <strong>${scene.matchTitle}</strong>
        <span>${brief.badge}</span>
      </div>
      <div class="match-brief-grid">
        ${brief.items.map((item) => `
          <div class="match-brief-item">
            <span>${item.label}</span>
            <strong>${item.value}</strong>
          </div>
        `).join('')}
      </div>
      <p>${brief.tip}</p>
    </section>
  `;
}

function getMatchBrief(scene) {
  if (scene.day === 10) {
    return {
      badge: `让魂分 ${getHandicapScore()}`,
      items: [
        { label: '保留觉醒', value: formatSoulKeys(getHandicapEnabledKeys()) },
        { label: '你方让出', value: formatHandicapKeys() },
        { label: 'AI 状态', value: '七魂全开' },
      ],
      tip: '你先手执红。获胜后，当前让魂分会写入最佳挑战分。',
    };
  }
  if (scene.day === 1) {
    return {
      badge: '旧棋对决',
      items: [
        { label: '你的执子', value: '红方先行' },
        { label: 'AI 状态', value: '传统走法' },
        { label: '推进方式', value: '下完或认输' },
      ],
      tip: '这一局没有棋魂，也没有新规则。获胜进入短结局，和棋、落败或认输开启棋魂篇。',
    };
  }
  if (scene.day === 9) {
    return {
      badge: '全魂决战',
      items: [
        { label: '你方觉醒', value: '车、马、炮、兵、仕、相、帅' },
        { label: 'AI 已掌握', value: '七枚棋魂' },
        { label: '开局比分', value: `AI ${getScoreAfterDay(8).aiWins} : 7 你` },
      ],
      tip: '你执红先行。再下一城，就能拿下十五番棋的第八胜。',
    };
  }
  const piece = PIECE_BY_KEY[scene.pieceKey];
  const player = state.selected.slice(0, scene.slot + 1).map((key) => PIECE_BY_KEY[key].name).join('、');
  const ai = state.selected.slice(0, scene.slot).map((key) => PIECE_BY_KEY[key].name).join('、') || '仍是旧棋';
  return {
    badge: '今日独有',
    items: [
      { label: '今日新魂', value: `${piece.name}魂` },
      { label: '你方觉醒', value: player },
      { label: 'AI 已掌握', value: ai },
    ],
    tip: `对手明天才会学会${piece.name}魂。${piece.role}`,
  };
}

function getPrimaryActionLabel(scene) {
  if (scene.kind === 'ending') return '再选一组';
  if (scene.id==='ending') return '前往让魂挑战';
  if (scene.restartOnly) return retainedOpening()?'回到棋魂篇':'重新开始';
  if (scene.kind === 'handicap-choice') return '开始让魂挑战';
  if (scene.kind === 'choice') {
    const previewKey = getChoicePreviewKey(scene.slot);
    if (!previewKey) return '请点选棋魂';
    if (isChoiceEditing(scene.slot)) return `唤醒${PIECE_BY_KEY[previewKey].title}`;
    return '下一段';
  }
  if (scene.kind === 'awakening') return `前往第${scene.day}局`;
  if (scene.kind !== 'match') return '下一段';
  if (isMatchCompleted(scene)) return '下一段';
  return scene.day === 1 ? '执红开局' : '开始对局';
}

function renderEmbeddedMatch(scene) {
  const firstDay = scene.day === 1;
  const actionClass = firstDay ? ' five' : ' four';
  const exitLabel = scene.practice && !practiceFromStory ? '返回首页' : '返回剧情';
  const metaLabel = scene.practice ? (practice.side === 'red' ? '执红 · 先手' : '执黑 · 后手') : firstDay ? '可认输推进' : '必须获胜';
  const liveHint = getDefaultLiveHint(scene);
  const side = scene.practice ? practice.side : getPlayerSideForDay(scene.day);
  const meRed = side==='red';
  const opponent=scene.practice&&practice.mode==='kw'&&practice.guest&&reviewedContestants().find(g=>g.id===practice.guest);
  return `
    <div class="story-game-shell">
      <div class="story-game-board">
        <div class="story-game-frame-wrap" data-game-frame-wrap>
          <iframe
            id="story-game-frame"
            class="story-game-frame"
            src="${buildGameSrc(scene)}"
            title="${scene.matchTitle}"
            allow="fullscreen"
            data-story-game-frame
          ></iframe>
          <div class="story-game-loading" aria-hidden="true">棋盘载入中</div>
          ${SoulStage.opening(scene)}
        </div>
        ${BoardAssist.bar()}
        <div class="story-game-actions${actionClass}">
          <button type="button" class="nav-btn secondary compact" data-game-command="restart">${icon('restart')}重开</button>
          <button type="button" class="nav-btn secondary compact" data-game-command="undo" disabled>${icon('undo')}悔棋</button>
          <button type="button" class="nav-btn secondary compact" data-game-command="review" disabled>${icon('review')}复盘</button>
          ${firstDay ? `<button type="button" class="nav-btn primary compact" data-game-command="resign">${icon('flag')}认输</button>` : ''}
          <button type="button" class="nav-btn secondary compact" data-action="exit-match">${icon(scene.practice && !practiceFromStory ? 'home' : 'story')}${exitLabel}</button>
        </div>
      </div>
      <div class="story-game-side" data-side="${side}" data-turn="red" data-soul="${scene.pieceKey||''}">
        <div class="story-game-meta">
          <span>${scene.matchTitle}</span>
          <strong>${metaLabel}</strong>
        </div>
        <div class="game-verdict" role="status" hidden></div>
        <section class="story-side-card story-winrate" aria-label="局势估计 · 我方">
          <div class="opponents">
            <div data-player="${side}">${SceneSound.face('我','grit')}<span>你<small>${meRed?'红':'黑'}方</small></span></div>
            <div class="estimate"><strong id="story-player-pct">${DEFAULT_MATCH_PROGRESS.playerPct}%</strong><span>我方局势</span></div>
            <div data-player="${meRed?'black':'red'}">${SceneSound.face('机','grit')}<span>${escapeHtml(opponent?.name||'AI')}<small>${meRed?'黑':'红'}方</small></span></div>
          </div>
          <div class="story-winrate-track" aria-hidden="true">
            <div id="story-player-fill" class="story-player-fill" style="width:${DEFAULT_MATCH_PROGRESS.playerPct}%"></div>
          </div>
          ${SoulStage.rosterButton(scene)}
        </section>
        ${SoulStage.stageLine(scene)}
        <div class="recent-plies" hidden><span>${icon('review')}回看</span>
          ${[0,1].map(()=>'<button type="button" data-action="recent-move" hidden><small></small><b></b></button>').join('')}
        </div>
        <div class="check-warning" role="status" hidden><span></span><button data-game-command="inspect-threat">看威胁</button></div>
        <section class="story-side-card story-hint-card" aria-label="走法提示">
          <div class="story-side-title">
            <span class="hint-caption">${icon('book')}走法提示</span>
            <span class="story-turn-meta">
              <b id="story-turn-text">${DEFAULT_MATCH_PROGRESS.turnText}</b>
              <small id="story-round-text">${DEFAULT_MATCH_PROGRESS.roundText}</small>
            </span>
          </div>
          <button class="special-menu" data-game-command="special" hidden></button>
          <div class="special-tray" hidden></div>
          <div class="hint-deck">
          <div class="hint-line"><img class="hint-soul" hidden alt="">
          <div class="story-live-hint" id="story-live-hint" data-default-hint="${escapeAttr(getDefaultLiveHint(scene))}">${liveHint}</div></div>
          ${BoardAssist.template()}
          </div>
          ${BoardAssist.controls()}
        </section>
        <div class="legend"><span>可走</span><span>受伤</span><span>危险</span><span>叠层</span></div>
        <button class="reference" data-action="guide">${icon('book')}查看走法与规则</button>
      </div>
    </div>
  `;
}

function getDefaultLiveHint(scene) {
  if (scene.practice && practice.mode==='classic') return '点己方棋子，再点落点。红点可能让对手直接吃将。';
  if (scene.practice) return '点带星的棋子看新走法。选中兵或叠层棋子后，点「特殊操作」或双击棋子。';
  if (scene.day === 1) return '首局按传统走法。赢棋进入短结局，和棋、落败或认输开启棋魂篇。';
  if (scene.day === 10) return `让魂挑战：你已让出${formatHandicapKeys()}，当前让魂分 ${getHandicapScore()}。`;
  if (scene.day === 9) return '双方全魂觉醒。点击带星棋子，查看它此刻能打出的能力。';
  const piece = PIECE_BY_KEY[scene.pieceKey];
  return piece.role;
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(value) {
  return escapeAttr(value).replace(/'/g, '&#39;');
}

function gameRuleParams(config) {
  const params = new URLSearchParams();
  params.set('mode', config.mode);
  if (config.mode === 'classic') params.set('classic', '1');
  if (config.redUpgrades.length) params.set('pu', config.redUpgrades.join(','));
  if (config.blackUpgrades.length) params.set('au', config.blackUpgrades.join(','));
  if (config.redHandicapDisabled?.length) {
    params.set('phu', config.redHandicapDisabled.map((id) => {
      const item = HANDICAP_START_BY_ID[id];
      return `${item.col}_${item.row}`;
    }).join(','));
  }
  return params;
}

function buildGameSrc(scene) {
  const config = getMatchConfig(scene);
  const params = gameRuleParams(config);
  params.set('ui','light2');
  params.set('levelId', String(config.levelId));
  params.set('ai', '1');
  params.set('aiSide', config.aiSide);
  params.set('aiTime', '3000');
  if(scene.practice&&config.mode==='kw'&&practice.guest&&reviewedContestants().some(g=>g.id===practice.guest))
    params.set('guest',practice.guest);
  if (SoulStage.reduced()) params.set('quiet','1');
  if (BoardAssist.enabled()) params.set('preview','1');
  if (scene.pieceKey && !scene.practice) {
    params.set('newSoul',Object.keys(TYPE_TO_PIECE_KEY).find(t=>TYPE_TO_PIECE_KEY[t]===scene.pieceKey));
  }
  params.set('aiStrength', config.aiStrength || 'story');
  return `./index-legacy.html?${params.toString()}`;
}

function getPlayerSideForDay(day) {
  if (Number(day) === 10) return 'red';
  return Number(day) % 2 === 0 ? 'black' : 'red';
}

function getAiSideForDay(day) {
  return getPlayerSideForDay(day) === 'red' ? 'black' : 'red';
}

function buildSideMatchConfig(day, playerUpgrades, aiUpgrades) {
  const playerSide = getPlayerSideForDay(day);
  const aiSide = getAiSideForDay(day);
  return {
    playerSide,
    aiSide,
    playerUpgrades,
    aiUpgrades,
    redUpgrades: playerSide === 'red' ? playerUpgrades : aiUpgrades,
    blackUpgrades: playerSide === 'black' ? playerUpgrades : aiUpgrades,
  };
}

function getMatchConfig(scene) {
  if (scene.practice) {
    return {
      levelId: 199,
      mode: practice.mode,
      aiStrength: 'practice',
      ...buildSideMatchConfig(practice.side === 'red' ? 9 : 8, ALL_PIECE_KEYS, ALL_PIECE_KEYS),
    };
  }
  if (scene.day === 10) {
    const disabled = sanitizeHandicapIds(scene.handicapDisabled??state.handicapDisabled);
    const playerUpgrades = getHandicapEnabledKeys(disabled);
    return {
      levelId: 110,
      mode: 'mixed',
      aiStrength: 'story',
      playerSide: 'red',
      aiSide: 'black',
      playerUpgrades,
      aiUpgrades: ALL_PIECE_KEYS,
      redHandicapDisabled: disabled,
      redUpgrades: playerUpgrades,
      blackUpgrades: ALL_PIECE_KEYS,
    };
  }
  if (scene.day === 1) {
    return {
      levelId: 101,
      mode: 'classic',
      aiStrength: 'story',
      ...buildSideMatchConfig(scene.day, [], []),
    };
  }
  if (scene.day === 9) {
    return {
      levelId: 109,
      mode: 'kw',
      aiStrength: 'story',
      ...buildSideMatchConfig(scene.day, ALL_PIECE_KEYS, ALL_PIECE_KEYS),
    };
  }
  const slot = scene.slot || 0;
  const playerUpgrades = state.selected.slice(0, slot + 1);
  const aiUpgrades = state.selected.slice(0, slot);
  return {
    levelId: 100 + scene.day,
    mode: 'mixed',
    aiStrength: 'story',
    ...buildSideMatchConfig(scene.day, playerUpgrades, aiUpgrades),
  };
}

function postGameCommand(command, payload = {}) {
  if(['choose-sector','cancel-sector','blast-round'].includes(command))BoardAssist.focusBoard();
  if (command === 'undo') {
    const undoButton = document.querySelector('[data-game-command="undo"]');
    if (undoButton?.disabled) return;
  }
  const frame = document.querySelector('#story-game-frame');
  if (!frame || frame.tagName !== 'IFRAME' || !frame.contentWindow) return;
  frame.contentWindow.postMessage({ type: 'game-command', command, ...payload }, '*');
}

// Winning the opener on a later visit unlocks the short ending without
// making the established campaign and its saved records unreachable.
function retainedOpening() {
  const route=getMatchResultForDay(1)?.route;
  return route?.opener&&typeof route.opener==='object'&&!route.opener.win?route:null;
}
function resumeRoute() {
  const route=retainedOpening();
  if(!route)return;
  state.matchResults['match-1']=route.opener;
  state.maxScene=clampInt(route.until,0,99);
  moveToScene(state.maxScene);
}

function completeMatchFromGame(scene, stats) {
  const handicapScore = scene.day === 10 ? getHandicapScore() : null;
  const attempt = {
    outcome: stats?.outcome || 'unknown',
    win: !!stats?.win,
    totalMoves: Math.max(0, Math.trunc(Number(stats?.totalMoves) || 0)),
    plies: clampInt(stats?.plies, 0, 999999),
    playerLabel: String(stats?.playerLabel||'').slice(0,32),
    lastLabel: String(stats?.lastLabel||'').slice(0,32),
    detail: String(stats?.detail||'').slice(0,40),
    totalKills: Object.values(stats?.redKillsByType || {}).reduce((sum, value) => sum + Math.max(0, Math.trunc(Number(value) || 0)), 0),
    ...(handicapScore === null ? {} : {
      handicapScore,
      handicapDisabled: sanitizeHandicapIds(state.handicapDisabled),
    }),
  };
  // A failed rematch is shown on the live board, without replacing the win in the story.
  if (!matchGoalReached(scene, stats) && isDayCompleted(scene.day)) {
    showMatchFinishedPanel(scene, false, attempt);
    return;
  }
  if(matchGoalReached(scene,stats)&&typeof stats?.reel==='string'&&stats.reel.length===attempt.plies*8&&attempt.plies)attempt.reel=stats.reel;
  if(scene.day===1&&isDayCompleted(1)){
    const previous=getMatchResultForDay(1);
    const kept=retainedOpening();
    if(attempt.win&&kept)attempt.route=kept;
    else if(attempt.win&&!previous?.win&&state.selected.length){
      attempt.route={opener:previous||{win:false,outcome:'loss'},until:state.maxScene};
    }else if(!attempt.win&&kept)state.maxScene=clampInt(kept.until,0,99);
  }
  state.matchResults[scene.id] = attempt;
  if (!matchGoalReached(scene, stats)) {
    saveState();
    showMatchFinishedPanel(scene, false);
    return;
  }
  if (!state.completedDays.includes(scene.day)) state.completedDays.push(scene.day);
  state.completedDays.sort((a, b) => a - b);
  if (scene.day === 10) {
    const bestScore = getBestHandicapScore();
    if (handicapScore >= bestScore) {
      state.achievements.handicapBestScore = handicapScore;
      state.achievements.handicapBestSouls = sanitizeHandicapIds(state.handicapDisabled);
      state.achievements.handicapBestAt = new Date().toISOString();
    }
  }
  if(scene.day===9)saveAutoClearanceIfNeeded();
  saveState();
  showMatchFinishedPanel(scene, true);
}

function completePracticeMatchFromGame(scene, stats) {
  state.matchResults[scene.id] = {
    outcome: stats?.outcome || 'unknown',
    win: !!stats?.win,
    totalMoves: Math.max(0, Math.trunc(Number(stats?.totalMoves) || 0)),
    plies: clampInt(stats?.plies, 0, 999999),
    playerLabel: String(stats?.playerLabel||'').slice(0,32),
    lastLabel: String(stats?.lastLabel||'').slice(0,32),
    detail: String(stats?.detail||'').slice(0,40),
    totalKills: Object.values(stats?.redKillsByType || {}).reduce((sum, value) => sum + Math.max(0, Math.trunc(Number(value) || 0)), 0),
  };
  showMatchFinishedPanel(scene, true);
}

function matchGoalReached(scene, stats) {
  if (scene.day === 1) return true;
  return !!stats?.win;
}

function getRetryText(scene) {
  if (isMatchCompleted(scene)) return '';
  const result = state.matchResults[scene.id];
  if (!result || result.win) return '';
  if (scene.day === 1) return '';
  if (result.outcome === 'draw') return '上一局和棋。赢下这局才能继续剧情。';
  return '这一局必须获胜。失败不会推进剧情，请重开或悔棋再试。';
}

function getChoicePreviewKey(slot) {
  if (state.pendingChoice?.[slot]) return state.pendingChoice[slot];
  if (state.editingSlot === slot) return null;
  return state.selected[slot] || null;
}

function isChoiceEditing(slot) {
  return state.editingSlot === slot || !state.selected[slot];
}

function canUseSoulAtSlot(slot, pieceKey) {
  const usedSlot = state.selected.indexOf(pieceKey);
  return usedSlot < 0 || usedSlot >= slot;
}

// Keep the scrolled panel and timeline in place while comparing pieces.
function refreshPieceSelection(pieceId) {
  const scene = buildScenes()[state.currentScene];
  const panel = app.querySelector('.choice-panel');
  panel.outerHTML = scene.kind === 'choice' ? renderChoice(scene) : renderHandicapChoice(scene);
  if (scene.kind === 'choice') app.querySelector('.scene-actions').outerHTML = renderSceneActions(scene);
  app.querySelector(`.choice-panel [data-piece="${pieceId}"]`)?.focus({preventScroll:true});
}

function toggleHandicapSoul(pieceId) {
  if (!HANDICAP_START_BY_ID[pieceId]) return;
  const current = sanitizeHandicapIds(state.handicapDisabled);
  state.handicapDisabled = current.includes(pieceId)
    ? current.filter((id) => id !== pieceId)
    : [...current, pieceId];
  saveState();
  refreshPieceSelection(pieceId);
}

function previewSoulChoice(slot, pieceKey) {
  if (!PIECE_BY_KEY[pieceKey]) return;
  if (isChoiceEditing(slot) && !canUseSoulAtSlot(slot, pieceKey)) return;
  if (state.selected[slot] === pieceKey && state.editingSlot !== slot) {
    if (state.pendingChoice?.[slot]) {
      delete state.pendingChoice[slot];
      refreshPieceSelection(pieceKey);
    }
    return;
  }
  if (state.pendingChoice?.[slot] === pieceKey) return;
  state.pendingChoice = { ...state.pendingChoice, [slot]: pieceKey };
  refreshPieceSelection(pieceKey);
}

function confirmSoulChoice(slot, approved = false) {
  const pieceKey = getChoicePreviewKey(slot);
  if (!PIECE_BY_KEY[pieceKey]) return;
  if (!canUseSoulAtSlot(slot, pieceKey)) return;
  const oldKey = state.selected[slot];
  if (oldKey === pieceKey) {
    state.editingSlot = null;
    delete state.pendingChoice?.[slot];
    moveToScene(state.currentScene + 1);
    return;
  }
  const willRewrite = oldKey || state.selected.length > slot || state.completedDays.some((day) => day >= slot + 2);
  if (willRewrite && !approved) {
    askInGame('改走这条路线？', `从第 ${slot + 2} 局改用${PIECE_BY_KEY[pieceKey].title}，本局及以后的觉醒选择、赛果和棋谱会被清除。手动存档仍会保留。`, '确认改选', () => confirmSoulChoice(slot, true));
    return;
  }
  const day = slot + 2;
  state.selected = state.selected.slice(0, slot);
  state.selected[slot] = pieceKey;
  state.completedDays = state.completedDays.filter((doneDay) => doneDay < day);
  for (const key of Object.keys(state.matchResults)) {
    const matchDay = key === 'match-handicap' ? 10 : Number(key.replace('match-', ''));
    if (Number.isFinite(matchDay) && matchDay >= day) delete state.matchResults[key];
  }
  state.activeMatch = null;
  state.editingSlot = null;
  delete state.pendingChoice?.[slot];
  state.maxScene = Math.min(state.maxScene, state.currentScene);
  saveState();
  moveToScene(state.currentScene + 1);
}

function handleGameMessage(event) {
  if (!event.data || event.source !== document.querySelector('[data-story-game-frame]')?.contentWindow) return;
  if (event.data.type === 'soul-play') {
    if(state.activeMatch===PRACTICE_MATCH_SCENE.id){
      const data=event.data;
      SceneSound.react(data.owner===practice.side,data.check?'grit':data.capture?'wry':'grit',data.check?'shock':'grit');
    }
    SoulStage.voice(event.data);
    BoardAssist.cutin(event.data);return;
  }
  if (event.data.type === 'game-review') { showReview(event.data); return; }
  if (event.data.type === 'move-sound') { playStone(event.data.capture); return; }
  if (event.data.type === 'game-ready') {
    markEmbeddedFrameReady(event);
    SoulStage.ready();
    if(state.activeMatch==='match-1')SceneSound.line('aiMeet',0,true);
    if(state.activeMatch==='match-9')SceneSound.line('pVow',0,true);
    return;
  }
  if (event.data.type==='preview-ready')return BoardAssist.ready(event.data.enabled);
  if (event.data.type==='move-preview')return BoardAssist.preview(event.data.preview);
  if (event.data.type === 'piece-selected') {
    updateLivePieceHint(event.data);
    return;
  }
  if (event.data.type === 'game-status') {
    markEmbeddedFrameReady(event);
    updateMatchStatusPanel(event.data);
    return;
  }
  if (event.data.type === 'game-progress') {
    markEmbeddedFrameReady(event);
    updateMatchProgressPanel(event.data);
    return;
  }
  if (event.data.type !== 'game-end') return;
  const scenes = buildScenes();
  const scene = state.activeMatch === PRACTICE_MATCH_SCENE.id ? PRACTICE_MATCH_SCENE : scenes[state.currentScene];
  if (!scene || scene.kind !== 'match' || state.activeMatch !== scene.id) return;
  if (scene.practice) {
    SceneSound.finish(scene,event.data.stats?.outcome,event.data.stats?.plies);
    completePracticeMatchFromGame(scene, event.data.stats || {});
    return;
  }
  completeMatchFromGame(scene, event.data.stats || {});
  const highlight=event.data.stats?.win?Chronicle.read(scene.day)?.highlight:null;
  SceneSound.finish(scene,event.data.stats?.outcome,event.data.stats?.plies,!!(highlight?.own&&highlight.skill));
}

function markEmbeddedFrameReady(event = null) {
  const frame = document.querySelector('[data-story-game-frame]');
  const wrap = frame?.closest('[data-game-frame-wrap]');
  if (!frame || frame.tagName !== 'IFRAME' || !wrap) return false;
  if (event?.source && frame.contentWindow && event.source !== frame.contentWindow) return false;
  const src = frame.getAttribute('src') || '';
  if (!src.includes('index-legacy.html')) return false;
  wrap.classList.add('is-ready');
  return true;
}

function bindEmbeddedFrameLoad() {
  const frame = document.querySelector('[data-story-game-frame]');
  const wrap = frame?.closest('[data-game-frame-wrap]');
  if (!frame || frame.tagName !== 'IFRAME' || !wrap) return;
  const isRealFrameReady = () => {
    try {
      const href = frame.contentWindow?.location?.href || '';
      const src = frame.getAttribute('src') || '';
      return !!(href && href !== 'about:blank' && src && href.includes('index-legacy.html') && frame.contentDocument?.readyState === 'complete');
    } catch (error) {
      return false;
    }
  };
  const markReady = () => {
    if (!isRealFrameReady()) return;
    wrap.classList.add('is-ready');
    SoulStage.ready();
    frame.removeEventListener('load', markReady);
  };
  markReady();
  frame.addEventListener('load', markReady);
}

function resetMatchPanel() {
  requestAnimationFrame(() => {
    bindEmbeddedFrameLoad();
    setText('#story-player-pct', `${DEFAULT_MATCH_PROGRESS.playerPct}%`);
    setText('#story-turn-text', DEFAULT_MATCH_PROGRESS.turnText);
    setText('#story-round-text', DEFAULT_MATCH_PROGRESS.roundText);
    const fill = document.querySelector('#story-player-fill');
    if (fill) fill.style.width = `${DEFAULT_MATCH_PROGRESS.playerPct}%`;
    const hint = document.querySelector('#story-live-hint');
    if (hint) {
      hint.textContent = hint.dataset.defaultHint || DEFAULT_MATCH_PROGRESS.hint;
      hint.classList.remove('active');
    }
  });
}

function updateMatchStatusPanel(data) {
  for(const cmd of ['undo','review','resign','restart']) {
    const button = document.querySelector(`[data-game-command="${cmd}"]`);
    if (!button) continue;
    if(cmd==='review')button.disabled=!data.plies;
    else button.disabled=!!data.moving || (cmd==='resign' ? data.gameOver : cmd==='undo' && !data.plies);
  }
  const verdict = document.querySelector('.game-verdict');
  verdict.hidden = !data.gameOver;
  if(data.gameOver){
    const label = data.turn==='draw'?'和棋':data.playerWon?'本局获胜':'本局落败';
    verdict.classList.toggle('won',data.playerWon);
    verdict.innerHTML = icon(data.playerWon?'crown':'flag');
    verdict.append(document.createTextNode([label, data.endDetail].filter(Boolean).join(' · ')));
  }else{
    const exit=document.querySelector('.story-game-actions [data-action="exit-match"]');
    if (exit) {
      const home = state.activeMatch === PRACTICE_MATCH_SCENE.id && !practiceFromStory;
      exit.classList.remove('advance');
      buttonLabel(exit, home ? 'home' : 'story', home ? '返回首页' : '返回剧情');
    }
  }
  const side = document.querySelector('.story-game-side');
  side.dataset.turn = data.gameOver ? 'over' : data.turn;
  side.classList.toggle('thinking',data.aiThinking && !data.gameOver);
  const recent = document.querySelector('.recent-plies');
  recent.hidden = !data.plies;
  recent.querySelectorAll('button').forEach((row,i)=>BoardAssist.recent(row,data.recent[i],data.playerSide));
  if(!data.plies||data.gameOver)BoardAssist.cutin(null);
  const warning = document.querySelector('.check-warning');
  if (warning) {
    warning.hidden = data.moving || data.gameOver || data.turn!==data.playerSide || data.aiTurn || !['fatal','hurt'].includes(data.danger);
    const t=data.threat;
    const message=warning.querySelector('span');
    message.textContent=t?(t.total>1?t.number+'/'+t.total+'　':'')+t.label:
      data.danger === 'fatal' ? '将军！先保护你的将帅。' : '小心，将帅可能掉层。';
    if(t?.detail){
      const count=document.createElement('small');
      count.textContent=t.detail;
      message.append(count);
    }
    warning.querySelector('button').textContent=!t?'看威胁':t.number<t.total?'下一条':'收起';
    warning.classList.toggle('urgent',data.danger==='fatal');
  }
  if (data.turnText) setText('#story-turn-text', data.aiThinking && !data.gameOver ? 'AI 思考中' : data.turnText);
  if (data.roundText) setText('#story-round-text', data.gameOver ? `共 ${data.plies} 手` : data.roundText);
  if (data.gameOver) setText('.hint-caption','本局小结');
}

function updateMatchProgressPanel(data) {
  if (data.redPct === undefined) return;
  const redPct = clamp(Math.round(Number(data.redPct) || 0), 0, 100);
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  const playerPct = (state.activeMatch === PRACTICE_MATCH_SCENE.id ? practice.side === 'black' : scene?.kind === 'match' && getPlayerSideForDay(scene.day) === 'black')
    ? 100 - redPct
    : redPct;
  SceneSound.swing(playerPct,data.plies||0);
  setText('#story-player-pct', `${playerPct}%`);
  const fill = document.querySelector('#story-player-fill');
  if (fill) fill.style.width = `${playerPct}%`;
}

function setText(selector, value) {
  const el = document.querySelector(selector);
  if (el) el.textContent = value;
}

function showMatchFinishedPanel(scene, goalReached, result = state.matchResults[scene.id]) {
  const hint = document.querySelector('#story-live-hint');
  if (hint) {
    if (result?.outcome === 'draw') {
      hint.textContent = scene.practice ? '本局和棋，不影响剧情进度。' : scene.day===1 ? '双方和棋，回到剧情继续。' : '本局和棋。需要获胜才能过关，可以悔棋或重开。';
    } else if (scene.practice) {
      hint.textContent = result?.win
        ? '这局你赢了。练习结果不影响剧情进度。'
        : '这局 AI 获胜。练习结果不影响剧情进度。';
    } else if (scene.day === 1) {
      hint.textContent = result?.win
        ? '第一局结束。你吃掉了 AI 的王，赢下旧棋盘上的最后一段路。'
        : '第一局结束。回到剧情，看看棋盒里发生了什么。';
    } else if (scene.day === 9 && goalReached) {
      hint.textContent = '第八胜！你赢下了这场十五番棋。';
    } else if (scene.day === 10) {
      hint.textContent = goalReached
        ? `让魂挑战成功。当前让魂分 ${result?.handicapScore || 0}。`
        : '让魂挑战失败。可以减少让魂或重开再冲一次。';
    } else {
      hint.textContent = goalReached
        ? '本局获胜。下一局，AI 也会用上今天的棋魂。'
        : '这一局还没有达成目标，可以悔棋或重开再试。';
    }
    hint.classList.add('active');
  }
  const exitButton = document.querySelector('.story-game-actions [data-action="exit-match"]');
  if (exitButton) {
    const label = scene.practice
      ? (practiceFromStory ? '返回剧情' : '返回首页')
      : scene.day === 1 && result?.win
      ? '查看结局'
      : goalReached ? '继续剧情' : '返回剧情';
    exitButton.classList.toggle('advance', !scene.practice && goalReached);
    buttonLabel(exitButton, scene.practice && !practiceFromStory ? 'home' : 'story', label);
  }
}

function updateLivePieceHint(data) {
  const el = document.querySelector('#story-live-hint');
  if (!el) return;
  const key = TYPE_TO_PIECE_KEY[data.pieceType];
  el.closest('.story-game-side').classList.toggle('piece-picked',!!key);
  if(key)BoardAssist.cutin(null);
  const soul = document.querySelector('.hint-soul');
  const reference = document.querySelector('.story-game-side .reference');
  const special = document.querySelector('.special-menu');
  const tray = document.querySelector('.special-tray');
  const caption = document.querySelector('.hint-caption');
  const awake = !!(data.upgraded && key);
  soul.hidden = !awake;
  if (awake) soul.src = PIECE_BY_KEY[key].image;
  const name = awake ? `${data.glyph || PIECE_BY_KEY[key].name}魂 · ${movesGuide[key][0]}` : '走法提示';
  const playing=!key&&!el.closest('.hint-deck').querySelector('.move-call').hidden;
  caption.innerHTML = icon(awake||playing?'spark':'book');
  caption.append(document.createTextNode(playing?'棋魂出招':name));
  if (awake) reference.dataset.piece = key;
  else delete reference.dataset.piece;
  buttonLabel(reference, 'book', awake ? `试走${PIECE_BY_KEY[key].title} · 查看图鉴` : '查看走法与规则');
  el.classList.toggle('active',awake);
  special.hidden = !data.specials?.length;
  if (!special.hidden) buttonLabel(special,'spark','特殊操作 · '+data.specials.join(' / '));
  tray.hidden = !data.menu?.length;
  tray.replaceChildren();
  if (!tray.hidden) {
    if (data.blast) {
      const costs = document.createElement('strong');
      costs.className = 'blast-cost';
      costs.textContent = data.blast;
      tray.append(costs);
      if(data.rounds?.length>1)BoardAssist.rounds(tray,data.rounds);
    }
    const cancel = document.createElement('button');
    cancel.className='nav-btn compact';
    cancel.textContent='取消';
    cancel.onclick=()=>postGameCommand('cancel-sector');
    tray.append(cancel);
    for (const {value} of data.menu) {
      const option = document.createElement('button');
      option.className='nav-btn compact';
      option.textContent = value==='explode' ? '确认自爆' : value==='merge' ? '合为一体' : `拆出 ${value} 层`;
      if (data.risk && (value==='merge'||value==='explode')) {
        option.dataset.risk=data.risk.danger;
        option.textContent=(value==='merge'?'合体':'自爆')+(data.risk.danger==='fatal'?' · 有失将危险':' · 可能掉层');
      }
      option.dataset.sector = value;
      option.onclick = () => postGameCommand('choose-sector',{value});
      tray.append(option);
    }
    if(data.risk){
      el.textContent=(data.blast?'自爆后，':'合体后，')+data.risk.note+'。';
      return;
    }
    el.textContent = data.blast ? '数字标明引爆轮次。只有觉醒兵卒会连爆。同轮双王阵亡判和，否则先失将的一方负。' :
      data.menu.some(s=>s.value==='merge') ? '点「合为一体」，把这几组棋子合成一叠。合体会用掉这一手。' :
      '先选要带走的层数，再点落点。其余棋子留在原位。';
    return;
  }
  if (!key) {
    el.textContent = el.dataset.defaultHint || '点一枚己方棋子查看走法。';
    return;
  }
  const lines = (data.hint || SOUL_LIVE_HINTS[key]).split('\n');
  if (awake) {
    const title = lines.indexOf(PIECE_BY_KEY[key].title);
    if (title>=0) lines.splice(title,1);
  }
  el.replaceChildren();
  for (const line of lines) {
    const detail = document.createElement('div');
    detail.textContent = line;
    if (/^可(走|叠|吃|冲撞)/.test(line)) detail.className='move-totals';
    if (/^[黄红]点/.test(line)) detail.className='move-caution';
    el.append(detail);
  }
}

function bindGlobalMessageListener() {
  if (messageListenerBound) return;
  window.addEventListener('message', handleGameMessage);
  messageListenerBound = true;
}

function bindEvents() {
  bindGlobalMessageListener();
  if (!window.__kwStoryDelegatedClickBound) {
    app.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action], [data-game-command]');
      if (!button || !app.contains(button)) return;
      if (button.disabled) return;
      if (button.dataset.gameCommand) {
        if(['undo','restart'].includes(button.dataset.gameCommand)){
          SoulStage.finish();
          SceneSound.reset(button.dataset.gameCommand==='restart');
          SoulStage.resetVoice();
          BoardAssist.cutin(null);
          if(button.dataset.gameCommand==='restart')delete app.querySelector('.story-game-side').dataset.seen;
        }
        postGameCommand(button.dataset.gameCommand);
        return;
      }
      handleStoryAction(button, event);
    });
    window.__kwStoryDelegatedClickBound = true;
  }
}

function handleStoryAction(button, event) {
  if (handleHallAction(button)) return;
  if (button.dataset.action==='skip-entry') return SoulStage.finish();
  if (button.dataset.action==='motion') return SoulStage.toggle(button);
  playStone();
  const action = button.dataset.action;
  if (action === 'recent-move')return postGameCommand('review',{ply:Number(button.dataset.ply)});
  if (action === 'preview-mode')return BoardAssist.toggle(button);
  if (action === 'view-cinema') return Cinema.show();
  if (action === 'read-game') return Chronicle.open(Number(button.dataset.day),button);
  if (action === 'reel-shelf') return Chronicle.shelf(button);
  if (action === 'return-route') return resumeRoute();
  if (action === 'soul-roster') SoulStage.showRoster(buildScenes()[state.currentScene]);
  if (action === 'roster-guide') {
    button.closest('dialog').close();
    guide(button.dataset.piece);
  }
  if (action === 'complete') completeCurrentScene();
  if (action === 'replay-match') startMatch(buildScenes()[state.currentScene]);
  if (action === 'prev') goScene(state.currentScene - 1);
  if (action === 'next') goScene(state.currentScene + 1);
  if (action === 'track') {
    const index = Number(button.dataset.index);
    if (index === state.currentScene) button.closest('dialog')?.close();
    else goScene(index);
  }
  if (action === 'exit-match') closeMatch();
  if (action === 'jump-trial') {
    const trial = app.querySelector('.trial');
    trial.scrollIntoView({block:'start',behavior:SoulStage.reduced()?'instant':'smooth'});
    trial.querySelector('.goal,.trial-top button')?.focus({preventScroll:true});
  }
  if (action === 'choose-soul') previewSoulChoice(Number(button.dataset.slot), button.dataset.piece);
  if (action === 'toggle-handicap-soul') toggleHandicapSoul(button.dataset.piece);
  if (action === 'toggle-info') { state.gameInfoTab='settings'; toggleGameInfoPanel(); }
  if (action === 'directory') openDirectory();
  if (action === 'retry-challenge') goScene(buildScenes().findIndex(item=>item.id==='handicap-choice'));
  if (action === 'toggle-track') toggleStoryTrack(button);
  if (action === 'close-info') toggleGameInfoPanel(false);
  if (action === 'info-tab') setGameInfoTab(button.dataset.tab || 'author');
  if (action === 'manual-save') saveManualProgress();
  if (action === 'manual-load') loadManualProgress();
  if (action === 'load-clearance') {
    const save=loadAutoClearanceSave();
    if(save)askInGame('读回通关进度？','当前路线会切换到通关时的剧情和棋谱。手动存档和最佳让魂分会保留。','读回通关进度',()=>applySaveSnapshot(save));
  }
  if (action === 'back-choice') {
    const scenes = buildScenes();
    const target = scenes.findIndex((scene) => scene.id === `choice-${button.dataset.day}`);
    if (target >= 0) {
      state.editingSlot = Number(button.dataset.slot);
      if (state.pendingChoice) delete state.pendingChoice[state.editingSlot];
      goScene(target);
    }
  }
  if (action === 'restart') {
    askInGame('重新开始剧情？', '本次剧情进度、赛果和棋谱将被清除。手动存档、通关存档和图鉴练习记录会保留。', '重新开始', () => {
      if (state.activeMatch) postGameCommand('abort-ai');
      toggleGameInfoPanel(false);
      restoreProgress({});
      saveState();
      render();
    });
  }
}

function toggleStoryTrack(button) {
  const closed=!state.mobileTrackCollapsed;
  state.mobileTrackCollapsed=closed;
  saveState();
  const label=closed?'展开':'收起';
  button.setAttribute('aria-label',label+'剧情进度');
  button.setAttribute('aria-expanded',String(!closed));
  button.innerHTML=`<span>${label}</span>${icon(closed?'down':'up')}`;
  app.querySelector('#story-route').hidden=closed;
  if (!closed) scrollCurrentTrackItem();
}

function completeCurrentMatchForTest() {
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  if (!scene || scene.kind !== 'match') return;
  if (state.activeMatch !== scene.id) state.activeMatch = scene.id;
  postGameCommand('abort-ai');
  completeMatchFromGame(scene, {
    outcome: 'win',
    win: true,
    totalMoves: 0,
    redKillsByType: {},
  });
}

function updateTrackArrows(bar) {
  const rail=bar.querySelector('.track-scroll');
  bar.querySelector('[data-scroll="-1"]').disabled=rail.scrollLeft<1;
  bar.querySelector('[data-scroll="1"]').disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-1;
}

function scrollCurrentTrackItem() {
  const bar=app.querySelector('#story-route');
  if (!bar || bar.hidden) return;
  const rail=bar.querySelector('.track-scroll');
  const width=bar.clientWidth;
  const minimum=width<345?74:width<500?88:112;
  const count=rail.children.length;
  const fits=count*minimum<=width;
  bar.classList.toggle('paged',!fits);
  const slots=fits?count:Math.max(2,Math.floor(rail.clientWidth/minimum));
  rail.style.setProperty('--slots',slots);
  const first=clamp(state.currentScene-Math.floor(slots/2),0,count-slots);
  rail.scrollLeft=Math.round(first*rail.clientWidth/slots);
  updateTrackArrows(bar);
}

function bindStoryTrack() {
  const bar=app.querySelector('#story-route');
  const rail=bar.querySelector('.track-scroll');
  rail.addEventListener('scroll',()=>updateTrackArrows(bar),{passive:true});
  bar.querySelectorAll('[data-scroll]').forEach(btn=>btn.onclick=()=>{
    const step=rail.clientWidth-rail.firstElementChild.getBoundingClientRect().width;
    rail.scrollBy({left:step*Number(btn.dataset.scroll),behavior:SoulStage.reduced()?'instant':'smooth'});
  });
  scrollCurrentTrackItem();
}

// Keyboard navigation never starts a match, changes a choice or resets a save.
window.addEventListener('keydown',event=>{
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || app.querySelector('dialog[open]') || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  const direction = event.key==='ArrowRight' ? 1 : -1;
  if (event.target.closest('.soul-list')) {
    event.preventDefault();
    const current = PIECES.findIndex(piece=>piece.key===featured);
    app.querySelector(`.soul-list [data-piece="${PIECES[(current+direction+7)%7].key}"]`).click();
    return;
  }
  if (!app.querySelector('.story-track') || event.repeat || event.target.closest('.choice-panel,.track-scroll')) return;
  const scene = buildScenes()[state.currentScene];
  if (scene.kind==='choice' || scene.kind==='handicap-choice') return;
  if (direction===-1 && state.currentScene>0) {
    event.preventDefault();
    app.querySelector('.scene-actions .secondary').click();
  } else if (direction===1 && !scene.restartOnly && (['story','awakening'].includes(scene.kind) || isMatchCompleted(scene))) {
    event.preventDefault();
    app.querySelector('.scene-actions .primary').click();
  }
});

window.render_game_to_text = () => {
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  return JSON.stringify({
    type: app.querySelector('.arena') ? 'arena' : atHome ? 'home' : state.activeMatch ? 'match' : 'narrative',
    currentScene: state.currentScene,
    maxScene: state.maxScene,
    sceneId: scene?.id,
    sceneTitle: scene?.title,
    sceneKind: scene?.kind,
    selectedSouls: state.selected,
    completedDays: state.completedDays,
    score: getScore(),
    finished: isDayCompleted(9),
  });
};

window.addEventListener('resize', () => requestAnimationFrame(scrollCurrentTrackItem));
window.advanceTime = () => {};

render();
void initGlobalStats();
