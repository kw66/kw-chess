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
    memory: 'seeRook',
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
    memory: 'seeHorse',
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
    memory: 'seeCannon',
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
    memory: 'seePawn',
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
    memory: 'seeAdvisor',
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
    memory: 'seeBishop',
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
    memory: 'seeKing',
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
const infoTabs = [
  ['author', '作者', 'user', '关于作者', renderInfoAuthorPage],
  ['save', '存档', 'save', '剧情存档', renderInfoSavePage],
  ['settings', '设置', 'settings', '游戏设置', renderInfoSettingsPage],
  ['record', '剧情', 'story', '剧情记录', renderInfoRecordPage],
  ['stats', '统计', 'stats', '全站访问统计', renderInfoStatsPage],
];
const defaultInfoTab = infoTabs[0][0];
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
    storyLine: clampInt(saved.storyLine, 0, 100),
    maxScene: Math.max(0, Math.trunc(Number(saved.maxScene) || 0)),
    selected,
    handicapDisabled,
    pendingChoice: {},
    editingSlot: null,
    completedDays,
    pendingGames: Object.fromEntries(Object.entries(saved.pendingGames||{}).filter(([id])=>/^match-([1-9]|handicap)$/.test(id))),
    // Never start a worker until the player actually opens the saved chapter.
    activeMatch: null,
    matchResults: saved.matchResults && typeof saved.matchResults === 'object' ? saved.matchResults : {},
    achievements: saved.achievements && typeof saved.achievements === 'object' ? saved.achievements : {},
    gameInfoTab: defaultInfoTab,
    gameInfoOpen: false,
    mobileTrackCollapsed: Boolean(saved.mobileTrackCollapsed),
    globalStats: null,
    globalStatsStatus: '正在读取全站访问数据…',
    manualSave: loadManualSave(),
    notice: '',
  };
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      currentScene: state.currentScene,
      storyLine: state.storyLine,
      maxScene: state.maxScene,
      selected: state.selected,
      handicapDisabled: state.handicapDisabled,
      completedDays: state.completedDays,
      pendingGames: state.pendingGames,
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
    storyLine: state.storyLine,
    maxScene: state.maxScene,
    selected: [...state.selected],
    handicapDisabled: [...state.handicapDisabled],
    completedDays: [...state.completedDays],
    pendingGames: JSON.parse(JSON.stringify(state.pendingGames)),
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
      state.globalStatsStatus = '';
    } else {
      state.globalStatsStatus = '本地版不记录访问。在线版可查看全站访问数据。';
    }
  } catch (error) {
    console.warn('全站访问统计初始化失败', error);
    state.globalStatsStatus = '暂时无法读取全站访问数据。';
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
      id: 'prologue', act: '序章', title: '八冠王', kind: 'story', scoreHidden: true,
      image: { src: './assets/story-art/q-champion.webp', alt: '八冠王举起金杯，窗外飘来几片银杏叶' },
      body: [
        { cue: 'firstCup' }, { cue: 'foresight' }, { cue: 'case' }, { cue: 'peak' }, { cue: 'sure' },
      ],
    },
    {
      id: 'prologue-future', act: '序章', title: '陌生的棋谱', kind: 'story', scoreHidden: true,
      image: { src: './assets/story-art/q-morning.webp', alt: '你盯着手机上的棋谱，早饭还没动' },
      body: [{ cue: 'dawn' }, { cue: 'stranger' }, { cue: 'fish' }],
    },
    {
      id: 'ai-era', act: '第一幕', title: 'AI 崛起', kind: 'story', scoreHidden: true,
      image: { src: './assets/story-art/q-ai.webp', alt: '大肥鱼从电脑后探出头，窗外游过一条星光凝成的蓝鲸' },
      body: [{ cue: 'alias' }, { cue: 'reveal' }, { cue: 'rivals' }, { cue: 'alone' }],
    },
    {
      id: 'human-hope', act: '第一幕', title: '人机大战', kind: 'story', scoreHidden: true,
      image: { src: './assets/story-art/q-chief.webp', alt: '裁判豆包手边摆着棋钟和记谱夹' },
      body: [{ cue: 'invitation' }, { cue: 'challenge' }, { cue: 'finePrint' }, { cue: 'clause' }, { cue: 'edge' }],
    },
    {
      id: 'match-1-before', act: '第二幕', title: '万众瞩目', kind: 'story', scoreHidden: true,
      image: { src: './assets/story-art/q-broadcast.webp', alt: '广场大屏上两人隔空对视，女孩骑在爸爸肩上挥手' },
      body: [
        { cue: 'plaza' },
        { cue: 'hall', shot: 'opening-duel', alt: '八冠王执红，大肥鱼执黑。两人隔着棋盘坐定。' },
        { cue: 'judgeStart' },
      ],
    },
    {
      id: 'match-1', act: '第二幕', title: '初次交手', kind: 'match', day: 1, scoreHidden: true,
      matchTitle: '第一局 · 初次交手',
      objective: '双方按传统走法下棋。你执红先行。',
      resultText: getDayWinner(1) === 'draw' ? '首局握手言和。' : getDayWinner(1) === 'player' ? '首局告捷。' : '第一局，大肥鱼胜。',
      body: [{ cue: 'question' }, { cue: 'style' }, { cue: 'seen' }, { cue: 'learn' }],
    },
  ];

  if (!isDayCompleted(1)) return clampScenes(scenes);

  if (getDayWinner(1) === 'player') {
    scenes.push({
      id: 'first-win-ending', image: Chronicle.art(9), act: '尾声', title: '暂时的胜利', kind: 'story', restartOnly: true,
      body: [{ cue: 'oldWin' }, { cue: 'awake' }, { cue: 'again' }],
    });
    return clampScenes(scenes);
  }

  const opener = getMatchResultForDay(1);
  const noMove = opener?.plies === 0;
  const drawn = getDayWinner(1) === 'draw';
  const line = noMove ? '' : opener?.playerLabel || '';
  scenes.push({
    id: 'after-loss', act: '第二幕', kind: 'story',
    title: noMove ? '没落下的那一手' : drawn ? '那盘和棋' : '道心崩塌',
    image: { src: './assets/story-art/q-rain.webp', alt: '雨夜的台灯下，你独自趴在棋盒旁' },
    quote: line ? `你把棋摆回「${line}」之前。这一次，你迟迟没能落子。` : '',
    body: [
      { cue: 'window' }, { cue: 'reflection' },
      ...(noMove || drawn ? [] : [{ cue: 'doubt' }]),
      { cue: 'hand' }, { cue: 'wish' },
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
    const last = PIECE_BY_KEY[state.selected[6]];
    scenes.push({
      id: 'before-final', act: '终幕', title: '第九局前', kind: 'story',
      image: { src: './assets/story-art/q-final.webp', alt: '八冠王与大肥鱼在晨光中相望，战马与青龙迎面相逢' },
      body: [
        { cue: 'overnight' }, { cue: 'today' }, { cue: 'even' }, { cue: 'trade' },
      ],
    });
    scenes.push({
      id: 'match-9', act: '终幕', title: '全魂对决', kind: 'match', day: 9,
      matchTitle: '第九局 · 全魂对决',
      objective: `大肥鱼也学会了${last.title}。双方七魂全开，拿下第八胜就能捧杯。`,
      resultText: getDayWinner(1) === 'draw' ? '八胜一和，十五番棋到此结束。' : '八胜一负，十五番棋到此结束。',
      body: Chronicle.passage(9),
    });
  }
  if (isDayCompleted(9)) {
    scenes.push({
      id: 'ending', act: '尾声', title: '人类的奖杯', kind: 'story',
      image: { src: './assets/story-art/victory.svg', alt: '第九座奖杯，底座上刻着第九冠' },
      body: [{ cue: 'ninth' }, { cue: 'future' }, { cue: 'now' }],
    });
    scenes.push({
      id: 'handicap-intro', image: { src: PIECE_BY_KEY.horse.image, alt: PIECE_BY_KEY.horse.imageAlt },
      act: '番外', title: '让你一匹马？', kind: 'story',
      body: [
        '后来，棋院在窗边给你们留了张桌子。桌上没有棋钟，只有一盒棋。',
        { cue: 'handicap' }, { cue: 'stay' },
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
      resultText: '让魂挑战成功。',
      body: ['这一次，你把手伸进了棋盒，等着她开条件。', { cue: 'more' }],
    });
    if (isDayCompleted(10)) {
      scenes.push({
        id: 'handicap-ending',
        act: '挑战结算',
        title: '最终分数',
        kind: 'ending',
        quote: '「再让一枚，试试？」',
        body: ['对面的椅子已经拉开。大肥鱼在等你摆棋。'],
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
    body: [
      { cue: 'pulse' }, { cue: 'seven' }, { cue: 'child' },
      { cue: 'letter' }, { cue: 'pact' }, { cue: 'accept' }, { cue: 'agreement' },
      { cue: 'plan' }, { cue: 'windowSeven' },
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
      : '大肥鱼学会了昨天的招。今天，轮到谁出场？',
    body: [
      day === 2
        ? '第一种棋魂由你挑。明天，大肥鱼的同类棋子也会觉醒。'
        : '已经唤醒的棋魂会继续留在棋盘上。',
      day === 2
        ? '可以先试走，再决定让谁上场。'
        : '先看看大肥鱼新学的招，再挑今天的棋魂。',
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
      { cue: piece.memory },
      ...(day === 2 ? [{ cue: 'lead' }] : []),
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
  // A saved result belongs to its exact set of disabled pieces.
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
    // Confirming a handicap always starts a new attempt, even for a previously won setup.
    const match = scenes[state.currentScene + 1];
    state.currentScene++;
    state.maxScene = Math.max(state.maxScene, state.currentScene);
    startMatch(match);
    return;
  }
  moveToScene(state.currentScene + 1);
}

function moveToScene(index) {
  state.storyLine = 0;
  const scenes = buildScenes();
  state.currentScene = clamp(index, 0, scenes.length - 1);
  state.maxScene = Math.max(state.maxScene, state.currentScene);
  state.activeMatch = null;
  saveState();
  renderPassageChange();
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
  state.storyLine = 0;
  state.currentScene = nextIndex;
  state.activeMatch = null;
  saveState();
  render();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

function startMatch(scene) {
  state.storyLine = 0;
  state.activeMatch = scene.id;
  saveState();
  render();
  resetMatchPanel();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

function startPracticeMatch() {
  state.activeMatch = PRACTICE_MATCH_SCENE.id;
  delete state.matchResults[PRACTICE_MATCH_SCENE.id];
  render();
  resetMatchPanel();
  window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
}

function closeMatch() {
  cancelFollow?.();
  const scenes = buildScenes();
  const isPractice = state.activeMatch === PRACTICE_MATCH_SCENE.id;
  const scene = isPractice ? PRACTICE_MATCH_SCENE : scenes[state.currentScene];
  state.activeMatch = null;
  postGameCommand('abort-ai');
  if (isPractice) {
    atHome = true;
    delete state.matchResults[PRACTICE_MATCH_SCENE.id];
    render();
    window.scrollTo({ top: 0, behavior: SoulStage.reduced() ? 'instant' : 'smooth' });
    return;
  }
  if (!isMatchCompleted(scene)) atHome = true;
  state.storyLine = 0;
  saveState();
  renderPassageChange();
}

// Crossfade the illustration and the board in place. The chapter bar stays put.
function renderPassageChange() {
  if (atHome || SoulStage.reduced() || !document.startViewTransition) return render();
  const shell = app.querySelector('main.campaign');
  if (!shell) return render();
  Cinema.stop();
  shell.inert = true;
  document.startViewTransition(() => {
    shell.inert = false;
    render();
  });
}

function render() {
  Cinema.stop();
  BoardAudio.stop();
  cancelFollow?.();
  if (atHome) return renderHome();
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  if (!state.activeMatch && scene.kind === 'match' && !isMatchCompleted(scene)) {
    state.activeMatch = scene.id;
    resetMatchPanel();
  }
  const activeScene = getActiveRenderScene(scene);
  const playing = isCurrentMatchActive(activeScene);
  const practice = playing && activeScene.practice;
  const playingStory = !playing && Cinema.canPlay(scene);
  // The whole route shares a stage. Opening a menu never detaches a live board.
  let shell = !practice && app.querySelector('main.campaign');
  if (!shell) {
    app.innerHTML = '<main></main>';
    shell = app.querySelector('main');
  } else {
    for (const modal of app.querySelectorAll(':scope > dialog')) modal.remove();
    state.gameInfoOpen = false;
  }
  shell.className = 'shell' + (practice ? '' : ' campaign') + (playing ? ' is-playing' : playingStory ? ' telling' : '');
  shell.innerHTML = `
    ${practice ? masthead('自由对弈', true) : renderStoryTrack(scenes)}
    ${playingStory ? Cinema.frame() : `
      <article class="story-panel kind-${playing ? activeScene.kind : scene.kind}${playing ? ' is-playing' : ''}">
        <div class="story-content">
          ${playing ? renderEmbeddedMatch(activeScene) : renderStoryScene(scene)}
        </div>
      </article>
      ${playing ? '' : renderSceneActions(scene)}`}`;
  bindEvents();
  SceneSound.enter(playing ? activeScene : scene, playing);
  if (!practice) bindStoryTrack();
  if (playingStory) Cinema.start(scenes);
  else if (!playing) SoulStage.transition(scene);
}

function renderSceneActions(scene) {
  const isEnding = scene.kind === 'ending';
  const primaryAction = isEnding ? 'retry-challenge' : 'complete';
  const previewKey = scene.kind === 'choice' ? getChoicePreviewKey(scene.slot) : null;
  const primaryDisabled = scene.kind === 'choice'
    && isChoiceEditing(scene.slot)
    && (!previewKey || !canUseSoulAtSlot(scene.slot, previewKey));
  return `
    <div class="scene-actions">
      <button type="button" class="nav-btn secondary" data-action="prev">${icon('previous')}回看上段</button>
      <button type="button" class="nav-btn primary" data-action="${primaryAction}" ${primaryDisabled ? 'disabled' : ''}>${getPrimaryActionLabel(scene)}${icon(primaryAction === 'complete' ? 'arrow' : 'restart')}</button>
    </div>
  `;
}

// The chapter bar keeps the same scene indexes as manual and automatic saves.
let trackAdjusted=false;
function renderStoryTrack(scenes) {
  const scene = scenes[state.currentScene];
  const collapsed = state.mobileTrackCollapsed || (!trackAdjusted && !!state.activeMatch &&
    !!window.matchMedia?.('(max-height: 620px), (max-width: 760px) and (max-height: 760px)').matches);
  const playing = !!state.activeMatch;
  const chapter = scene.kind === 'match' && !playing ? Chronicle.art(scene.day).place : scene.title;
  const day = scene.day || ({ 'first-win-ending': 1, 'after-loss': 1, 'awakening-prelude-2': 2, 'before-final': 9, ending: 9 })[scene.id] || 0;
  const finished = !playing && (isMatchCompleted(scene) || ['first-win-ending','ending','after-loss'].includes(scene.id));
  const score = getScoreAfterDay(finished ? day : day - 1);
  return `
    <section class="story-track" aria-label="剧情进度">
      <header class="mast">
        <button class="back" data-action="home" aria-label="返回首页">${icon('back')}<span>首页</span></button>
        <h2><span>${scene.act}</span><b>${chapter}</b></h2>
        ${day && day <= 9 ? `<span class="series-score" aria-label="十五番棋比分"><i>你</i> ${score.playerWins} <em>∶</em> ${score.aiWins} <i>大肥鱼</i></span>` : ''}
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
    'match-1-before':'赛前','after-loss':'赛后','before-final':'决战清晨'};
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

function toggleGameInfoPanel(open = !state.gameInfoOpen) {
  const previous = app.querySelector('.game-info-panel');
  if (!open) {
    previous?.close();
    state.gameInfoOpen = false;
    return;
  }
  if (previous?.open) return;
  state.gameInfoTab = defaultInfoTab;
  state.notice = '';
  const dialog = document.createElement('dialog');
  dialog.className = 'game-info-panel';
  dialog.setAttribute('aria-labelledby','game-info-title');
  dialog.innerHTML = `<div class="game-info-dialog">
    <div class="game-info-head">
      <strong id="game-info-title"></strong>
      <button class="nav-btn secondary compact" data-action="close-info" aria-label="关闭">${icon('close')}</button>
    </div>
    <nav class="game-info-tabs" aria-label="信息分类">
      ${infoTabs.map(([key,name,symbol])=>`<button class="game-info-tab" data-action="info-tab" data-tab="${key}">${icon(symbol)}${name}</button>`).join('')}
    </nav>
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
  state.gameInfoTab = infoTabs.some(([k])=>k===key) ? key : defaultInfoTab;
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
  const [, , , title, renderTab] = infoTabs.find(([key])=>key===state.gameInfoTab);
  panel.querySelector('#game-info-title').textContent = title;
  content.innerHTML = renderTab();
  content.scrollTop = 0;
  if (action) content.querySelector(`[data-action="${action}"]`)?.focus({preventScroll:true});
}

function renderInfoAuthorPage() {
  const links = [
    ['practice','作者游戏合集','https://kw66.github.io/games/'],
    ['book','项目源码 · GitHub','https://github.com/kw66/kw-chess'],
    ['external','小红书交流与反馈','https://kw66.github.io/games/xhs/#kw-chess']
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

function renderInfoSavePage() {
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
  return `<div class="game-info-page save-page">
    <div class="album-heading">
      <img src="${portrait.image}" alt="">
      <div><small>当前进度 · ${scene.act}</small><h2>${scene.title}</h2><p>已觉醒 ${state.selected.length} / 7</p></div>
    </div>
    <div class="save-actions">
      <button class="nav-btn compact primary" data-action="manual-save">${icon('save')}存档</button>
      <button class="nav-btn compact" data-action="manual-load" ${state.manualSave?'':'disabled'}>${icon('load')}读档</button>
      <button class="nav-btn compact danger" data-action="restart">${icon('restart')}重开</button>
    </div>
    ${state.notice ? `<div class="storage-notice" role="status">${icon('check')}${escapeHtml(state.notice)}</div>` : ''}
    ${slot('手动存档',state.manualSave,'点「存档」保存当前段落与觉醒顺序。')}
    ${slot('通关存档',loadAutoClearanceSave(),'赢下第九局后，自动保存这条路线。',true)}
    <small>每手自动保存。剧情、人机对弈和换手练习分开存放在本浏览器。</small>
  </div>`;
}

function renderInfoSettingsPage() {
  return `<div class="game-info-page settings-page">
    <section class="audio-settings">
      <div class="save-card-head">
        <h2>游戏声音</h2>
        <button data-action="audio" aria-label="全部声音" class="nav-btn compact" aria-pressed="${soundOn}" title="${soundOn?'关闭全部声音':'打开全部声音'}">${icon(soundOn?'sound':'mute')}</button>
      </div>
      ${SceneSound.control()}
    </section>
    <button type="button" class="motion-option" data-action="motion" aria-pressed="${SoulStage.reduced()}" ${SoulStage.prefers()?'disabled':''}>
      ${icon('spark')} 减少动效 <b>${SoulStage.prefers()?'跟随系统':SoulStage.reduced()?'已开启':'已关闭'}</b>
    </button>
    <small class="cast-credit">旁白、八冠王、大肥鱼（DeepSeek）和裁判豆包均为 AI 生成配音。</small>
  </div>`;
}

function renderInfoRecordPage() {
  const {playerWins, aiWins} = getScore();
  const opener = getDayWinner(1);
  // A first-game victory can temporarily hide a longer route kept for later.
  const shortEnding = opener === 'player';
  const draws = opener === 'draw' ? 1 : 0;
  const result = playerWins + aiWins + draws
    ? `${playerWins} 胜　${draws} 和　${aiWins} 负` : '尚未对局';
  const best = getBestHandicapScore();
  return `<div class="game-info-page record-page">
    <div class="album-heading">
      <img src="./assets/story-art/${!shortEnding&&isDayCompleted(9)?'victory.svg':'q-champion.webp'}" alt="">
      <div><small>十五番棋 · 你对大肥鱼</small><h2>${result}</h2>
        <p>只计当前路线，每局计一次。</p></div>
    </div>
    ${Chronicle.days().length ? Chronicle.shelfButton() : ''}
    ${shortEnding ? '' : `<section class="game-info-card save-card">
      <div class="save-card-head"><h2>觉醒顺序</h2><span>${state.selected.length} / 7</span></div>
      ${renderSoulOrder(state.selected)}
    </section>`}
    ${!shortEnding && isDayCompleted(9)?`<section class="game-info-card save-card-head">
      <h2>让魂挑战</h2><span>${best || isDayCompleted(10) ? '历史最佳 '+best+' 分' : '尚未过关'}</span>
    </section>`:''}
  </div>`;
}

function renderInfoStatsPage() {
  const stats = state.globalStats;
  return `<div class="game-info-page stats-page">
    ${stats ? `<div class="stat-grid">${[['访问次数',stats.totalPv,stats.todayPv],['访客人数',stats.totalUv,stats.todayUv]]
      .map(([name,total,today])=>`<section class="game-info-card">
        <h2>${name}</h2><strong>${formatCompactCount(total)}</strong>
        <p>今日 <b>${formatCompactCount(today)}</b></p>
      </section>`).join('')}</div>
      <small>访问次数按页面打开次数记录。访客人数按浏览器去重。</small>`
      : `<section class="game-info-card stats-note" role="status">${icon('stats')}<p>${escapeHtml(state.globalStatsStatus)}</p></section>`}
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

// Narrative passages play directly in Cinema. These are the interactive chapters.
function renderStoryScene(scene) {
  if (scene.id === 'handicap-ending') return renderChallengeResult(scene);
  return `
    <div class="desktop-heading">
      <div class="scene-heading"><p class="scene-act">${scene.act}</p><h1>${scene.title}</h1></div>
      ${scene.kind === 'choice' && scene.slot > 0 ? Chronicle.learned(scene) : SceneSound.quote(scene)}
    </div>
    ${scene.kind === 'choice' ? renderChoice(scene) : renderHandicapChoice(scene)}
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
      ? '已唤醒，可以回看'
      : (editing
        ? (usable ? '确认后即将入局' : '这枚棋魂已觉醒，请换一枚')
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

function getMatchResultText(scene) {
  if (scene.day === 10) return `本局让魂分 ${state.matchResults[scene.id]?.handicapScore || 0}，历史最佳 ${getBestHandicapScore()}。`;
  return scene.resultText;
}

function getMatchBody(scene) {
  if (scene.day !== 1) return scene.body;
  if (getDayWinner(1) === 'player') return [];
  if (getDayWinner(1) === 'draw') return [
    { cue: 'drawn' }, { cue: 'relieved' }, { cue: 'tied' }, { cue: 'learn' },
  ];
  if (getMatchResultForDay(1)?.plies === 0) return [
    { cue: 'unplayed' }, { cue: 'falter' }, { cue: 'guess' },
  ];
  return scene.body;
}

function resultCaption(scene) {
  const { plies } = getMatchResultForDay(scene.day) || {};
  const side = getPlayerSideForDay(scene.day) === 'red' ? '执红' : '执黑';
  return `${side}${plies ? ' · 共 ' + plies + ' 手' : ''}`;
}

function getPrimaryActionLabel(scene) {
  if (scene.kind === 'ending') return '再选一组';
  if (scene.kind === 'handicap-choice') return '开始让魂挑战';
  if (scene.kind === 'choice') {
    const previewKey = getChoicePreviewKey(scene.slot);
    if (!previewKey) return '请点选棋魂';
    if (isChoiceEditing(scene.slot)) return `唤醒${PIECE_BY_KEY[previewKey].title}`;
    return '重温觉醒';
  }
  if (scene.kind === 'awakening') return `前往第${scene.day}局`;
  if (scene.kind !== 'match') return '下一段';
  if (isMatchCompleted(scene)) return '下一段';
  return scene.day === 1 ? '执红开局' : '开始对局';
}

function renderEmbeddedMatch(scene) {
  const saved = GameSeat.get(scene);
  const firstDay = scene.day === 1;
  const actionClass = firstDay ? ' five' : ' four';
  const exitLabel = scene.practice ? '返回首页' : scene.pieceKey ? '改选棋魂' : scene.day === 10 ? '改让魂' : '离席';
  const metaLabel = scene.practice ? (practice.side === 'red' ? '执红 · 先手' : '执黑 · 后手') : firstDay ? '传统走法' : scene.day === 10 ? '加赛' : '先取八胜';
  const liveHint = getDefaultLiveHint(scene);
  const classic = getMatchConfig(scene).mode === 'classic';
  const side = scene.practice ? practice.side : getPlayerSideForDay(scene.day);
  const opponent = scene.practice && practiceGuest(practice);
  const meRed = side==='red';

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
          ${saved?'':SoulStage.opening(scene)}
        </div>
        ${BoardAssist.bar()}
        <div class="story-game-actions${actionClass}">
          <button type="button" class="nav-btn secondary compact" data-game-command="restart">${icon('restart')}重开</button>
          <button type="button" class="nav-btn secondary compact" data-game-command="undo" disabled>${icon('undo')}悔棋</button>
          <button type="button" class="nav-btn secondary compact" data-game-command="review" disabled>${icon('review')}复盘</button>
          ${firstDay ? `<button type="button" class="nav-btn primary compact" data-game-command="resign">${icon('flag')}认输</button>` : ''}
          ${scene.practice
            ? `<button type="button" class="nav-btn secondary compact" data-game-command="copy-practice" title="轮到你时，复制当前局面进行换手练习" disabled>${icon('training')}从这里练</button>`
            : `<button type="button" class="nav-btn secondary compact" data-action="exit-match" data-idle-label="${exitLabel}">${icon('story')}${exitLabel}</button>`}
        </div>
      </div>
      <div class="story-game-side" data-classic="${classic}" data-side="${side}" data-turn="red" data-soul="${scene.pieceKey||''}" data-guest="${opponent?.id||''}">
        <div class="story-game-meta">
          <span>${scene.matchTitle}</span>
          <strong>${metaLabel}</strong>
        </div>
        <div class="game-verdict" role="status" hidden></div>
        <section class="story-side-card story-winrate" aria-label="局势估计 · 我方">
          <div class="opponents">
            <div data-player="${side}">${SceneSound.face('我','grit')}<span>你<small>${meRed?'红':'黑'}方</small></span></div>
            <div class="estimate" title="预计得分按我方胜率加一半和棋率计算。"><button type="button" class="explain-score" aria-controls="score-notes" aria-expanded="false" data-action="explain-score" disabled><strong id="story-player-pct">—</strong><span>我方得分率<em aria-hidden="true">i</em></span></button><b class="result-seal"></b></div>
            <div data-player="${meRed?'black':'red'}">${opponent?ChessRoster.face(opponent):SceneSound.face('机','grit')}<span>${opponent?.name||ChessRoster.story.name}<small>${meRed?'黑':'红'}方</small></span></div>
          </div>
          <div class="story-winrate-track" aria-hidden="true">
            <div id="story-player-fill" class="story-player-fill" style="width:${DEFAULT_MATCH_PROGRESS.playerPct}%"></div>
          </div>
          <div class="story-outcome" hidden title="按当前棋面预测，未计入个人棋力。"><span>我胜 <b></b></span><span>和棋 <b></b></span><span>对手胜 <b></b></span></div>
          <div class="score-notes" id="score-notes" hidden><b></b><p>胜率加一半和棋率，用取整前的数值计算。</p><p></p></div>
          ${SoulStage.rosterButton(scene)}
        </section>

        ${opponent?`<div class="guest-error" role="status" hidden>${opponent.name} 计算中断<button data-game-command="retry-guest">重试</button></div>`:''}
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
        ${classic ? '<div class="legend classic-key"><span>可走</span><span>可能失将</span></div>' :
          '<div class="legend"><span>可走</span><span>受伤</span><span>危险</span><span>叠层</span></div>'}
        <div class="board-help">
          ${classic ? '' : `<button type="button" class="join-tip${stackLearned()?' learned':''}" data-action="guide" data-piece="stack">${icon('spark')}试走合体</button>`}
          <button class="reference" data-action="guide">${icon('book')}查看走法与规则</button>
        </div>
      </div>
    </div>
  `;
}

function getDefaultLiveHint(scene) {
  if (scene.practice && practice.mode==='classic') return '点己方棋子，再点落点。红点可能让对手直接吃将。';
  if (scene.practice) return '点带星的棋子看新走法。选中兵或叠层棋子后，点「特殊操作」或双击棋子。';
  if (scene.day === 1) return '你执红，先行。点一枚棋子，再点亮起的落点。这一局按传统走法下。';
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
  params.set('ui','guide4');
  const guest = scene.practice && practiceGuest(practice);
  if (guest) params.set('guest',guest.id);
  params.set('levelId', String(config.levelId));
  params.set('ai', '1');
  params.set('aiSide', config.aiSide);
  params.set('aiTime', '3000');
  if (SoulStage.reduced()) params.set('quiet','1');
  if (BoardAssist.enabled()) params.set('preview','1');
  if (scene.pieceKey && !scene.practice) {
    params.set('newSoul',Object.keys(TYPE_TO_PIECE_KEY).find(t=>TYPE_TO_PIECE_KEY[t]===scene.pieceKey));
  }
  params.set('aiStrength', config.aiStrength || 'story');
  const saved=GameSeat.get(scene);
  const tail=saved?'#seat='+saved.line+'&open='+saved.opening+
    (MatchAlbum.resumeMeter(saved.meter,parseInt(saved.line.slice(-2),36))?'&meter='+encodeURIComponent(saved.meter):''):'';
  return `./index-legacy.html?${params.toString()}${tail}`;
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
      mode: disabled.length ? 'mixed' : 'kw',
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
  if(matchGoalReached(scene,stats)&&typeof stats?.reel==='string'&&stats.reel.length===attempt.plies*8&&attempt.plies){
    attempt.reel=stats.reel;
    if(Number.isInteger(stats.openingRedPct))attempt.openingRedPct=clamp(stats.openingRedPct,1,99);
  }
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
  for (const id of Object.keys(state.pendingGames)) {
    if (id==='match-handicap'||Number(id.slice(6))>=day) delete state.pendingGames[id];
  }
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
    SoulStage.voice(event.data);
    BoardAssist.cutin(event.data);return;
  }
  if(event.data.type==='lesson-unavailable'){
    const id=app.querySelector('.story-game-side')?.dataset.soul;
    if(id)guide(id);
    return;
  }
  if (event.data.type === 'practice-copy') {
    if (state.activeMatch !== PRACTICE_MATCH_SCENE.id || app.querySelector('.training, dialog[open]')) return;
    const origin = app.querySelector('main.shell.is-playing');
    const {moves} = event.data;
    if (!origin || !Array.isArray(moves)) return;
    const rival = practiceGuest(practice) || ChessRoster.story;
    const players = practice.side === 'red' ? ['玩家', rival.name] : [rival.name, '玩家'];
    try {
      TrainingRoom.open({
        origin, fromMatch:true, mode:practice.mode, players, moves, cursor:moves.length, view:practice.side,
        back() {
          SceneSound.enter(PRACTICE_MATCH_SCENE, true);
          origin.querySelector('[data-game-command="copy-practice"]')?.focus({preventScroll:true});
        },
      });
    } catch {
      openSheet('无法复制这盘棋', '<p>当前棋谱不符合练习规则，原局已保留。</p>');
    }
    return;
  }
  if (event.data.type === 'game-review') {
    showReview({...event.data, practiceGame:state.activeMatch===PRACTICE_MATCH_SCENE.id});
    return;
  }
  if (event.data.type === 'board-failed') {
    const message = app.querySelector('.story-game-loading');
    if (message) {
      message.closest('[data-game-frame-wrap]').classList.remove('is-ready');
      message.removeAttribute('aria-hidden');
      message.style.pointerEvents = 'auto';
      message.innerHTML = '<button class="nav-btn secondary">载入失败，点击重试</button>';
      message.querySelector('button').onclick = () => {
        message.textContent = '棋盘载入中';
        message.style.pointerEvents = '';
        message.setAttribute('aria-hidden','true');
        const frame=app.querySelector('#story-game-frame');
        frame.src=frame.src;
      };
    }
    return;
  }
  if (event.data.type === 'game-ready') {
    markEmbeddedFrameReady(event);
    SoulStage.ready();
    if(event.data.continued){
      const card=app.querySelector('.soul-voice');
      if(card){
        card.querySelector('b').textContent='接续上局';
        card.querySelector('span').textContent='棋盘已恢复到第 '+event.data.plies+' 手，可以继续走棋。';
      }
      return;
    }
    SceneSound.opening();
    if(state.activeMatch==='match-9')SceneSound.react(false,'grit','smile');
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
    const active=getActiveRenderScene(buildScenes()[state.currentScene]);
    if (active?.id===state.activeMatch && typeof event.data.line==='string') GameSeat.set(active,event.data);
    updateMatchProgressPanel(event.data);
    return;
  }
  if (event.data.type !== 'game-end') return;
  const scenes = buildScenes();
  const scene = state.activeMatch === PRACTICE_MATCH_SCENE.id ? PRACTICE_MATCH_SCENE : scenes[state.currentScene];
  if (!scene || scene.kind !== 'match' || state.activeMatch !== scene.id) return;
  GameSeat.set(scene,null);
  Honors.note(scene,event.data.stats);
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
      return !!(href && href !== 'about:blank' && src && href.includes('index-legacy.html') && frame.contentDocument?.documentElement.dataset.boardReady==='yes');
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
  // The fresh template already contains the placeholders. A frame can have
  // published the actual opening estimate before the next animation frame.
  requestAnimationFrame(bindEmbeddedFrameLoad);
}

function updateMatchStatusPanel(data) {
  const copy = app.querySelector('[data-game-command="copy-practice"]');
  if (copy) copy.disabled = !!(data.moving || data.aiTurn || data.aiThinking || data.gameOver);
  const sample=app.querySelector('.lesson-example');
  if(sample)sample.disabled=!!(data.gameOver||data.moving||data.aiTurn||data.aiThinking);
  for(const cmd of ['undo','review','resign','restart']) {
    const button = document.querySelector(`[data-game-command="${cmd}"]`);
    if (!button) continue;
    if(cmd==='resign')button.hidden=!!data.gameOver;
    if(cmd==='review')button.disabled=!data.plies;
    else button.disabled=!!data.moving || (cmd==='resign' ? data.gameOver : cmd==='undo' && !data.plies);
  }
  const verdict = document.querySelector('.game-verdict');
  verdict.hidden = !data.gameOver;
  if(!data.gameOver){
    cancelFollow?.();
    delete verdict.dataset.honor;
    verdict.removeAttribute('title');
  }
  if(data.gameOver){
    const decision = SceneSound.verdict(data.turn);
    const practice = state.activeMatch === PRACTICE_MATCH_SCENE.id;
    const label = data.turn==='draw'?'和棋':data.playerWon?'本局获胜':'本局落败';
    setText('.result-seal', data.turn === 'draw' ? '和' : data.playerWon ? '胜' : '负');
    verdict.classList.toggle('won',data.playerWon);
    verdict.innerHTML = practice?icon(data.playerWon?'crown':'flag'):SceneSound.face('裁','smile')+'<b>豆包</b>';
    verdict.append(document.createTextNode([practice ? label : VoiceBook[decision][1].replace(/[！。]$/,''), data.endDetail].filter(Boolean).join(' · ')));
  }else{
    const exit=document.querySelector('.story-game-actions [data-action="exit-match"]');
    if (exit) {
      const home = state.activeMatch === PRACTICE_MATCH_SCENE.id;
      exit.classList.remove('advance');
      buttonLabel(exit, home ? 'home' : 'story', exit.dataset.idleLabel);
    }
  }
  const side = document.querySelector('.story-game-side');
  side.dataset.turn = data.gameOver ? 'over' : data.turn;
  if (!data.gameOver) side.classList.remove('announcing');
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
    if (t) {
      const when = document.createElement('b');
      when.className = 'threat-condition';
      when.textContent = data.danger === 'fatal' ? '若不应将' : '若不化解';
      message.prepend(when);
    }
    if(t?.detail){
      const count=document.createElement('small');
      count.textContent=t.detail;
      message.append(count);
    }
    warning.querySelector('button').textContent=!t?'看威胁':t.number<t.total?'下一条':'收起';
    warning.classList.toggle('urgent',data.danger==='fatal');
  }
  const retry=side.querySelector('.guest-error');
  if(retry)retry.hidden=!data.guestError||data.gameOver;
  const guest=side.dataset.guest&&ChessRoster.get(side.dataset.guest);
  if (data.turnText) setText('#story-turn-text', data.aiThinking && !data.gameOver ? (guest?.name||'AI')+' 思考中' : data.turnText);
  if (data.roundText) setText('#story-round-text', data.gameOver ? `共 ${data.plies} 手` : data.roundText);
  if (data.gameOver) setText('.hint-caption','本局小结');
}

function explainEstimate(data, black) {
  const delta = Number.isFinite(data.former) && data.plies ?
    (data.redPct - data.former) * (black ? -1 : 1) : null;
  const text = delta === null ? '当前局势' : !delta ? '这一手后，我方得分率不变' :
    '这一手后，我方得分率' + (delta > 0 ? '上升 ' : '下降 ') + Math.abs(delta) + ' 个百分点';
  if (data.signal === 'draw') return [text,'这条变化可以守和。棋局仍按实际落子结算。'];
  if (data.signal === 'ending' && Number.isInteger(data.finishIn) && data.finishIn > 0) {
    const side = data.redPct > 50 ? '红方' : '黑方';
    return [text,'残局库显示，'+side+'有望在 '+data.finishIn+' 手内取胜。双方每次落子都算一手。'];
  }
  if (data.signal === 'ending') return [text,'当前棋面已查到残局库中的取胜路线，仍要走到实际失将。'];
  if (data.signal === 'attack') return [text,'快算发现杀棋机会。只要将帅还在，就能继续应对。'];
  const source = data.depth ? '快算至 '+data.depth+' 手。' : '暂按盘面估计。';
  return [text,source+'参考 AI 自对弈，不使用你的历史胜负。'];
}

function updateMatchProgressPanel(data) {
  if (data.redPct === undefined) return;
  const redPct = clamp(Math.round(Number(data.redPct) || 0), 0, 100);
  const scenes = buildScenes();
  const scene = scenes[state.currentScene];
  const black = state.activeMatch === PRACTICE_MATCH_SCENE.id ? practice.side === 'black' : scene?.kind === 'match' && getPlayerSideForDay(scene.day) === 'black';
  const playerPct = black ? 100 - redPct : redPct;
  const outcome = app.querySelector('.story-outcome');
  if (outcome) {
    outcome.hidden = !data.wdl || data.ended;
    if (!outcome.hidden) {
      const { red, draw, black: blackWin } = data.wdl;
      const shares = black ? [blackWin, draw, red] : [red, draw, blackWin];
      outcome.querySelectorAll('b').forEach((b, i) => { b.textContent = shares[i] + '%'; });
    }
  }
  SceneSound.swing(playerPct,data.plies||0,data.moves?.at(-1),data.ended);
  setText('#story-player-pct', `${playerPct}%`);
  const meter=app.querySelector('.opponents .estimate');
  if (meter) {
    meter.title = (data.depth ? '快算至 '+data.depth+' 手。' : '')+'预计得分率等于我方胜率加一半和棋率，用取整前的数值计算。';
    const trigger = meter.querySelector('.explain-score');
    if (trigger) {
      trigger.disabled = !!data.ended;
      trigger.setAttribute('aria-label','我方预计得分率 '+playerPct+'%，查看估算依据');
      const box = app.querySelector('#score-notes');
      const [change, detail] = explainEstimate(data, black);
      box.querySelector('b').textContent = change;
      box.querySelector('p:last-child').textContent = detail;
      if (data.ended) {
        box.hidden = true;
        trigger.setAttribute('aria-expanded','false');
      }
    }
  }
  const fill = document.querySelector('#story-player-fill');
  if (fill) fill.style.width = `${playerPct}%`;
}

function setText(selector, value) {
  const el = document.querySelector(selector);
  if (el) el.textContent = value;
}

let cancelFollow = null;
function showNextChapter(button){
  cancelFollow?.();
  const badge=document.querySelector('.game-verdict');
  if(!button?.isConnected||!badge||document.hidden)return;
  let left=6;
  const stop=document.createElement('button');
  stop.className='stay-board';stop.type='button';stop.title='取消自动连播';
  stop.textContent='留在棋盘';
  button.insertAdjacentElement('beforebegin',stop);
  const reset=()=>{
    clearInterval(timer);
    document.removeEventListener('visibilitychange',reset);
    document.removeEventListener('click',check,true);
    document.removeEventListener('keydown',check,true);
    stop.remove();
    if(button.isConnected&&button.classList.contains('advance'))buttonLabel(button,'story','下一幕');
    cancelFollow=null;
  };
  const check=e=>{if(!button.contains(e.target)&&!stop.contains(e.target)&&e.key!=='Tab')reset()};
  const tick=()=>{
    if(!button.isConnected||!button.classList.contains('advance')||app.querySelector('dialog[open]')||!state.activeMatch)return reset();
    if(left<=0){reset();closeMatch();return}
    buttonLabel(button,'story',`下一幕 ${left--}`);
  };
  const timer=setInterval(tick,1000);
  cancelFollow=reset;stop.onclick=reset;
  document.addEventListener('visibilitychange',reset);
  document.addEventListener('click',check,true);
  document.addEventListener('keydown',check,true);
  tick();
}
function showMatchFinishedPanel(scene, goalReached, result = state.matchResults[scene.id]) {
  const hint = document.querySelector('#story-live-hint');
  if (hint) {
    if (result?.outcome === 'draw') {
      hint.textContent = scene.practice ? '本局和棋，不影响剧情进度。' : scene.day===1 ? '双方握手言和。' : '本局和棋。需要获胜才能过关，可以悔棋或重开。';
    } else if (scene.practice) {
      hint.textContent = result?.win
        ? '这局你赢了。练习结果不影响剧情进度。'
        : '这局 AI 获胜。练习结果不影响剧情进度。';
    } else if (scene.day === 1) {
      hint.textContent = result?.win
        ? '首局告捷！你守住了人类的擂台。'
        : '第一局结束。场外的记者还在等你。';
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
  const score = document.querySelector('.series-score');
  if (goalReached && !scene.practice && score && scene.day <= 9) {
    const { playerWins, aiWins } = getScoreAfterDay(scene.day);
    score.innerHTML = `<i>你</i> ${playerWins} <em>∶</em> ${aiWins} <i>大肥鱼</i>`;
  }
  const exitButton = document.querySelector('.story-game-actions [data-action="exit-match"]');
  if (exitButton) {
    const label = scene.practice
      ? '返回首页'
      : scene.day === 1 && result?.win
      ? '查看结局'
      : goalReached ? '下一幕' : exitButton.dataset.idleLabel;
    exitButton.classList.toggle('advance', !scene.practice && goalReached);
    buttonLabel(exitButton, scene.practice ? 'home' : 'story', label);
    if(goalReached&&!scene.practice)showNextChapter(exitButton);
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
    if (/^可(走|叠|吃|冲撞)/.test(line)) {
      detail.className = 'move-totals';
      if (Number.isInteger(data.defenses)) {
        const count = document.createElement('span');
        count.className = 'defense-count';
        count.textContent = '能解将 ' + data.defenses + ' 处';
        detail.append(count);
      }
    }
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
      if (button.dataset.action === 'explain-score') {
        const box = app.querySelector('#score-notes');
        box.hidden = !box.hidden;
        button.setAttribute('aria-expanded', String(!box.hidden));
        return;
      }
      if (button.dataset.gameCommand) {
        if(['undo','restart'].includes(button.dataset.gameCommand)){
          BoardAudio.stop();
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

function confirmBoardExit(leave) {
  const review = app.querySelector('[data-game-command="review"]');
  if (!review || review.disabled || app.querySelector('.game-verdict:not([hidden])')) return leave();
  const saved=GameSeat.get(getActiveRenderScene(buildScenes()[state.currentScene]));
  askInGame('离开这盘棋？',saved?'已保存到第 '+saved.line.length/8+' 手，下次可以接着下。':'棋局未能保存，离开后需要重新开局。', '离开', leave);
}

function leaveBoard() {
  postGameCommand('abort-ai');
  state.activeMatch = null;
  atHome = true;
  render();
}

function handleStoryAction(button, event) {
  if (state.activeMatch && button.dataset.action === 'home') return confirmBoardExit(leaveBoard);
  if (handleHallAction(button)) return;
  if (button.dataset.action==='skip-entry') return SoulStage.finish();
  if (button.dataset.action==='motion') return SoulStage.toggle(button);
  playStone();
  const action = button.dataset.action;
  if (action === 'repeat-voice') return SceneSound.repeat(button.closest('.soul-voice'));
  if (action === 'recent-move')return postGameCommand('review',{ply:Number(button.dataset.ply)});
  if (action === 'preview-mode')return BoardAssist.toggle(button);
  if (action === 'read-game') return Chronicle.open(Number(button.dataset.day),button);
  if (action === 'reel-shelf') return Chronicle.shelf(button);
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
    if (index === state.currentScene) {
      button.closest('dialog')?.close();
      if (!state.activeMatch && app.querySelector('.novel')) goScene(index);
    }
    else if (state.activeMatch) {
      button.closest('dialog')?.close();
      confirmBoardExit(() => goScene(index));
    }
    else goScene(index);
  }
  if (action === 'exit-match') {
    const scene = buildScenes()[state.currentScene];
    if (state.activeMatch === PRACTICE_MATCH_SCENE.id || button.classList.contains('advance')) return closeMatch();
    return confirmBoardExit(() => {
      if (scene.pieceKey) {
        state.editingSlot = scene.slot;
        goScene(state.currentScene - 2);
      } else if (scene.day === 10) goScene(state.currentScene - 1);
      else leaveBoard();
    });
  }
  if (action === 'jump-trial') {
    const trial = app.querySelector('.trial');
    trial.scrollIntoView({block:'start',behavior:SoulStage.reduced()?'instant':'smooth'});
    trial.querySelector('.goal,.trial-top button')?.focus({preventScroll:true});
  }
  if (action === 'choose-soul') previewSoulChoice(Number(button.dataset.slot), button.dataset.piece);
  if (action === 'toggle-handicap-soul') toggleHandicapSoul(button.dataset.piece);
  if (action === 'toggle-info') toggleGameInfoPanel();
  if (action === 'directory') openDirectory();
  if (action === 'retry-challenge') goScene(buildScenes().findIndex(item=>item.id==='handicap-choice'));
  if (action === 'toggle-track') toggleStoryTrack(button);
  if (action === 'close-info') toggleGameInfoPanel(false);
  if (action === 'info-tab') setGameInfoTab(button.dataset.tab);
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
  if (action === 'restart') askRestart();
}

function askRestart() {
  askInGame('重新开始剧情？', '本次剧情进度、赛果和棋谱将被清除。手动存档、通关存档和图鉴练习记录会保留。', '重新开始', () => {
    if (state.activeMatch) postGameCommand('abort-ai');
    toggleGameInfoPanel(false);
    restoreProgress({});
    saveState();
    render();
  });
}

function toggleStoryTrack(button) {
  trackAdjusted=true;
  const closed=button.getAttribute('aria-expanded')==='true';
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
  if (state.activeMatch || app.querySelector('.novel') || !app.querySelector('.story-track') || event.repeat || event.target.closest('.choice-panel,.track-scroll')) return;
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
    type: atHome ? 'home' : state.activeMatch ? 'match' : 'narrative',
    currentScene: state.currentScene,
    storyLine: state.storyLine,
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
