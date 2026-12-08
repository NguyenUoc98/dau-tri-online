import { EventEmitter } from 'node:events';
import { maskBanned, speakableName, GiftThanker } from './textFilter.js';
import {
  buildRevealLine,
  buildWordRevealLine,
  buildLetterRevealLine,
  buildLeaderboardLine,
  buildPodiumLine,
  buildFiftyFiftyLine,
  buildGiftLine,
  buildLobbyStartLine,
  buildIntermissionLine,
  buildJoinLine,
  buildModeAnnounceLine,
  pickCustomLine
} from './voiceLines.js';
import {
  createModeState,
  applyCharacterReveal,
  revealAllModeState,
  matchWordComment,
  sanitizeQuestionForClient,
  computeQuestionDurationSec,
  computeHiddenRevealIntervalMs
} from './gameModes.js';

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function parseAnswer(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.trim().replace(/^[!?.:,;()[\]"'~`#*\s]+/, '').toUpperCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^([ABCD1234])(?=$|[\s!?.:,;)(\]…\-_/])/);
  if (!match) return null;
  const token = match[1];
  if (token === 'A' || token === '1') return 0;
  if (token === 'B' || token === '2') return 1;
  if (token === 'C' || token === '3') return 2;
  if (token === 'D' || token === '4') return 3;
  return null;
}

const LOBBY_COUNTDOWN_MS = 5000;
// Bot khán giả tự động (userId 'bot-…') chỉ để phòng trông sôi động: điểm bị thu nhỏ
// để người chơi thật luôn có cơ hội vượt lên và thấy tên mình trên bảng xếp hạng.
// Mỗi bot có "trình độ" cố định 45–85% (tính từ userId) → bảng điểm trông tự nhiên:
// người thật vào sau phải trả lời đúng vài câu mới leo lên top, không nhảy lên hạng 1 ngay.
// Việc người thật luôn thấy tên mình do getLeaderboard({ ensureReal }) đảm nhận.
export function botScoreFactor(id) {
  let h = 2166136261;
  for (const ch of String(id || '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return 0.45 + ((h >>> 0) % 1000) / 1000 * 0.4;
}
export const isBotId = (id) => /^bot-/.test(String(id || ''));

export class GameEngine extends EventEmitter {
  constructor(questionStore, settingsStore, options = {}) {
    super();
    this.questionStore = questionStore;
    this.settingsStore = settingsStore;
    this.nowFn = options.nowFn || (() => Date.now());
    this.autoTick = options.autoTick !== false;
    this.tickIntervalMs = options.tickIntervalMs || 250;

    this.running = false;
    this.paused = false;
    this.pausedRemainingMs = 0;
    this._timer = null;

    this.matchNumber = 1;
    this.questionNumber = 0;
    this.phase = 'IDLE'; // IDLE | LOBBY | SPIN | ANNOUNCE | QUESTION | REVEAL | LEADERBOARD | PODIUM
    // live = đang kết nối TikTok → số người lấy theo số người xem thực tế (giảm khi có người rời live)
    // auto = đếm ngược do đủ người (không phải admin bấm) → huỷ được nếu số người tụt dưới mốc
    this.lobby = { viewers: 0, live: false, joined: new Map(), counting: false, auto: false };
    this.spin = null;
    this.announce = null;
    this._pendingQuestion = null;
    this.phaseStartedAt = 0;
    this.phaseEndsAt = 0;
    this.questionTotalMs = 20_000;

    this.currentQuestion = null;
    this.modeState = null;
    this.pendingLetterReveals = 0;
    this.pendingRoseHelp = false;
    this.matchQuestionOffset = 0;
    this._lastAutoRevealAt = 0;
    this._hiddenRevealIntervalMs = 10_000;
    this.likeMilestonesTriggered = 0;
    this.likeRevealedCount = 0;
    this._lastLikeRevealVoiceAt = 0;
    this._pausedAt = 0;
    this.matchUsedQuestionIds = new Set();
    this.answers = new Map();
    this._answerGraceUntil = 0;
    this._revealStreakSnapshots = new Map();
    this._revealFastestCorrect = [];
    this.likes = 0;
    this.fiftyFiftyTriggered = false;
    this.eliminatedIndices = [];
    this.timeExtendedThisQuestion = false;

    this.players = new Map();
    this.matchWinners = new Map();
    this.currentQuestionMultipliers = new Map();
    this.nextQuestionMultipliers = new Map();
    this.lastRevealStats = null;

    this._voiceSeq = 0;
    this._lastJoinVoiceAt = -Infinity;
    this._pendingJoins = [];
    this._announcedUserIds = new Set();
    this._giftThanker = new GiftThanker(30_000, 10);
    this._lastLeaderId = null;
    this._prevRanks = new Map();
    this._boardBefore = new Map();
    this._boardNow = new Map();
    this._prevTop3 = [];
    this._questionsUntilRandomLine = null;
    this._intermissionMidSpoken = false;
  }

  _now() {
    return this.nowFn();
  }

  _ttsLevel() {
    const audio = this.settingsStore.get().audio || {};
    if (audio.ttsEnabled === false) return 'off';
    return audio.ttsLevel || 'normal';
  }

  _emitVoice(text, priority = 'medium', category = 'general') {
    const level = this._ttsLevel();
    if (level === 'off' || !text) return;
    if (level === 'low' && (category === 'join' || category === 'reveal')) return;
    this._voiceSeq += 1;
    this.emit('voice_announce', {
      id: `v-${this._voiceSeq}`,
      text,
      priority,
      category,
      timestamp: this._now()
    });
  }

  _ensurePlayer(userId, nickname, avatar = '') {
    const id = String(userId || nickname || 'anonymous');
    const safeDisplay = maskBanned(nickname || 'Người chơi');
    let player = this.players.get(id);
    if (!player) {
      player = {
        userId: id,
        nickname: safeDisplay,
        avatar: String(avatar || ''),
        score: 0,
        streak: 0,
        brokenStreak: 0,
        streakShields: 0,
        lastDelta: 0,
        correctCount: 0,
        isBot: isBotId(id)
      };
      this.players.set(id, player);
    } else {
      if (nickname) player.nickname = safeDisplay;
      if (avatar) player.avatar = String(avatar);
    }
    return player;
  }

  getActiveMultiplier(userId) {
    return this.currentQuestionMultipliers.get(String(userId)) || 1;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    if (this.settingsStore.get().lobbyEnabled) {
      this._enterLobby();
    } else {
      this._startNextQuestion();
    }
    if (this.autoTick) {
      this._timer = setInterval(() => this.tick(), this.tickIntervalMs);
    }
  }

  stop() {
    this.running = false;
    this.pendingLetterReveals = 0;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  clearPendingModePerks() {
    this.pendingLetterReveals = 0;
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    this._pausedAt = this._now();
    this.pausedRemainingMs = Math.max(0, this.phaseEndsAt - this._pausedAt);
    this.emit('state', this.getPublicState());
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    const now = this._now();
    if (this._pausedAt > 0) {
      const pausedMs = Math.max(0, now - this._pausedAt);
      this._lastAutoRevealAt += pausedMs;
      if (this._answerGraceUntil > 0) this._answerGraceUntil += pausedMs;
      this._pausedAt = 0;
    }
    if (this.phase === 'LOBBY' && !this.lobby.counting) {
      this._checkLobbyReady();
      this.emit('state', this.getPublicState());
      return;
    }
    this.phaseEndsAt = now + this.pausedRemainingMs;
    this.emit('state', this.getPublicState());
  }

  skipPhase() {
    if (!this.running) return;
    this.paused = false;
    this._pausedAt = 0;
    if (this.phase === 'IDLE' || this.phase === 'LOBBY') {
      this.lobby.counting = false;
      this._startNextQuestion();
      return;
    }
    this._advancePhase();
  }

  // ---------- Màn chờ (LOBBY) ----------
  _enterLobby() {
    this.phase = 'LOBBY';
    this.spin = null;
    this.currentQuestion = null;
    this.modeState = null;
    this.lastRevealStats = null;
    this.lobby.joined.clear();
    this.lobby.counting = false;
    this.lobby.auto = false;
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = 0;
    this._checkLobbyReady();
    this.emit('state', this.getPublicState());
  }

  enterLobby() {
    if (!this.running) return;
    this.players.clear();
    this.matchUsedQuestionIds.clear();
    this.currentQuestionMultipliers.clear();
    this.nextQuestionMultipliers.clear();
    this._announcedUserIds.clear();
    this._lastLeaderId = null;
    this._prevRanks.clear();
    this._boardBefore = new Map();
    this._boardNow = new Map();
    this._prevTop3 = [];
    this._questionsUntilRandomLine = null;
    this.pendingLetterReveals = 0;
    this.pendingRoseHelp = false;
    this.matchQuestionOffset = 0;
    this.announce = null;
    this._pendingQuestion = null;
    this.questionNumber = 0;
    this.paused = false;
    this._pausedAt = 0;
    this._enterLobby();
  }

  _isSimulatedId(id) {
    return /^(bot-|sim-)/.test(String(id || ''));
  }

  /**
   * Khi đang kết nối TikTok: dùng số người xem thực tế (TikTok cập nhật cả khi có người rời)
   * cộng thêm các bot / người giả lập đang ở trong sảnh chờ (vì TikTok không đếm bot cục bộ).
   * Khi chưa kết nối (chỉ giả lập/bot): đếm số người đã vào phòng hoặc comment.
   */
  _lobbyPlayerCount() {
    if (!this.lobby.live) return this.lobby.joined.size;
    let simCount = 0;
    for (const id of this.lobby.joined.keys()) {
      if (this._isSimulatedId(id)) simCount += 1;
    }
    return this.lobby.viewers + simCount;
  }

  trimLobbyBots(maxBots = 0) {
    const limit = Math.max(0, Math.floor(Number(maxBots) || 0));
    const botIds = [...this.lobby.joined.keys()].filter(id => String(id).startsWith('bot-'));
    let changed = false;
    while (botIds.length > limit) {
      const removeId = botIds.pop();
      this.lobby.joined.delete(removeId);
      changed = true;
    }
    if (changed && this.phase === 'LOBBY') {
      const wasCounting = this.lobby.counting;
      this._checkLobbyReady();
      if (!wasCounting || !this.lobby.counting) {
        this.emit('state', this.getPublicState());
      }
    }
    return changed;
  }

  clearLobbyBots() {
    return this.trimLobbyBots(0);
  }

  _startLobbyCountdown() {
    if (this.phase !== 'LOBBY' || this.lobby.counting) return false;
    this.lobby.counting = true;
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + LOBBY_COUNTDOWN_MS;
    this._emitVoice(buildLobbyStartLine(), 'high', 'lobby');
    this.emit('state', this.getPublicState());
    return true;
  }

  startFromLobby() {
    if (!this.running || this.phase !== 'LOBBY') return false;
    this.paused = false;
    const started = this._startLobbyCountdown();
    if (started) this.lobby.auto = false; // admin bấm → không tự huỷ
    return started;
  }

  _checkLobbyReady() {
    if (this.phase !== 'LOBBY' || this.paused) return;
    const target = this.settingsStore.get().lobbyMinPlayers ?? 0;
    const enough = target > 0 && this._lobbyPlayerCount() >= target;
    if (!this.lobby.counting) {
      if (enough && this._startLobbyCountdown()) this.lobby.auto = true;
    } else if (this.lobby.auto && !enough) {
      // Có người rời live làm tụt dưới mốc → huỷ đếm ngược tự động, quay lại chờ
      this.lobby.counting = false;
      this.lobby.auto = false;
      this.phaseEndsAt = 0;
      this.emit('state', this.getPublicState());
    }
  }

  setViewerCount(count, live = true) {
    const n = Math.max(0, Math.round(Number(count) || 0));
    const isLive = Boolean(live);
    if (this.lobby.viewers === n && this.lobby.live === isLive) return;
    this.lobby.viewers = n;
    this.lobby.live = isLive;
    if (this.phase === 'LOBBY') {
      const wasCounting = this.lobby.counting;
      this._checkLobbyReady();
      if (!wasCounting && !this.lobby.counting) {
        this.emit('state', this.getPublicState());
      }
    }
  }

  _lobbyTouch(userId, nickname, avatar = '') {
    const id = String(userId || nickname || 'anon');
    const safeName = maskBanned(nickname || 'Người chơi');
    const prev = this.lobby.joined.get(id);
    this.lobby.joined.delete(id); // Move newest to end
    this.lobby.joined.set(id, {
      userId: id,
      nickname: safeName,
      avatar: String(avatar || prev?.avatar || ''),
      at: this._now()
    });
    const wasCounting = this.lobby.counting;
    this._checkLobbyReady();
    if (!wasCounting && !this.lobby.counting) {
      this.emit('state', this.getPublicState());
    }
  }

  tryResumeFromIdle() {
    if (this.running && this.phase === 'IDLE') {
      this._startNextQuestion();
    }
  }

  resetMatch() {
    this.players.clear();
    this.matchUsedQuestionIds.clear();
    this.currentQuestionMultipliers.clear();
    this.nextQuestionMultipliers.clear();
    this._announcedUserIds.clear();
    this._lastLeaderId = null;
    this._prevRanks.clear();
    this._boardBefore = new Map();
    this._boardNow = new Map();
    this._prevTop3 = [];
    this._questionsUntilRandomLine = null;
    this.lastRevealStats = null;
    this.pendingRoseHelp = false;
    this.matchQuestionOffset = 0;
    this.announce = null;
    this._pendingQuestion = null;
    this.questionNumber = 0;
    this.matchNumber += 1;
    this.paused = false;
    this._pausedAt = 0;
    if (this.running) {
      this._startNextQuestion();
    } else {
      this.currentQuestion = null;
      this.modeState = null;
      this.emit('state', this.getPublicState());
    }
  }

  tick() {
    if (!this.running) return;
    this._flushPendingJoinsIfReady();
    if (this.paused) return;

    if (this.phase === 'IDLE') return;
    const now = this._now();
    if (this.phase === 'LOBBY') {
      if (this.lobby.counting && now >= this.phaseEndsAt) {
        this.lobby.counting = false;
        this._startNextQuestion();
      }
      return;
    }
    if (now >= this.phaseEndsAt) {
      this._advancePhase();
      return;
    }

    if (this.phase === 'QUESTION' || this.phase === 'INTERMISSION') {
      const settings = this.settingsStore.get();
      const settingsMode = settings.gameMode || 'quiz';
      const activeMode = this.phase === 'QUESTION' && this.currentQuestion
        ? (this.currentQuestion.type || 'quiz')
        : settingsMode;
      const totalMs = this.phase === 'QUESTION'
        ? this.questionTotalMs
        : Math.max(1000, this.phaseEndsAt - this.phaseStartedAt);
      const remainingMs = Math.max(0, this.phaseEndsAt - now);

      if (this.phase === 'QUESTION' && activeMode === 'hidden_word' && this.currentQuestion && this.modeState) {
        const intervalMs = this._hiddenRevealIntervalMs || (Math.max(1, Number(settings.hiddenRevealIntervalSec) || 10) * 1000);
        while (now - this._lastAutoRevealAt >= intervalMs) {
          this._lastAutoRevealAt += intervalMs;
          const res = applyCharacterReveal('hidden_word', this.currentQuestion, this.modeState, 1);
          if (res.revealedCount > 0) {
            this.emit('mode_progress', {
              gameMode: activeMode,
              questionId: this.currentQuestion.id,
              modeState: structuredClone(this.modeState)
            });
          } else {
            break;
          }
        }
      }

      // Nếu thời gian chờ sang trận mới đủ dài (>= 22s) và có từ 2 câu trở lên, đọc thêm 1 câu khác giữa chừng
      if (this.phase === 'INTERMISSION' && !this._intermissionMidSpoken && totalMs >= 22_000) {
        const elapsedMs = now - this.phaseStartedAt;
        if (elapsedMs >= 10_000 && remainingMs <= totalMs * 0.5 && remainingMs >= 5_000) {
          this._intermissionMidSpoken = true;
          const lines = settings.audio?.modeLines?.[settingsMode]?.intermissionLines
            ?? settings.audio?.intermissionLines
            ?? [];
          if (lines.length >= 2) {
            const extra = pickCustomLine('intermission_custom', lines, {
              matchNumber: this.matchNumber,
              likeTarget: settings.likeTarget
            });
            if (extra) this._emitVoice(extra, 'medium', 'intermission');
          }
        }
      }

      const effectiveLikeTarget = activeMode === 'quiz'
        ? settings.likeTarget
        : Math.max(1, Number(settings.wordLikeStep) || 10);
      this.emit('tick', {
        phase: this.phase,
        remainingMs,
        totalMs,
        answerCount: this.answers.size,
        likes: this.likes,
        likeTarget: effectiveLikeTarget
      });
    }
  }

  _advancePhase() {
    const settings = this.settingsStore.get();
    if (this.phase === 'INTERMISSION') {
      this._startNextQuestion();
    } else if (this.phase === 'SPIN') {
      this._prepareAndStartQuestion(this.spin?.category || null);
    } else if (this.phase === 'ANNOUNCE') {
      const pending = this._pendingQuestion;
      this._pendingQuestion = null;
      this.announce = null;
      this._beginQuestionWith(pending, null);
    } else if (this.phase === 'QUESTION') {
      this._enterReveal();
    } else if (this.phase === 'REVEAL') {
      if (this.questionNumber >= this._effectiveQuestionsPerMatch(settings)) {
        this._enterPodium();
      } else {
        this._enterLeaderboard();
      }
    } else if (this.phase === 'LEADERBOARD') {
      this._startNextQuestion();
    } else if (this.phase === 'PODIUM') {
      for (const [uid, p] of this.players.entries()) {
        p.score = 0;
        p.streak = 0;
        p.brokenStreak = 0;
        p.lastDelta = 0;
        p.correctCount = 0;
        if (p.streakShields <= 0) {
          this.players.delete(uid);
        }
      }
      this.currentQuestionMultipliers.clear();
      this.matchUsedQuestionIds.clear();
      this._announcedUserIds.clear();
      this.questionNumber = 0;
      this.matchQuestionOffset = 0;
      this.matchNumber += 1;
      if ((settings.intermissionDurationSec ?? 0) > 0) {
        this._enterIntermission();
      } else {
        this._startNextQuestion();
      }
    }
  }

  _enterIntermission() {
    const settings = this.settingsStore.get();
    const gameMode = this.phase === 'QUESTION' && this.currentQuestion
      ? (this.currentQuestion.type || settings.gameMode || 'quiz')
      : (settings.gameMode || 'quiz');
    this.phase = 'INTERMISSION';
    this.spin = null;
    this.currentQuestion = null;
    this.modeState = null;
    this.lastRevealStats = null;
    this._intermissionMidSpoken = false;
    this._questionsUntilRandomLine = null;
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.intermissionDurationSec * 1000;
    const customIntermission = settings.audio?.modeLines?.[gameMode]?.intermissionLines
      ?? settings.audio?.intermissionLines;
    const line = buildIntermissionLine(this.matchNumber, customIntermission);
    this._emitVoice(line, 'high', 'intermission');
    this.emit('state', this.getPublicState());
  }

  _startNextQuestion() {
    const settings = this.settingsStore.get();
    const gameMode = this.phase === 'QUESTION' && this.currentQuestion
      ? (this.currentQuestion.type || settings.gameMode || 'quiz')
      : (settings.gameMode || 'quiz');
    const allCats = this.questionStore.getCategories(gameMode, settings.enabledGameModes);
    if (allCats.length === 0) {
      this.phase = 'IDLE';
      this.currentQuestion = null;
      this.modeState = null;
      this.spin = null;
      this.emit('state', this.getPublicState());
      return;
    }

    const activeCats = Array.isArray(settings.enabledCategories) && settings.enabledCategories.length > 0
      ? settings.enabledCategories.filter(c => allCats.includes(c))
      : allCats;
    const poolCats = activeCats.length > 0 ? activeCats : allCats;

    if ((settings.spinDurationSec ?? 0) > 0 && poolCats.length >= 2) {
      // Vòng quay vẫn hiện đủ chủ đề, nhưng chỉ dừng ở chủ đề còn câu chưa dùng
      // để không lặp câu trước khi cả kho được dùng hết
      const remaining = new Set(this.questionStore.remainingCategories(settings.enabledCategories, gameMode, settings.enabledGameModes));
      const selectedIndex = this.questionStore.pickSpinCategoryIndex(
        poolCats,
        remaining,
        settings.enabledCategories,
        gameMode,
        settings.enabledGameModes
      );
      this.phase = 'SPIN';
      this.currentQuestion = null;
      this.modeState = null;
      this.lastRevealStats = null;
      this.spin = {
        categories: poolCats,
        selectedIndex,
        category: poolCats[selectedIndex]
      };
      this.phaseStartedAt = this._now();
      this.phaseEndsAt = this.phaseStartedAt + settings.spinDurationSec * 1000;
      this.emit('state', this.getPublicState());
      return;
    }

    this._beginQuestion(null);
  }

  _prepareAndStartQuestion(forcedCategory) {
    const settings = this.settingsStore.get();
    const settingsMode = settings.gameMode || 'quiz';
    const q = this.questionStore.nextQuestion(
      settings.enabledCategories,
      forcedCategory || null,
      this.matchUsedQuestionIds,
      settingsMode,
      settings.enabledGameModes
    );
    this.spin = null;
    if (!q) {
      this.phase = 'IDLE';
      this.currentQuestion = null;
      this.modeState = null;
      this.announce = null;
      this._pendingQuestion = null;
      this.emit('state', this.getPublicState());
      return;
    }

    const announceSec = Number(settings.modeAnnounceDurationSec ?? 3);
    if (settingsMode === 'mixed' && announceSec > 0) {
      this.questionNumber += 1;
      this._pendingQuestion = q;
      const gameType = q.type || 'quiz';
      this.announce = {
        gameType,
        category: q.category || 'Kiến thức chung',
        questionNumber: this.questionNumber
      };
      this.phase = 'ANNOUNCE';
      this.currentQuestion = null;
      this.modeState = null;
      this.lastRevealStats = null;
      this.phaseStartedAt = this._now();
      this.phaseEndsAt = this.phaseStartedAt + announceSec * 1000;
      if (this._ttsLevel() !== 'off') {
        this._emitVoice(buildModeAnnounceLine(this.questionNumber, gameType), 'medium', 'mode_announce');
      }
      this.emit('state', this.getPublicState());
      return;
    }

    this._beginQuestionWith(q, forcedCategory);
  }

  _beginQuestion(forcedCategory) {
    this._prepareAndStartQuestion(forcedCategory);
  }

  _effectiveQuestionsPerMatch(settings = this.settingsStore.get()) {
    const base = Math.max(1, Number(settings.questionsPerMatch) || 1);
    const minTotal = Math.max(1, this.questionNumber);
    return Math.min(base + 10, Math.max(minTotal, base + this.matchQuestionOffset));
  }

  _beginQuestionWith(preselectedQ, forcedCategory = null, { keepQuestionNumber = false } = {}) {
    const settings = this.settingsStore.get();
    const settingsMode = settings.gameMode || 'quiz';
    const q = preselectedQ || this.questionStore.nextQuestion(
      settings.enabledCategories,
      forcedCategory || null,
      this.matchUsedQuestionIds,
      settingsMode,
      settings.enabledGameModes
    );
    this.spin = null;
    this.announce = null;
    this._pendingQuestion = null;
    if (!q) {
      this.phase = 'IDLE';
      this.currentQuestion = null;
      this.modeState = null;
      this.emit('state', this.getPublicState());
      return;
    }

    const questionMode = q.type || 'quiz';
    this.matchUsedQuestionIds.add(q.id);
    if (!keepQuestionNumber && (!preselectedQ || settingsMode !== 'mixed' || Number(settings.modeAnnounceDurationSec ?? 3) <= 0)) {
      this.questionNumber += 1;
    }
    this.currentQuestion = q;
    this.phase = 'QUESTION';
    this.questionTotalMs = computeQuestionDurationSec(questionMode, q, settings) * 1000;
    this._hiddenRevealIntervalMs = questionMode === 'hidden_word'
      ? computeHiddenRevealIntervalMs(q, this.questionTotalMs, settings)
      : Math.max(1, Number(settings.hiddenRevealIntervalSec) || 10) * 1000;
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + this.questionTotalMs;
    this._lastAutoRevealAt = this.phaseStartedAt;
    this._pausedAt = 0;

    this.answers.clear();
    this.likes = 0;
    this.likeMilestonesTriggered = 0;
    this.likeRevealedCount = 0;
    this._lastLikeRevealVoiceAt = 0;
    this.fiftyFiftyTriggered = false;
    this.eliminatedIndices = [];
    this.timeExtendedThisQuestion = false;
    this.lastRevealStats = null;

    const queuedReveals = questionMode === 'quiz' ? 0 : this.pendingLetterReveals;
    if (questionMode !== 'quiz') {
      this.pendingLetterReveals = 0;
    }
    this.modeState = createModeState(questionMode, q, queuedReveals);

    this.currentQuestionMultipliers = new Map(this.nextQuestionMultipliers);
    this.nextQuestionMultipliers.clear();

    if (this.pendingRoseHelp) {
      this.pendingRoseHelp = false;
      this._applyRoseMaxHelp(settings);
    }

    this._maybeEmitRandomMatchLine(settings);
    this.emit('state', this.getPublicState());
  }

  _applyRoseMaxHelp(settings = this.settingsStore.get()) {
    if (!this.currentQuestion || this.phase !== 'QUESTION') return;
    const gameMode = this.currentQuestion.type || settings.gameMode || 'quiz';
    if (gameMode === 'quiz') {
      if (!this.fiftyFiftyTriggered) {
        this.fiftyFiftyTriggered = true;
        const wrongIndices = [0, 1, 2, 3].filter(i => i !== this.currentQuestion.correctIndex);
        for (let i = wrongIndices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
        }
        this.eliminatedIndices = wrongIndices.slice(0, 2).sort((a, b) => a - b);
        this.likes = Math.max(this.likes, Number(settings.likeTarget) || 300);
        this._emitVoice(buildFiftyFiftyLine(), 'medium', 'fifty_fifty');
      }
      this.emit('like_progress', {
        likes: this.likes,
        target: settings.likeTarget,
        likeReveals: 0,
        fiftyFiftyTriggered: this.fiftyFiftyTriggered,
        newlyTriggered: true,
        eliminatedIndices: [...this.eliminatedIndices]
      });
      return;
    }

    const maxReveal = Math.max(0, (this.modeState?.totalLetters || 0) - 1);
    if (maxReveal > 0) {
      const res = applyCharacterReveal(gameMode, this.currentQuestion, this.modeState, maxReveal);
      if (res.revealedCount > 0) {
        this.likeRevealedCount += res.revealedCount;
        this._emitVoice(buildLetterRevealLine(gameMode), 'medium', 'letter_reveal');
        this.emit('mode_progress', {
          gameMode,
          questionId: this.currentQuestion.id,
          modeState: structuredClone(this.modeState)
        });
      }
    }
    this.emit('like_progress', {
      likes: this.likes,
      target: Math.max(1, Number(settings.wordLikeStep) || 50),
      likeReveals: this.likeRevealedCount,
      fiftyFiftyTriggered: true,
      newlyTriggered: true,
      eliminatedIndices: [...this.eliminatedIndices]
    });
  }

  _swapCurrentQuestion() {
    if (!this.running || this.phase !== 'QUESTION' || !this.currentQuestion) return false;
    const settings = this.settingsStore.get();
    const settingsMode = settings.gameMode || 'quiz';
    const nextQ = this.questionStore.nextQuestion(
      settings.enabledCategories,
      null,
      this.matchUsedQuestionIds,
      settingsMode,
      settings.enabledGameModes
    );
    if (!nextQ) return false;
    this._beginQuestionWith(nextQ, null, { keepQuestionNumber: true });
    return true;
  }

  _maybeEmitRandomMatchLine(settings) {
    const audio = settings.audio || {};
    const gameMode = settings.gameMode || 'quiz';
    const every = Math.max(0, Math.floor(Number(audio.randomLineEveryQuestions) || 0));
    const lines = audio.modeLines?.[gameMode]?.randomMatchLines
      ?? (Array.isArray(audio.randomMatchLines) ? audio.randomMatchLines : []);
    if (every <= 0 || lines.length === 0) return;

    if (this._questionsUntilRandomLine === null || this.questionNumber === 1) {
      // Không đọc chèn ngay câu đầu tiên của trận (trừ khi cài mỗi 1 câu)
      this._questionsUntilRandomLine = every === 1 ? 1 : every;
    }

    this._questionsUntilRandomLine -= 1;
    if (this._questionsUntilRandomLine <= 0) {
      const text = pickCustomLine('random_match_custom', lines, {
        matchNumber: this.matchNumber,
        likeTarget: settings.likeTarget
      });
      if (text) {
        this._emitVoice(text, 'medium', 'custom_random');
      }
      // Lệch nhẹ 0 hoặc +1 câu khi every >= 2 để nghe tự nhiên hơn
      const jitter = every >= 2 && Math.random() < 0.4 ? 1 : 0;
      this._questionsUntilRandomLine = every + jitter;
    }
  }

  _scoreAnswer(ans, gameMode) {
    const player = this._ensurePlayer(ans.userId, ans.nickname, ans.avatar);
    const isCorrect = gameMode === 'quiz'
      ? ans.optionIndex === this.currentQuestion.correctIndex
      : Boolean(ans.correct);

    if (isCorrect) {
      player.streak += 1;
      player.correctCount += 1;
      const speedRatio = this.questionTotalMs > 0
        ? Math.max(0, Math.min(1, ans.remainingMs / this.questionTotalMs))
        : 0;
      const questionPoints = Number(this.currentQuestion?.points) || 1000;
      const base = Math.round(questionPoints * 0.5);
      const speedBonus = Math.round((questionPoints - base) * speedRatio);
      const baseAndSpeed = base + speedBonus;
      const streakBonus = Math.min(0.5, Math.max(0, (player.streak - 1) * 0.1));
      const streakMultiplier = 1 + streakBonus;
      const points = Math.round(baseAndSpeed * streakMultiplier * (player.isBot ? botScoreFactor(player.userId) : 1));

      player.score += points;
      player.lastDelta = points;
      return {
        correct: true,
        entry: {
          userId: player.userId,
          nickname: player.nickname,
          avatar: player.avatar,
          points,
          streak: player.streak,
          answeredAt: ans.answeredAt
        }
      };
    }

    if (player.streakShields > 0 && player.streak > 0) {
      player.streakShields -= 1;
    } else {
      player.streak = 0;
    }
    return { correct: false, entry: null };
  }

  _enterReveal() {
    const settings = this.settingsStore.get();
    const gameMode = this.currentQuestion?.type || settings.gameMode || 'quiz';
    this.phase = 'REVEAL';
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.revealDurationSec * 1000;
    const delaySec = Math.max(0, Number(settings.streamDelaySec) || 0);
    this._answerGraceUntil = delaySec > 0 ? this.phaseStartedAt + delaySec * 1000 : 0;
    this._revealStreakSnapshots = new Map();

    const counts = [0, 0, 0, 0];
    const fastestCorrect = [];

    for (const p of this.players.values()) {
      p.lastDelta = 0;
    }

    const answeredIds = new Set();

    for (const ans of this.answers.values()) {
      answeredIds.add(ans.userId);
      if (gameMode === 'quiz' && ans.optionIndex >= 0 && ans.optionIndex <= 3) {
        counts[ans.optionIndex] += 1;
      }
      const scored = this._scoreAnswer(ans, gameMode);
      if (scored.correct && scored.entry) {
        fastestCorrect.push(scored.entry);
      }
    }

    for (const player of this.players.values()) {
      if (!answeredIds.has(player.userId) && player.streak > 0) {
        if (this._answerGraceUntil > 0) {
          // Lưu lại streak/shield trước lúc chốt để nếu người chơi gửi đáp án trễ trong cửa sổ độ trễ live vẫn giữ nguyên chuỗi
          this._revealStreakSnapshots.set(player.userId, {
            streak: player.streak,
            streakShields: player.streakShields
          });
        }
        if (player.streakShields > 0) {
          player.streakShields -= 1;
        } else {
          player.streak = 0;
        }
      }
    }

    fastestCorrect.sort((a, b) => a.answeredAt - b.answeredAt);
    this._revealFastestCorrect = fastestCorrect;

    if (gameMode === 'quiz') {
      const correctIdx = this.currentQuestion.correctIndex;
      this.lastRevealStats = {
        gameMode: 'quiz',
        correctIndex: correctIdx,
        counts,
        totalAnswers: this.answers.size,
        correctCount: fastestCorrect.length,
        fastestCorrect: fastestCorrect.slice(0, 3)
      };

      const letter = OPTION_LETTERS[correctIdx];
      const correctText = this.currentQuestion.options[correctIdx];
      this._emitVoice(buildRevealLine(letter, correctText), 'medium', 'reveal');
    } else {
      revealAllModeState(gameMode, this.currentQuestion, this.modeState);
      const correctAnswerDisplay = this.currentQuestion.answer || this.currentQuestion.acceptedAnswers?.[0] || '';
      this.lastRevealStats = {
        gameMode,
        totalAnswers: this.answers.size,
        correctCount: fastestCorrect.length,
        fastestCorrect: fastestCorrect.slice(0, 3),
        correctAnswerDisplay
      };
      this._emitVoice(buildWordRevealLine(gameMode, correctAnswerDisplay), 'medium', 'reveal');
    }

    this.emit('state', this.getPublicState());
  }

  _enterLeaderboard() {
    this._answerGraceUntil = 0;
    this._revealStreakSnapshots.clear();
    this._revealFastestCorrect = [];
    const settings = this.settingsStore.get();
    this.phase = 'LEADERBOARD';
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.leaderboardDurationSec * 1000;

    this._boardBefore = this._boardNow;
    this._boardNow = new Map(this.getLeaderboard(this.players.size).map((p) => [p.userId, p.rank]));

    const allRanked = this.getLeaderboard(Math.max(5, this.players.size));
    const top = allRanked.slice(0, 5);
    if (top.length > 0 && top[0].score > 0) {
      const top3Raw = top.slice(0, 3).filter(p => p.score > 0);
      const top3Changed = top3Raw.length !== this._prevTop3.length
        || top3Raw.some((p, idx) => this._prevTop3[idx]?.userId !== p.userId);
      this._lastLeaderId = top[0].userId;

      const level = this._ttsLevel();
      if (level !== 'off' && top3Changed) {
        const totalPrev = this._prevRanks.size;
        const top3 = top3Raw
          .map((p, idx) => {
            const newRank = idx + 1;
            const prevSlot = this._prevTop3[idx];
            if (prevSlot?.userId === p.userId) return null;
            const prevRank = this._prevRanks.get(p.userId) ?? null;
            const overtakenName = prevSlot && prevSlot.userId !== p.userId ? prevSlot.name : null;
            const movedUp = prevRank !== null ? prevRank > newRank : (this._prevTop3.length > 0 && Boolean(overtakenName));
            const jump = prevRank !== null
              ? Math.max(0, prevRank - newRank)
              : (totalPrev >= newRank + 2 ? (totalPrev + 1) - newRank : 0);
            return {
              rank: newRank,
              name: speakableName(p.nickname),
              score: p.score,
              multiplier: this.currentQuestionMultipliers.get(p.userId) || 1,
              jump,
              movedUp,
              overtakenName
            };
          })
          .filter(Boolean);
        const line = buildLeaderboardLine(top3);
        if (line) {
          this._emitVoice(line, 'high', 'leaderboard');
        }
      }

      this._prevRanks = new Map(
        allRanked.filter(p => p.score > 0).map(p => [p.userId, p.rank])
      );
      this._prevTop3 = top3Raw.map(p => ({
        userId: p.userId,
        name: speakableName(p.nickname)
      }));
    }
    this.emit('state', this.getPublicState());
  }

  _enterPodium() {
    const settings = this.settingsStore.get();
    this.phase = 'PODIUM';
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.podiumDurationSec * 1000;
    this._lastLeaderId = null;
    this._prevRanks.clear();
    this._boardBefore = new Map();
    this._boardNow = new Map();
    this._prevTop3 = [];

    const topPlayers = this.getLeaderboard(3);
    const champion = topPlayers[0];
    if (champion && !champion.isBot && champion.score > 0) {
      const prev = this.matchWinners.get(champion.userId);
      this.matchWinners.set(champion.userId, {
        userId: champion.userId,
        nickname: champion.nickname,
        avatar: champion.avatar || prev?.avatar || '',
        wins: (prev?.wins || 0) + 1,
        lastWinMatch: this.matchNumber,
        totalScore: (prev?.totalScore || 0) + champion.score
      });
    }

    const top = topPlayers.map(p => ({
      name: speakableName(p.nickname),
      score: p.score
    }));
    const priority = top.length > 0 && top[0].score > 0 ? 'high' : 'medium';
    this._emitVoice(buildPodiumLine(top), priority, 'podium');

    this.emit('state', this.getPublicState());
  }

  handleComment({ userId, nickname, avatar = '', comment = '' }) {
    if (this.running && this.phase === 'LOBBY') {
      this._lobbyTouch(userId || nickname, nickname, avatar);
      return false;
    }
    const now = this._now();
    const inQuestion = this.phase === 'QUESTION';
    const inRevealGrace = this.phase === 'REVEAL' && this._answerGraceUntil > 0 && now <= this._answerGraceUntil;
    if (!this.running || this.paused || (!inQuestion && !inRevealGrace) || !this.currentQuestion) return false;

    const settings = this.settingsStore.get();
    const gameMode = this.currentQuestion.type || settings.gameMode || 'quiz';
    const id = String(userId || nickname || 'anon');

    let entry;
    if (gameMode === 'quiz') {
      const optionIndex = parseAnswer(comment);
      if (optionIndex === null) return false;
      if (this.answers.has(id)) return false;

      const remainingMs = inQuestion ? Math.max(0, this.phaseEndsAt - now) : 0;
      const player = this._ensurePlayer(id, nickname, avatar);

      entry = {
        userId: player.userId,
        nickname: player.nickname,
        avatar: player.avatar,
        optionIndex,
        answeredAt: now,
        remainingMs
      };
    } else {
      const match = matchWordComment(gameMode, this.currentQuestion, comment);
      if (match.empty) return false;
      if (this.answers.has(id)) return false;

      const remainingMs = inQuestion ? Math.max(0, this.phaseEndsAt - now) : 0;
      const player = this._ensurePlayer(id, nickname, avatar);

      entry = {
        userId: player.userId,
        nickname: player.nickname,
        avatar: player.avatar,
        text: match.normalized,
        correct: match.correct,
        answeredAt: now,
        remainingMs
      };
    }

    this.answers.set(id, entry);

    if (inRevealGrace) {
      const player = this.players.get(id);
      const snap = this._revealStreakSnapshots.get(id);
      if (player && snap) {
        player.streak = snap.streak;
        player.streakShields = snap.streakShields;
        this._revealStreakSnapshots.delete(id);
      }

      const scored = this._scoreAnswer(entry, gameMode);
      if (this.lastRevealStats) {
        this.lastRevealStats.totalAnswers = this.answers.size;
        if (gameMode === 'quiz' && entry.optionIndex >= 0 && entry.optionIndex <= 3 && Array.isArray(this.lastRevealStats.counts)) {
          this.lastRevealStats.counts[entry.optionIndex] += 1;
        }
        if (scored.correct && scored.entry) {
          this._revealFastestCorrect.push(scored.entry);
          this._revealFastestCorrect.sort((a, b) => a.answeredAt - b.answeredAt);
          this.lastRevealStats.correctCount = this._revealFastestCorrect.length;
          this.lastRevealStats.fastestCorrect = this._revealFastestCorrect.slice(0, 3);
        }
      }
      this.emit('state', this.getPublicState());
    }

    this.emit('answer_feed', {
      userId: entry.userId,
      nickname: entry.nickname,
      avatar: entry.avatar,
      answerCount: this.answers.size
    });
    return true;
  }

  handleLike({ userId, nickname, avatar = '', likeCount = 1 }) {
    if (this.running && !this.paused && this.phase === 'LOBBY') {
      if (nickname || userId) this._lobbyTouch(userId || nickname, nickname, avatar);
      return;
    }
    if (!this.running || this.paused || this.phase !== 'QUESTION' || !this.currentQuestion) return;
    const count = Math.max(1, Math.round(Number(likeCount) || 1));
    this.likes += count;

    const settings = this.settingsStore.get();
    const gameMode = this.currentQuestion.type || settings.gameMode || 'quiz';
    let newlyTriggered = false;

    if (gameMode === 'quiz') {
      const target = settings.likeTarget;
      if (!this.fiftyFiftyTriggered && this.likes >= target) {
        this.fiftyFiftyTriggered = true;
        newlyTriggered = true;
        const wrongIndices = [0, 1, 2, 3].filter(i => i !== this.currentQuestion.correctIndex);
        for (let i = wrongIndices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
        }
        this.eliminatedIndices = wrongIndices.slice(0, 2).sort((a, b) => a - b);
        this._emitVoice(buildFiftyFiftyLine(), 'medium', 'fifty_fifty');
      }

      this.emit('like_progress', {
        likes: this.likes,
        target,
        likeReveals: 0,
        fiftyFiftyTriggered: this.fiftyFiftyTriggered,
        newlyTriggered,
        eliminatedIndices: [...this.eliminatedIndices]
      });
      return;
    }

    // Các chế độ chữ: cứ mỗi +wordLikeStep tim (mặc định +10 tim) sẽ lật mở ngay 1 chữ cái
    const step = Math.max(1, Number(settings.wordLikeStep) || 10);
    const totalMilestones = Math.floor(this.likes / step);
    const pendingReveals = totalMilestones - this.likeMilestonesTriggered;

    if (pendingReveals > 0) {
      this.likeMilestonesTriggered = totalMilestones;
      const res = applyCharacterReveal(gameMode, this.currentQuestion, this.modeState, pendingReveals);
      if (res.revealedCount > 0) {
        this.likeRevealedCount += res.revealedCount;
        newlyTriggered = true;
        const now = this._now();
        if (now - this._lastLikeRevealVoiceAt >= 12_000) {
          this._lastLikeRevealVoiceAt = now;
          this._emitVoice(buildLetterRevealLine(gameMode), 'medium', 'letter_reveal');
        }
        this.emit('mode_progress', {
          gameMode,
          questionId: this.currentQuestion.id,
          modeState: structuredClone(this.modeState)
        });
      }
    }

    const maxLettersReached = Boolean(
      this.modeState
      && this.modeState.totalLetters > 0
      && this.modeState.revealedCount >= Math.max(0, this.modeState.totalLetters - 1)
    );

    this.emit('like_progress', {
      likes: this.likes,
      target: step,
      likeReveals: this.likeRevealedCount,
      fiftyFiftyTriggered: maxLettersReached,
      newlyTriggered,
      eliminatedIndices: [...this.eliminatedIndices]
    });
  }

  _classifyGift(giftName, totalDiamonds, settings) {
    const raw = String(giftName || '').trim().toLowerCase();
    if (/hoa\s*h[ồo]ng|\brose\b/.test(raw)) return 'rose';
    if (/b[áa]nh\s*v[òo]ng|doughnut|donut/.test(raw)) return 'doughnut';
    if (/heo\s*may\s*m[ắa]n|lucky\s*piggy|\bpiggy\b/.test(raw)) return 'piggy';
    if (/c[ỏo]\s*(b[ốo]n|4)\s*l[áa]|four[\s-]*leaf\s*clover|\bclover\b/.test(raw)) return 'clover';
    if (/b[ắa]n\s*tim|finger\s*heart|heart\s*shoot|heart\s*me/.test(raw)) return 'heart_shoot';
    if (/^ok$|\bok\b/.test(raw)) return 'ok';

    const mediumThreshold = Number(settings.giftMediumDiamonds) || 10;
    const shieldThreshold = Math.max(mediumThreshold + 1, Number(settings.giftShieldDiamonds) || 50);
    if (totalDiamonds < mediumThreshold) return 'rose';
    if (totalDiamonds < shieldThreshold) return 'piggy';
    return 'ok';
  }

  handleGift({ userId, nickname, avatar = '', giftName = 'Quà tặng', diamondCount = 1, repeatCount = 1 }) {
    if (!this.running) return;
    if (this.phase === 'LOBBY') {
      this._lobbyTouch(userId || nickname, nickname, avatar);
    }
    const settings = this.settingsStore.get();
    const totalDiamonds = Math.max(1, Math.round((Number(diamondCount) || 1) * (Number(repeatCount) || 1)));
    const player = this._ensurePlayer(userId, nickname, avatar);
    const kind = this._classifyGift(giftName, totalDiamonds, settings);

    let tier = 'small';
    let effectText = 'Mở tối đa gợi ý cho cả phòng!';
    let voicePriority = 'medium';

    if (kind === 'rose') {
      tier = 'small';
      effectText = 'Mở tối đa gợi ý cho cả phòng!';
      if (this.phase === 'QUESTION' && this.currentQuestion) {
        this._applyRoseMaxHelp(settings);
      } else {
        this.pendingRoseHelp = true;
      }
    } else if (kind === 'doughnut') {
      tier = 'medium';
      voicePriority = 'high';
      const swapped = this._swapCurrentQuestion();
      effectText = swapped ? 'Đổi ngay câu hỏi mới!' : 'Đã nhận quà đổi câu hỏi!';
    } else if (kind === 'piggy') {
      tier = 'medium';
      voicePriority = 'high';
      this.matchQuestionOffset = Math.min(10, this.matchQuestionOffset + 1);
      effectText = `Tăng +1 câu hỏi (Trận: ${this._effectiveQuestionsPerMatch(settings)} câu)!`;
    } else if (kind === 'clover') {
      tier = 'medium';
      voicePriority = 'high';
      const base = Math.max(1, Number(settings.questionsPerMatch) || 1);
      const minTotal = Math.max(1, this.questionNumber);
      if (base + this.matchQuestionOffset > minTotal) {
        this.matchQuestionOffset -= 1;
      }
      effectText = `Bớt 1 câu hỏi (Trận: ${this._effectiveQuestionsPerMatch(settings)} câu)!`;
    } else if (kind === 'heart_shoot') {
      tier = 'shield';
      voicePriority = 'high';
      let brokeCount = 0;
      for (const p of this.players.values()) {
        if (p.streakShields > 0) {
          p.streakShields = 0;
          brokeCount += 1;
        } else if (p.streak > 0) {
          p.brokenStreak = p.streak;
          p.streak = 0;
          brokeCount += 1;
        }
      }
      effectText = brokeCount > 0 ? 'Phá khiên & phá chuỗi cả sân!' : 'Bắn tim phá chuỗi cả sân!';
    } else if (kind === 'ok') {
      tier = 'large';
      voicePriority = 'high';
      let restoredCount = 0;
      for (const p of this.players.values()) {
        if (p.brokenStreak > 0) {
          p.streak = Math.max(p.streak, p.brokenStreak);
          p.brokenStreak = 0;
          restoredCount += 1;
        }
      }
      if (restoredCount > 0) {
        effectText = `Khôi phục chuỗi cho cả sân (${restoredCount} người)!`;
      } else {
        player.streakShields += 1;
        effectText = 'Cấp 1 Khiên bảo vệ chuỗi!';
      }
    }

    const payload = {
      userId: player.userId,
      nickname: player.nickname,
      avatar: player.avatar,
      giftName: String(giftName || 'Quà tặng'),
      giftKind: kind,
      diamonds: totalDiamonds,
      tier,
      effectText
    };

    this.emit('gift_event', payload);
    this.emit('state', this.getPublicState());
    this._giftThanker.bigDiamonds = settings.giftMediumDiamonds;
    const level = this._ttsLevel();
    const allowGiftVoice = level === 'normal' || (level === 'low' && tier !== 'small');
    if (allowGiftVoice && this._giftThanker.shouldThank(player.userId, totalDiamonds, this._now())) {
      this._emitVoice(
        buildGiftLine({
          name: speakableName(player.nickname),
          giftName: payload.giftName,
          effectText,
          tier,
          safeMode: Boolean(settings.tiktokSafeMode)
        }),
        voicePriority,
        'gift'
      );
    }
  }

  handleMemberJoin({ userId, nickname, avatar = '' }) {
    if (!this.running) return;
    const name = String(nickname || '').trim();
    if (!name) return;
    const id = String(userId || name);
    if (this.phase === 'LOBBY') {
      this._lobbyTouch(id, name, avatar);
    }
    if (this._announcedUserIds.has(id)) return;
    this._announcedUserIds.add(id);

    this._pendingJoins.push({ userId: id, nickname: name, avatar });
    this._flushPendingJoinsIfReady();
  }

  _flushPendingJoinsIfReady() {
    if (this._pendingJoins.length === 0) return;
    const cooldownMs = (this.settingsStore.get().audio?.joinCooldownSec ?? 8) * 1000;
    const now = this._now();
    if (now - this._lastJoinVoiceAt < cooldownMs) return;

    const batch = this._pendingJoins.splice(0, this._pendingJoins.length);
    this._lastJoinVoiceAt = now;

    this._emitVoice(buildJoinLine(speakableName(batch[0].nickname), batch.length - 1), 'low', 'join');
  }

  /**
   * Bảng xếp hạng. Bằng điểm thì người thật đứng trước bot.
   * ensureReal: nếu người thật đã ghi điểm nhưng nằm ngoài top, thay bot cuối bảng bằng họ
   * (giữ hạng thật của họ) để ai chơi thật cũng thấy tên mình.
   */
  getLeaderboard(limit = 10, { ensureReal = false } = {}) {
    const sorted = [...this.players.values()]
      .sort((a, b) => b.score - a.score || Number(a.isBot) - Number(b.isBot) || b.streak - a.streak || b.correctCount - a.correctCount);
    const rankOf = new Map(sorted.map((p, i) => [p.userId, i + 1]));
    // Hạng ở lần hiện BXH liền trước (đúng cái khán giả đã thấy); người mới xếp nối đuôi, lần đầu thì không đổi
    const shown = this._boardBefore;
    let newcomer = shown.size;
    const prevRankOf = new Map(sorted.map((p) => [
      p.userId,
      shown.size === 0 ? rankOf.get(p.userId) : (shown.get(p.userId) ?? ++newcomer)
    ]));
    let picked = sorted.slice(0, limit);
    if (ensureReal) {
      const missing = sorted.slice(limit).filter(p => !p.isBot && p.score > 0);
      for (const real of missing) {
        let botIdx = -1;
        for (let i = picked.length - 1; i >= 0; i--) {
          if (picked[i].isBot) { botIdx = i; break; }
        }
        if (botIdx === -1) break;
        picked.splice(botIdx, 1);
        picked.push(real);
      }
      picked = picked.sort((a, b) => rankOf.get(a.userId) - rankOf.get(b.userId));
    }
    return picked
      .map((p) => ({
        rank: rankOf.get(p.userId),
        prevRank: prevRankOf.get(p.userId),
        isBot: Boolean(p.isBot),
        userId: p.userId,
        nickname: p.nickname,
        avatar: p.avatar,
        score: p.score,
        streak: p.streak,
        streakShields: p.streakShields,
        lastDelta: p.lastDelta,
        wins: this.matchWinners.get(p.userId)?.wins || 0
      }));
  }

  /** Danh sách người chơi thắng nhiều trận nhất trong phiên live */
  getHallOfFame(limit = 5) {
    return [...this.matchWinners.values()]
      .sort((a, b) => b.wins - a.wins || b.lastWinMatch - a.lastWinMatch || b.totalScore - a.totalScore)
      .slice(0, limit);
  }

  getPublicState() {
    const settings = this.settingsStore.get();
    const now = this._now();
    const remainingMs = this.paused
      ? this.pausedRemainingMs
      : Math.max(0, this.phaseEndsAt - now);

    const settingsMode = settings.gameMode || 'quiz';
    const activeMode = (this.phase === 'QUESTION' || this.phase === 'REVEAL') && this.currentQuestion
      ? (this.currentQuestion.type || 'quiz')
      : settingsMode;
    const safeQuestion = sanitizeQuestionForClient(
      activeMode,
      this.currentQuestion,
      this.modeState,
      this.phase === 'REVEAL'
    );

    // TikTok không báo từng người rời live → khi đang live, giới hạn người thật theo số mắt xem hiện tại,
    // nhưng vẫn giữ nguyên các bot/người giả lập đang bật để test/điền sảnh chờ.
    const activeJoined = [...this.lobby.joined.values()].reverse();
    let stillHere = activeJoined;
    if (this.lobby.live) {
      let realKept = 0;
      stillHere = activeJoined.filter((p) => {
        if (this._isSimulatedId(p.userId)) return true;
        if (realKept < this.lobby.viewers) {
          realKept += 1;
          return true;
        }
        return false;
      });
    }
    const lobbyState = this.phase === 'LOBBY'
      ? {
        players: this._lobbyPlayerCount(),
        viewers: this.lobby.viewers,
        live: this.lobby.live,
        joined: stillHere.length,
        target: settings.lobbyMinPlayers ?? 0,
        counting: this.lobby.counting,
        recent: stillHere.slice(0, 16)
      }
      : null;

    return {
      running: this.running,
      paused: this.paused,
      gameMode: settingsMode,
      enabledGameModes: settings.enabledGameModes,
      hiddenRevealIntervalSec: this.phase === 'QUESTION' && activeMode === 'hidden_word' && this._hiddenRevealIntervalMs
        ? Number((this._hiddenRevealIntervalMs / 1000).toFixed(1))
        : settings.hiddenRevealIntervalSec,
      modeState: this.modeState ? structuredClone(this.modeState) : null,
      pendingLetterReveals: this.pendingLetterReveals,
      matchNumber: this.matchNumber,
      questionNumber: this.questionNumber,
      questionsPerMatch: this._effectiveQuestionsPerMatch(settings),
      phase: this.phase,
      remainingMs,
      totalMs: this.phase === 'QUESTION'
        ? this.questionTotalMs
        : Math.max(1000, this.phaseEndsAt - this.phaseStartedAt),
      lobby: lobbyState,
      spin: this.phase === 'SPIN' ? this.spin : null,
      announce: this.phase === 'ANNOUNCE' ? this.announce : null,
      question: safeQuestion,
      answerCount: this.answers.size,
      likes: this.likes,
      likeReveals: activeMode === 'quiz' ? 0 : this.likeRevealedCount,
      likeTarget: activeMode === 'quiz'
        ? settings.likeTarget
        : Math.max(1, Number(settings.wordLikeStep) || 10),
      fiftyFiftyTriggered: activeMode === 'quiz'
        ? this.fiftyFiftyTriggered
        : Boolean(
          this.modeState
          && this.modeState.totalLetters > 0
          && this.modeState.revealedCount >= Math.max(0, this.modeState.totalLetters - 1)
        ),
      eliminatedIndices: [...this.eliminatedIndices],
      revealStats: this.phase === 'REVEAL' ? this.lastRevealStats : null,
      leaderboard: this.getLeaderboard(10, { ensureReal: true }),
      podium: this.phase === 'PODIUM' ? this.getLeaderboard(3) : null,
      hallOfFame: this.getHallOfFame(5),
      totalPlayers: this.players.size,
      giftMediumDiamonds: settings.giftMediumDiamonds,
      giftShieldDiamonds: settings.giftShieldDiamonds,
      giftLargeDiamonds: settings.giftLargeDiamonds,
      tiktokSafeMode: Boolean(settings.tiktokSafeMode),
      audioSettings: settings.audio
    };
  }
}
