import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { SettingsStore, GAME_MODES } from './settingsStore.js';
import { QuestionStore } from './questionStore.js';
import { getStarterQuestions } from './starterQuestions.js';
import { GameEngine, OPTION_LETTERS, isBotId } from './gameEngine.js';
import { TikTokAdapter } from './tiktokAdapter.js';
import { TtsService } from './ttsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const BOT_NAMES = [
  'Minh Khôi', 'Ngọc Anh', 'Hoàng Nam', 'Thảo Vy', 'Gia Bảo',
  'Khánh Linh', 'Đức Huy', 'Phương Nhi', 'Tuấn Kiệt', 'Bảo Trâm',
  'Quốc Anh', 'Thanh Trúc', 'Nhật Minh', 'Hải Yến', 'Trọng Nhân',
  'Mỹ Duyên', 'Văn Toàn', 'Quỳnh Như', 'Tấn Phát', 'Tường Vy'
];

const BOT_COLORS = ['#ef4444', '#3b82f6', '#eab308', '#22c55e', '#a855f7', '#ec4899', '#f97316', '#06b6d4'];
export const BOT_MAX_ANSWERS = 8;

export function computeBotScale(realCount, zeroAt, maxPool = BOT_NAMES.length) {
  const real = Math.max(0, Math.floor(Number(realCount) || 0));
  const threshold = Math.max(0, Math.floor(Number(zeroAt) || 0));
  if (threshold <= 0) {
    return {
      realCount: real,
      zeroAt: 0,
      ratio: 1,
      maxBotAnswers: BOT_MAX_ANSWERS,
      maxLobbyBots: maxPool,
      activePool: maxPool,
      pausedByCrowd: false
    };
  }
  if (real >= threshold) {
    return {
      realCount: real,
      zeroAt: threshold,
      ratio: 0,
      maxBotAnswers: 0,
      maxLobbyBots: 0,
      activePool: 0,
      pausedByCrowd: true
    };
  }
  const ratio = (threshold - real) / threshold;
  return {
    realCount: real,
    zeroAt: threshold,
    ratio,
    maxBotAnswers: Math.max(1, Math.round(BOT_MAX_ANSWERS * ratio)),
    maxLobbyBots: Math.max(1, Math.round(maxPool * ratio)),
    activePool: Math.max(1, Math.round(maxPool * ratio)),
    pausedByCrowd: false
  };
}

function makeAvatarDataUri(name, idx) {
  const initial = (name.trim()[0] || 'U').toUpperCase();
  const bg = BOT_COLORS[idx % BOT_COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="48" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="44" font-weight="700">${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'lvh.me', '::1', '[::1]']);
const PRIVATE_IPV4_RE = /^(?:10\.(?:\d{1,3}\.){2}\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})$/;
const MDNS_LOCAL_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.local$/;

export function isAllowedHost(rawHost) {
  if (!rawHost) return true;
  const host = String(rawHost).trim().toLowerCase().replace(/^(\[[^\]]+\]|[^:]+)(?::\d+)?$/, '$1');
  if (LOCAL_HOSTS.has(host)) return true;
  if (MDNS_LOCAL_RE.test(host)) return true;
  if (PRIVATE_IPV4_RE.test(host)) {
    return host.split('.').every((octet) => Number(octet) <= 255);
  }
  return false;
}

export function getLanAddresses() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [iface, list] of Object.entries(nets)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      let rank = 2;
      if (/^en\d+$/i.test(iface) && info.address.startsWith('192.168.')) rank = 0;
      else if (info.address.startsWith('192.168.') || info.address.startsWith('172.')) rank = 1;
      else if (/^utun|^tun|^wg/i.test(iface)) rank = 3;
      candidates.push({ address: info.address, rank });
    }
  }
  candidates.sort((a, b) => a.rank - b.rank);
  return [...new Set(candidates.map((c) => c.address))];
}

