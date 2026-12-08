import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createAppServer, computeBotScale, BOT_MAX_ANSWERS, isAllowedHost } from '../server/index.js';

function createTempDataDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-server-'));
  const questions = [
    { id: 'q-1', category: 'Test', question: 'Câu 1?', options: ['A1', 'B1', 'C1', 'D1'], correctIndex: 0 },
    { id: 'q-2', category: 'Test', question: 'Câu 2?', options: ['A2', 'B2', 'C2', 'D2'], correctIndex: 1 }
  ];
  fs.writeFileSync(path.join(dir, 'questions.json'), JSON.stringify(questions));
  return dir;
}

test('HTTP API and WebSocket broadcast work end-to-end with simulation', async () => {
  const dataDir = createTempDataDir();
  const appServer = createAppServer({ port: 0, dataDir });
  const port = await appServer.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. GET /api/state
    const stateRes = await fetch(`${baseUrl}/api/state`);
    assert.equal(stateRes.status, 200);
    const stateData = await stateRes.json();
    assert.equal(stateData.game.phase, 'LOBBY');
    assert.ok(stateData.settings);

    // 1b. Admin bỏ qua màn chờ → vào câu hỏi ngay
    const skipRes = await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' })
    });
    assert.equal((await skipRes.json()).game.phase, 'QUESTION');

    // 2. Question CRUD
    const createRes = await fetch(`${baseUrl}/api/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'Mới',
        question: 'Câu thêm mới?',
        options: ['1', '2', '3', '4'],
        correctIndex: 2
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.id);

    const delRes = await fetch(`${baseUrl}/api/questions/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    // 3. WebSocket receives initial state + simulated events
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const received = [];
    ws.on('message', (raw) => {
      received.push(JSON.parse(raw.toString()));
    });
    await new Promise((resolve, reject) => {
      ws.on('open', resolve);
      ws.on('error', reject);
    });

    // Wait briefly for initial state message
    await new Promise(r => setTimeout(r, 80));
    assert.ok(received.some(m => m.type === 'state'));

    // Simulate comment, like, gift
    await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'comment',
        payload: { userId: 'sim-1', nickname: 'Tuấn', comment: 'A' }
      })
    });
    await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'gift',
        payload: { userId: 'sim-1', nickname: 'Tuấn', giftName: 'Hoa hồng', diamondCount: 1 }
      })
    });

    await new Promise(r => setTimeout(r, 100));
    assert.ok(received.some(m => m.type === 'answer_feed' && m.data.nickname === 'Tuấn'));
    assert.ok(received.some(m => m.type === 'gift_event' && m.data.giftName === 'Hoa hồng'));
    assert.ok(received.some(m => m.type === 'voice_announce'));

    ws.close();
  } finally {
    await appServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('computeBotScale fades bots smoothly down to 0 at botZeroAtPlayers threshold', () => {
  // threshold = 0 disables auto-fade
  const off = computeBotScale(50, 0, 20);
  assert.equal(off.ratio, 1);
  assert.equal(off.maxBotAnswers, BOT_MAX_ANSWERS);
  assert.equal(off.maxLobbyBots, 20);
  assert.equal(off.pausedByCrowd, false);

  // 0 real viewers -> full bots
  const empty = computeBotScale(0, 20, 20);
  assert.equal(empty.ratio, 1);
  assert.equal(empty.maxBotAnswers, BOT_MAX_ANSWERS);
  assert.equal(empty.maxLobbyBots, 20);
  assert.equal(empty.pausedByCrowd, false);

  // 10/20 real viewers -> half bots
  const half = computeBotScale(10, 20, 20);
  assert.equal(half.ratio, 0.5);
  assert.equal(half.maxBotAnswers, Math.round(BOT_MAX_ANSWERS * 0.5));
  assert.equal(half.maxLobbyBots, 10);
  assert.equal(half.activePool, 10);
  assert.equal(half.pausedByCrowd, false);

  // 18/20 real viewers -> minimal bots (>= 1 until threshold reached)
  const almost = computeBotScale(18, 20, 20);
  assert.ok(almost.maxBotAnswers >= 1 && almost.maxBotAnswers < half.maxBotAnswers);
  assert.equal(almost.pausedByCrowd, false);

  // 20/20 and above -> 0 bots completely
  for (const n of [20, 25, 100]) {
    const zero = computeBotScale(n, 20, 20);
    assert.equal(zero.ratio, 0);
    assert.equal(zero.maxBotAnswers, 0);
    assert.equal(zero.maxLobbyBots, 0);
    assert.equal(zero.activePool, 0);
    assert.equal(zero.pausedByCrowd, true);
  }
});

test('bot crowd scales down and trims lobby bots to 0 when real players hit botZeroAtPlayers', async () => {
  const dataDir = createTempDataDir();
  const appServer = createAppServer({ port: 0, dataDir });
  const port = await appServer.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Configure botZeroAtPlayers = 4 and disable auto-start in lobby so we stay in LOBBY
    const putRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botZeroAtPlayers: 4, lobbyMinPlayers: 0 })
    });
    assert.equal(putRes.status, 200);
    assert.equal((await putRes.json()).botZeroAtPlayers, 4);

    // Enable bots and seed 3 bots in lobby
    await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'botCrowd', payload: { enabled: true } })
    });
    appServer.engine.handleMemberJoin({ userId: 'bot-0', nickname: 'Bot 0' });
    appServer.engine.handleMemberJoin({ userId: 'bot-1', nickname: 'Bot 1' });
    appServer.engine.handleMemberJoin({ userId: 'bot-2', nickname: 'Bot 2' });

    // Simulate 2 real members joining -> halfway (2/4)
    for (let i = 1; i <= 2; i++) {
      await fetch(`${baseUrl}/api/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'member', payload: { userId: `real-${i}`, nickname: `Real ${i}` } })
      });
    }
    let st = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(st.botStatus.realCount, 2);
    assert.equal(st.botStatus.zeroAt, 4);
    assert.equal(st.botStatus.pausedByCrowd, false);
    assert.equal(st.botStatus.maxBotAnswers, Math.round(BOT_MAX_ANSWERS * 0.5));

    // Simulate 2 more real members -> reaches 4/4 => 0 bots and lobby bots trimmed!
    for (let i = 3; i <= 4; i++) {
      await fetch(`${baseUrl}/api/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'member', payload: { userId: `real-${i}`, nickname: `Real ${i}` } })
      });
    }
    st = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(st.botStatus.realCount, 4);
    assert.equal(st.botStatus.pausedByCrowd, true);
    assert.equal(st.botStatus.maxBotAnswers, 0);
    assert.equal(st.botStatus.maxLobbyBots, 0);
    const remainingLobbyBots = [...appServer.engine.lobby.joined.keys()].filter(id => id.startsWith('bot-'));
    assert.equal(remainingLobbyBots.length, 0);
  } finally {
    await appServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('isAllowedHost permits localhost, private LAN IPs, and .local while rejecting public hosts', async () => {
  for (const ok of [
    'localhost:3000',
    '127.0.0.1:3000',
    'lvh.me:3000',
    '[::1]:3000',
    '192.168.1.15:3000',
    '10.0.0.5:3000',
    '172.16.0.2:3000',
    '172.31.255.1:3000',
    '169.254.10.20:3000',
    'macbook-pro.local:3000'
  ]) {
    assert.equal(isAllowedHost(ok), true, `Expected allowed: ${ok}`);
  }

  for (const bad of [
    'evil.com',
    'evil.com:3000',
    '8.8.8.8:3000',
    '172.32.0.1:3000',
    '192.168.1.999:3000',
    'localhost.evil.com:3000'
  ]) {
    assert.equal(isAllowedHost(bad), false, `Expected blocked: ${bad}`);
  }

  const dataDir = createTempDataDir();
  const appServer = createAppServer({ port: 0, dataDir });
  const port = await appServer.start();
  try {
    const allowedRes = await fetch(`http://127.0.0.1:${port}/api/state`, {
      headers: { Origin: `http://192.168.1.15:${port}` }
    });
    assert.equal(allowedRes.status, 200);
    const body = await allowedRes.json();
    assert.ok(Array.isArray(body.lanIps));

    const blockedRes = await fetch(`http://127.0.0.1:${port}/api/state`, {
      headers: { Origin: 'http://evil.com' }
    });
    assert.equal(blockedRes.status, 403);
  } finally {
    await appServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('DELETE /api/questions/:id permanently removes active question without interrupting current Play round', async () => {
  const dataDir = createTempDataDir();
  const appServer = createAppServer({ port: 0, dataDir });
  const port = await appServer.start();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // Skip lobby -> QUESTION
    const skipRes = await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' })
    });
    const activeState = (await skipRes.json()).game;
    assert.equal(activeState.phase, 'QUESTION');
    const activeId = activeState.question.id;
    assert.ok(activeId);

    // Permanently delete the currently playing question
    const delRes = await fetch(`${baseUrl}/api/questions/${encodeURIComponent(activeId)}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    // Store no longer has the deleted question
    const qRes = await fetch(`${baseUrl}/api/questions`);
    const qData = await qRes.json();
    assert.equal(qData.questions.some(q => q.id === activeId), false);

    // Play screen still keeps the current question through its turn and transitions to REVEAL normally
    const stillPlaying = (await (await fetch(`${baseUrl}/api/state`)).json()).game;
    assert.equal(stillPlaying.phase, 'QUESTION');
    assert.equal(stillPlaying.question?.id, activeId);

    const revealRes = await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' })
    });
    const revealState = (await revealRes.json()).game;
    assert.equal(revealState.phase, 'REVEAL');
    assert.equal(revealState.question?.id, activeId);
  } finally {
    await appServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('PUT /api/settings blocks gameMode switch mid-match with 409 and allows it in LOBBY', async () => {
  const dataDir = createTempDataDir();
  const appServer = createAppServer({ port: 0, dataDir });
  const port = await appServer.start();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // Allowed in LOBBY
    const okRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'word_scramble' })
    });
    assert.equal(okRes.status, 200);
    assert.equal((await okRes.json()).gameMode, 'word_scramble');

    // Switch back to quiz and start match into QUESTION
    await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'quiz' })
    });
    await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' })
    });

    // Mid-match switch must be rejected with 409
    const blockedRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'hidden_word' })
    });
    assert.equal(blockedRes.status, 409);
    const st = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(st.settings.gameMode, 'quiz');
  } finally {
    await appServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('POST /api/questions/seed imports starter packs idempotently and word-mode simulation works', async () => {
  const dataDir = createTempDataDir();
  const appServer = createAppServer({ port: 0, dataDir });
  const port = await appServer.start();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const seed1 = await (await fetch(`${baseUrl}/api/questions/seed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'hidden_word' })
    })).json();
    assert.ok(seed1.added >= 10);
    assert.equal(seed1.totalForMode, seed1.added);

    // Calling twice must not duplicate
    const seed2 = await (await fetch(`${baseUrl}/api/questions/seed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'hidden_word' })
    })).json();
    assert.equal(seed2.added, 0);
    assert.equal(seed2.totalForMode, seed1.totalForMode);

    // Switch to hidden_word, enter QUESTION, simulate comment & gift
    await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'hidden_word', spinDurationSec: 0 })
    });
    const skipRes = await (await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' })
    })).json();
    assert.equal(skipRes.game.phase, 'QUESTION');
    assert.equal(skipRes.game.gameMode, 'hidden_word');
    assert.equal('answer' in skipRes.game.question, false);

    const simRes = await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'comment', payload: { nickname: 'Tester', comment: 'phở bò' } })
    });
    assert.equal(simRes.status, 200);

    // Returning to LOBBY unblocks switching to word_scramble
    await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'lobby' })
    });
    await fetch(`${baseUrl}/api/questions/seed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'word_scramble' })
    });
    const switchRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameMode: 'word_scramble', spinDurationSec: 0 })
    });
    assert.equal(switchRes.status, 200);
    await fetch(`${baseUrl}/api/game/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' })
    });

    // Enable live bot crowd in word_scramble and verify bot interval runs cleanly after 4.5s read window
    appServer.engine.phaseStartedAt = Date.now() - 5000;
    const botRes = await fetch(`${baseUrl}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'botCrowd', payload: { enabled: true, allowGifts: true } })
    });
    assert.equal(botRes.status, 200);
    await new Promise((r) => setTimeout(r, 1700));
    const afterBotState = await (await fetch(`${baseUrl}/api/state`)).json();
    assert.equal(afterBotState.game.gameMode, 'word_scramble');
    assert.equal('answer' in afterBotState.game.question, false);
    assert.ok(afterBotState.game.question.letterCount >= 1);
  } finally {
    await appServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
