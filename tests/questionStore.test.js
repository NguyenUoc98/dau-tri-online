import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QuestionStore, validateQuestion, parseCsvQuestions } from '../server/questionStore.js';
import { SettingsStore } from '../server/settingsStore.js';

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
  for (const q of all) {
    const check = validateQuestion(q);
    assert.equal(check.ok, true, `Invalid question ${q.id}: ${check.error}`);
  }
});
