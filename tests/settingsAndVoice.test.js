import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SettingsStore, GAME_MODES, DEFAULT_MODE_VOICE_LINES } from '../server/settingsStore.js';
import { buildWordRevealLine, buildLetterRevealLine } from '../server/voiceLines.js';
import { TtsService } from '../server/ttsService.js';

test('SettingsStore migrates legacy quiz voice lines into modeLines.quiz and seeds other modes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-mode-'));
  const file = path.join(dir, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({
    audio: {
      intermissionLines: ['Nghỉ giải lao quiz {match}'],
      randomMatchLines: ['Gõ A, B, C hoặc D!']
    }
  }));

  const store = new SettingsStore(file);
  const s = store.get();
  assert.equal(s.gameMode, 'quiz');
  assert.equal(s.hiddenRevealIntervalSec, 10);
  assert.equal(s.wordLikeStep, 10);
  assert.deepEqual(s.audio.modeLines.quiz.intermissionLines, ['Nghỉ giải lao quiz {match}']);
  assert.deepEqual(s.audio.modeLines.quiz.randomMatchLines, ['Gõ A, B, C hoặc D!']);

  assert.ok(s.audio.modeLines.mixed.intermissionLines.length > 0);
  assert.ok(s.audio.modeLines.mixed.randomMatchLines.length > 0);

  for (const mode of GAME_MODES.filter((m) => m !== 'quiz' && m !== 'mixed')) {
    assert.ok(s.audio.modeLines[mode].intermissionLines.length > 0);
    assert.ok(s.audio.modeLines[mode].randomMatchLines.length > 0);
    const joined = [
      ...s.audio.modeLines[mode].intermissionLines,
      ...s.audio.modeLines[mode].randomMatchLines
    ].join(' ');
    assert.equal(/A, B, C|50\/50|năm mươi|khiên/i.test(joined), false);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('SettingsStore validates gameMode, hiddenRevealIntervalSec, and partial modeLines updates', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-upd-'));
  const store = new SettingsStore(path.join(dir, 'settings.json'));
  const updated = store.update({
    gameMode: 'hidden_word',
    hiddenRevealIntervalSec: 6,
    audio: {
      modeLines: {
        hidden_word: { randomMatchLines: ['Đoán nhanh từ ẩn nhé!'] }
      }
    }
  });
  assert.equal(updated.gameMode, 'hidden_word');
  assert.equal(updated.hiddenRevealIntervalSec, 6);
  assert.deepEqual(updated.audio.modeLines.hidden_word.randomMatchLines, ['Đoán nhanh từ ẩn nhé!']);
  assert.deepEqual(updated.audio.modeLines.hidden_word.intermissionLines, DEFAULT_MODE_VOICE_LINES.hidden_word.intermissionLines);
  assert.deepEqual(updated.audio.modeLines.quiz.intermissionLines, DEFAULT_MODE_VOICE_LINES.quiz.intermissionLines);
  assert.equal(store.update({ gameMode: 'invalid_mode' }).gameMode, 'quiz');
  assert.equal(store.update({ hiddenRevealIntervalSec: 100 }).hiddenRevealIntervalSec, 60);
  assert.equal(store.update({ hiddenRevealIntervalSec: 0 }).hiddenRevealIntervalSec, 1);
  assert.equal(store.update({ wordLikeStep: 0 }).wordLikeStep, 1);
  assert.equal(store.update({ audio: { ttsEngine: 'hybrid' } }).audio.ttsEngine, 'hybrid');
  assert.equal(store.update({ audio: { ttsEngine: 'local' } }).audio.ttsEngine, 'local');
  assert.equal(store.update({ audio: { ttsEngine: 'browser' } }).audio.ttsEngine, 'browser');
  assert.equal(store.update({ audio: { ttsEngine: 'unknown' } }).audio.ttsEngine, 'edge');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('buildWordRevealLine and buildLetterRevealLine format natural Vietnamese TTS lines', () => {
  const rev = buildWordRevealLine('word_scramble', 'HẢI CẨU');
  assert.ok(rev.includes('HẢI CẨU'));
  assert.equal(/phương án/i.test(rev), false);

  const revTranslate = buildWordRevealLine('vi_to_en', 'patient');
  assert.ok(revTranslate.includes('patient'));
  assert.equal(/phương án/i.test(revTranslate), false);

  const hint = buildLetterRevealLine('hidden_word');
  assert.ok(hint.length > 5);
});

test('TtsService supports edge-only (0 local RAM), hybrid parallel CIT + Edge load-sharing, and automatic CIT failover', async () => {
  const citCalls = [];
  const edgeCalls = [];
  let releaseCit = null;
  let citShouldFail = false;

  const tts = new TtsService({
    citCooldownMs: 5000,
    citSynthesizeFn: async (text, voice) => {
      citCalls.push({ text, voice });
      if (citShouldFail) return null;
      if (releaseCit) await releaseCit;
      return Buffer.from(`RIFF_CIT_${voice}_${text}`);
    },
    edgeSynthesizeFn: async (text, voice) => {
      edgeCalls.push({ text, voice });
      return Buffer.from(`MP3_EDGE_${voice}_${text}`);
    }
  });

  // 1. Edge mode: maps CIT female/male names to Edge Neural voices without calling CIT
  const b1 = await tts.synthesize('Xin chào nữ', 'Mỹ Duyên', { engine: 'edge', priority: 'high' });
  const b2 = await tts.synthesize('Xin chào nam', 'Hải Đăng', { engine: 'edge', priority: 'high' });
  assert.equal(citCalls.length, 0);
  assert.equal(edgeCalls.length, 2);
  assert.equal(edgeCalls[0].voice, 'vi-VN-HoaiMyNeural');
  assert.equal(edgeCalls[1].voice, 'vi-VN-NamMinhNeural');
  assert.ok(b1.toString().startsWith('MP3_EDGE_'));
  assert.ok(b2.toString().startsWith('MP3_EDGE_'));

  // 2. Hybrid mode: medium-priority line goes straight to Edge; high-priority uses CIT when idle,
  //    and concurrent high-priority line runs in parallel on Edge while CIT is busy!
  const bMed = await tts.synthesize('Câu thường', 'Mỹ Duyên', { engine: 'hybrid', priority: 'medium' });
  assert.equal(citCalls.length, 0);
  assert.ok(bMed.toString().startsWith('MP3_EDGE_'));

  let resolveHold;
  releaseCit = new Promise((r) => { resolveHold = r; });
  const pHigh1 = tts.synthesize('Vinh danh Top 1', 'Mỹ Duyên', { engine: 'hybrid', priority: 'high' });
  await new Promise((r) => setTimeout(r, 10)); // Let pHigh1 enter CIT busy state
  const bHighParallel = await tts.synthesize('Cảm ơn quà khi CIT đang bận', 'Hải Đăng', { engine: 'hybrid', priority: 'high' });
  assert.ok(bHighParallel.toString().includes('MP3_EDGE_vi-VN-NamMinhNeural'));

  resolveHold();
  const bHigh1 = await pHigh1;
  assert.ok(bHigh1.toString().startsWith('RIFF_CIT_Mỹ Duyên'));
  assert.equal(citCalls.length, 1);
  releaseCit = null;

  // 3. When CIT is closed/offline, local/hybrid falls back to Edge and trips circuit-breaker
  citShouldFail = true;
  const bFallback1 = await tts.synthesize('CIT vừa tắt 1', 'Mỹ Duyên', { engine: 'local', priority: 'high' });
  const citCountAfterFail = citCalls.length;
  const bFallback2 = await tts.synthesize('CIT vừa tắt 2', 'Mỹ Duyên', { engine: 'local', priority: 'high' });
  assert.ok(bFallback1.toString().startsWith('MP3_EDGE_'));
  assert.ok(bFallback2.toString().startsWith('MP3_EDGE_'));
  assert.equal(citCalls.length, citCountAfterFail, 'Circuit breaker should skip dead CIT during cooldown');

  // 4. Browser mode returns null on server
  assert.equal(await tts.synthesize('Browser speech', 'Mỹ Duyên', { engine: 'browser' }), null);
});
