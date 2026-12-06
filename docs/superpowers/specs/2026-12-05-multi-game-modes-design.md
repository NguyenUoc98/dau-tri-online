# Multi-Game Modes & Gift-Helper Design

**Date:** 2026-12-05
**Status:** Ready for user approval (builder check resolved)

## 1. Intent & Why

Currently the livestream application supports a single game loop (`quiz`: 4-option multiple choice `A/B/C/D`), where viewer likes unlock `50/50` and gifts grant bundled perks (`x2`, `x3 + 5s`, `x5 + streak shield`).

To keep livestreams fresh and drive higher chat & gift engagement, the host wants to expand into **separate standalone game modes** that the admin selects before going live:
1. **Trắc nghiệm A/B/C/D (`quiz`)** — existing mode, preserved as-is.
2. **Sắp xếp từ (`word_scramble`)** — letters of a target keyword are shuffled; viewers comment the correct word.
3. **Dịch Việt → Anh (`vi_to_en`)** — a Vietnamese word/phrase is displayed without revealing character count (to support synonyms); viewers comment any valid English translation.
4. **Lật ô chữ / Đoán từ ẩn (`hidden_word`)** — a word is hidden behind blank tiles (`_ _ _ _ _`) and characters reveal gradually over time or via viewer interactions.

Each new game mode must use **clean, unbundled 1-to-1 gift/like perks** (one interaction = one clear effect) focused on **revealing/unlocking characters** or **multiplying points**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Allow the admin to select **one active `gameMode`** before starting a livestream match (`quiz`, `word_scramble`, `vi_to_en`, `hidden_word`).
- Reuse the core match lifecycle (`LOBBY → SPIN → QUESTION → REVEAL → LEADERBOARD → PODIUM → INTERMISSION`), TikTok Live adapter, bot crowd scaling, TTS voice system, Hall of Fame, and audio engine.
- Provide dedicated, independently customizable stage UI views (`QUESTION` and `REVEAL`) and themes for each game mode inside `PlayStage.jsx`.
- Keep full timer countdown (`questionDurationSec`) in all modes with speed-based + streak + gift-multiplier scoring.
- Preserve backward compatibility with existing `data/questions.json` (18k+ lines, treated as `type: 'quiz'` when `type` is omitted) and `tiktokSafeMode`.

### Non-Goals
- Mixing multiple game modes within the same match via the spin wheel (the spin wheel continues spinning *categories* filtered to the active `gameMode`).
- Early round termination or Top-N cap when someone answers correctly.
- Sabotage/screen-blur effects or team vs. team modes (can be added later).

### Anti-Goals
- **Do NOT bundle multiple perks into one gift tier** in the new word modes (e.g., no `x3 + 5s`, no `x5 + shield`).
- **Do NOT display fixed blank character boxes (`_ _ _ _`) upfront in `vi_to_en`**, because valid English synonyms have different lengths.

---

## 3. Constraints

- **Tech stack:** Node.js ESM backend (`server/`), React 18 + Vite + Tailwind CSS + Framer Motion frontend (`src/`), `node --test` test suite (`tests/`).
- **TikTok Safe Mode (`tiktokSafeMode`):** When enabled, TTS (`server/voiceLines.js`) continues using generic thank-you lines without explicitly announcing gift-for-points exchanges, while visual overlays and scoring effects still apply.
- **Answer confidentiality:** `GameEngine.getPublicState()` must never expose the unmasked `answer` or `acceptedAnswers` to clients during `QUESTION` phase; only sanitized display state (scrambled tiles, revealed positions/characters, optional sample hint) is sent until `REVEAL`.
- **Moderation & TTS safety:** Maintain `maskBanned()` and `speakableName()` from `server/textFilter.js` for all player names and displayed content.

---

## 4. Architectural Approaches Considered

### Approach A (Chosen): Single `GameEngine` Lifecycle + Mode Handlers & Per-Mode Stage Views
- Keep one `GameEngine` managing phases, timers, players, streaks, multipliers, likes, gifts, TTS, and leaderboards.
- Extract mode-specific rules (question sanitization, comment matching, character-reveal progression, like/gift perk execution, reveal stats/voice lines) into clean **mode handlers** (`server/gameModes.js`) keyed by `gameMode`.
- Keep `PlayStage.jsx` as the outer broadcast shell (background, frame, timer bar, lobby, spin wheel, gift toasts, leaderboard, podium) and render a **mode-specific component** (`QuizView`, `ScrambleView`, `TranslateView`, `HiddenWordView`) for the center `QUESTION` and `REVEAL` stage, each supporting custom layout, animations, and color tokens.
- **Trade-off:** Avoids duplicating TikTok connection, bot scaling, audio/TTS, and podium logic 4× while giving each game complete visual freedom in its own stage component. Requires keeping the public `question` / `modeState` payload cleanly structured per mode.

