import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createAppServer } from '../server/index.js';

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
    assert.equal(stateData.game.phase, 'QUESTION');
    assert.ok(stateData.settings);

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
