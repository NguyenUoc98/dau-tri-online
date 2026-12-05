import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVietnamese,
  normalizeEnglish,
  scrambleAnswer,
  createModeState,
  applyCharacterReveal,
  matchWordComment,
  sanitizeQuestionForClient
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

  const veQ = { id: 've-1', type: 'vi_to_en', category: 'Test', promptVi: 'Kiên nhẫn', acceptedAnswers: ['patient', 'patience'] };
  const veInitial = createModeState('vi_to_en', veQ, 0);
  assert.equal(veInitial.sampleHint, null);
  applyCharacterReveal('vi_to_en', veQ, veInitial, 1);
  assert.ok(veInitial.sampleHint.startsWith('P'));
  assert.equal(veInitial.revealedCount, 1);

  const hwQ = { id: 'hw-1', type: 'hidden_word', category: 'Test', answer: 'AB', hint: '' };
  const hwState = createModeState('hidden_word', hwQ, 5);
  assert.equal(hwState.revealedCount, 1);
  assert.equal(hwState.tiles.filter(t => !t.isSpace && !t.revealed).length, 1);
});

test('matchWordComment ignores emoji/punctuation-only comments and supports synonyms in vi_to_en', () => {
  const wsQ = { id: 'ws-1', type: 'word_scramble', answer: 'HẢI CẨU' };
  assert.deepEqual(matchWordComment('word_scramble', wsQ, '🔥🔥 ... '), { empty: true, correct: false, normalized: '' });
  assert.equal(matchWordComment('word_scramble', wsQ, 'hai cau').correct, true);
  assert.equal(matchWordComment('word_scramble', wsQ, 'HẢI CẨU!').correct, true);
  assert.equal(matchWordComment('word_scramble', wsQ, 'ca voi').correct, false);

  const veQ = { id: 've-1', type: 'vi_to_en', promptVi: 'Kiên nhẫn', acceptedAnswers: ['patient', 'patience'] };
  assert.equal(matchWordComment('vi_to_en', veQ, '🔥').empty, true);
  assert.equal(matchWordComment('vi_to_en', veQ, 'patience!').correct, true);
  assert.equal(matchWordComment('vi_to_en', veQ, 'impatient').correct, false);
});

test('sanitizeQuestionForClient never leaks answer or acceptedAnswers during QUESTION', () => {
  const wsQ = { id: 'ws-1', type: 'word_scramble', category: 'Test', answer: 'HẢI CẨU', hint: 'Biển' };
  const qView = sanitizeQuestionForClient('word_scramble', wsQ, {}, false);
  assert.equal('answer' in qView, false);
  const rView = sanitizeQuestionForClient('word_scramble', wsQ, {}, true);
  assert.equal(rView.answer, 'HẢI CẨU');

  const veQ = { id: 've-1', type: 'vi_to_en', category: 'Test', promptVi: 'Kiên nhẫn', partOfSpeech: 'adj', acceptedAnswers: ['patient', 'patience'] };
  const veQView = sanitizeQuestionForClient('vi_to_en', veQ, {}, false);
  assert.equal('acceptedAnswers' in veQView, false);
  assert.equal('letterCount' in veQView, false);
  const veRView = sanitizeQuestionForClient('vi_to_en', veQ, {}, true);
  assert.deepEqual(veRView.acceptedAnswers, ['patient', 'patience']);
});