### Approach B (Rejected): 4 Separate Engines & 4 Separate Stage Pages
- Build 4 independent engines (`QuizEngine`, `ScrambleEngine`, `TranslateEngine`, `HiddenWordEngine`) and 4 full-page stage routes.
- **Trade-off:** Maximum isolation, but forces duplicating or extracting all lobby, TikTok, bot, TTS, Hall of Fame, audio, and WS state plumbing across 4 engines — high maintenance cost and bug drift.

---

## 5. Detailed Design

### 5.1 Settings & Mode Selection (`server/settingsStore.js`, `src/pages/AdminPage.jsx`)
- Add `gameMode` to `DEFAULT_SETTINGS`: `'quiz' | 'word_scramble' | 'vi_to_en' | 'hidden_word'` (default `'quiz'`).
- Add `hiddenRevealIntervalSec` (number, default `4`, clamped `1..30`) for `hidden_word` auto-reveal cadence *(Call made: configurable in `settingsStore`, default `4`s)*.
- **Per-mode MC voice lines (`audio.modeLines`):**
  - Store `intermissionLines` and `randomMatchLines` **per `gameMode`** inside `settings.audio.modeLines[gameMode]` (falling back cleanly from legacy top-level `audio.intermissionLines` / `audio.randomMatchLines` into `quiz` during normalization/migration of `data/settings.json`).
  - Provide tailored default Vietnamese MC lines for `word_scramble`, `vi_to_en`, and `hidden_word` (never referencing `A/B/C/D`, `50/50`, or `khiên giữ chuỗi` in non-`quiz` modes), editable per mode in `AdminPage.jsx`.
- **Switching mode in Admin:**
  - Admin selects `gameMode` in `AdminPage.jsx` before starting a match (or while `IDLE`/`LOBBY`).
  - Changing `gameMode` while a match is actively running is blocked unless admin clicks Stop or confirms Reset Match *(Call made: prevents mixed-mode leaderboards)*.
  - `questionStore` filters categories and draws questions matching `settings.gameMode`. If no questions exist for the selected `gameMode`, `GameEngine` stays `IDLE` and Admin displays a clear prompt to add/import questions for that mode.

### 5.2 Question Schema & Store (`server/questionStore.js`)
Every question in `data/questions.json` has `type` (default `'quiz'` when missing):

1. **`quiz`** *(unchanged)*:
   ```json
   { "id": "q-001", "type": "quiz", "category": "Kiến thức chung", "question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0 }
   ```
2. **`word_scramble`**:
   ```json
   { "id": "ws-001", "type": "word_scramble", "category": "Động vật", "answer": "HẢI CẨU", "hint": "Sống ở biển lạnh" }
   ```
   - `answer`: non-empty string (2–40 chars). `hint` is optional short context.
3. **`vi_to_en`**:
   ```json
   { "id": "ve-001", "type": "vi_to_en", "category": "Giao tiếp", "promptVi": "Kiên nhẫn", "partOfSpeech": "adj/n", "acceptedAnswers": ["patient", "patience"] }
   ```
   - `promptVi`: non-empty string. `partOfSpeech`: optional. `acceptedAnswers`: non-empty array of valid English strings (`acceptedAnswers[0]` acts as the sample word when a letter-hint perk triggers).
4. **`hidden_word`**:
   ```json
   { "id": "hw-001", "type": "hidden_word", "category": "Ẩm thực", "answer": "PHỞ BÒ", "hint": "Món nước nổi tiếng của Việt Nam" }
   ```
   - `answer`: non-empty string (2–40 chars). `hint`: optional.

- `QuestionStore` methods (`getCategories(gameMode)`, `availableCategories(enabledCategories, gameMode)`, `nextQuestion(enabledCategories, preferredCategory, excludeIds, gameMode)`) filter by `q.type === gameMode` (treating missing `q.type` as `'quiz'`).
- Existing `validateQuestion(raw)` dispatches by `raw.type || 'quiz'`.
- `AdminPage.jsx` question tab adds a mode filter/sub-tab, mode-appropriate create/edit form fields, and JSON/CSV import examples per mode. Also provide a small built-in starter pack (e.g., 10–15 sample questions per new mode via a seed file or "Nạp bộ mẫu" button in Admin) so the user can test each new mode immediately.

