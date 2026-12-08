import { WORD_SCRAMBLE_BANK } from './wordScrambleBank.js';
import { HIDDEN_WORD_BANK } from './hiddenWordBank.js';

const STARTER_PACKS = {
  word_scramble: WORD_SCRAMBLE_BANK,

  hidden_word: HIDDEN_WORD_BANK
};

export function getStarterQuestions(gameMode) {
  const list = STARTER_PACKS[gameMode];
  return Array.isArray(list) ? structuredClone(list) : [];
}
