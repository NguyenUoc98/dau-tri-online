import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { QUESTION_TYPES } from './settingsStore.js';
import { normalizeVietnamese, normalizeEnglish } from './gameModes.js';

const VALID_TYPES = new Set(QUESTION_TYPES);

export function parseCorrectIndex(val) {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3) {
    return val;
  }
  const str = String(val ?? '').trim().toUpperCase();
  if (str === 'A') return 0;
  if (str === 'B') return 1;
  if (str === 'C') return 2;
  if (str === 'D') return 3;
  if (str === '0') return 0;
  if (str === '1') return 0;
  if (str === '2') return 1;
  if (str === '3') return 2;
  if (str === '4') return 3;
  return -1;
}

export function validateQuestion(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dữ liệu câu hỏi không hợp lệ' };
  }
  const type = raw.type ? String(raw.type).trim() : 'quiz';
  if (!VALID_TYPES.has(type)) {
    return { ok: false, error: `Loại câu hỏi không hợp lệ: ${type}` };
  }
  const category = String(raw.category ?? 'Kiến thức chung').trim() || 'Kiến thức chung';

  if (type === 'word_scramble' || type === 'hidden_word') {
    const answer = String(raw.answer ?? '').trim();
    const nonSpace = answer.replace(/\s+/g, '');
    if (!answer || nonSpace.length < 2 || answer.length > 40) {
      return { ok: false, error: 'Đáp án từ khóa phải dài từ 2 đến 40 ký tự' };
    }
    if (!normalizeVietnamese(answer).replace(/\s+/g, '')) {
      return { ok: false, error: 'Đáp án từ khóa phải chứa chữ cái hoặc số hợp lệ' };
    }
    const hint = String(raw.hint ?? '').trim();
    const prefix = type === 'word_scramble' ? 'ws' : 'hw';
    return {
      ok: true,
      value: {
        id: raw.id ? String(raw.id).trim() : `${prefix}-${crypto.randomBytes(4).toString('hex')}`,
        type,
        category,
        answer,
        hint
      }
    };
  }

  if (type === 'vi_to_en') {
    const promptVi = String(raw.promptVi ?? '').trim();
    if (!promptVi) {
      return { ok: false, error: 'Từ/cụm từ tiếng Việt không được để trống' };
    }
    const partOfSpeech = String(raw.partOfSpeech ?? '').trim();
    let candidate = String(raw.answer ?? '').trim();
    if (!candidate) {
      if (Array.isArray(raw.acceptedAnswers)) {
        candidate = String(raw.acceptedAnswers.find((x) => String(x ?? '').trim()) ?? '').trim();
      } else if (typeof raw.acceptedAnswers === 'string') {
        candidate = String(raw.acceptedAnswers.split('|')[0] ?? '').trim();
      }
    }
    const nonSpace = candidate.replace(/\s+/g, '');
    if (!candidate || nonSpace.length < 1 || candidate.length > 40 || !normalizeEnglish(candidate).replace(/\s+/g, '')) {
      return { ok: false, error: 'Đáp án tiếng Anh cố định phải dài 1–40 ký tự hợp lệ' };
    }
    return {
      ok: true,
      value: {
        id: raw.id ? String(raw.id).trim() : `ve-${crypto.randomBytes(4).toString('hex')}`,
        type: 'vi_to_en',
        category,
        promptVi,
        partOfSpeech,
        answer: candidate
      }
    };
  }

  const question = String(raw.question ?? '').trim();
  if (!question) {
    return { ok: false, error: 'Nội dung câu hỏi không được để trống' };
  }
  if (!Array.isArray(raw.options) || raw.options.length !== 4) {
    return { ok: false, error: 'Câu hỏi phải có đúng 4 đáp án' };
  }
  const options = raw.options.map(o => String(o ?? '').trim());
  if (options.some(o => !o)) {
    return { ok: false, error: 'Cả 4 đáp án đều phải có nội dung' };
  }
  const correctIndex = typeof raw.correctIndex === 'number'
    ? (Number.isInteger(raw.correctIndex) && raw.correctIndex >= 0 && raw.correctIndex <= 3 ? raw.correctIndex : -1)
    : parseCorrectIndex(raw.correctIndex);
  if (correctIndex < 0 || correctIndex > 3) {
    return { ok: false, error: 'Đáp án đúng phải là A/B/C/D hoặc 0–3' };
  }
  return {
    ok: true,
    value: {
      id: raw.id ? String(raw.id).trim() : `q-${crypto.randomBytes(4).toString('hex')}`,
      type: 'quiz',
      category,
      question,
      options,
      correctIndex
    }
  };
}

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseCsvQuestions(csvText) {
  const lines = String(csvText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const valid = [];
  const errors = [];

  if (lines.length === 0) {
    return { valid, errors };
  }

  let startIdx = 0;
  let headerMap = null;
  const firstFields = parseCsvLine(lines[0]).map(f => f.toLowerCase());
  const isTranslateHeader = firstFields.includes('promptvi') && (firstFields.includes('answer') || firstFields.includes('acceptedanswers'));
  if (firstFields.includes('type') || (firstFields[0] === 'category' && firstFields[1] === 'question') || isTranslateHeader) {
    startIdx = 1;
    headerMap = new Map(firstFields.map((h, idx) => [h, idx]));
  }

  const readCol = (cols, name, fallbackIdx = -1) => {
    if (headerMap) {
      return headerMap.has(name) ? (cols[headerMap.get(name)] ?? '') : '';
    }
    return fallbackIdx >= 0 ? (cols[fallbackIdx] ?? '') : '';
  };

  for (let i = startIdx; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const headerType = headerMap?.has('type') ? readCol(cols, 'type').toLowerCase() : '';
    const firstColLower = (cols[0] ?? '').trim().toLowerCase();
    const detectedType = headerType || (isTranslateHeader ? 'vi_to_en' : (VALID_TYPES.has(firstColLower) ? firstColLower : 'quiz'));

    let payload;
    if (detectedType === 'word_scramble' || detectedType === 'hidden_word') {
      if (!headerMap && cols.length < 3) {
        errors.push(`Dòng ${i + 1}: Thiếu cột (cần type,category,answer[,hint])`);
        continue;
      }
      payload = {
        type: detectedType,
        category: readCol(cols, 'category', 1),
        answer: readCol(cols, 'answer', 2),
        hint: readCol(cols, 'hint', 3)
      };
    } else if (detectedType === 'vi_to_en') {
      if (!headerMap && cols.length < 4) {
        errors.push(`Dòng ${i + 1}: Thiếu cột (cần type,category,promptVi,[partOfSpeech,]answer)`);
        continue;
      }
      const hasPos = headerMap ? headerMap.has('partofspeech') : cols.length >= 5;
      const rawAns = headerMap
        ? (readCol(cols, 'answer') || readCol(cols, 'acceptedanswers'))
        : (hasPos ? cols[4] : cols[3]);
      payload = {
        type: 'vi_to_en',
        category: readCol(cols, 'category', 1),
        promptVi: readCol(cols, 'promptvi', 2),
        partOfSpeech: hasPos ? readCol(cols, 'partofspeech', 3) : '',
        answer: String(rawAns ?? '').split('|')[0].trim()
      };
    } else {
      const hasTypePrefix = headerMap?.has('type') || firstColLower === 'quiz';
      const offset = hasTypePrefix && !headerMap ? 1 : 0;
      if (!headerMap && cols.length < 7 + offset) {
        errors.push(`Dòng ${i + 1}: Thiếu cột (cần ${7 + offset} cột)`);
        continue;
      }
      const category = readCol(cols, 'category', 0 + offset);
      const question = readCol(cols, 'question', 1 + offset);
      const optA = readCol(cols, 'optiona', 2 + offset);
      const optB = readCol(cols, 'optionb', 3 + offset);
      const optC = readCol(cols, 'optionc', 4 + offset);
      const optD = readCol(cols, 'optiond', 5 + offset);
      const correctRaw = readCol(cols, 'correct', 6 + offset);
      payload = {
        type: 'quiz',
        category,
        question,
        options: [optA, optB, optC, optD],
        correctIndex: parseCorrectIndex(correctRaw)
      };
    }

    const check = validateQuestion(payload);
    if (check.ok) {
      valid.push(check.value);
    } else {
      errors.push(`Dòng ${i + 1}: ${check.error}`);
    }
  }

  return { valid, errors };
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class QuestionStore {
  constructor(filePath, deckPath = null) {
    this.filePath = filePath;
    this.deckPath = deckPath;
    this.questions = this._load();
    this._decks = this._loadDecks();
  }

  /** Bộ bài còn lại lưu theo từng khoá `gameMode::chủ đề` để restart server không xáo lại từ đầu */
  _loadDecks() {
    if (!this.deckPath) return new Map();
    try {
      if (fs.existsSync(this.deckPath)) {
        const raw = JSON.parse(fs.readFileSync(this.deckPath, 'utf8'));
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          return new Map(Object.entries(raw)
            .filter(([, ids]) => Array.isArray(ids))
            .map(([key, ids]) => [key, ids.filter(id => typeof id === 'string')]));
        }
      }
    } catch {
      // File hỏng chỉ mất trí nhớ bộ bài, câu hỏi vẫn còn nguyên
    }
    return new Map();
  }

  _saveDecks() {
    if (!this.deckPath) return;
    try {
      fs.mkdirSync(path.dirname(this.deckPath), { recursive: true });
      fs.writeFileSync(this.deckPath, JSON.stringify(Object.fromEntries(this._decks)), 'utf8');
    } catch {
      // Không ghi được bộ bài thì vẫn phải chạy tiếp vòng chơi
    }
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (Array.isArray(raw)) {
          return raw
            .map(item => validateQuestion(item))
            .filter(r => r.ok)
            .map(r => r.value);
        }
      }
    } catch {
      // Return empty array if corrupted
    }
    return [];
  }

  _save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.questions, null, 2), 'utf8');
  }

  _resetDeck() {
    this._decks.clear();
    this._saveDecks();
  }

  _questionsForMode(gameMode = null, enabledGameModes = null) {
    if (!gameMode || gameMode === 'mixed') {
      if (Array.isArray(enabledGameModes) && enabledGameModes.length > 0 && enabledGameModes.length < QUESTION_TYPES.length) {
        const allowed = new Set(enabledGameModes);
        return this.questions.filter(q => allowed.has(q.type || 'quiz'));
      }
      return this.questions;
    }
    return this.questions.filter(q => (q.type || 'quiz') === gameMode);
  }

  _deckKeyFor(gameMode, filter, enabledGameModes = null) {
    const modePart = (!gameMode || gameMode === 'mixed')
      ? (Array.isArray(enabledGameModes) && enabledGameModes.length > 0 && enabledGameModes.length < QUESTION_TYPES.length
        ? `mixed[${[...enabledGameModes].sort().join(',')}]`
        : (gameMode || 'ALL'))
      : gameMode;
    return `${modePart}::${filter.join('|')}`;
  }

  _poolFor(modeQuestions, filter) {
    const pool = filter.length > 0 ? modeQuestions.filter(q => filter.includes(q.category)) : modeQuestions;
    return pool.length > 0 ? pool : modeQuestions;
  }

  getAll() {
    return structuredClone(this.questions);
  }

  getCategories(gameMode = null, enabledGameModes = null) {
    return [...new Set(this._questionsForMode(gameMode, enabledGameModes).map(q => q.category))];
  }

  add(raw) {
    const check = validateQuestion(raw);
    if (!check.ok) throw new Error(check.error);
    this.questions.push(check.value);
    this._save();
    this._resetDeck();
    return structuredClone(check.value);
  }

  update(id, partial) {
    const idx = this.questions.findIndex(q => q.id === id);
    if (idx === -1) return null;
    const merged = { ...this.questions[idx], ...partial, id };
    const check = validateQuestion(merged);
    if (!check.ok) throw new Error(check.error);
    this.questions[idx] = check.value;
    this._save();
    this._resetDeck();
    return structuredClone(check.value);
  }

  remove(id) {
    const idx = this.questions.findIndex(q => q.id === id);
    if (idx === -1) return false;
    this.questions.splice(idx, 1);
    this._save();
    this._resetDeck();
    return true;
  }

  importJson(items) {
    if (!Array.isArray(items)) {
      throw new Error('Dữ liệu JSON phải là một mảng câu hỏi');
    }
    const errors = [];
    let added = 0;
    for (let i = 0; i < items.length; i++) {
      const check = validateQuestion(items[i]);
      if (check.ok) {
        this.questions.push(check.value);
        added++;
      } else {
        errors.push(`Mục ${i + 1}: ${check.error}`);
      }
    }
    if (added > 0) {
      this._save();
      this._resetDeck();
    }
    return { added, skipped: errors.length, errors };
  }

  importCsv(csvText) {
    const { valid, errors } = parseCsvQuestions(csvText);
    for (const q of valid) {
      this.questions.push(q);
    }
    if (valid.length > 0) {
      this._save();
      this._resetDeck();
    }
    return { added: valid.length, skipped: errors.length, errors };
  }

  /** Chủ đề đang có câu hỏi, theo bộ lọc chủ đề được bật (rỗng = tất cả) */
  availableCategories(enabledCategories = [], gameMode = null, enabledGameModes = null) {
    const all = this.getCategories(gameMode, enabledGameModes);
    if (!Array.isArray(enabledCategories) || enabledCategories.length === 0) return all;
    const filtered = all.filter(c => enabledCategories.includes(c));
    return filtered.length > 0 ? filtered : all;
  }

  /**
   * Chủ đề còn câu chưa dùng trong chu kỳ hiện tại, để vòng quay không trúng chủ đề đã hết câu
   * (trúng rồi thì buộc phải lặp lại trước khi cả kho được dùng hết). Hết sạch kho thì xào vòng mới.
   */
  remainingCategories(enabledCategories = [], gameMode = null, enabledGameModes = null) {
    const modeQuestions = this._questionsForMode(gameMode, enabledGameModes);
    if (modeQuestions.length === 0) return [];

    const filter = Array.isArray(enabledCategories) && enabledCategories.length > 0
      ? [...enabledCategories].sort()
      : [];
    const key = this._deckKeyFor(gameMode, filter, enabledGameModes);
    const byId = new Map(modeQuestions.map(q => [q.id, q]));

    const categoriesInDeck = () => {
      const cats = new Set();
      for (const id of this._decks.get(key) || []) {
        const q = byId.get(id);
        if (q) cats.add(q.category);
      }
      return [...cats];
    };

    let cats = categoriesInDeck();
    if (cats.length === 0) {
      this._decks.set(key, shuffleArray(this._poolFor(modeQuestions, filter).map(q => q.id)));
      this._saveDecks();
      cats = categoriesInDeck();
    }
    return cats;
  }

  nextQuestion(enabledCategories = [], preferredCategory = null, excludeIds = null, gameMode = null, enabledGameModes = null) {
    const modeQuestions = this._questionsForMode(gameMode, enabledGameModes);
    if (modeQuestions.length === 0) return null;

    const filter = Array.isArray(enabledCategories) && enabledCategories.length > 0
      ? [...enabledCategories].sort()
      : [];
    const key = this._deckKeyFor(gameMode, filter, enabledGameModes);
    const excluded = excludeIds instanceof Set && excludeIds.size > 0 ? excludeIds : null;
    const pool = this._poolFor(modeQuestions, filter);

    let deck = this._decks.get(key);
    const setDeck = (ids) => {
      deck = shuffleArray(ids);
      this._decks.set(key, deck);
      this._saveDecks();
    };
    if (!Array.isArray(deck) || deck.length === 0) setDeck(pool.map(q => q.id));

    const byId = new Map(modeQuestions.map(q => [q.id, q]));
    const isAllowed = (id, respectExclude) => {
      if (!byId.has(id)) return false;
      if (respectExclude && excluded && excluded.has(id)) return false;
      return true;
    };

    const drawFromDeck = (cat, respectExclude) => {
      const pos = deck.findIndex(id =>
        isAllowed(id, respectExclude) && (!cat || byId.get(id).category === cat)
      );
      if (pos === -1) return null;
      const [id] = deck.splice(pos, 1);
      return structuredClone(byId.get(id));
    };

    const done = (q) => {
      this._saveDecks();
      return q;
    };

    // 1. Ưu tiên câu đúng chủ đề được quay VÀ chưa xuất hiện trong trận hiện tại
    if (preferredCategory) {
      const picked = drawFromDeck(preferredCategory, true);
      if (picked) return done(picked);
    }

    // 2. Lấy bất kỳ câu nào chưa xuất hiện trong trận hiện tại
    let picked = drawFromDeck(null, true);
    if (!picked) {
      const unusedAny = pool.filter(q => !excluded || !excluded.has(q.id));
      if (unusedAny.length > 0) {
        setDeck(unusedAny.map(q => q.id));
        picked = drawFromDeck(null, true);
      }
    }
    if (picked) return done(picked);

    // 3. Chỉ khi cả kho câu hỏi có tổng số câu ít hơn số câu/trận mới buộc phải xào lại toàn bộ
    setDeck(pool.map(q => q.id));
    return done(drawFromDeck(preferredCategory, false) || drawFromDeck(null, false) || structuredClone(modeQuestions[0]));
  }
}