### 5.3 Comment Matching & Scoring (`server/gameEngine.js`, `server/gameModes.js`)
- **Full-timer round:** Every `QUESTION` phase runs the full `questionDurationSec` (plus any `quiz` +5s extension if in `quiz` mode).
- **Word matching rules:**
  - `normalizeVietnamese(text)`: Unicode NFC → lowercase → `đ/Đ → d` → NFD strip combining marks → remove non-alphanumeric except spaces → collapse spaces & trim.
  - `normalizeEnglish(text)`: lowercase → strip punctuation (`.,!?'"()[]{}`) → collapse spaces & trim.
  - `word_scramble` & `hidden_word`: match using `normalizeVietnamese(comment) === normalizeVietnamese(answer)`. *(Call made: accent-insensitive fallback so mobile TikTok viewers typing without diacritics still score; exact accented form is shown on screen and on reveal.)*
  - `vi_to_en`: match if `normalizeEnglish(comment)` equals `normalizeEnglish(a)` for any `a` in `acceptedAnswers`.
- **Single attempt per player per round (anti-copy / anti-streak-abuse):**
  - Across **all** modes (`quiz`, `word_scramble`, `vi_to_en`, `hidden_word`), each viewer gets **1 comment attempt per question**.
  - On a viewer's first non-empty comment during `QUESTION` (after `parseAnswer` check in `quiz`, or any non-empty normalized word/phrase in the 3 word modes), `GameEngine` records their entry in `this.answers` with `correct: boolean`, `answeredAt`, and `remainingMs`, then ignores all subsequent comments from that `userId` for the rest of the question.
  - A wrong first comment locks the player out for that question and breaks their streak at `REVEAL` (unless they hold a `streakShield` from `quiz`), preventing viewers from guessing randomly and later copying someone else's correct answer in chat to keep their streak.
  - Scoring formula for correct answers remains identical: `baseAndSpeed (500..1000) * streakMultiplier (1..1.5) * giftMultiplier * (botScoreFactor if bot)`.
  - At `REVEAL`: players who answered wrong or did not answer lose their streak. `revealStats` includes `totalAnswers`, `correctCount`, `fastestCorrect` (top 3), and `correctAnswerDisplay` (plus `acceptedAnswers` for `vi_to_en`).

### 5.4 Mode-Specific Mechanics & 1-to-1 Gift/Like Helpers

Every gift tier or like target in the 3 new modes performs **exactly one action** (no bundling):

| Mode | Like Target (`likeTarget`) | Small Gift (`< giftMediumDiamonds`) | Medium Gift (`>= giftMediumDiamonds`) | Large Gift (`>= giftLargeDiamonds`) |
|---|---|---|---|---|
| **`quiz`** *(existing)* | `50/50` (eliminate 2 wrong options) | `x2` points (personal) | `x3` points + `+5s` (existing) | `x5` points + `streakShield` (existing) |
| **`word_scramble`** | Lock **1 character** into its correct answer slot (once per question) | Lock **1 unrevealed character** into its correct answer slot (room-wide) | **`x3` points** (personal, no time bonus) | **`x5` points** (personal, no shield) |
| **`vi_to_en`** | Reveal **1-letter sample hint** from `acceptedAnswers[0]` (e.g. `P _ _ _ _ _ _`) without limiting synonyms (once per question) | Reveal **1 additional letter** in the sample hint from `acceptedAnswers[0]` (room-wide) | **`x3` points** (personal) | **`x5` points** (personal) |
| **`hidden_word`** | Flip **1 unrevealed character** immediately (once per question) | Flip **1 unrevealed character** immediately (room-wide) | **`x3` points** (personal) | **`x5` points** (personal) |

