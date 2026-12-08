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
  assert.equal(store.update({ audio: { ttsEngine: 'browser' } }).audio.ttsEngine, 'edge');
  assert.equal(store.update({ audio: { ttsEngine: 'unknown' } }).audio.ttsEngine, 'edge');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('buildWordRevealLine and buildLetterRevealLine format natural Vietnamese TTS lines', () => {
  const rev = buildWordRevealLine('word_scramble', 'HẢI CẨU');
  assert.ok(rev.includes('HẢI CẨU'));
  assert.equal(/phương án/i.test(rev), false);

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

  // 2. Hybrid (dẫn đôi): giọng nam đi Edge, giọng nữ đi CIT với mọi mức ưu tiên và xếp hàng khi CIT bận
  const bMale = await tts.synthesize('Câu của MC nam', 'vi-VN-NamMinhNeural', { engine: 'hybrid', priority: 'high' });
  assert.ok(bMale.toString().startsWith('MP3_EDGE_vi-VN-NamMinhNeural'));
  assert.equal(citCalls.length, 0);

  let resolveHold;
  releaseCit = new Promise((r) => { resolveHold = r; });
  const pFemale1 = tts.synthesize('Câu nữ 1', 'Mỹ Duyên', { engine: 'hybrid', priority: 'medium' });
  const pFemale2 = tts.synthesize('Câu nữ 2', 'Mỹ Duyên', { engine: 'hybrid', priority: 'medium' });
  resolveHold();
  for (const buf of await Promise.all([pFemale1, pFemale2])) {
    assert.ok(buf.toString().startsWith('RIFF_CIT_Mỹ Duyên'));
  }
  assert.equal(citCalls.length, 2);
  releaseCit = null;

  // 3. When CIT is closed/offline, local/hybrid falls back to Edge and trips circuit-breaker
  citShouldFail = true;
  const bFallback1 = await tts.synthesize('CIT vừa tắt 1', 'Mỹ Duyên', { engine: 'local', priority: 'high' });
  const citCountAfterFail = citCalls.length;
  const bFallback2 = await tts.synthesize('CIT vừa tắt 2', 'Mỹ Duyên', { engine: 'local', priority: 'high' });
  assert.ok(bFallback1.toString().startsWith('MP3_EDGE_'));
  assert.ok(bFallback2.toString().startsWith('MP3_EDGE_'));
  assert.equal(citCalls.length, citCountAfterFail, 'Circuit breaker should skip dead CIT during cooldown');
});

test('when Edge fails and CIT is off, synthesize returns null (no Google Translate fallback) and recovers when Edge is back', async () => {
  const tts = new TtsService({
    citSynthesizeFn: async () => null
  });
  let edgeOk = false;
  tts._edgeSynthesizeWithRetry = async () => (edgeOk ? Buffer.from('MP3_EDGE') : null);

  for (const voice of ['vi-VN-HoaiMyNeural', 'vi-VN-NamMinhNeural']) {
    const buf = await tts.synthesize('Edge đang lỗi', voice, { engine: 'edge' });
    assert.equal(buf, null, voice);
  }

  edgeOk = true;
  const recovered = await tts.synthesize('Edge đang lỗi', 'vi-VN-NamMinhNeural', { engine: 'edge' });
  assert.equal(recovered.toString(), 'MP3_EDGE');
});

test('slow Edge gets a parallel second request and the first audio wins', async () => {
  const tts = new TtsService({ edgeHedgeMs: 20 });
  let calls = 0;
  let releaseSlow;
  tts._edgeSynthesize = () => {
    calls++;
    return calls === 1
      ? new Promise((r) => { releaseSlow = r; })
      : Promise.resolve(Buffer.from('MP3_SECOND'));
  };
  const buf = await tts.synthesize('Edge bị treo', 'vi-VN-NamMinhNeural', { engine: 'edge' });
  assert.equal(buf.toString(), 'MP3_SECOND');
  assert.equal(calls, 2);
  releaseSlow(null);
});

test('in hybrid mode, Edge failure on male voice stays silent (null) and CIT off routes all voices to Edge', async () => {
  const citVoices = [];
  const edgeVoices = [];
  let citOnline = true;
  const tts = new TtsService({
    citSynthesizeFn: async (_text, voice) => {
      if (!citOnline) return null;
      citVoices.push(voice);
      return Buffer.from(`RIFF_CIT_${voice}`);
    }
  });
  let edgeOk = false;
  tts._edgeSynthesizeWithRetry = async (_text, voice) => {
    edgeVoices.push(voice);
    return edgeOk ? Buffer.from(`MP3_EDGE_${voice}`) : null;
  };

  // Hybrid male fails Edge -> silent (null), never calls CIT Hải Đăng
  const silentMale = await tts.synthesize('Edge lỗi hybrid nam', 'vi-VN-NamMinhNeural', { engine: 'hybrid' });
  assert.equal(silentMale, null);
  assert.deepEqual(citVoices, []);

  // CIT turns off -> hybrid female routes to Edge HoaiMyNeural
  citOnline = false;
  edgeOk = true;
  const femaleFallback = await tts.synthesize('CIT tắt câu nữ', 'Mỹ Duyên', { engine: 'hybrid' });
  assert.equal(femaleFallback.toString(), 'MP3_EDGE_vi-VN-HoaiMyNeural');
  const maleEdge = await tts.synthesize('CIT tắt câu nam', 'vi-VN-NamMinhNeural', { engine: 'hybrid' });
  assert.equal(maleEdge.toString(), 'MP3_EDGE_vi-VN-NamMinhNeural');
  assert.deepEqual(citVoices, []);
});
