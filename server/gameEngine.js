import { EventEmitter } from 'node:events';
import { maskBanned, speakableName, GiftThanker } from './textFilter.js';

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
    this.phase = 'IDLE'; // IDLE | QUESTION | REVEAL | LEADERBOARD | PODIUM
    this.phaseStartedAt = 0;
    this.phaseEndsAt = 0;
    this.questionTotalMs = 20_000;

    this.currentQuestion = null;
    this.answers = new Map(); // userId -> { userId, nickname, avatar, optionIndex, answeredAt, remainingMs }
    this.likes = 0;
    this.fiftyFiftyTriggered = false;
    this.eliminatedIndices = [];
    this.timeExtendedThisQuestion = false;

    this.players = new Map(); // userId -> { userId, nickname, avatar, score, streak, streakShields, lastDelta, correctCount }
    this.currentQuestionMultipliers = new Map(); // userId -> number (2 | 3 | 5)
    this.nextQuestionMultipliers = new Map(); // userId -> number
    this.lastRevealStats = null;

    this._voiceSeq = 0;
    this._lastJoinVoiceAt = -Infinity;
    this._pendingJoins = [];
    this._announcedUserIds = new Set();
    this._giftThanker = new GiftThanker(30_000, 10);
  }

  _now() {
    return this.nowFn();
  }

  _emitVoice(text, priority = 'medium', category = 'general') {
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
        streakShields: 0,
        lastDelta: 0,
        correctCount: 0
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
    this._startNextQuestion();
    if (this.autoTick) {
      this._timer = setInterval(() => this.tick(), this.tickIntervalMs);
    }
  }

  stop() {
    this.running = false;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.pausedRemainingMs = Math.max(0, this.phaseEndsAt - this._now());
    this.emit('state', this.getPublicState());
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.phaseEndsAt = this._now() + this.pausedRemainingMs;
    this.emit('state', this.getPublicState());
  }

  skipPhase() {
    if (!this.running) return;
    this.paused = false;
    if (this.phase === 'IDLE') {
      this._startNextQuestion();
      return;
    }
    this._advancePhase();
  }

  tryResumeFromIdle() {
    if (this.running && this.phase === 'IDLE') {
      this._startNextQuestion();
    }
  }

  resetMatch() {
    this.players.clear();
    this.currentQuestionMultipliers.clear();
    this.nextQuestionMultipliers.clear();
    this._announcedUserIds.clear();
    this.questionNumber = 0;
    this.matchNumber += 1;
    this.paused = false;
    if (this.running) {
      this._startNextQuestion();
    } else {
      this.emit('state', this.getPublicState());
    }
  }

  tick() {
    if (!this.running) return;
    this._flushPendingJoinsIfReady();
    if (this.paused) return;

    if (this.phase === 'IDLE') return;
    const now = this._now();
    if (now >= this.phaseEndsAt) {
      this._advancePhase();
      return;
    }

    if (this.phase === 'QUESTION') {
      this.emit('tick', {
        phase: this.phase,
        remainingMs: Math.max(0, this.phaseEndsAt - now),
        totalMs: this.questionTotalMs,
        answerCount: this.answers.size,
        likes: this.likes,
        likeTarget: this.settingsStore.get().likeTarget
      });
    }
  }

  _advancePhase() {
    const settings = this.settingsStore.get();
    if (this.phase === 'QUESTION') {
      this._enterReveal();
    } else if (this.phase === 'REVEAL') {
      if (this.questionNumber >= settings.questionsPerMatch) {
        this._enterPodium();
      } else {
        this._enterLeaderboard();
      }
    } else if (this.phase === 'LEADERBOARD') {
      this._startNextQuestion();
    } else if (this.phase === 'PODIUM') {
      // Reset match scores & streaks, but preserve queued gift multipliers & streak shields sent during PODIUM
      for (const [uid, p] of this.players.entries()) {
        p.score = 0;
        p.streak = 0;
        p.lastDelta = 0;
        p.correctCount = 0;
        if (p.streakShields <= 0 && !this.nextQuestionMultipliers.has(uid)) {
          this.players.delete(uid);
        }
      }
      this.currentQuestionMultipliers.clear();
      this._announcedUserIds.clear();
      this.questionNumber = 0;
      this.matchNumber += 1;
      this._startNextQuestion();
    }
  }

  _startNextQuestion() {
    const settings = this.settingsStore.get();
    const q = this.questionStore.nextQuestion(settings.enabledCategories);
    if (!q) {
      this.phase = 'IDLE';
      this.currentQuestion = null;
      this.emit('state', this.getPublicState());
      return;
    }

    this.questionNumber += 1;
    this.currentQuestion = q;
    this.phase = 'QUESTION';
    this.questionTotalMs = settings.questionDurationSec * 1000;
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + this.questionTotalMs;

    this.answers.clear();
    this.likes = 0;
    this.fiftyFiftyTriggered = false;
    this.eliminatedIndices = [];
    this.timeExtendedThisQuestion = false;
    this.lastRevealStats = null;

    // Move queued gift multipliers to active question
    this.currentQuestionMultipliers = new Map(this.nextQuestionMultipliers);
    this.nextQuestionMultipliers.clear();

    this.emit('state', this.getPublicState());
  }

  _enterReveal() {
    const settings = this.settingsStore.get();
    this.phase = 'REVEAL';
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.revealDurationSec * 1000;

    const correctIdx = this.currentQuestion.correctIndex;
    const counts = [0, 0, 0, 0];
    const fastestCorrect = [];

    // Reset lastDelta for all players
    for (const p of this.players.values()) {
      p.lastDelta = 0;
    }

    const answeredIds = new Set();

    for (const ans of this.answers.values()) {
      answeredIds.add(ans.userId);
      if (ans.optionIndex >= 0 && ans.optionIndex <= 3) {
        counts[ans.optionIndex] += 1;
      }
      const player = this._ensurePlayer(ans.userId, ans.nickname, ans.avatar);

      if (ans.optionIndex === correctIdx) {
        player.streak += 1;
        player.correctCount += 1;
        const speedRatio = this.questionTotalMs > 0
          ? Math.max(0, Math.min(1, ans.remainingMs / this.questionTotalMs))
          : 0;
        const baseAndSpeed = 500 + Math.round(500 * speedRatio);
        const streakBonus = Math.min(0.5, Math.max(0, (player.streak - 1) * 0.1));
        const streakMultiplier = 1 + streakBonus;
        const giftMultiplier = this.getActiveMultiplier(ans.userId);
        const points = Math.round(baseAndSpeed * streakMultiplier * giftMultiplier);

        player.score += points;
        player.lastDelta = points;
        fastestCorrect.push({
          userId: player.userId,
          nickname: player.nickname,
          avatar: player.avatar,
          points,
          giftMultiplier,
          streak: player.streak,
          answeredAt: ans.answeredAt
        });
      } else {
        if (player.streakShields > 0 && player.streak > 0) {
          player.streakShields -= 1;
        } else {
          player.streak = 0;
        }
      }
    }

    // Existing players who did not answer lose streak unless shielded
    for (const player of this.players.values()) {
      if (!answeredIds.has(player.userId) && player.streak > 0) {
        if (player.streakShields > 0) {
          player.streakShields -= 1;
        } else {
          player.streak = 0;
        }
      }
    }

    fastestCorrect.sort((a, b) => a.answeredAt - b.answeredAt);

    this.lastRevealStats = {
      correctIndex: correctIdx,
      counts,
      totalAnswers: this.answers.size,
      correctCount: fastestCorrect.length,
      fastestCorrect: fastestCorrect.slice(0, 3)
    };

    const letter = OPTION_LETTERS[correctIdx];
    const correctText = this.currentQuestion.options[correctIdx];
    this._emitVoice(`Hết giờ! Đáp án đúng là ${letter}, ${correctText}.`, 'medium', 'reveal');

    this.emit('state', this.getPublicState());
  }

  _enterLeaderboard() {
    const settings = this.settingsStore.get();
    this.phase = 'LEADERBOARD';
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.leaderboardDurationSec * 1000;

    const top = this.getLeaderboard(5);
    if (top.length > 0 && top[0].score > 0) {
      this._emitVoice(
        `Hiện tại ${speakableName(top[0].nickname)} đang dẫn đầu bảng xếp hạng với ${top[0].score} điểm!`,
        'high',
        'leaderboard'
      );
    }
    this.emit('state', this.getPublicState());
  }

  _enterPodium() {
    const settings = this.settingsStore.get();
    this.phase = 'PODIUM';
    this.phaseStartedAt = this._now();
    this.phaseEndsAt = this.phaseStartedAt + settings.podiumDurationSec * 1000;

    const top = this.getLeaderboard(3);
    if (top.length > 0 && top[0].score > 0) {
      let msg = `^Chúc mừng nhà vô địch ${speakableName(top[0].nickname)} với ${top[0].score} điểm!`;
      if (top[1] && top[1].score > 0) {
        msg += ` | Về nhì là ${speakableName(top[1].nickname)}.`;
      }
      if (top[2] && top[2].score > 0) {
        msg += ` Và hạng ba thuộc về ${speakableName(top[2].nickname)}!`;
      }
      this._emitVoice(msg, 'high', 'podium');
    } else {
      this._emitVoice('Trận đấu đã kết thúc! Chuẩn bị bước sang trận mới ngay bây giờ!', 'medium', 'podium');
    }

    this.emit('state', this.getPublicState());
  }

  handleComment({ userId, nickname, avatar = '', comment = '' }) {
    if (!this.running || this.paused || this.phase !== 'QUESTION' || !this.currentQuestion) return false;
    const optionIndex = parseAnswer(comment);
    if (optionIndex === null) return false;

    const id = String(userId || nickname || 'anon');
    if (this.answers.has(id)) return false; // First valid answer wins

    const now = this._now();
    const remainingMs = Math.max(0, this.phaseEndsAt - now);
    const player = this._ensurePlayer(id, nickname, avatar);

    this.answers.set(id, {
      userId: player.userId,
      nickname: player.nickname,
      avatar: player.avatar,
      optionIndex,
      answeredAt: now,
      remainingMs
    });

    this.emit('answer_feed', {
      userId: player.userId,
      nickname: player.nickname,
      avatar: player.avatar,
      answerCount: this.answers.size
    });
    return true;
  }

  handleLike({ likeCount = 1 }) {
    if (!this.running || this.paused || this.phase !== 'QUESTION' || !this.currentQuestion) return;
    const count = Math.max(1, Math.round(Number(likeCount) || 1));
    this.likes += count;

    const target = this.settingsStore.get().likeTarget;
    let newlyTriggered = false;

    if (!this.fiftyFiftyTriggered && this.likes >= target) {
      this.fiftyFiftyTriggered = true;
      newlyTriggered = true;
      const wrongIndices = [0, 1, 2, 3].filter(i => i !== this.currentQuestion.correctIndex);
      // Shuffle wrongIndices and take 2
      for (let i = wrongIndices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
      }
      this.eliminatedIndices = wrongIndices.slice(0, 2).sort((a, b) => a - b);
      this._emitVoice('^Cả phòng đã đủ tim! Kích hoạt trợ giúp năm mươi năm mươi!', 'medium', 'fifty_fifty');
    }

    this.emit('like_progress', {
      likes: this.likes,
      target,
      fiftyFiftyTriggered: this.fiftyFiftyTriggered,
      newlyTriggered,
      eliminatedIndices: [...this.eliminatedIndices]
    });
  }

  handleGift({ userId, nickname, avatar = '', giftName = 'Quà tặng', diamondCount = 1, repeatCount = 1 }) {
    if (!this.running) return;
    const settings = this.settingsStore.get();
    const totalDiamonds = Math.max(1, Math.round((Number(diamondCount) || 1) * (Number(repeatCount) || 1)));
    const player = this._ensurePlayer(userId, nickname, avatar);

    let tier = 'small';
    let multiplier = 2;
    let effectText = 'Nhân x2 điểm!';
    let voicePriority = 'medium';

    if (totalDiamonds >= settings.giftLargeDiamonds) {
      tier = 'large';
      multiplier = 5;
      player.streakShields += 1;
      effectText = 'Nhân x5 điểm + Khiên giữ chuỗi!';
      voicePriority = 'high';
    } else if (totalDiamonds >= settings.giftMediumDiamonds) {
      tier = 'medium';
      multiplier = 3;
      effectText = 'Nhân x3 điểm';
      if (this.phase === 'QUESTION' && !this.timeExtendedThisQuestion) {
        this.timeExtendedThisQuestion = true;
        this.phaseEndsAt += 5000;
        this.questionTotalMs += 5000;
        if (this.paused) {
          this.pausedRemainingMs += 5000;
        }
        effectText = 'Nhân x3 điểm + Thêm 5 giây!';
      }
      voicePriority = 'high';
    }

    const targetMap = this.phase === 'QUESTION'
      ? this.currentQuestionMultipliers
      : this.nextQuestionMultipliers;
    const prev = targetMap.get(player.userId) || 1;
    targetMap.set(player.userId, Math.max(prev, multiplier));

    const payload = {
      userId: player.userId,
      nickname: player.nickname,
      avatar: player.avatar,
      giftName: String(giftName || 'Quà tặng'),
      diamonds: totalDiamonds,
      tier,
      multiplier,
      effectText
    };

    this.emit('gift_event', payload);
    this._giftThanker.bigDiamonds = settings.giftMediumDiamonds;
    if (this._giftThanker.shouldThank(player.userId, totalDiamonds, this._now())) {
      const hypePrefix = tier === 'small' ? '' : '^';
      this._emitVoice(
        `${hypePrefix}Cảm ơn ${speakableName(player.nickname)} đã tặng ${payload.giftName}! ${effectText}`,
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

    if (batch.length === 1) {
      this._emitVoice(`Chào mừng ${speakableName(batch[0].nickname)} vừa tham gia phòng đấu!`, 'low', 'join');
    } else {
      const others = batch.length - 1;
      this._emitVoice(`Chào mừng ${speakableName(batch[0].nickname)} và ${others} bạn mới vừa tham gia!`, 'low', 'join');
    }
  }

  getLeaderboard(limit = 5) {
    return [...this.players.values()]
      .sort((a, b) => b.score - a.score || b.streak - a.streak || b.correctCount - a.correctCount)
      .slice(0, limit)
      .map((p, idx) => ({
        rank: idx + 1,
        userId: p.userId,
        nickname: p.nickname,
        avatar: p.avatar,
        score: p.score,
        streak: p.streak,
        streakShields: p.streakShields,
        lastDelta: p.lastDelta
      }));
  }

  getPublicState() {
    const settings = this.settingsStore.get();
    const now = this._now();
    const remainingMs = this.paused
      ? this.pausedRemainingMs
      : Math.max(0, this.phaseEndsAt - now);

    const safeQuestion = this.currentQuestion
      ? {
          id: this.currentQuestion.id,
          category: this.currentQuestion.category,
          question: this.currentQuestion.question,
          options: this.currentQuestion.options,
          ...(this.phase === 'REVEAL' ? { correctIndex: this.currentQuestion.correctIndex } : {})
        }
      : null;

    return {
      running: this.running,
      paused: this.paused,
      matchNumber: this.matchNumber,
      questionNumber: this.questionNumber,
      questionsPerMatch: settings.questionsPerMatch,
      phase: this.phase,
      remainingMs,
      totalMs: this.phase === 'QUESTION'
        ? this.questionTotalMs
        : Math.max(1000, this.phaseEndsAt - this.phaseStartedAt),
      question: safeQuestion,
      answerCount: this.answers.size,
      likes: this.likes,
      likeTarget: settings.likeTarget,
      fiftyFiftyTriggered: this.fiftyFiftyTriggered,
      eliminatedIndices: [...this.eliminatedIndices],
      revealStats: this.phase === 'REVEAL' ? this.lastRevealStats : null,
      leaderboard: this.getLeaderboard(5),
      podium: this.phase === 'PODIUM' ? this.getLeaderboard(3) : null,
      totalPlayers: this.players.size,
      audioSettings: settings.audio
    };
  }
}
