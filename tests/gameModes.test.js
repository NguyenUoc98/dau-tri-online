import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVietnamese,
  normalizeEnglish,
  scrambleAnswer,
  createModeState,
  applyCharacterReveal,
  revealAllModeState,
  matchWordComment,
  sanitizeQuestionForClient,
  computeQuestionDurationSec,
  computeHiddenRevealIntervalMs
} from '../server/gameModes.js';

test('normalizeVietnamese and normalizeEnglish handle diacritics, đ/Đ, punctuation, and emojis', () => {
  assert.equal(normalizeVietnamese('Học hành!!'), 'hoc hanh');
  assert.equal(normalizeVietnamese('Đà Nẵng'), 'da nang');
  assert.equal(normalizeVietnamese('HẢI CẨU'), 'hai cau');
  assert.equal(normalizeVietnamese('🔥🔥 ... '), '');

  assert.equal(normalizeEnglish('  Patient! '), 'patient');
  assert.equal(normalizeEnglish('self-confident'), 'self confident');
  assert.equal(normalizeEnglish('🔥🔥 ... '), '');
  assert.equal(normalizeEnglish('---'), '');
});

test('scrambleAnswer handles 1-char, uniform-char, and multi-char words safely', () => {
  const single = scrambleAnswer('A');
  assert.equal(single.length, 1);
  assert.equal(single[0].char, 'A');

  const same = scrambleAnswer('AA');
  assert.equal(same.length, 2);
  assert.deepEqual(same.map(t => t.char), ['A', 'A']);

  const multi = scrambleAnswer('HẢI CẨU');
  assert.equal(multi.length, 6);
  assert.notEqual(multi.map(t => t.char).join(''), 'HẢICẨU');
  assert.deepEqual(multi.map(t => t.char).sort(), ['H', 'Ả', 'I', 'C', 'Ẩ', 'U'].sort());
});

test('createModeState and applyCharacterReveal always preserve at least 1 unrevealed letter', () => {
  const wsQ = { id: 'ws-1', type: 'word_scramble', category: 'Test', answer: 'PHỞ BÒ', hint: 'Món ăn' };
  const wsState = createModeState('word_scramble', wsQ, 10);
  // PHỞ BÒ has 5 non-space chars -> max 4 revealed
  assert.equal(wsState.revealedCount, 4);
  assert.equal(wsState.answerSlots.filter(s => !s.isSpace && !s.locked).length, 1);

  const extra = applyCharacterReveal('word_scramble', wsQ, wsState, 3);
  assert.equal(extra.revealedCount, 0);

  const veQ = { id: 've-1', type: 'vi_to_en', category: 'Test', promptVi: 'Kiên nhẫn', answer: 'patient' };
  const veInitial = createModeState('vi_to_en', veQ, 0);
  assert.equal(veInitial.totalLetters, 7);
  assert.equal(veInitial.tiles.length, 7);
  assert.equal(veInitial.tiles.every(t => !t.revealed && t.char === null), true);
  applyCharacterReveal('vi_to_en', veQ, veInitial, 1);
  assert.equal(veInitial.revealedCount, 1);
  assert.equal(veInitial.tiles.filter(t => t.revealed).length, 1);

  const hwQ = { id: 'hw-1', type: 'hidden_word', category: 'Test', answer: 'AB', hint: '' };
  const hwState = createModeState('hidden_word', hwQ, 5);
  assert.equal(hwState.revealedCount, 1);
  assert.equal(hwState.tiles.filter(t => !t.isSpace && !t.revealed).length, 1);
});

test('matchWordComment ignores emoji/punctuation-only comments and matches single fixed answer in vi_to_en', () => {
  const wsQ = { id: 'ws-1', type: 'word_scramble', answer: 'HẢI CẨU' };
  assert.deepEqual(matchWordComment('word_scramble', wsQ, '🔥🔥 ... '), { empty: true, correct: false, normalized: '' });
  assert.equal(matchWordComment('word_scramble', wsQ, 'hai cau').correct, true);
  assert.equal(matchWordComment('word_scramble', wsQ, 'HẢI CẨU!').correct, true);
  assert.equal(matchWordComment('word_scramble', wsQ, 'ca voi').correct, false);

  const veQ = { id: 've-1', type: 'vi_to_en', promptVi: 'Hạnh phúc', answer: 'happy' };
  assert.equal(matchWordComment('vi_to_en', veQ, '🔥').empty, true);
  assert.equal(matchWordComment('vi_to_en', veQ, 'Happy!').correct, true);
  assert.equal(matchWordComment('vi_to_en', veQ, 'joyful').correct, false);
});

test('sanitizeQuestionForClient exposes letterCount for vi_to_en without leaking answer during QUESTION', () => {
  const wsQ = { id: 'ws-1', type: 'word_scramble', category: 'Test', answer: 'HẢI CẨU', hint: 'Biển' };
  const qView = sanitizeQuestionForClient('word_scramble', wsQ, {}, false);
  assert.equal('answer' in qView, false);
  const rView = sanitizeQuestionForClient('word_scramble', wsQ, {}, true);
  assert.equal(rView.answer, 'HẢI CẨU');

  const veQ = { id: 've-1', type: 'vi_to_en', category: 'Test', promptVi: 'Kiên nhẫn', partOfSpeech: 'adj', answer: 'patient' };
  const veQView = sanitizeQuestionForClient('vi_to_en', veQ, {}, false);
  assert.equal('answer' in veQView, false);
  assert.equal(veQView.letterCount, 7);
  const veRView = sanitizeQuestionForClient('vi_to_en', veQ, {}, true);
  assert.equal(veRView.answer, 'patient');
});

