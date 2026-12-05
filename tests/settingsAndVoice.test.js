import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SettingsStore, GAME_MODES, DEFAULT_MODE_VOICE_LINES } from '../server/settingsStore.js';
import { buildWordRevealLine, buildLetterRevealLine } from '../server/voiceLines.js';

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
  assert.equal(s.hiddenRevealIntervalSec, 4);
  assert.deepEqual(s.audio.modeLines.quiz.intermissionLines, ['Nghỉ giải lao quiz {match}']);
  assert.deepEqual(s.audio.modeLines.quiz.randomMatchLines, ['Gõ A, B, C hoặc D!']);

  for (const mode of GAME_MODES.filter((m) => m !== 'quiz')) {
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
  assert.equal(store.update({ hiddenRevealIntervalSec: 100 }).hiddenRevealIntervalSec, 30);
  assert.equal(store.update({ hiddenRevealIntervalSec: 0 }).hiddenRevealIntervalSec, 1);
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
