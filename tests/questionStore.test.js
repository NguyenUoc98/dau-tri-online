import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QuestionStore, validateQuestion, parseCsvQuestions } from '../server/questionStore.js';
import { getStarterQuestions } from '../server/starterQuestions.js';
import { SettingsStore } from '../server/settingsStore.js';
import { normalizeVietnamese, normalizeEnglish } from '../server/gameModes.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-kahoot-test-'));
}

test('validateQuestion accepts valid 4-option question and rejects invalid ones', () => {
  const valid = validateQuestion({
    category: 'Kiến thức chung',
    question: 'Thủ đô của Việt Nam là gì?',
    options: ['TP.HCM', 'Hà Nội', 'Đà Nẵng', 'Huế'],
    correctIndex: 1
  });
  assert.equal(valid.ok, true);

  assert.equal(validateQuestion({ question: 'Thiếu đáp án', options: ['A', 'B'], correctIndex: 0 }).ok, false);
  assert.equal(validateQuestion({ question: 'Sai index', options: ['A', 'B', 'C', 'D'], correctIndex: 4 }).ok, false);
  assert.equal(validateQuestion({ question: '', options: ['A', 'B', 'C', 'D'], correctIndex: 0 }).ok, false);
});

test('QuestionStore CRUD persists to file and nextQuestion shuffles without repeats until exhausted', () => {
  const dir = createTempDir();
  const file = path.join(dir, 'questions.json');
  const initial = [
    { id: 'q-1', category: 'A', question: 'Q1?', options: ['1', '2', '3', '4'], correctIndex: 0 },
    { id: 'q-2', category: 'A', question: 'Q2?', options: ['1', '2', '3', '4'], correctIndex: 1 },
    { id: 'q-3', category: 'B', question: 'Q3?', options: ['1', '2', '3', '4'], correctIndex: 2 }
  ];
  fs.writeFileSync(file, JSON.stringify(initial, null, 2));

  const store = new QuestionStore(file);
  assert.equal(store.getAll().length, 3);
  assert.deepEqual(store.getCategories().sort(), ['A', 'B']);

  // Draw 3 questions: must cover all 3 without repeating
  const drawn = [store.nextQuestion(), store.nextQuestion(), store.nextQuestion()].map(q => q.id);
  assert.equal(new Set(drawn).size, 3);

  // 4th draw reshuffles and returns a valid question
  const fourth = store.nextQuestion();
  assert.ok(['q-1', 'q-2', 'q-3'].includes(fourth.id));

  // Category filter with non-existent category falls back to full bank (never crashes)
  const fallback = store.nextQuestion(['Không tồn tại']);
  assert.ok(fallback && fallback.id);

  // Add, update, remove persist
  const added = store.add({
    category: 'C',
    question: 'Q4?',
    options: ['a', 'b', 'c', 'd'],
    correctIndex: 3
  });
  assert.ok(added.id);
  const updated = store.update(added.id, { question: 'Q4 updated?', correctIndex: 0 });
  assert.equal(updated.question, 'Q4 updated?');
  assert.equal(updated.correctIndex, 0);
  assert.equal(store.remove(added.id), true);

  const reloaded = new QuestionStore(file);
  assert.equal(reloaded.getAll().length, 3);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('QuestionStore persists the draw deck across restarts so questions only repeat after the whole bank was used', () => {
  const dir = createTempDir();
  const file = path.join(dir, 'questions.json');
  const deckFile = path.join(dir, 'question-decks.json');
  const initial = Array.from({ length: 6 }, (_, i) => ({
    id: `q-${i + 1}`,
    category: 'A',
    question: `Q${i + 1}?`,
    options: ['1', '2', '3', '4'],
    correctIndex: 0
  }));
  fs.writeFileSync(file, JSON.stringify(initial, null, 2));

  const before = new QuestionStore(file, deckFile);
  const drawnBefore = [0, 1, 2].map(() => before.nextQuestion().id);

  // "Restart server": store mới đọc lại đúng bộ bài đã lưu
  const after = new QuestionStore(file, deckFile);
  const drawnAfter = [0, 1, 2].map(() => after.nextQuestion().id);

  assert.equal(new Set([...drawnBefore, ...drawnAfter]).size, 6);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('remainingCategories hides exhausted categories and only refills the cycle after every question was used', () => {
  const dir = createTempDir();
  const file = path.join(dir, 'questions.json');
  const initial = [
    { id: 'q-1', category: 'A', question: 'Q1?', options: ['1', '2', '3', '4'], correctIndex: 0 },
    { id: 'q-2', category: 'A', question: 'Q2?', options: ['1', '2', '3', '4'], correctIndex: 1 },
    { id: 'q-3', category: 'B', question: 'Q3?', options: ['1', '2', '3', '4'], correctIndex: 2 },
    { id: 'q-4', category: 'B', question: 'Q4?', options: ['1', '2', '3', '4'], correctIndex: 3 }
  ];
  fs.writeFileSync(file, JSON.stringify(initial, null, 2));

  const store = new QuestionStore(file);
  assert.deepEqual(store.remainingCategories([], 'quiz').sort(), ['A', 'B']);

  assert.equal(store.nextQuestion([], 'A', null, 'quiz').category, 'A');
  assert.equal(store.nextQuestion([], 'A', null, 'quiz').category, 'A');
  assert.deepEqual(store.remainingCategories([], 'quiz'), ['B']);

  store.nextQuestion([], 'B', null, 'quiz');
  store.nextQuestion([], 'B', null, 'quiz');
  assert.deepEqual(store.remainingCategories([], 'quiz').sort(), ['A', 'B']);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('parseCsvQuestions strips UTF-8 BOM, parses quoted commas, A-D / 1-4 / 0-3 answers, and skips bad rows', () => {
  const csv = '\uFEFF' + [
    'category,question,optionA,optionB,optionC,optionD,correct',
    'Địa lý,"Thành phố nào có biệt danh ""Thành phố hoa phượng đỏ""?",Hà Nội,Hải Phòng,Đà Nẵng,Cần Thơ,B',
    'Đố mẹo,"1 + 1, nếu tính vui, bằng mấy?",1,2,3,11,2',
    'Khoa học,Nước sôi ở bao nhiêu độ C?,50,80,100,120,3',
    'Kiến thức chung,Trái Đất quay quanh hành tinh/ngôi sao nào?,Mặt Trời,Mặt Trăng,Sao Hỏa,Sao Kim,0',
    'Lỗi,Thiếu đáp án,A,B,,,Z'
  ].join('\n');

  const res = parseCsvQuestions(csv);
  assert.equal(res.valid.length, 4);
  assert.equal(res.errors.length, 1);
  assert.equal(res.valid[0].correctIndex, 1); // B -> 1
  assert.equal(res.valid[1].correctIndex, 1); // 2 (1-based) -> 1
  assert.equal(res.valid[2].correctIndex, 2); // 3 (1-based) -> 2
  assert.equal(res.valid[3].correctIndex, 0); // 0 (0-based) -> 0
});

test('SettingsStore merges defaults and persists updates', () => {
  const dir = createTempDir();
  const file = path.join(dir, 'settings.json');
  const store = new SettingsStore(file);

  const initial = store.get();
  assert.equal(initial.questionDurationSec, 20);
  assert.equal(initial.likeTarget, 100);
  assert.equal(initial.audio.ttsEnabled, true);

  const updated = store.update({
    questionDurationSec: 15,
    audio: { bgmVolume: 0.25 }
  });
  assert.equal(updated.questionDurationSec, 15);
  assert.equal(updated.audio.bgmVolume, 0.25);
  assert.equal(updated.audio.ttsEnabled, true);

  const reloaded = new SettingsStore(file);
  assert.equal(reloaded.get().questionDurationSec, 15);
  assert.equal(reloaded.get().audio.bgmVolume, 0.25);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('built-in data/questions.json contains at least 100 valid Vietnamese questions', () => {
  const defaultPath = path.resolve(process.cwd(), 'data/questions.json');
  const store = new QuestionStore(defaultPath);
  const all = store.getAll();
  assert.ok(all.length >= 100, `Expected >= 100 questions, got ${all.length}`);
  const seenByMode = { word_scramble: new Set(), vi_to_en: new Set(), hidden_word: new Set() };
  for (const q of all) {
    const check = validateQuestion(q);
    assert.equal(check.ok, true, `Invalid question ${q.id}: ${check.error}`);
    const t = check.value.type;
    if (t !== 'quiz') {
      const norm = t === 'vi_to_en' ? normalizeEnglish(check.value.answer) : normalizeVietnamese(check.value.answer);
      assert.equal(seenByMode[t].has(norm), false, `Duplicate ${t} answer in data/questions.json: ${check.value.answer} (${q.id})`);
      seenByMode[t].add(norm);
    }
  }
  for (const norm of seenByMode.word_scramble) {
    assert.equal(seenByMode.hidden_word.has(norm), false, `Cross-mode duplicate between word_scramble and hidden_word: ${norm}`);
  }
});

test('validateQuestion supports word_scramble, vi_to_en, hidden_word and defaults missing type to quiz', () => {
  const quiz = validateQuestion({
    category: 'Chung',
    question: '1 + 1 = ?',
    options: ['1', '2', '3', '4'],
    correctIndex: 1
  });
  assert.equal(quiz.ok, true);
  assert.equal(quiz.value.type, 'quiz');

  const ws = validateQuestion({
    type: 'word_scramble',
    category: 'Động vật',
    answer: 'HẢI CẨU',
    hint: 'Sống ở biển lạnh'
  });
  assert.equal(ws.ok, true);
  assert.equal(ws.value.type, 'word_scramble');
  assert.equal(ws.value.answer, 'HẢI CẨU');

  assert.equal(validateQuestion({ type: 'word_scramble', answer: '   ' }).ok, false);
  assert.equal(validateQuestion({ type: 'word_scramble', answer: 'A' }).ok, false);

  const ve = validateQuestion({
    type: 'vi_to_en',
    category: 'Giao tiếp',
    promptVi: 'Kiên nhẫn',
    partOfSpeech: 'adj',
    answer: 'patient'
  });
  assert.equal(ve.ok, true);
  assert.equal(ve.value.answer, 'patient');

  // Legacy acceptedAnswers fallback normalizes to first answer
  const veLegacy = validateQuestion({
    type: 'vi_to_en',
    category: 'Giao tiếp',
    promptVi: 'Kiên nhẫn',
    acceptedAnswers: ['patient', 'patience']
  });
  assert.equal(veLegacy.ok, true);
  assert.equal(veLegacy.value.answer, 'patient');
  assert.equal(validateQuestion({ type: 'vi_to_en', promptVi: 'Xin chào', answer: '' }).ok, false);
  assert.equal(validateQuestion({ type: 'vi_to_en', promptVi: '', answer: 'hello' }).ok, false);

  const hw = validateQuestion({
    type: 'hidden_word',
    category: 'Ẩm thực',
    answer: 'PHỞ BÒ',
    hint: 'Món nước nổi tiếng'
  });
  assert.equal(hw.ok, true);
  assert.equal(hw.value.type, 'hidden_word');
});

test('QuestionStore filters categories and nextQuestion strictly by gameMode without falling back to quiz', () => {
  const dir = createTempDir();
  const file = path.join(dir, 'questions.json');
  const initial = [
    { id: 'q-1', category: 'QuizCat', question: 'Q1?', options: ['1', '2', '3', '4'], correctIndex: 0 },
    { id: 'ws-1', type: 'word_scramble', category: 'Animal', answer: 'HẢI CẨU', hint: 'Biển' },
    { id: 've-1', type: 'vi_to_en', category: 'Vocab', promptVi: 'Kiên nhẫn', acceptedAnswers: ['patient', 'patience'] }
  ];
  fs.writeFileSync(file, JSON.stringify(initial, null, 2));

  const store = new QuestionStore(file);
  assert.deepEqual(store.getCategories('quiz'), ['QuizCat']);
  assert.deepEqual(store.getCategories('word_scramble'), ['Animal']);
  assert.deepEqual(store.getCategories('hidden_word'), []);

  const pickedWs = store.nextQuestion([], null, null, 'word_scramble');
  assert.equal(pickedWs.id, 'ws-1');
  const pickedHw = store.nextQuestion([], null, null, 'hidden_word');
  assert.equal(pickedHw, null);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('parseCsvQuestions parses word_scramble, vi_to_en, hidden_word, and quiz rows', () => {
  const csv = [
    'type,category,answer,hint',
    'word_scramble,Động vật,HẢI CẨU,Sống ở biển lạnh',
    'hidden_word,Ẩm thực,PHỞ BÒ,Món nước nổi tiếng'
  ].join('\n');
  const res1 = parseCsvQuestions(csv);
  assert.equal(res1.valid.length, 2);
  assert.equal(res1.valid[0].type, 'word_scramble');
  assert.equal(res1.valid[0].answer, 'HẢI CẨU');
  assert.equal(res1.valid[1].type, 'hidden_word');

  const csvTranslate = [
    'type,category,promptVi,partOfSpeech,answer',
    'vi_to_en,Giao tiếp,Kiên nhẫn,adj,patient',
    'vi_to_en,Giao tiếp,Thiếu đáp án,n,'
  ].join('\n');
  const res2 = parseCsvQuestions(csvTranslate);
  assert.equal(res2.valid.length, 1);
  assert.equal(res2.errors.length, 1);
  assert.equal(res2.valid[0].answer, 'patient');
});

test('getStarterQuestions returns valid non-empty starter packs for all 3 new modes (500+ unique for word_scramble and hidden_word)', () => {
  for (const mode of ['word_scramble', 'vi_to_en', 'hidden_word']) {
    const items = getStarterQuestions(mode);
    const minCount = mode === 'vi_to_en' ? 100 : 500;
    assert.ok(items.length >= minCount, `Expected >= ${minCount} starter questions for ${mode}, got ${items.length}`);
    const seenAnswers = new Set();
    for (const item of items) {
      const check = validateQuestion(item);
      assert.equal(check.ok, true, `Invalid starter ${mode} (${item.id}): ${check.error}`);
      assert.equal(check.value.type, mode);
      const key = check.value.answer.toLowerCase();
      assert.equal(seenAnswers.has(key), false, `Duplicate starter answer in ${mode}: ${check.value.answer}`);
      seenAnswers.add(key);
    }
  }
});

test('validateQuestion rejects punctuation/emoji-only word answers and parseCsvQuestions handles omitted optional columns & reordered headers', () => {
  assert.equal(validateQuestion({ type: 'word_scramble', answer: '!!??' }).ok, false);
  assert.equal(validateQuestion({ type: 'hidden_word', answer: '🔥🔥🔥' }).ok, false);
  assert.equal(validateQuestion({ type: 'vi_to_en', promptVi: 'Test', acceptedAnswers: ['...'] }).ok, false);

  // Header omits hint column, has extra column, and reorders category/answer
  const wsCsv = [
    'type,answer,category,notes',
    'word_scramble,HẢI CẨU,Động vật,không nên thành hint'
  ].join('\n');
  const wsRes = parseCsvQuestions(wsCsv);
  assert.equal(wsRes.valid.length, 1);
  assert.equal(wsRes.valid[0].answer, 'HẢI CẨU');
  assert.equal(wsRes.valid[0].category, 'Động vật');
  assert.equal(wsRes.valid[0].hint, '');

  // vi_to_en header without type column and without partOfSpeech column
  const veCsv = [
    'category,promptVi,answer',
    'Giao tiếp,Cảm ơn,thank you'
  ].join('\n');
  const veRes = parseCsvQuestions(veCsv);
  assert.equal(veRes.valid.length, 1);
  assert.equal(veRes.valid[0].type, 'vi_to_en');
  assert.equal(veRes.valid[0].partOfSpeech, '');
  assert.equal(veRes.valid[0].answer, 'thank you');
});