test('revealAllModeState pairs every word_scramble slot 1-to-1 with a unique scrambled tileIndex and orders hidden_word flips', () => {
  const wsQ = { id: 'ws-dup', type: 'word_scramble', category: 'Test', answer: 'CHUỒN CHUỒN', hint: '' };
  const wsState = createModeState('word_scramble', wsQ, 2);
  revealAllModeState('word_scramble', wsQ, wsState);

  const letterSlots = wsState.answerSlots.filter((s) => !s.isSpace);
  assert.equal(letterSlots.length, 10);
  const assignedTileIds = letterSlots.map((s) => s.tileIndex);
  assert.equal(new Set(assignedTileIds).size, 10);
  assert.equal(assignedTileIds.every((idx) => Number.isInteger(idx) && idx >= 0 && idx < 10), true);
  assert.equal(letterSlots.slice(0, 2).every((s) => s.lockedDuringQuestion === true), true);
  assert.deepEqual(letterSlots.slice(2).map((s) => s.revealOrder), [0, 1, 2, 3, 4, 5, 6, 7]);

  const hwQ = { id: 'hw-1', type: 'hidden_word', category: 'Test', answer: 'ĐÀ LẠT', hint: '' };
  const hwState = createModeState('hidden_word', hwQ, 1);
  revealAllModeState('hidden_word', hwQ, hwState);
  const letterTiles = hwState.tiles.filter((t) => !t.isSpace);
  assert.equal(letterTiles.filter((t) => t.revealedDuringQuestion).length, 1);
  assert.deepEqual(
    letterTiles.filter((t) => !t.revealedDuringQuestion).map((t) => t.revealOrder),
    [0, 1, 2, 3]
  );
});

test('computeQuestionDurationSec and computeHiddenRevealIntervalMs scale dynamically with word/proverb length and respect 10s default interval', () => {
  const baseSettings = { questionDurationSec: 20, hiddenRevealIntervalSec: 10, wordDynamicDuration: true };

  // quiz stays strictly fixed
  assert.equal(computeQuestionDurationSec('quiz', { question: 'Câu dài?', options: ['A', 'B', 'C', 'D'] }, baseSettings), 20);

  // word_scramble: short < medium < long
  const wsShort = computeQuestionDurationSec('word_scramble', { answer: 'HÀ MÃ' }, baseSettings);
  const wsMed = computeQuestionDurationSec('word_scramble', { answer: 'BÁNH XÈO' }, baseSettings);
  const wsLong = computeQuestionDurationSec('word_scramble', { answer: 'CHIM CÁNH CỤT' }, baseSettings);
  assert.ok(wsShort < wsMed && wsMed < wsLong, `Expected ${wsShort} < ${wsMed} < ${wsLong}`);

  // vi_to_en: short < medium < long phrase
  const veShort = computeQuestionDurationSec('vi_to_en', { answer: 'sad' }, baseSettings);
  const veMed = computeQuestionDurationSec('vi_to_en', { answer: 'patient' }, baseSettings);
  const veLong = computeQuestionDurationSec('vi_to_en', { answer: 'disadvantage' }, baseSettings);
  assert.ok(veShort < veMed && veMed < veLong, `Expected ${veShort} < ${veMed} < ${veLong}`);

  // hidden_word: short word vs 4-word dish vs 8-word proverb
  const hwShort = computeQuestionDurationSec('hidden_word', { answer: 'SỐ ĐỎ' }, baseSettings);
  const hwDish = computeQuestionDurationSec('hidden_word', { answer: 'PHỞ BÒ HÀ NỘI' }, baseSettings);
  const hwProverb = computeQuestionDurationSec('hidden_word', { answer: 'CÓ CÔNG MÀI SẮT CÓ NGÀY NÊN KIM' }, baseSettings);
  assert.ok(hwShort <= 20, `Expected short hidden_word <= 20s, got ${hwShort}`);
  assert.ok(hwDish >= 26 && hwDish <= 34, `Expected medium hidden_word 26-34s, got ${hwDish}`);
  assert.ok(hwProverb >= 45 && hwProverb <= 65, `Expected proverb hidden_word 45-65s, got ${hwProverb}`);

  // Disabling wordDynamicDuration returns exact fixed questionDurationSec
  assert.equal(
    computeQuestionDurationSec('hidden_word', { answer: 'CÓ CÔNG MÀI SẮT CÓ NGÀY NÊN KIM' }, { ...baseSettings, wordDynamicDuration: false }),
    20
  );

  // hidden_word reveal interval defaults to 10s (10000ms)
  assert.equal(computeHiddenRevealIntervalMs({ answer: 'PHỞ' }, 18_000, {}), 10_000);
  assert.equal(computeHiddenRevealIntervalMs({ answer: 'CÓ CÔNG MÀI SẮT CÓ NGÀY NÊN KIM' }, hwProverb * 1000, baseSettings), 10_000);
});
