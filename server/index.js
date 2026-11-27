import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { SettingsStore } from './settingsStore.js';
import { QuestionStore } from './questionStore.js';
import { GameEngine, OPTION_LETTERS } from './gameEngine.js';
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

function makeAvatarDataUri(name, idx) {
  const initial = (name.trim()[0] || 'U').toUpperCase();
  const bg = BOT_COLORS[idx % BOT_COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="48" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="44" font-weight="700">${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createAppServer(options = {}) {
  const port = options.port ?? (Number(process.env.PORT) || 3000);
  const dataDir = options.dataDir || path.join(ROOT_DIR, 'data');
  const distDir = path.join(ROOT_DIR, 'dist');
  const publicDir = options.publicDir || (fs.existsSync(path.join(distDir, 'index.html')) ? distDir : path.join(ROOT_DIR, 'public'));

  const settingsStore = new SettingsStore(path.join(dataDir, 'settings.json'));
  const questionStore = new QuestionStore(path.join(dataDir, 'questions.json'));
  const engine = new GameEngine(questionStore, settingsStore);
  const tiktok = new TikTokAdapter();
  const ttsService = new TtsService();

  const app = express();
  const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'lvh.me', '::1', '[::1]']);
  const hostOk = (h) => !h || LOCAL_HOSTS.has(String(h).replace(/:\d+$/, '').toLowerCase());
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (!hostOk(req.headers.host) || (origin && !hostOk(origin.replace(/^https?:\/\//, '')))) {
      return res.status(403).end();
    }
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(express.static(publicDir));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  let botCrowdTimer = null;
  let botCrowdEnabled = false;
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
    const accepted = engine.handleComment(e);
    if (accepted) {
      pushLog('comment', `${e.nickname}: ${e.comment}`);
    }
  });
  tiktok.on('like', (e) => {
    engine.handleLike(e);
  });
  tiktok.on('gift', (e) => {
    engine.handleGift(e);
    pushLog('gift', `${e.nickname} tặng ${e.giftName} (x${e.repeatCount}, ${e.diamondCount * e.repeatCount} xu)`);
  });
  tiktok.on('member', (e) => {
    engine.handleMemberJoin(e);
  });
  tiktok.on('status', (status) => {
    broadcast('tiktok_status', status);
    if (status.error) {
      pushLog('error', `TikTok: ${status.error}`);
    } else if (status.connected) {
      pushLog('system', `Đã kết nối TikTok Live @${status.username}`);
    }
  });

  // Wire GameEngine events -> WebSocket
  engine.on('state', (state) => broadcast('state', state));
  engine.on('tick', (tick) => broadcast('tick', tick));
  engine.on('answer_feed', (feed) => broadcast('answer_feed', feed));
  engine.on('like_progress', (lp) => broadcast('like_progress', lp));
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
      ws.send(JSON.stringify({ type: 'bot_status', data: { enabled: botCrowdEnabled } }));
      ws.send(JSON.stringify({ type: 'speaker', data: getSpeakerInfo() }));
    } catch {
      // Ignore closed socket
    }
  });

  // Bot crowd simulator
  function setBotCrowd(enabled) {
    botCrowdEnabled = Boolean(enabled);
    if (botCrowdTimer) {
      clearInterval(botCrowdTimer);
      botCrowdTimer = null;
    }
    if (botCrowdEnabled) {
      pushLog('system', 'Đã bật Bot Khán Giả Tự Động');
      botCrowdTimer = setInterval(() => {
        if (!engine.running || engine.paused) return;
        const idx = Math.floor(Math.random() * BOT_NAMES.length);
        const name = BOT_NAMES[idx];
        const botUser = {
          userId: `bot-${idx}`,
          nickname: name,
          avatar: makeAvatarDataUri(name, idx)
        };

        const roll = Math.random();
        if (roll < 0.14) {
          engine.handleMemberJoin(botUser);
        }
        if (engine.phase === 'QUESTION' && engine.currentQuestion) {
          if (roll < 0.65) {
            // 60% chance bots pick the right answer so leaderboards look exciting
            const isSmart = Math.random() < 0.6;
            const optIdx = isSmart
              ? engine.currentQuestion.correctIndex
              : Math.floor(Math.random() * 4);
            engine.handleComment({ ...botUser, comment: OPTION_LETTERS[optIdx] });
          } else if (roll < 0.88) {
            engine.handleLike({ ...botUser, likeCount: Math.floor(Math.random() * 12) + 4 });
          } else if (roll < 0.96) {
            const giftRoll = Math.random();
            if (giftRoll < 0.65) {
              engine.handleGift({ ...botUser, giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
            } else if (giftRoll < 0.9) {
              engine.handleGift({ ...botUser, giftName: 'Gấu bông', diamondCount: 25, repeatCount: 1 });
            } else {
              engine.handleGift({ ...botUser, giftName: 'Sư tử', diamondCount: 200, repeatCount: 1 });
            }
          }
        }
      }, 900);
    } else {
      pushLog('system', 'Đã tắt Bot Khán Giả Tự Động');
    }
    broadcast('bot_status', { enabled: botCrowdEnabled });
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
  app.get('/api/state', (_req, res) => {
    res.json({
      game: engine.getPublicState(),
      tiktok: tiktok.getStatus(),
      settings: settingsStore.get(),
      categories: questionStore.getCategories(),
      questionCount: questionStore.getAll().length,
      botCrowdEnabled,
      speaker: getSpeakerInfo(),
      logs: recentLogs.slice(0, 20)
    });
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
    else return res.status(400).json({ ok: false, error: 'Hành động không hợp lệ' });

    pushLog('system', `Điều khiển game: ${action}`);
    res.json({ ok: true, game: engine.getPublicState() });
  });

  app.get('/api/settings', (_req, res) => {
    res.json(settingsStore.get());
  });

  app.put('/api/settings', (req, res) => {
    const updated = settingsStore.update(req.body || {});
    broadcast('state', engine.getPublicState());
    res.json(updated);
  });

  app.get('/api/questions', (_req, res) => {
    res.json({
      questions: questionStore.getAll(),
      categories: questionStore.getCategories()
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
      setBotCrowd(payload.enabled);
    } else {
      return res.status(400).json({ ok: false, error: 'Loại giả lập không hợp lệ' });
    }

    res.json({ ok: true, botCrowdEnabled });
  });

  app.get('/api/tts', async (req, res) => {
    const text = String(req.query.text || '').trim();
    const audioCfg = settingsStore.get().audio || {};
    const voice = String(req.query.voice || audioCfg.ttsVoice || 'vi-VN-HoaiMyNeural');
    const rate = req.query.rate !== undefined ? Number(req.query.rate) : (audioCfg.ttsRate ?? 1.05);
    const pitch = String(req.query.pitch || audioCfg.ttsPitch || '-4%');
    const hype = req.query.hype === '1' || req.query.hype === 'true';
    if (!text) return res.status(204).end();
    const buffer = await ttsService.synthesize(text, voice, { rate, pitch, hype });
    if (!buffer) return res.status(204).end();
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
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
    console.log('');
    console.log('====================================================');
    console.log('  TIKTOK LIVE KAHOOT! - SERVER ĐÃ SẴN SÀNG');
    console.log('====================================================');
    console.log(`  Màn hình Game 9:16 (OBS / LIVE Studio): http://localhost:${actualPort}/play`);
    console.log(`  Trang Quản Trị & Giả Lập:              http://localhost:${actualPort}/admin`);
    console.log('====================================================');
    console.log('');
  });
}
