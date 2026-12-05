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

function buildSampleHintString(chars, revealedSet) {
  return chars
    .map((ch, idx) => {
      if (/\s/.test(ch)) return '  ';
      if (ch === '-') return '-';
      return revealedSet.has(idx) ? ch : '_';
    })
    .join(' ');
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
      const matchingTile = (modeState.scrambledChars || []).find((t) => !t.locked && t.char === ch);
      if (matchingTile) {
        matchingTile.locked = true;
      }
    }
    modeState.revealedCount = (modeState.answerSlots || []).filter((s) => !s.isSpace && s.locked).length;
    return { revealedCount: toReveal, modeState };
  }

  if (gameMode === 'vi_to_en') {
    const sampleWord = String(question.acceptedAnswers?.[0] || '').trim();
    const chars = Array.from(sampleWord.toUpperCase());
    const letterIndices = chars
      .map((ch, idx) => (/\s|-/.test(ch) ? -1 : idx))
      .filter((idx) => idx >= 0);

    const revealedSet = new Set(modeState.revealedIndices || []);
    const unrevealed = letterIndices.filter((idx) => !revealedSet.has(idx));
    const maxCanReveal = Math.max(0, unrevealed.length - 1);
    const toReveal = Math.min(requested, maxCanReveal);

    const remaining = [...unrevealed];
    for (let i = 0; i < toReveal; i++) {
      let pickIdx = 0;
      if (revealedSet.size > 0 && remaining.length > 1) {
        pickIdx = Math.floor(Math.random() * remaining.length);
      }
      const [chosen] = remaining.splice(pickIdx, 1);
      revealedSet.add(chosen);
    }

    modeState.revealedIndices = [...revealedSet].sort((a, b) => a - b);
    modeState.revealedCount = revealedSet.size;
    modeState.sampleHint = revealedSet.size > 0 ? buildSampleHintString(chars, revealedSet) : null;
    return { revealedCount: toReveal, modeState };
  }

  if (gameMode === 'hidden_word') {
    const answerChars = Array.from(String(question.answer || '').trim().toUpperCase());
    const unrevealedTiles = (modeState.tiles || []).filter((t) => !t.isSpace && !t.revealed);
    const maxCanReveal = Math.max(0, unrevealedTiles.length - 1);
    const toReveal = Math.min(requested, maxCanReveal);

    const pool = [...unrevealedTiles];
    for (let i = 0; i < toReveal; i++) {
      const randIdx = Math.floor(Math.random() * pool.length);
      const [tile] = pool.splice(randIdx, 1);
      tile.revealed = true;
      tile.char = answerChars[tile.index];
    }
    modeState.revealedCount = (modeState.tiles || []).filter((t) => !t.isSpace && t.revealed).length;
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
        ? { index, isSpace: true, char: ' ', locked: true }
        : { index, isSpace: false, char: null, locked: false }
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

  if (gameMode === 'vi_to_en') {
    const state = {
      type: 'vi_to_en',
      sampleHint: null,
      revealedIndices: [],
      revealedCount: 0
    };
    if (pendingReveals > 0) {
      applyCharacterReveal(gameMode, question, state, pendingReveals);
    }
    return state;
  }

  if (gameMode === 'hidden_word') {
    const answerChars = Array.from(String(question.answer || '').trim().toUpperCase());
    const tiles = answerChars.map((ch, index) => (
      /\s/.test(ch)
        ? { index, isSpace: true, char: ' ', revealed: true }
        : { index, isSpace: false, char: null, revealed: false }
    ));
    const state = {
      type: 'hidden_word',
      tiles,
      revealedCount: 0,
      totalLetters: tiles.filter((t) => !t.isSpace).length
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
    for (const slot of modeState.answerSlots) {
      if (!slot.isSpace) {
        slot.locked = true;
        slot.char = answerChars[slot.index] ?? slot.char;
      }
    }
    for (const tile of modeState.scrambledChars || []) {
      tile.locked = true;
    }
    modeState.revealedCount = modeState.totalLetters || modeState.answerSlots.filter((s) => !s.isSpace).length;
  } else if (gameMode === 'hidden_word' && Array.isArray(modeState.tiles)) {
    const answerChars = Array.from(String(question.answer || '').trim().toUpperCase());
    for (const tile of modeState.tiles) {
      if (!tile.isSpace) {
        tile.revealed = true;
        tile.char = answerChars[tile.index] ?? tile.char;
      }
    }
    modeState.revealedCount = modeState.totalLetters || modeState.tiles.filter((t) => !t.isSpace).length;
  }
  return modeState;
}

export function matchWordComment(gameMode, question, comment) {
  if (!question) return { empty: true, correct: false, normalized: '' };

  if (gameMode === 'vi_to_en') {
    const normalized = normalizeEnglish(comment);
    if (!normalized) return { empty: true, correct: false, normalized: '' };
    const correct = (question.acceptedAnswers || []).some(
      (ans) => normalizeEnglish(ans) === normalized
    );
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
    return {
      id: question.id,
      type: 'vi_to_en',
      category: question.category,
      promptVi: question.promptVi,
      partOfSpeech: question.partOfSpeech || '',
      ...(isReveal ? { acceptedAnswers: question.acceptedAnswers } : {})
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
