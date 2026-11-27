import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GameEngine, parseAnswer } from '../server/gameEngine.js';
import { QuestionStore } from '../server/questionStore.js';
import { SettingsStore } from '../server/settingsStore.js';

function createFixture(settingOverrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-engine-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  const questions = [
    { id: 'q1', category: 'Test', question: 'Q1?', options: ['A1', 'B1', 'C1', 'D1'], correctIndex: 1 },
    { id: 'q2', category: 'Test', question: 'Q2?', options: ['A2', 'B2', 'C2', 'D2'], correctIndex: 2 },
    { id: 'q3', category: 'Test', question: 'Q3?', options: ['A3', 'B3', 'C3', 'D3'], correctIndex: 0 }
  ];
  fs.writeFileSync(qFile, JSON.stringify(questions));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    questionDurationSec: 20,
    revealDurationSec: 5,
    leaderboardDurationSec: 6,
    podiumDurationSec: 10,
    questionsPerMatch: 2,
    likeTarget: 100,
    giftMediumDiamonds: 10,
    giftLargeDiamonds: 100,
    ...settingOverrides
  });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, {
    nowFn: () => now,
    autoTick: false
  });
  const advance = (ms) => {
    now += ms;
    engine.tick();
  };
  const cleanup = () => {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { engine, advance, cleanup, settingsStore };
}

test('parseAnswer parses valid A-D and 1-4 comments and ignores normal chat', () => {
  assert.equal(parseAnswer('a'), 0);
  assert.equal(parseAnswer('B!'), 1);
  assert.equal(parseAnswer('2'), 1);
  assert.equal(parseAnswer('c nhé'), 2);
  assert.equal(parseAnswer('4.'), 3);
  assert.equal(parseAnswer('  D  '), 3);
  assert.equal(parseAnswer('hello shop'), null);
  assert.equal(parseAnswer('anh ơi'), null);
  assert.equal(parseAnswer('100 điểm'), null);
  assert.equal(parseAnswer(''), null);
});

test('first valid comment wins per viewer per question (anti-spam)', () => {
  const { engine, advance, cleanup } = createFixture();
  try {
    engine.start();
    const correctIdx = engine.currentQuestion.correctIndex;
    const wrongIdx = (correctIdx + 1) % 4;
    const letters = ['A', 'B', 'C', 'D'];

    engine.handleComment({ userId: 'u1', nickname: 'Minh', avatar: '', comment: letters[wrongIdx] });
    engine.handleComment({ userId: 'u1', nickname: 'Minh', avatar: '', comment: letters[correctIdx] });

    advance(20_000); // Move to REVEAL
    assert.equal(engine.phase, 'REVEAL');
    assert.equal(engine.players.get('u1').score, 0);
  } finally {
    cleanup();
  }
});

test('scoring applies speed bonus, streak multiplier capped at 1.5x, and gift multipliers + streak shield', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 10 });
  try {
    engine.start();
    const letters = ['A', 'B', 'C', 'D'];

    // Question 1: Small gift (x2), answered halfway (10s left of 20s => 500 + 250 = 750 * 1.0 * 2 = 1500)
    engine.handleGift({ userId: 'u1', nickname: 'Lan', avatar: '', giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
    advance(10_000);
    engine.handleComment({ userId: 'u1', nickname: 'Lan', avatar: '', comment: letters[engine.currentQuestion.correctIndex] });
    advance(10_000); // -> REVEAL
    assert.equal(engine.players.get('u1').score, 1500);
    assert.equal(engine.players.get('u1').streak, 1);

    // Move to Question 2
    advance(5_000); // -> LEADERBOARD
    advance(6_000); // -> QUESTION 2

    // Large gift (x5 + Streak Shield) answered immediately (0ms elapsed => 1000 * 1.1 * 5 = 5500)
    engine.handleGift({ userId: 'u1', nickname: 'Lan', avatar: '', giftName: 'Sư tử', diamondCount: 200, repeatCount: 1 });
    engine.handleComment({ userId: 'u1', nickname: 'Lan', avatar: '', comment: letters[engine.currentQuestion.correctIndex] });
    advance(20_000); // -> REVEAL
    assert.equal(engine.players.get('u1').score, 1500 + 5500);
    assert.equal(engine.players.get('u1').streak, 2);
    assert.equal(engine.players.get('u1').streakShields, 1);

    // Move to Question 3: answer WRONG -> Streak Shield preserves streak=2 and decrements shield to 0
    advance(5_000);
    advance(6_000);
    const wrongIdx = (engine.currentQuestion.correctIndex + 1) % 4;
    engine.handleComment({ userId: 'u1', nickname: 'Lan', avatar: '', comment: letters[wrongIdx] });
    advance(20_000);
    assert.equal(engine.players.get('u1').streak, 2);
    assert.equal(engine.players.get('u1').streakShields, 0);
  } finally {
    cleanup();
  }
});

test('50/50 likes removes exactly 2 wrong options once per question and never removes correctIndex', () => {
  const { engine, cleanup } = createFixture({ likeTarget: 50 });
  try {
    engine.start();
    const correctIdx = engine.currentQuestion.correctIndex;
    const likeEvents = [];
    engine.on('like_progress', (e) => likeEvents.push(e));

    engine.handleLike({ userId: 'u1', nickname: 'A', likeCount: 30 });
    assert.equal(engine.fiftyFiftyTriggered, false);

    engine.handleLike({ userId: 'u2', nickname: 'B', likeCount: 100 });
    assert.equal(engine.fiftyFiftyTriggered, true);
    assert.equal(engine.eliminatedIndices.length, 2);
    assert.equal(engine.eliminatedIndices.includes(correctIdx), false);

    // Extra likes must not re-trigger or eliminate more options
    const snapshot = [...engine.eliminatedIndices];
    engine.handleLike({ userId: 'u3', nickname: 'C', likeCount: 500 });
    assert.deepEqual(engine.eliminatedIndices, snapshot);
  } finally {
    cleanup();
  }
});