**Off-round Small Gifts & Character state details per mode:**
- **Cross-phase Small Gift queue (`pendingLetterReveals`):** In the 3 word modes, if a Small Gift (`< giftMediumDiamonds`) arrives outside `QUESTION` phase (during `LOBBY`, `SPIN`, `REVEAL`, `LEADERBOARD`, `PODIUM`, or `INTERMISSION`), `GameEngine` increments `pendingLetterReveals` (and announces *"Mở sẵn 1 ký tự ở câu sắp tới!"* when `tiktokSafeMode` is off). At the start of `_beginQuestion`, up to `pendingLetterReveals` characters are revealed/locked immediately (while always keeping ≥ 1 character unrevealed so the question isn't auto-solved before it starts), then `pendingLetterReveals` is cleared. On `resetMatch()` / `PODIUM → new match`, `pendingLetterReveals` carries over into question 1 just like `nextQuestionMultipliers` (and clears on `stop()` or mode switch).
- **`word_scramble`**:
  - On question start, non-space characters of `answer` are shuffled (guaranteed different order from the original if length ≥ 2 and ≥ 2 distinct chars) into `scrambledChars: Array<{ index, char, locked }>`, while spaces define word boundaries if shown or are omitted from tiles and restored in the locked-answer slots (`answerSlots`: array of `{ isSpace, char: revealed ? actualChar : null }`).
  - When a character is locked (by Like, queued Small Gift, or in-round Small Gift), pick the next unrevealed non-space slot (preferring first/last or random unrevealed slot) → reveal it in `answerSlots` and mark one matching tile in `scrambledChars` as `locked: true`.
  - Always keep at least 1 unrevealed character during `QUESTION` (if all but 1 are revealed, additional Small Gifts still thank the donor cleanly without revealing the final letter).
- **`vi_to_en`**:
  - On question start, `sampleHint` is `null` (no blank boxes shown!).
  - When `likeTarget` or Small Gift triggers for the first time (including queued `pendingLetterReveals`), initialize `sampleHint` from `acceptedAnswers[0]` with 1 letter revealed (index 0) and remaining letters masked (`_`). Each subsequent Small Gift reveals 1 more letter of `acceptedAnswers[0]` (leaving at least 1 hidden letter). UI labels it clearly as *"Gợi ý 1 cách dịch"* so viewers know synonyms remain valid.
- **`hidden_word`**:
  - On question start, build `tiles` from `answer` (`isSpace` true for spaces, false for characters; `revealed: false`).
  - Auto-reveal timer in `tick()`: every `hiddenRevealIntervalSec * 1000` ms while unrevealed characters > 1 (keep at least 1 character hidden until `REVEAL`), automatically flip 1 random unrevealed character and emit `mode_progress` / `state` update.
  - Like Target (once), queued Small Gifts, and each in-round Small Gift immediately flip 1 random unrevealed character (still keeping ≥ 1 character hidden until `REVEAL`) and emit an update.

### 5.5 TTS & Voice Lines (`server/voiceLines.js`)
- Add `buildWordRevealLine(gameMode, correctText)` so TTS announces the word answer naturally without saying `"phương án A/B/C/D"`.
- Add `buildLetterRevealLine(gameMode)` (e.g., `"Một chữ cái gợi ý vừa được mở ra!"`).
- Keep `buildGiftLine` respecting `tiktokSafeMode` (generic thank-you when `safeMode` is true; exact single `effectText` such as `"Mở 1 chữ cái!"`, `"Nhân x3 điểm!"`, `"Nhân x5 điểm!"` when `safeMode` is false).

### 5.6 Bot Simulation (`server/index.js`)
- Update bot crowd answer generator inside `QUESTION` phase:
  - When `gameMode === 'quiz'`, keep existing random/smart `A/B/C/D` behavior.
  - When `gameMode` is a word mode, smart bots (`Math.random() < 0.5`) comment `answer` (or `acceptedAnswers[0]` for `vi_to_en`); non-smart bots can skip or post a realistic wrong guess so `totalAnswers` vs `correctCount` looks natural.
  - Bot likes & gifts work identically across all modes.

### 5.7 Frontend Stage Views (`src/pages/PlayStage.jsx` + `src/components/modes/`)
- Extract `QUESTION` and `REVEAL` center content out of `PlayStage.jsx` into 4 dedicated components under `src/components/modes/`:
  - `QuizView.jsx` (existing 4-option grid & bar chart)
  - `ScrambleView.jsx` (interactive shuffled letter tiles + word-slot bar that animates locked letters into place + optional hint badge)
  - `TranslateView.jsx` (prominent Vietnamese prompt card + part-of-speech pill + optional sample-word hint strip + reveal card showing all accepted English synonyms)
  - `HiddenWordView.jsx` (3D flip letter tiles with space separators + progress/reveal pulse + hint badge)
- Support per-mode visual theme configuration (accent colors, header mode badge, optional `ArenaBackground` palette override) so each game looks visually distinct while sharing `StageFrame`, countdown bar, `feed` avatars below, `gift_event` toasts, `LEADERBOARD`, and `PODIUM`.
- Update `GiftGuideCard` and `LobbyScreen` in `PlayStage.jsx` to dynamically display the active `gameMode`'s exact 1-to-1 like/gift rules (e.g., *"Quà nhỏ: Mở sẵn 1 ký tự"* instead of `x2` / `+5s` / `Khiên` when in a word mode).

---

## 6. What's Left to the Builder

- Exact Tailwind/Framer Motion animations, typography sizing, and color palettes for `ScrambleView`, `TranslateView`, and `HiddenWordView`.
- Exact starter sample questions JSON/seed content (10–15 curated items per new mode) and CSV column format for importing `word_scramble`, `vi_to_en`, and `hidden_word`.
- Exact WebSocket/state event granularity (e.g., emitting `mode_progress` or `state` when a letter flips in `hidden_word` / `word_scramble` / `vi_to_en`).
- Unit and integration tests in `tests/` covering `questionStore`, `gameEngine` (word normalization, synonym matching, auto-reveal, unbundled gifts, answer non-leakage in `getPublicState`), `voiceLines`, and `server` bot simulation.
