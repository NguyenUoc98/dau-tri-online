# Multi-Game Modes & 1-to-1 Gift Helpers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the livestream quiz app from a single `quiz` mode into 4 admin-selectable standalone modes (`quiz`, `word_scramble`, `vi_to_en`, `hidden_word`) with mode-specific stage UIs, 1-attempt-per-round comment matching, and unbundled 1-to-1 gift/like helpers.

**Architecture:** Keep one shared `GameEngine` lifecycle (`LOBBY → SPIN → QUESTION → REVEAL → LEADERBOARD → PODIUM → INTERMISSION`), TikTok adapter, bot scaling, and TTS pipeline, while extracting mode-specific logic (question sanitization, text normalization, character reveal state, gift/like perks) into `server/gameModes.js`. On the frontend, keep `PlayStage.jsx` as the shared broadcast shell and delegate `QUESTION`/`REVEAL` rendering and themes to per-mode components under `src/components/modes/`.

**Tech Stack:** Node.js (ESM), Express, `ws`, React 19, Vite, Tailwind CSS v4, Framer Motion (`motion`), `node --test`.

**Spec:** [2026-12-05-multi-game-modes-design.md](file:///Users/bitran/Documents/livestream/docs/superpowers/specs/2026-12-05-multi-game-modes-design.md)

## Global Constraints

- Admin selects one active `gameMode` (`quiz`, `word_scramble`, `vi_to_en`, `hidden_word`) before starting; changing `gameMode` mid-match while running outside `IDLE`/`LOBBY` is blocked until Stop or Reset Match.
- Existing `quiz` mode (`50/50`, `x2`, `x3 + 5s`, `x5 + streakShield`, `data/questions.json` without `type`) remains 100% backward compatible.
- In the 3 new word modes, each like target or gift tier performs **one action only** (no bundling): `likeTarget` = reveal 1 char; Small Gift = reveal 1 char (or queue into `pendingLetterReveals` outside `QUESTION`); Medium Gift = `x3` points; Large Gift = `x5` points.
- `vi_to_en` must NEVER display fixed blank character boxes (`_ _ _ _`) upfront; any accepted synonym scores, while character-hint helpers reveal letters of `acceptedAnswers[0]` as a labeled sample.
- Every mode enforces **1 comment attempt per player per round** (first non-empty normalized comment locks the player in `this.answers`; wrong first guess breaks streak at `REVEAL`).
- `getPublicState()` must never expose unmasked `answer` or `acceptedAnswers` during `QUESTION`; `tiktokSafeMode` must still suppress gift-for-perks TTS announcements.

## Review Focus

- `word_scramble` with a 1-character or all-identical-character word (e.g., `"A"`, `"AA"`) — shuffling must terminate immediately and `≥ 1` unrevealed-character guard must keep the word unrevealed before `REVEAL`. (Verified in Task 3)
- Emoji-only, punctuation-only, or whitespace-only comment during `QUESTION` in a word mode (e.g., `"🔥🔥"`, `"..."`) — normalizes to `""` and must be ignored without locking the player out. (Verified in Task 3)
- Excess queued `pendingLetterReveals` + `likeTarget` + Small Gifts exceeding `nonSpaceCount - 1` — reveals must cap cleanly leaving ≥ 1 character hidden until `REVEAL` without throwing. (Verified in Task 3)
- `PUT /api/settings` attempting to change `gameMode` while a match is actively in `QUESTION`/`REVEAL`/`LEADERBOARD`/`SPIN` — server must reject with HTTP 409 so `currentQuestion` and leaderboard cannot become mixed-mode. (Verified in Task 4)
- Existing `data/settings.json` on disk having legacy top-level `audio.intermissionLines` / `audio.randomMatchLines` without `audio.modeLines` — `SettingsStore` must migrate them to `audio.modeLines.quiz` and populate non-`quiz` defaults for the 3 new modes. (Verified in Task 1)

---

## File Map

- Create: `server/gameModes.js` — normalization helpers (`normalizeVietnamese`, `normalizeEnglish`), `scrambleAnswer`, `createModeState`, `applyCharacterReveal`, `matchWordComment`, `sanitizeQuestionForClient`, `MODE_REWARD_METADATA`.
- Create: `server/starterQuestions.js` — curated starter sample questions (10–12 items per new mode) for `word_scramble`, `vi_to_en`, and `hidden_word`.
- Create: `src/components/modes/modeTheme.js` — per-mode theme palette, labels, and reward-guide copy definitions.
- Create: `src/components/modes/QuizView.jsx`, `ScrambleView.jsx`, `TranslateView.jsx`, `HiddenWordView.jsx` — mode-specific `QUESTION` and `REVEAL` views.
- Modify: `server/settingsStore.js` — `GAME_MODES`, `gameMode`, `hiddenRevealIntervalSec`, `audio.modeLines` with legacy migration.
- Modify: `server/voiceLines.js` — `buildWordRevealLine`, `buildLetterRevealLine`, and mode-default voice lines.
- Modify: `server/questionStore.js` — multi-type `validateQuestion`, `parseCsvQuestions`, `getCategories(gameMode)`, `availableCategories(enabledCategories, gameMode)`, `nextQuestion(..., gameMode)`.
- Modify: `server/gameEngine.js` — integrate `gameModes.js`, `pendingLetterReveals`, `hidden_word` auto-reveal timer, 1-attempt word matching, `mode_progress` event, per-mode voice lines.
- Modify: `server/index.js` — broadcast `mode_progress`, guard mid-match `gameMode` change, `/api/questions/seed` endpoint, mode-aware bot crowd simulation & `/api/state` fields.
- Modify: `src/pages/PlayStage.jsx` — dynamic `GiftGuideCard`, `LobbyScreen`, theme/header badge, `mode_progress` WS handler, and delegate center stage to `src/components/modes/*`.
- Modify: `src/pages/AdminPage.jsx` — `gameMode` selector, `hiddenRevealIntervalSec`, mode-filtered question CRUD + starter seed button, per-mode voice line editor.
- Test: `tests/settingsAndVoice.test.js`, `tests/questionStore.test.js`, `tests/gameModes.test.js`, `tests/gameEngine.test.js`, `tests/server.test.js`.

---

### Task 1: Settings Store & Per-Mode Voice Lines

**Files:**
- Modify: `server/settingsStore.js:1-159`
- Modify: `server/voiceLines.js:1-179`
- Create: `tests/settingsAndVoice.test.js`

**Interfaces:**
- Produces in `server/settingsStore.js`:
  - `export const GAME_MODES = Object.freeze(['quiz', 'word_scramble', 'vi_to_en', 'hidden_word'])`
  - `export const DEFAULT_MODE_VOICE_LINES` (object keyed by mode: `{ quiz, word_scramble, vi_to_en, hidden_word }`, each `{ intermissionLines: string[], randomMatchLines: string[] }`)
  - `settings.gameMode` (`'quiz' | 'word_scramble' | 'vi_to_en' | 'hidden_word'`)
  - `settings.hiddenRevealIntervalSec` (`number`, default `4`, clamped `1..30`)
  - `settings.audio.modeLines` (normalized object with all 4 modes, migrating legacy `audio.intermissionLines`/`randomMatchLines` into `quiz` when `modeLines` is absent)
- Produces in `server/voiceLines.js`:
  - `export function buildWordRevealLine(gameMode, correctText): string`
  - `export function buildLetterRevealLine(gameMode): string`

- [ ] **Step 1: Write failing tests in `tests/settingsAndVoice.test.js`**

```js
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
    const joined = s.audio.modeLines[mode].randomMatchLines.join(' ');
    assert.equal(/A, B, C|50\/50|năm mươi/i.test(joined), false);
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
  assert.equal(store.update({ gameMode: 'invalid_mode' }).gameMode, 'quiz');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('buildWordRevealLine and buildLetterRevealLine format natural Vietnamese TTS lines', () => {
  const rev = buildWordRevealLine('word_scramble', 'HẢI CẨU');
  assert.ok(rev.includes('HẢI CẨU'));
  assert.equal(/phương án/i.test(rev), false);

  const hint = buildLetterRevealLine('hidden_word');
  assert.ok(hint.length > 5);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/settingsAndVoice.test.js`
Expected: FAIL (`GAME_MODES` / `DEFAULT_MODE_VOICE_LINES` / `buildWordRevealLine` not exported).

- [ ] **Step 3: Implement `GAME_MODES`, `DEFAULT_MODE_VOICE_LINES`, `gameMode`, `hiddenRevealIntervalSec`, and `audio.modeLines` migration in `server/settingsStore.js`**

Add `GAME_MODES`, per-mode Vietnamese MC defaults (no `A/B/C/D` or `50/50` or `khiên` in word modes), normalize `gameMode` (fallback `'quiz'`), `hiddenRevealIntervalSec` (`clampNumber(..., 1, 30, 4)`), and deep-merge `audio.modeLines` in `normalizeSettings` and `SettingsStore.update`. Keep top-level `audio.intermissionLines` / `audio.randomMatchLines` synced with `audio.modeLines.quiz` so any existing code reading them directly does not break.

- [ ] **Step 4: Implement `buildWordRevealLine(gameMode, correctText)` and `buildLetterRevealLine(gameMode)` in `server/voiceLines.js`**

Use `pickVariant` with natural Vietnamese templates for word answer reveals and letter-reveal notifications.

- [ ] **Step 5: Run tests to verify pass**

Run: `node --test tests/settingsAndVoice.test.js`
Expected: PASS (all 3 tests).

- [ ] **Step 6: Commit**

```bash
git add server/settingsStore.js server/voiceLines.js tests/settingsAndVoice.test.js
git commit -m "feat: add gameMode settings, per-mode voice lines, and word TTS builders"
```

---

### Task 2: Multi-Mode Question Store & Starter Question Pack

**Files:**
- Create: `server/starterQuestions.js`
- Modify: `server/questionStore.js:1-327`
- Modify: `tests/questionStore.test.js`

**Interfaces:**
- Produces in `server/questionStore.js`:
  - `validateQuestion(raw)` supporting `type: 'quiz' | 'word_scramble' | 'vi_to_en' | 'hidden_word'` (missing `type` defaults to `'quiz'`).
  - `QuestionStore.prototype.getCategories(gameMode = null)` — when `gameMode` is provided, filters categories to questions of that type.
  - `QuestionStore.prototype.availableCategories(enabledCategories = [], gameMode = null)`
  - `QuestionStore.prototype.nextQuestion(enabledCategories = [], preferredCategory = null, excludeIds = null, gameMode = null)` — draws strictly from questions matching `gameMode` when `gameMode` is passed; returns `null` if 0 questions exist for that `gameMode`.
  - `parseCsvQuestions(csvText)` supporting `type` column (plus `answer`/`hint` for `word_scramble` & `hidden_word`, `promptVi`/`partOfSpeech`/`acceptedAnswers` separated by `|` for `vi_to_en`).
- Produces in `server/starterQuestions.js`:
  - `export function getStarterQuestions(gameMode): Array<object>` — returns 12 curated starter questions for `'word_scramble'`, `'vi_to_en'`, or `'hidden_word'`.

- [ ] **Step 1: Write failing tests in `tests/questionStore.test.js`**

Add tests verifying:
1. `validateQuestion` accepts valid `word_scramble` (`{ type: 'word_scramble', answer: 'HẢI CẨU', category }`), `vi_to_en` (`{ type: 'vi_to_en', promptVi: 'Kiên nhẫn', acceptedAnswers: ['patient', 'patience'], category }`), and `hidden_word` (`{ type: 'hidden_word', answer: 'PHỞ BÒ', category }`), and rejects missing/empty `answer` / `promptVi` / `acceptedAnswers`.
2. Legacy questions without `type` normalize to `type: 'quiz'`.
3. `QuestionStore` methods `getCategories('word_scramble')` and `nextQuestion([], null, null, 'word_scramble')` return only `word_scramble` items, and return `null` when a mode has 0 questions (never falling back to `quiz` questions).
4. `parseCsvQuestions` parses `word_scramble`, `vi_to_en` (`|`-separated `acceptedAnswers`), and `hidden_word` rows alongside legacy `quiz` CSV rows.
5. `getStarterQuestions(mode)` returns valid non-empty arrays for all 3 new modes that pass `validateQuestion`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/questionStore.test.js`
Expected: FAIL on new assertions.

- [ ] **Step 3: Create `server/starterQuestions.js` and update `server/questionStore.js`**

Implement per-type validation, normalization (e.g. trimming `answer`, filtering empty `acceptedAnswers`), `gameMode` filtering in `QuestionStore` (`_deckKey` includes `gameMode || 'ALL'`), and CSV parsing.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/questionStore.test.js`
Expected: PASS (existing + new tests).

- [ ] **Step 5: Commit**

```bash
git add server/questionStore.js server/starterQuestions.js tests/questionStore.test.js
git commit -m "feat: support word_scramble, vi_to_en, and hidden_word in QuestionStore"
```

---

### Task 3: Mode Handlers (`server/gameModes.js`) & `GameEngine` Multi-Mode Support

**Files:**
- Create: `server/gameModes.js`
- Modify: `server/gameEngine.js:1-1011`
- Create: `tests/gameModes.test.js`
- Modify: `tests/gameEngine.test.js`

**Interfaces:**
- Produces in `server/gameModes.js`:
  - `export function normalizeVietnamese(text): string`
  - `export function normalizeEnglish(text): string`
  - `export function scrambleAnswer(answer): Array<{ index: number, char: string, locked: boolean }>`
  - `export function createModeState(gameMode, question, pendingReveals = 0): object`
  - `export function applyCharacterReveal(gameMode, question, modeState, count = 1): { revealedCount: number, modeState: object }`
  - `export function matchWordComment(gameMode, question, comment): { empty: boolean, correct: boolean, normalized: string }`
  - `export function sanitizeQuestionForClient(gameMode, question, modeState, isReveal): object`
- Produces in `server/gameEngine.js`:
  - `GameEngine` tracks `this.pendingLetterReveals`, `this.modeState`, `this._lastAutoRevealAt`.
  - Emits `'mode_progress'` event `{ gameMode, modeState }` when characters reveal via auto-reveal, likes, or gifts.
  - `getPublicState()` includes `gameMode`, `modeState` (sanitized), and `pendingLetterReveals`.

- [ ] **Step 1: Write failing tests in `tests/gameModes.test.js` and `tests/gameEngine.test.js`**

Cover:
- **Normalization & edge inputs (Review Focus #1 & #2):**
  - `normalizeVietnamese('Học hành!!') === 'hoc hanh'` and `normalizeVietnamese('Đà Nẵng') === 'da nang'`.
  - `normalizeEnglish('  Patient! ') === 'patient'`.
  - `scrambleAnswer('AA')` and `scrambleAnswer('A')` terminate cleanly without infinite loop; `scrambleAnswer('HẢI CẨU')` produces a different order than `'HẢI CẨU'`.
  - `matchWordComment('word_scramble', q, '🔥🔥 ... ')` returns `{ empty: true, correct: false }`.
- **Single attempt per player & anti-copy:**
  - In `word_scramble`, `vi_to_en`, and `hidden_word`, an emoji-only/punctuation-only comment does NOT lock the player out.
  - First non-empty wrong word comment locks `userId` in `this.answers` with `correct: false`, breaks streak at `REVEAL`, and ignores a subsequent correct comment from the same `userId`.
  - First correct comment locks `userId` with `correct: true` and awards speed + streak + gift multiplier points.
- **`vi_to_en` synonyms & no upfront blank boxes:**
  - `createModeState('vi_to_en', q)` has `sampleHint: null` and `sanitizeQuestionForClient` omits `acceptedAnswers` during `QUESTION`.
  - Any item in `acceptedAnswers` scores as correct even after `sampleHint` reveals letters from `acceptedAnswers[0]`.
- **Unbundled 1-to-1 likes & gifts + `pendingLetterReveals` cap (Review Focus #3):**
  - `word_scramble` / `vi_to_en` / `hidden_word`: Small Gift (`< giftMediumDiamonds`) reveals 1 char (no `x2` multiplier); Medium Gift grants `x3` only (no `+5s` time extension); Large Gift grants `x5` only (no `streakShield`).
  - Sending Small Gifts during `LOBBY` / `LEADERBOARD` / `INTERMISSION` increments `pendingLetterReveals` and applies them on `_beginQuestion`, capped strictly at `nonSpaceCount - 1` so ≥ 1 character remains unrevealed during `QUESTION`.
- **`hidden_word` auto-reveal & public state confidentiality:**
  - `advance(4000)` flips 1 character in `hidden_word`, stopping when 1 character remains unrevealed; `getPublicState()` during `QUESTION` never includes raw `answer` or `acceptedAnswers`, and reveals them on `REVEAL`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/gameModes.test.js tests/gameEngine.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `server/gameModes.js`**

Implement normalization (`NFD` + `đ -> d` + punctuation strip), Fisher-Yates scramble with single/uniform-character fast exit, initial `modeState` construction, bounded `applyCharacterReveal` (always preserving ≥ 1 unrevealed char), `matchWordComment`, and `sanitizeQuestionForClient`.

- [ ] **Step 4: Update `server/gameEngine.js`**

Wire `gameModes.js` into `_startNextQuestion`, `_beginQuestion`, `tick` (`hidden_word` auto-reveal), `_enterReveal`, `handleComment`, `handleLike`, `handleGift` (`pendingLetterReveals` + 1-to-1 perks), `_enterIntermission` / `_maybeEmitRandomMatchLine` (reading `audio.modeLines[gameMode]`), `resetMatch`, `stop`, and `getPublicState`. Keep all existing `quiz` behavior intact.

- [ ] **Step 5: Run tests to verify pass**

Run: `node --test tests/gameModes.test.js tests/gameEngine.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add server/gameModes.js server/gameEngine.js tests/gameModes.test.js tests/gameEngine.test.js
git commit -m "feat: implement word game modes, 1-attempt matching, and 1-to-1 helpers in GameEngine"
```

---

### Task 4: Server API, Mode-Switch Guard, Starter Seed & Bot Crowd Support

**Files:**
- Modify: `server/index.js:218-588`
- Modify: `tests/server.test.js`

**Interfaces:**
- Consumes: `engine.on('mode_progress', ...)`, `questionStore.getCategories(gameMode)`, `getStarterQuestions(gameMode)`
- Produces in `server/index.js`:
  - WS broadcast `{ type: 'mode_progress', data }`
  - `PUT /api/settings` returns `409` `{ error }` if `req.body.gameMode` differs from current `gameMode` while `engine.running && !['IDLE', 'LOBBY'].includes(engine.phase)`; on allowed change, resets/syncs `engine` if in `LOBBY`/`IDLE`.
  - `POST /api/questions/seed` body `{ gameMode }` imports missing starter questions via `questionStore.importJson` and returns `{ added, skipped, totalForMode }`.
  - `GET /api/state` and `GET /api/questions` include per-mode category/count info cleanly while preserving existing fields.

- [ ] **Step 1: Write failing tests in `tests/server.test.js`**

Test:
1. `PUT /api/settings` switching `gameMode` succeeds in `IDLE`/`LOBBY` and rejects with HTTP `409` while `QUESTION` is running (Review Focus #4).
2. `POST /api/questions/seed` adds starter questions for `word_scramble`, `vi_to_en`, and `hidden_word` without duplicating if called twice.
3. Bot crowd / `/api/simulate` comment handling works cleanly in a word mode without throwing.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/server.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement updates in `server/index.js`**

Forward `engine.on('mode_progress')` to WS broadcast, add `PUT /api/settings` mid-match `gameMode` guard, add `POST /api/questions/seed`, update `GET /api/state` `categories` to reflect active `settings.gameMode` (plus `categoriesByMode`), and update bot crowd answering for word modes.

- [ ] **Step 4: Run all server tests to verify pass**

Run: `npm test`
Expected: PASS across all test files.

- [ ] **Step 5: Commit**

```bash
git add server/index.js tests/server.test.js
git commit -m "feat: wire multi-mode API guard, starter seed endpoint, and word-mode bots"
```

---

### Task 5: Per-Mode Stage UI Components & `PlayStage.jsx` Integration

**Files:**
- Create: `src/components/modes/modeTheme.js`
- Create: `src/components/modes/QuizView.jsx`
- Create: `src/components/modes/ScrambleView.jsx`
- Create: `src/components/modes/TranslateView.jsx`
- Create: `src/components/modes/HiddenWordView.jsx`
- Modify: `src/pages/PlayStage.jsx:120-1430`

**Interfaces:**
- Consumes: `game.gameMode`, `game.question`, `game.modeState`, `game.revealStats`, WS event `mode_progress`.
- Produces: Distinct customizable visual components (`QUESTION` and `REVEAL` views) for all 4 modes + mode-accurate `GiftGuideCard` and `LobbyScreen` rules (showing *"Mở 1 ký tự"* / *"x3 điểm"* / *"x5 điểm"* for word modes instead of `50/50` / `Khiên`).

- [ ] **Step 1: Create `src/components/modes/modeTheme.js`**

Define per-mode label, icon/badge, accent palette, and 1-to-1 `GiftGuideCard` & `LobbyScreen` descriptor rows for `quiz`, `word_scramble`, `vi_to_en`, and `hidden_word`.

- [ ] **Step 2: Extract `QuizView.jsx` from `PlayStage.jsx`**

Move the existing 4-option `QUESTION` and `REVEAL` center card markup (including `eliminatedIndices`, `feed` avatars, and `fastestCorrect` summary) into `QuizView.jsx` without altering its visual layout.

- [ ] **Step 3: Create `ScrambleView.jsx`, `TranslateView.jsx`, and `HiddenWordView.jsx`**

- `ScrambleView.jsx`: renders shuffled letter tiles (`scrambledChars`), locked answer-slot bar (`answerSlots`), optional `hint` pill, and full accented answer + `fastestCorrect` on `REVEAL`.
- `TranslateView.jsx`: renders Vietnamese prompt (`promptVi`) + `partOfSpeech` pill (no blank length boxes upfront!), optional *"Gợi ý 1 cách dịch"* bar (`sampleHint`) when unlocked, and full accepted English synonyms list + `fastestCorrect` on `REVEAL`.
- `HiddenWordView.jsx`: renders 3D flip letter tiles (`tiles`) with clear space separators, optional `hint` pill, and full answer + `fastestCorrect` on `REVEAL`.

- [ ] **Step 4: Wire mode views, `mode_progress` listener, and dynamic `GiftGuideCard` / `LobbyScreen` in `src/pages/PlayStage.jsx`**

Subscribe to `mode_progress` in the WebSocket handler (`setGame(g => g ? { ...g, modeState: msg.data.modeState } : g)`), pass `gameMode` to `GiftGuideCard` & `LobbyScreen`, and render the active mode view in `isQuestion` / `isReveal`.

- [ ] **Step 5: Verify frontend build passes**

Run: `npm run build`
Expected: Vite production build succeeds with zero errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/modes/ src/pages/PlayStage.jsx
git commit -m "feat: add customizable per-mode stage views and dynamic reward guides"
```

---

### Task 6: Admin Mode Selector, Per-Mode Question Manager & Voice Editor

**Files:**
- Modify: `src/pages/AdminPage.jsx`

**Interfaces:**
- Consumes: `settings.gameMode`, `settings.hiddenRevealIntervalSec`, `settings.audio.modeLines`, `POST /api/questions/seed`, `PUT /api/settings`, `POST/PUT/DELETE /api/questions`.

- [ ] **Step 1: Add Game Mode Selector & `hiddenRevealIntervalSec` in `AdminPage.jsx`**

Add a clear 4-card/radio mode selector (`Trắc nghiệm A/B/C/D`, `Sắp xếp từ`, `Dịch Việt → Anh`, `Lật ô chữ`) at the top of Game Settings. Disable mode switching with a clear Vietnamese hint while a match is mid-round (`game?.running && !['IDLE', 'LOBBY'].includes(game?.phase)`), and display the `hiddenRevealIntervalSec` input when `hidden_word` is selected.

- [ ] **Step 2: Update Question Bank Tab for all 4 `type`s + "Nạp bộ mẫu" button**

Add mode filter tabs (`quiz`, `word_scramble`, `vi_to_en`, `hidden_word`), render mode-appropriate create/edit fields (`answer` + `hint` for `word_scramble`/`hidden_word`; `promptVi` + `partOfSpeech` + `acceptedAnswers` comma/line input for `vi_to_en`), update CSV/JSON import helper text, and add a "Nạp bộ mẫu" button calling `POST /api/questions/seed`.

- [ ] **Step 3: Update Voice Lines Editor to edit `audio.modeLines[editingVoiceMode]`**

Allow admin to switch mode tab inside the Voice section to customize `intermissionLines` and `randomMatchLines` per game mode, and update the default `voiceTestText` example cleanly.

- [ ] **Step 4: Run full test suite and production build**

Run: `npm test && npm run build`
Expected: All unit/integration tests pass and `vite build` succeeds cleanly.

- [ ] **Step 5: Commit**

```bash
git add src/pages/AdminPage.jsx
git commit -m "feat: add Admin mode selector, per-mode question manager, and voice line editor"
```

---

## Self-Review Notes

- **Spec coverage:** Every section (5.1–5.7) maps directly to Tasks 1–6: settings/voice lines (Task 1), question schema/store/seed (Task 2), engine/matching/1-to-1 helpers/off-round queue/auto-reveal (Task 3), server API/guards/bots (Task 4), per-mode stage views & dynamic guides (Task 5), admin UI (Task 6).
- **Type consistency:** `gameMode` values (`'quiz'`, `'word_scramble'`, `'vi_to_en'`, `'hidden_word'`), `hiddenRevealIntervalSec`, `pendingLetterReveals`, `mode_progress`, `audio.modeLines`, `normalizeVietnamese`, `normalizeEnglish`, `sanitizeQuestionForClient` match across tasks.
- **Review Focus coverage:** All 5 edge cases are explicitly pinned to test steps in Tasks 1, 3, and 4.