test('medium gift extends question timer by +5s once and queues multiplier if sent during REVEAL', () => {
  const { engine, advance, cleanup } = createFixture();
  try {
    engine.start();
    const initialEnd = engine.phaseEndsAt;
    engine.handleGift({ userId: 'u1', nickname: 'Nam', avatar: '', giftName: 'Gấu', diamondCount: 25, repeatCount: 1 });
    assert.equal(engine.phaseEndsAt, initialEnd + 5000);

    // Second medium gift on same question does not add another +5s
    engine.handleGift({ userId: 'u2', nickname: 'Hoa', avatar: '', giftName: 'Gấu', diamondCount: 25, repeatCount: 1 });
    assert.equal(engine.phaseEndsAt, initialEnd + 5000);

    // Move to REVEAL and send a gift -> queued for next question
    advance(25_000);
    assert.equal(engine.phase, 'REVEAL');
    engine.handleGift({ userId: 'u3', nickname: 'An', avatar: '', giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
    advance(5_000); // LEADERBOARD
    advance(6_000); // QUESTION 2
    assert.equal(engine.getActiveMultiplier('u3'), 2);
  } finally {
    cleanup();
  }
});

test('auto loop transitions through QUESTION -> REVEAL -> LEADERBOARD -> PODIUM -> new match even with 0 players', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 2 });
  try {
    engine.start();
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.questionNumber, 1);

    advance(20_000);
    assert.equal(engine.phase, 'REVEAL');
    advance(5_000);
    assert.equal(engine.phase, 'LEADERBOARD');
    advance(6_000);
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.questionNumber, 2);

    advance(20_000);
    assert.equal(engine.phase, 'REVEAL');
    advance(5_000);
    assert.equal(engine.phase, 'PODIUM');
    advance(10_000);
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.questionNumber, 1);
    assert.equal(engine.matchNumber, 2);
  } finally {
    cleanup();
  }
});

test('member join voice announcements throttle with cooldown and batch multiple joins', () => {
  const { engine, advance, cleanup } = createFixture({ audio: { joinCooldownSec: 8 } });
  try {
    const voices = [];
    engine.on('voice_announce', (v) => voices.push(v));
    engine.start();
    voices.length = 0; // ignore initial announcements if any

    engine.handleMemberJoin({ userId: 'm1', nickname: 'Tuấn' });
    assert.equal(voices.length, 1);
    assert.match(voices[0].text, /Tuấn/);
    assert.equal(voices[0].priority, 'low');

    // Rapid burst of 3 more joins within cooldown -> buffered, not announced immediately
    engine.handleMemberJoin({ userId: 'm2', nickname: 'Mai' });
    engine.handleMemberJoin({ userId: 'm3', nickname: 'Hùng' });
    engine.handleMemberJoin({ userId: 'm4', nickname: 'Vy' });
    assert.equal(voices.length, 1);

    // After 8s cooldown passes, next tick flushes a single batched greeting
    advance(8_000);
    const joinVoices = voices.filter(v => v.category === 'join');
    assert.equal(joinVoices.length, 2);
    assert.match(joinVoices[1].text, /Mai/);
    assert.match(joinVoices[1].text, /2 bạn mới/);
  } finally {
    cleanup();
  }
});

test('gifts during PODIUM carry over into next match, pause protects +5s gift, and IDLE recovers when questions return', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 1 });
  try {
    engine.start();

    // Pause during QUESTION: comments ignored, medium gift extends pausedRemainingMs
    engine.pause();
    const acceptedWhilePaused = engine.handleComment({ userId: 'u1', nickname: 'A', comment: 'A' });
    assert.equal(acceptedWhilePaused, false);
    engine.handleGift({ userId: 'u1', nickname: 'A', giftName: 'Gấu', diamondCount: 25, repeatCount: 1 });
    engine.resume();
    assert.equal(engine.getPublicState().remainingMs, 25_000);

    // Advance to PODIUM
    advance(25_000); // REVEAL
    advance(5_000);  // PODIUM
    assert.equal(engine.phase, 'PODIUM');

    // Send Large gift during PODIUM -> must survive transition into Match 2
    engine.handleGift({ userId: 'u9', nickname: 'Linh', giftName: 'Sư tử', diamondCount: 200, repeatCount: 1 });
    advance(10_000); // Match 2 QUESTION 1
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.matchNumber, 2);
    assert.equal(engine.getActiveMultiplier('u9'), 5);
    assert.equal(engine.players.get('u9')?.streakShields, 1);

    // Empty bank -> IDLE -> recover on skipPhase once a question is added
    for (const q of engine.questionStore.getAll()) {
      engine.questionStore.remove(q.id);
    }
    engine.skipPhase(); // REVEAL
    engine.skipPhase(); // PODIUM
    engine.skipPhase(); // QUESTION -> bank empty -> IDLE
    assert.equal(engine.phase, 'IDLE');

    engine.questionStore.add({ category: 'Mới', question: 'Q mới?', options: ['1', '2', '3', '4'], correctIndex: 0 });
    engine.skipPhase();
    assert.equal(engine.phase, 'QUESTION');
  } finally {
    cleanup();
  }
});