export function createAppServer(options = {}) {
  const port = options.port ?? (Number(process.env.PORT) || 3000);
  const dataDir = options.dataDir || path.join(ROOT_DIR, 'data');
  const musicDir = options.musicDir || path.join(ROOT_DIR, 'music');
  fs.mkdirSync(musicDir, { recursive: true });
  const distDir = path.join(ROOT_DIR, 'dist');
  const publicDir = options.publicDir || (fs.existsSync(path.join(distDir, 'index.html')) ? distDir : path.join(ROOT_DIR, 'public'));

  const settingsStore = new SettingsStore(path.join(dataDir, 'settings.json'));
  const questionStore = new QuestionStore(
    path.join(dataDir, 'questions.json'),
    path.join(dataDir, 'question-decks.json')
  );
  const engine = new GameEngine(questionStore, settingsStore);
  const tiktok = new TikTokAdapter();
  const ttsService = new TtsService();

  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (!isAllowedHost(req.headers.host) || (origin && !isAllowedHost(origin.replace(/^https?:\/\//, '')))) {
      return res.status(403).end();
    }
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(express.static(publicDir));
  app.use('/music', express.static(musicDir));

  const MUSIC_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac']);
  function listMusicTracks() {
    try {
      return fs.readdirSync(musicDir)
        .filter((f) => !f.startsWith('.') && MUSIC_EXTS.has(path.extname(f).toLowerCase()))
        .sort()
        .map((name) => ({ name, url: `/music/${encodeURIComponent(name)}` }));
    } catch {
      return [];
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  let botCrowdTimer = null;
  let botCrowdEnabled = false;
  let botCrowdGifts = true;
  const recentLogs = [];
  const stageClients = new Map(); // ws -> stageId

  function getSpeakerInfo() {
    const ids = [...stageClients.values()];
    return { activeId: ids[ids.length - 1] ?? null, count: ids.length };
  }

  function broadcastSpeaker() {
    broadcast('speaker', getSpeakerInfo());
  }

  function pushLog(type, text) {
    const entry = {
      time: new Date().toLocaleTimeString('vi-VN', { hour12: false }),
      type,
      text
    };
    recentLogs.unshift(entry);
    if (recentLogs.length > 50) recentLogs.pop();
    broadcast('log', entry);
  }

  function broadcast(type, data) {
    const payload = JSON.stringify({ type, data });
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        try {
          client.send(payload);
        } catch {
          // Ignore send errors on closing sockets
        }
      }
    }
  }

  wss.on('error', () => {
    // Prevent unhandled server WS error crashes
  });

  // Wire TikTok events -> GameEngine
  tiktok.on('comment', (e) => {
    engine.handleComment(e);
    pushLog('comment', `${e.nickname}: ${e.comment}`);
    syncBotScaling();
  });
  tiktok.on('like', (e) => {
    engine.handleLike(e);
    pushLog('like', `${e.nickname} thả +${e.likeCount} tim`);
  });
  tiktok.on('gift', (e) => {
    engine.handleGift(e);
    pushLog('gift', `${e.nickname} tặng ${e.giftName} (x${e.repeatCount}, ${e.diamondCount * e.repeatCount} xu)`);
  });
  tiktok.on('member', (e) => {
    engine.handleMemberJoin(e);
    pushLog('join', `${e.nickname} vừa vào phòng`);
    syncBotScaling();
  });
  tiktok.on('status', (status) => {
    broadcast('tiktok_status', status);
    engine.setViewerCount(status.connected ? status.viewerCount : 0, Boolean(status.connected));
    syncBotScaling();
    if (status.error) {
      pushLog('error', `TikTok: ${status.error}`);
    } else if (status.connected) {
      pushLog('system', `Đã kết nối TikTok Live @${status.username}`);
    }
  });

  // Wire GameEngine events -> WebSocket
  engine.on('state', (state) => {
    broadcast('state', state);
    syncBotScaling();
  });
  engine.on('tick', (tick) => broadcast('tick', tick));
  engine.on('answer_feed', (feed) => broadcast('answer_feed', feed));
  engine.on('like_progress', (lp) => broadcast('like_progress', lp));
  engine.on('mode_progress', (mp) => broadcast('mode_progress', mp));
  engine.on('gift_event', (ge) => broadcast('gift_event', ge));
  engine.on('voice_announce', (va) => broadcast('voice_announce', va));

  // WebSocket initial sync & single-speaker stage registration
  wss.on('connection', (ws) => {
    ws.on('error', () => {
      // Ignore client socket errors
    });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'register_stage' && msg.id) {
          stageClients.set(ws, String(msg.id));
          broadcastSpeaker();
        }
      } catch {
        // Ignore malformed client messages
      }
    });
    ws.on('close', () => {
      if (stageClients.delete(ws)) {
        broadcastSpeaker();
      }
    });
    try {
      ws.send(JSON.stringify({ type: 'state', data: engine.getPublicState() }));
      ws.send(JSON.stringify({ type: 'tiktok_status', data: tiktok.getStatus() }));
      ws.send(JSON.stringify({ type: 'bot_status', data: getBotStatus() }));
      ws.send(JSON.stringify({ type: 'speaker', data: getSpeakerInfo() }));
    } catch {
      // Ignore closed socket
    }
  });

  let lastBotStatusSig = '';
  let wasPausedByCrowd = false;

  function getRealPeopleCount() {
    const st = tiktok.getStatus();
    const liveViewers = st.connected ? Math.max(0, Number(st.viewerCount) || 0) : 0;
    let realAnswers = 0;
    for (const id of engine.answers.keys()) {
      if (!isBotId(id)) realAnswers += 1;
    }
    if (st.connected) {
      return Math.max(liveViewers, engine.phase === 'LOBBY' ? 0 : realAnswers);
    }
    let realLobby = 0;
    for (const id of engine.lobby.joined.keys()) {
      if (!isBotId(id)) realLobby += 1;
    }
    if (engine.phase === 'LOBBY') return realLobby;
    let realPlayers = 0;
    for (const id of engine.players.keys()) {
      if (!isBotId(id)) realPlayers += 1;
    }
    return Math.max(realAnswers, realPlayers);
  }

  function getBotScale() {
    return computeBotScale(getRealPeopleCount(), settingsStore.get().botZeroAtPlayers);
  }

  function getBotStatus() {
    const scale = getBotScale();
    return {
      enabled: botCrowdEnabled,
      allowGifts: botCrowdGifts,
      realCount: scale.realCount,
      zeroAt: scale.zeroAt,
      ratio: scale.ratio,
      maxBotAnswers: botCrowdEnabled ? scale.maxBotAnswers : 0,
      maxLobbyBots: botCrowdEnabled ? scale.maxLobbyBots : 0,
      pausedByCrowd: botCrowdEnabled && scale.pausedByCrowd
    };
  }

  function syncBotScaling(forceBroadcast = false) {
    const status = getBotStatus();
    if (botCrowdEnabled) {
      if (engine.phase === 'LOBBY') {
        engine.trimLobbyBots(status.maxLobbyBots);
      }
      if (status.pausedByCrowd && !wasPausedByCrowd) {
        wasPausedByCrowd = true;
        pushLog('system', `Bot Khán Giả: đã đủ ${status.realCount}/${status.zeroAt} người thật → tự giảm về 0 bot`);
      } else if (!status.pausedByCrowd && wasPausedByCrowd) {
        wasPausedByCrowd = false;
        pushLog('system', `Bot Khán Giả: còn ${status.realCount}/${status.zeroAt} người thật → tự bật lại tối đa ${status.maxBotAnswers} bot/câu`);
      }
    } else {
      wasPausedByCrowd = false;
    }
    const sig = JSON.stringify(status);
    if (forceBroadcast || sig !== lastBotStatusSig) {
      lastBotStatusSig = sig;
      broadcast('bot_status', status);
    }
    return status;
  }

  // Bot crowd simulator
  function setBotCrowd(enabled, allowGifts) {
    if (allowGifts !== undefined) {
      botCrowdGifts = Boolean(allowGifts);
      pushLog('system', botCrowdGifts ? 'Bot Khán Giả: đã bật tặng quà' : 'Bot Khán Giả: đã tắt tặng quà');
    }
    const nextEnabled = enabled !== undefined ? Boolean(enabled) : botCrowdEnabled;
    if (nextEnabled !== botCrowdEnabled) {
      botCrowdEnabled = nextEnabled;
      if (botCrowdTimer) {
        clearInterval(botCrowdTimer);
        botCrowdTimer = null;
      }
      if (botCrowdEnabled) {
        pushLog('system', 'Đã bật Bot Khán Giả Tự Động');
        botCrowdTimer = setInterval(() => {
          if (!engine.running || engine.paused) return;
          const scale = getBotScale();
          syncBotScaling(false);
          if (scale.pausedByCrowd || scale.activePool <= 0) return;

          if (engine.phase === 'LOBBY') {
            const currentLobbyBots = [...engine.lobby.joined.keys()].filter(id => isBotId(id)).length;
            if (currentLobbyBots >= scale.maxLobbyBots) return;
            // Ưu tiên gọi bot chưa có trong sảnh chờ trong giới hạn activePool để sảnh tăng tự nhiên
            const unjoined = BOT_NAMES
              .slice(0, scale.activePool)
              .map((name, idx) => ({ idx, name }))
              .filter(({ idx }) => !engine.lobby.joined.has(`bot-${idx}`));
            if (unjoined.length > 0 && Math.random() < 0.7 * Math.max(0.35, scale.ratio)) {
              const pick = unjoined[Math.floor(Math.random() * unjoined.length)];
              engine.handleMemberJoin({
                userId: `bot-${pick.idx}`,
                nickname: pick.name,
                avatar: makeAvatarDataUri(pick.name, pick.idx)
              });
            }
            return;
          }

          const idx = Math.floor(Math.random() * scale.activePool);
          const name = BOT_NAMES[idx];
          const botUser = {
            userId: `bot-${idx}`,
            nickname: name,
            avatar: makeAvatarDataUri(name, idx)
          };

          const roll = Math.random();
          if (roll < 0.08 * scale.ratio) {
            engine.handleMemberJoin(botUser);
          }
          if (engine.phase === 'QUESTION' && engine.currentQuestion) {
            const elapsedMs = Date.now() - engine.phaseStartedAt;
            const activeMode = engine.currentQuestion.type || settingsStore.get().gameMode || 'quiz';
            // Đợi người thật đọc đề (và chờ vài ô chữ kịp mở ở những câu thành ngữ dài) trước khi bot bình luận
            const minReadMs = activeMode === 'hidden_word'
              ? Math.max(4500, Math.min(14000, Math.round(engine.questionTotalMs * 0.28)))
              : Math.max(4500, Math.min(9000, Math.round(engine.questionTotalMs * 0.2)));
            if (elapsedMs < minReadMs) return;

            const botAnswersSoFar = [...engine.answers.keys()].filter(id => isBotId(id)).length;
            const answerThreshold = 0.38 * Math.max(0.25, scale.ratio);
            const likeThreshold = answerThreshold + 0.12 * scale.ratio;
            const giftStart = 1 - 0.07 * scale.ratio;

            if (roll < answerThreshold && botAnswersSoFar < scale.maxBotAnswers) {
              const mode = engine.currentQuestion.type || settingsStore.get().gameMode || 'quiz';
              const isSmart = Math.random() < 0.5;
              if (mode === 'quiz') {
                const optIdx = isSmart
                  ? engine.currentQuestion.correctIndex
                  : Math.floor(Math.random() * 4);
                engine.handleComment({ ...botUser, comment: OPTION_LETTERS[optIdx] });
              } else if (mode === 'vi_to_en') {
                const ans = engine.currentQuestion.answer || engine.currentQuestion.acceptedAnswers?.[0] || '';
                const guess = isSmart && ans
                  ? ans
                  : ['hello', 'water', 'smile', 'friend', 'happy'][Math.floor(Math.random() * 5)];
                engine.handleComment({ ...botUser, comment: guess });
              } else {
                const ans = engine.currentQuestion.answer || '';
                const guess = isSmart
                  ? ans
                  : ['không biết', 'đoán đại', 'bí mật', 'chịu thua'][Math.floor(Math.random() * 4)];
                engine.handleComment({ ...botUser, comment: guess });
              }
            } else if (roll >= answerThreshold && roll < likeThreshold) {
              // Bot chỉ thả nhẹ 1–3 tim và dừng ở 60% mốc kích hoạt để nhường người thật chốt mở chữ / 50-50
              const s = settingsStore.get();
              const targetStep = activeMode === 'quiz'
                ? (s.likeTarget || 100)
                : (s.wordLikeStep || 10);
              const botLikeCap = Math.max(1, Math.floor(targetStep * 0.6));
              if (engine.likes < botLikeCap) {
                const add = Math.min(botLikeCap - engine.likes, Math.floor(Math.random() * 3) + 1);
                if (add > 0) engine.handleLike({ ...botUser, likeCount: add });
              }
            } else if (botCrowdGifts && scale.ratio > 0 && roll >= giftStart) {
              const giftRoll = Math.random();
              if (giftRoll < 0.5) {
                engine.handleGift({ ...botUser, giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
              } else if (giftRoll < 0.78) {
                engine.handleGift({ ...botUser, giftName: 'Gấu bông', diamondCount: 25, repeatCount: 1 });
              } else if (giftRoll < 0.92) {
                engine.handleGift({ ...botUser, giftName: 'Khiên bảo vệ', diamondCount: 50, repeatCount: 1 });
              } else {
                engine.handleGift({ ...botUser, giftName: 'Sư tử', diamondCount: 200, repeatCount: 1 });
              }
            }
          }
        }, 1500);
      } else {
        engine.clearLobbyBots();
        pushLog('system', 'Đã tắt Bot Khán Giả Tự Động');
      }
    }
    syncBotScaling(true);
  }

  // Page routes (SPA fallback for React + Vite build)
  app.get(['/', '/play', '/admin'], (_req, res) => {
    const spaEntry = path.join(publicDir, 'index.html');
    res.sendFile(spaEntry);
  });

  app.post('/api/stage/reload', (_req, res) => {
    broadcast('reload_stage', { at: Date.now() });
    pushLog('system', 'Đã gửi lệnh tải lại màn hình live');
    res.json({ ok: true, stages: stageClients.size });
  });

  // REST API
  function buildModeMetadata() {
    const all = questionStore.getAll();
    const categoriesByMode = {};
    const questionCountsByMode = {};
    for (const mode of GAME_MODES) {
      categoriesByMode[mode] = questionStore.getCategories(mode);
      questionCountsByMode[mode] = mode === 'mixed'
        ? all.length
        : all.filter((q) => (q.type || 'quiz') === mode).length;
    }
    return { categoriesByMode, questionCountsByMode, totalCount: all.length };
  }

  app.get('/api/state', (_req, res) => {
    const currentSettings = settingsStore.get();
    const currentMode = currentSettings.gameMode || 'quiz';
    const meta = buildModeMetadata();
    res.json({
      game: engine.getPublicState(),
      tiktok: tiktok.getStatus(),
      settings: currentSettings,
      categories: currentMode === 'mixed'
        ? questionStore.getCategories('mixed', currentSettings.enabledGameModes)
        : (meta.categoriesByMode[currentMode] || []),
      categoriesByMode: meta.categoriesByMode,
      questionCountsByMode: meta.questionCountsByMode,
      questionCount: meta.totalCount,
      botCrowdEnabled,
      botCrowdGifts,
      botStatus: getBotStatus(),
      musicTracks: listMusicTracks(),
      speaker: getSpeakerInfo(),
      lanIps: getLanAddresses(),
      logs: recentLogs.slice(0, 20)
    });
  });

  app.get('/api/music', (_req, res) => {
    res.json({ tracks: listMusicTracks() });
  });

  app.post('/api/tiktok/connect', async (req, res) => {
    const result = await tiktok.connect(req.body?.username);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/tiktok/disconnect', (_req, res) => {
    tiktok.disconnect();
    pushLog('system', 'Đã ngắt kết nối TikTok Live');
    res.json({ ok: true, status: tiktok.getStatus() });
  });

  app.post('/api/game/control', (req, res) => {
    const action = req.body?.action;
    if (action === 'pause') engine.pause();
    else if (action === 'resume') engine.resume();
    else if (action === 'skip') engine.skipPhase();
    else if (action === 'resetMatch') engine.resetMatch();
    else if (action === 'start') engine.startFromLobby();
    else if (action === 'lobby') engine.enterLobby();
    else return res.status(400).json({ ok: false, error: 'Hành động không hợp lệ' });

    pushLog('system', `Điều khiển game: ${action}`);
    res.json({ ok: true, game: engine.getPublicState() });
  });

  app.get('/api/settings', (_req, res) => {
    res.json(settingsStore.get());
  });

  app.put('/api/settings', (req, res) => {
    const prevSettings = settingsStore.get();
    const prevMode = prevSettings.gameMode || 'quiz';
    const prevEnabled = JSON.stringify(prevSettings.enabledGameModes || []);
    const body = req.body || {};
    const requestedMode = body.gameMode;
    const requestedEnabled = body.enabledGameModes;
    const modeChanged = requestedMode !== undefined && requestedMode !== prevMode;
    const enabledChanged = requestedEnabled !== undefined && JSON.stringify(requestedEnabled) !== prevEnabled;

    if (modeChanged && !GAME_MODES.includes(requestedMode)) {
      return res.status(400).json({ error: `Chế độ chơi không hợp lệ: ${requestedMode}` });
    }
    if ((modeChanged || enabledChanged) && engine.running && !['IDLE', 'LOBBY'].includes(engine.phase)) {
      return res.status(409).json({
        error: 'Không thể đổi chế độ chơi khi trận đấu đang diễn ra. Hãy quay về Sảnh chờ trước.'
      });
    }

    const updated = settingsStore.update(body);
    if (updated.gameMode !== prevMode || JSON.stringify(updated.enabledGameModes) !== prevEnabled) {
      engine.clearPendingModePerks();
      engine.tryResumeFromIdle();
      pushLog('system', `Đã cập nhật chế độ chơi: ${updated.gameMode} (${updated.enabledGameModes.join(', ')})`);
    }
    broadcast('state', engine.getPublicState());
    syncBotScaling(true);
    res.json(updated);
  });

  app.get('/api/questions', (_req, res) => {
    const currentMode = settingsStore.get().gameMode || 'quiz';
    const meta = buildModeMetadata();
    res.json({
      questions: questionStore.getAll(),
      categories: meta.categoriesByMode[currentMode] || [],
      categoriesByMode: meta.categoriesByMode,
      questionCountsByMode: meta.questionCountsByMode
    });
  });

  app.post('/api/questions', (req, res) => {
    try {
      const created = questionStore.add(req.body);
      engine.tryResumeFromIdle();
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put('/api/questions/:id', (req, res) => {
    try {
      const updated = questionStore.update(req.params.id, req.body);
      if (!updated) return res.status(404).json({ error: 'Không tìm thấy câu hỏi' });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/questions/:id', (req, res) => {
    const removed = questionStore.remove(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Không tìm thấy câu hỏi' });
    res.json({ ok: true });
  });

  app.post('/api/questions/import', (req, res) => {
    try {
      const { format, content } = req.body || {};
      if (format === 'csv') {
        const result = questionStore.importCsv(String(content || ''));
        if (result.added > 0) engine.tryResumeFromIdle();
        return res.json(result);
      }
      const items = typeof content === 'string' ? JSON.parse(content) : content;
      const result = questionStore.importJson(items);
      if (result.added > 0) engine.tryResumeFromIdle();
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message || 'Lỗi nhập dữ liệu câu hỏi' });
    }
  });

  app.post('/api/questions/seed', (req, res) => {
    const requestedMode = req.body?.gameMode;
    const modesToSeed = requestedMode
      ? (GAME_MODES.includes(requestedMode) ? [requestedMode] : null)
      : ['word_scramble', 'vi_to_en', 'hidden_word'];
    if (!modesToSeed) {
      return res.status(400).json({ error: `Chế độ chơi không hợp lệ: ${requestedMode}` });
    }

    const existingIds = new Set(questionStore.getAll().map((q) => q.id));
    let totalAdded = 0;
    let totalSkipped = 0;
    for (const mode of modesToSeed) {
      const starters = getStarterQuestions(mode);
      const toAdd = starters.filter((q) => !existingIds.has(q.id));
      const result = toAdd.length > 0 ? questionStore.importJson(toAdd) : { added: 0, skipped: 0 };
      totalAdded += result.added;
      totalSkipped += (starters.length - toAdd.length) + result.skipped;
      for (const q of toAdd) existingIds.add(q.id);
    }

    if (totalAdded > 0) {
      engine.tryResumeFromIdle();
      broadcast('state', engine.getPublicState());
      pushLog('system', `Đã nạp ${totalAdded} câu hỏi mẫu (${modesToSeed.join(', ')})`);
    }
    const targetMode = requestedMode || settingsStore.get().gameMode || 'quiz';
    const totalForMode = questionStore.getAll().filter((q) => (q.type || 'quiz') === targetMode).length;
    res.json({ ok: true, added: totalAdded, skipped: totalSkipped, totalForMode });
  });

  app.post('/api/simulate', (req, res) => {
    const { type, payload = {} } = req.body || {};
    const idx = Math.floor(Math.random() * BOT_NAMES.length);
    const defaultName = payload.nickname || BOT_NAMES[idx];
    const baseUser = {
      userId: payload.userId || `sim-${defaultName}-${Date.now() % 1000}`,
      nickname: defaultName,
      avatar: payload.avatar || makeAvatarDataUri(defaultName, idx)
    };

    if (type === 'comment') {
      const comment = String(payload.comment || 'A');
      engine.handleComment({ ...baseUser, comment });
      pushLog('comment', `[Giả lập] ${baseUser.nickname}: ${comment}`);
      syncBotScaling();
    } else if (type === 'like') {
      const likeCount = Number(payload.likeCount) || 25;
      engine.handleLike({ ...baseUser, likeCount });
      pushLog('like', `[Giả lập] +${likeCount} tim`);
    } else if (type === 'gift') {
      const giftName = payload.giftName || 'Hoa hồng';
      const diamondCount = Number(payload.diamondCount) || 1;
      engine.handleGift({ ...baseUser, giftName, diamondCount, repeatCount: 1 });
      pushLog('gift', `[Giả lập] ${baseUser.nickname} tặng ${giftName} (${diamondCount} xu)`);
    } else if (type === 'member') {
      engine.handleMemberJoin(baseUser);
      pushLog('join', `[Giả lập] ${baseUser.nickname} vừa vào phòng`);
      syncBotScaling();
    } else if (type === 'voiceTest') {
      const text = payload.text || 'Xin chào các bạn đang xem livestream! Hãy bình luận A, B, C hoặc D để tham gia ngay nào!';
      broadcast('voice_announce', {
        id: `test-${Date.now()}`,
        text,
        priority: 'high',
        category: 'test',
        timestamp: Date.now()
      });
    } else if (type === 'botCrowd') {
      setBotCrowd(payload.enabled, payload.allowGifts);
    } else {
      return res.status(400).json({ ok: false, error: 'Loại giả lập không hợp lệ' });
    }

    res.json({ ok: true, botCrowdEnabled, botCrowdGifts, botStatus: getBotStatus() });
  });

  app.get('/api/tts/status', async (_req, res) => {
    const local = await ttsService.checkLocalStatus();
    const audioCfg = settingsStore.get().audio || {};
    res.json({
      ttsEngine: audioCfg.ttsEngine || 'edge',
      local
    });
  });

  app.get('/api/tts', async (req, res) => {
    const text = String(req.query.text || '').trim();
    const audioCfg = settingsStore.get().audio || {};
    const ttsEngine = String(req.query.engine || audioCfg.ttsEngine || 'edge');
    const voice = String(req.query.voice || audioCfg.ttsVoice || 'Mỹ Duyên');
    const rate = req.query.rate !== undefined ? Number(req.query.rate) : (audioCfg.ttsRate ?? 1.3);
    const temperature = req.query.temperature !== undefined
      ? Number(req.query.temperature)
      : (audioCfg.ttsTemperature ?? 1.0);
    const pitch = String(req.query.pitch || audioCfg.ttsPitch || '-4%');
    const priority = req.query.priority === 'high' ? 'high' : 'medium';
    const hype = req.query.hype === '1' || req.query.hype === 'true';
    if (!text) return res.status(204).end();
    const buffer = await ttsService.synthesize(text, voice, {
      engine: ttsEngine,
      priority,
      rate,
      temperature,
      pitch,
      hype
    });
    if (!buffer) return res.status(204).end();
    const isWav = buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    res.setHeader('Content-Type', isWav ? 'audio/wav' : 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  });

  app.get('/api/avatar-proxy', async (req, res) => {
    const raw = String(req.query.url || '').trim();
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      return res.status(400).end();
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).end();
    }
    try {
      const upstream = await fetch(parsed.toString(), { signal: AbortSignal.timeout(4000) });
      if (!upstream.ok) return res.status(502).end();
      const ct = upstream.headers.get('content-type') || '';
      if (!ct.startsWith('image/')) return res.status(415).end();
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(buf);
    } catch {
      return res.status(502).end();
    }
  });

  async function start() {
    engine.start();
    await new Promise((resolve) => server.listen(port, resolve));
    const actualPort = server.address().port;
    return actualPort;
  }

  async function close() {
    setBotCrowd(false);
    engine.stop();
    tiktok.disconnect();
    for (const client of wss.clients) {
      client.terminate();
    }
    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  }

  return { app, server, engine, tiktok, settingsStore, questionStore, start, close };
}

if (process.argv[1] === __filename) {
  const appServer = createAppServer();
  appServer.start().then((actualPort) => {
    const lanIps = getLanAddresses();
    console.log('');
    console.log('====================================================');
    console.log('  TIKTOK LIVE KAHOOT! - SERVER ĐÃ SẴN SÀNG');
    console.log('====================================================');
    console.log(`  Màn hình Game 9:16 (PC):               http://localhost:${actualPort}/play`);
    if (lanIps.length > 0) {
      console.log(`  Mở trên iPhone/iPad (cùng Wi-Fi):      http://${lanIps[0]}:${actualPort}/play`);
    }
    console.log(`  Trang Quản Trị & Giả Lập:              http://localhost:${actualPort}/admin`);
    console.log('====================================================');
    console.log('');
  });
}
