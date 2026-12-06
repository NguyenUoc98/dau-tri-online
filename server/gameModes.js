export function normalizeVietnamese(text) {
  return String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeEnglish(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[.,!?'"()[\]{}:;~`@#$%^&*_+=<>\/\\|\-]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scrambleAnswer(answer) {
  const chars = Array.from(String(answer ?? '').trim().toUpperCase()).filter((ch) => !/\s/.test(ch));
  if (chars.length <= 1 || new Set(chars).size <= 1) {
    return chars.map((char, index) => ({ index, char, locked: false }));
  }

  const original = chars.join('');
  const arr = [...chars];
  for (let attempt = 0; attempt < 20; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.join('') !== original) break;
  }
  if (arr.join('') === original) {
    const diffIdx = arr.findIndex((ch) => ch !== arr[0]);
    if (diffIdx > 0) {
      [arr[0], arr[diffIdx]] = [arr[diffIdx], arr[0]];
    }
  }
  return arr.map((char, index) => ({ index, char, locked: false }));
}

function getTargetAnswer(question) {
  if (!question) return '';
  if (typeof question.answer === 'string' && question.answer.trim()) {
    return question.answer.trim();
  }
  if (Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0) {
    return String(question.acceptedAnswers[0] ?? '').trim();
  }
  return '';
}

/**
 * Tính thời lượng pha QUESTION linh hoạt cho các chế độ chữ dựa trên số ký tự & số tiếng/từ.
 * - Với `quiz` hoặc khi `settings.wordDynamicDuration === false`: dùng cố định `questionDurationSec`.
 * - Với `word_scramble`, `vi_to_en`, `hidden_word`: tự động co giãn từ ngắn (~15-18s), từ vừa (~20-28s)
 *   đến câu thành ngữ dài (~38-60s) để khán giả vừa kịp thả tim mở ô vừa kịp gõ đáp án.
 */
export function computeQuestionDurationSec(gameMode, question, settings = {}) {
  const fixedSec = Math.max(5, Math.min(120, Number(settings.questionDurationSec) || 20));
  if (!question || gameMode === 'quiz' || settings.wordDynamicDuration === false) {
    return Math.round(fixedSec);
  }

  const target = getTargetAnswer(question);
  const letters = Array.from(target).filter((c) => !/\s|-/.test(c)).length;
  const words = target ? target.split(/\s+/).filter(Boolean).length : 1;
  if (letters <= 0) return Math.round(fixedSec);

  let sec = fixedSec;
  if (gameMode === 'word_scramble') {
    sec = 10 + letters * 1.25 + Math.max(0, words - 1) * 1.5;
  } else if (gameMode === 'vi_to_en') {
    sec = 11 + letters * 1.25 + Math.max(0, words - 1) * 2;
  } else if (gameMode === 'hidden_word') {
    sec = 14 + letters * 1.2 + Math.max(0, words - 1) * 1.3;
  }

  return Math.max(10, Math.min(120, Math.round(sec)));
}

/**
 * Nhịp tự lật mở 1 ô chữ theo thời gian (ms) cho `hidden_word` (mặc định 10s).
 * Khán giả muốn mở nhanh hơn sẽ chủ động thả tim (cứ +wordLikeStep tim mở ngay 1 ô).
 */
export function computeHiddenRevealIntervalMs(question, questionTotalMs, settings = {}) {
  const configuredSec = Math.max(1, Number(settings.hiddenRevealIntervalSec) || 10);
  return configuredSec * 1000;
}

export function applyCharacterReveal(gameMode, question, modeState, count = 1) {
  if (!question || !modeState) return { revealedCount: 0, modeState };
  const requested = Math.max(0, Math.floor(Number(count) || 0));
  if (requested === 0) return { revealedCount: 0, modeState };

  if (gameMode === 'word_scramble') {
    const answerChars = Array.from(String(question.answer || '').trim().toUpperCase());
    const unrevealedSlots = (modeState.answerSlots || []).filter((s) => !s.isSpace && !s.locked);
    const maxCanReveal = Math.max(0, unrevealedSlots.length - 1);
    const toReveal = Math.min(requested, maxCanReveal);

    for (let i = 0; i < toReveal; i++) {
      const slot = unrevealedSlots[i];
      const ch = answerChars[slot.index];
      slot.locked = true;
      slot.char = ch;
      slot.lockedDuringQuestion = true;
      const matchingTile = (modeState.scrambledChars || []).find((t) => !t.locked && t.char === ch);
      if (matchingTile) {
        matchingTile.locked = true;
        slot.tileIndex = matchingTile.index;
      }
    }
    modeState.revealedCount = (modeState.answerSlots || []).filter((s) => !s.isSpace && s.locked).length;
    return { revealedCount: toReveal, modeState };
  }

  if (gameMode === 'hidden_word' || gameMode === 'vi_to_en') {
    const answerChars = Array.from(getTargetAnswer(question).toUpperCase());
    const unrevealedTiles = (modeState.tiles || []).filter((t) => !t.isSpace && !t.isPunct && !t.revealed);
    const maxCanReveal = Math.max(0, unrevealedTiles.length - 1);
    const toReveal = Math.min(requested, maxCanReveal);

    const pool = [...unrevealedTiles];
    for (let i = 0; i < toReveal; i++) {
      const randIdx = Math.floor(Math.random() * pool.length);
      const [tile] = pool.splice(randIdx, 1);
      tile.revealed = true;
      tile.revealedDuringQuestion = true;
      tile.char = answerChars[tile.index];
    }
    modeState.revealedCount = (modeState.tiles || []).filter((t) => !t.isSpace && !t.isPunct && t.revealed).length;
    return { revealedCount: toReveal, modeState };
  }

  return { revealedCount: 0, modeState };
}

export function createModeState(gameMode, question, pendingReveals = 0) {
  if (!question || gameMode === 'quiz') {
    return { type: 'quiz' };
  }

  if (gameMode === 'word_scramble') {
    const answerChars = Array.from(String(question.answer || '').trim().toUpperCase());
    const answerSlots = answerChars.map((ch, index) => (
      /\s/.test(ch)
        ? { index, isSpace: true, char: ' ', locked: true, tileIndex: null }
        : { index, isSpace: false, char: null, locked: false, tileIndex: null, lockedDuringQuestion: false }
    ));
    const state = {
      type: 'word_scramble',
      scrambledChars: scrambleAnswer(question.answer),
      answerSlots,
      revealedCount: 0,
      totalLetters: answerSlots.filter((s) => !s.isSpace).length
    };
    if (pendingReveals > 0) {
      applyCharacterReveal(gameMode, question, state, pendingReveals);
    }
    return state;
  }

  if (gameMode === 'hidden_word' || gameMode === 'vi_to_en') {
    const answerChars = Array.from(getTargetAnswer(question).toUpperCase());
    const tiles = answerChars.map((ch, index) => {
      if (/\s/.test(ch)) {
        return { index, isSpace: true, char: ' ', revealed: true };
      }
      if (ch === '-') {
        return { index, isSpace: false, isPunct: true, char: '-', revealed: true, revealedDuringQuestion: true };
      }
      return { index, isSpace: false, char: null, revealed: false, revealedDuringQuestion: false };
    });
    const state = {
      type: gameMode,
      tiles,
      revealedCount: 0,
      totalLetters: tiles.filter((t) => !t.isSpace && !t.isPunct).length
    };
    if (pendingReveals > 0) {
      applyCharacterReveal(gameMode, question, state, pendingReveals);
    }
    return state;
  }

  return { type: 'quiz' };
}

export function revealAllModeState(gameMode, question, modeState) {
  if (!question || !modeState) return modeState;
  if (gameMode === 'word_scramble' && Array.isArray(modeState.answerSlots)) {
    const answerChars = Array.from(String(question.answer || '').trim().toUpperCase());
    let flyOrder = 0;
    for (const slot of modeState.answerSlots) {
      if (!slot.isSpace) {
        const ch = answerChars[slot.index] ?? slot.char;
        if (!slot.locked || slot.tileIndex === null || slot.tileIndex === undefined) {
          const matchingTile = (modeState.scrambledChars || []).find((t) => !t.locked && t.char === ch);
          if (matchingTile) {
            matchingTile.locked = true;
            slot.tileIndex = matchingTile.index;
          }
          slot.locked = true;
          slot.char = ch;
          slot.lockedDuringQuestion = false;
          slot.revealOrder = flyOrder++;
        } else {
          slot.char = ch;
        }
      }
    }
    for (const tile of modeState.scrambledChars || []) {
      tile.locked = true;
    }
    modeState.revealedCount = modeState.totalLetters || modeState.answerSlots.filter((s) => !s.isSpace).length;
  } else if ((gameMode === 'hidden_word' || gameMode === 'vi_to_en') && Array.isArray(modeState.tiles)) {
    const answerChars = Array.from(getTargetAnswer(question).toUpperCase());
    let flipOrder = 0;
    for (const tile of modeState.tiles) {
      if (!tile.isSpace && !tile.isPunct) {
        if (!tile.revealed) {
          tile.revealed = true;
          tile.revealedDuringQuestion = false;
          tile.revealOrder = flipOrder++;
        }
        tile.char = answerChars[tile.index] ?? tile.char;
      }
    }
    modeState.revealedCount = modeState.totalLetters || modeState.tiles.filter((t) => !t.isSpace && !t.isPunct).length;
  }
  return modeState;
}

export function matchWordComment(gameMode, question, comment) {
  if (!question) return { empty: true, correct: false, normalized: '' };

  if (gameMode === 'vi_to_en') {
    const normalized = normalizeEnglish(comment);
    if (!normalized) return { empty: true, correct: false, normalized: '' };
    const correct = normalizeEnglish(getTargetAnswer(question)) === normalized;
    return { empty: false, correct, normalized };
  }

  if (gameMode === 'word_scramble' || gameMode === 'hidden_word') {
    const normalized = normalizeVietnamese(comment);
    if (!normalized) return { empty: true, correct: false, normalized: '' };
    const correct = normalizeVietnamese(question.answer) === normalized;
    return { empty: false, correct, normalized };
  }

  return { empty: true, correct: false, normalized: '' };
}

export function sanitizeQuestionForClient(gameMode, question, modeState, isReveal) {
  if (!question) return null;
  const type = question.type || gameMode || 'quiz';

  if (type === 'word_scramble' || type === 'hidden_word') {
    return {
      id: question.id,
      type,
      category: question.category,
      hint: question.hint || '',
      letterCount: Array.from(String(question.answer || '').trim()).filter((c) => !/\s/.test(c)).length,
      ...(isReveal ? { answer: question.answer } : {})
    };
  }

  if (type === 'vi_to_en') {
    const target = getTargetAnswer(question);
    return {
      id: question.id,
      type: 'vi_to_en',
      category: question.category,
      promptVi: question.promptVi,
      partOfSpeech: question.partOfSpeech || '',
      letterCount: Array.from(target).filter((c) => !/\s|-/.test(c)).length,
      ...(isReveal ? { answer: target } : {})
    };
  }

  return {
    id: question.id,
    type: 'quiz',
    category: question.category,
    question: question.question,
    options: question.options,
    ...(isReveal ? { correctIndex: question.correctIndex } : {})
  };
}
