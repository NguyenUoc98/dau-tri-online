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
    intermissionDurationSec: 0,
    questionsPerMatch: 2,
    likeTarget: 100,
    giftMediumDiamonds: 10,
    giftLargeDiamonds: 100,
    lobbyEnabled: false,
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

    // Question 1: Rose (NO score multiplier), answered halfway (10s left of 20s => 500 + 250 = 750)
    engine.handleGift({ userId: 'u1', nickname: 'Lan', avatar: '', giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
    advance(10_000);
    engine.handleComment({ userId: 'u1', nickname: 'Lan', avatar: '', comment: letters[engine.currentQuestion.correctIndex] });
    advance(10_000); // -> REVEAL
    assert.equal(engine.players.get('u1').score, 750);
    assert.equal(engine.players.get('u1').streak, 1);

    // Move to Question 2
    advance(5_000); // -> LEADERBOARD
    advance(6_000); // -> QUESTION 2

    // OK gift when nobody has brokenStreak grants 1 shield (NO score multiplier!)
    engine.handleGift({ userId: 'u1', nickname: 'Lan', avatar: '', giftName: 'OK', diamondCount: 50, repeatCount: 1 });
    assert.equal(engine.players.get('u1').streakShields, 1);
    engine.handleComment({ userId: 'u1', nickname: 'Lan', avatar: '', comment: letters[engine.currentQuestion.correctIndex] });
    advance(20_000); // -> REVEAL
    assert.equal(engine.players.get('u1').score, 750 + 1100);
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

test('exact TikTok gifts: Rose 50/50, Doughnut swap, Piggy +1q, Clover -1q, Finger Heart break streaks, OK restore room', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 5, likeTarget: 300 });
  try {
    engine.start();
    const firstQId = engine.currentQuestion.id;

    // Rose triggers 50/50 immediately in Quiz
    engine.handleGift({ userId: 'u1', nickname: 'An', giftName: 'Hoa hồng', diamondCount: 1 });
    assert.equal(engine.fiftyFiftyTriggered, true);
    assert.equal(engine.eliminatedIndices.length, 2);

    // Doughnut swaps to a different question immediately without advancing questionNumber
    engine.handleGift({ userId: 'u2', nickname: 'Bình', giftName: 'Bánh vòng', diamondCount: 30 });
    assert.notEqual(engine.currentQuestion.id, firstQId);
    assert.equal(engine.questionNumber, 1);

    // Piggy adds +1 question; Clover removes 1 question
    engine.handleGift({ userId: 'u3', nickname: 'Châu', giftName: 'Chú heo may mắn', diamondCount: 10 });
    assert.equal(engine.getPublicState().questionsPerMatch, 6);
    engine.handleGift({ userId: 'u4', nickname: 'Dũng', giftName: 'Cỏ bốn lá', diamondCount: 10 });
    assert.equal(engine.getPublicState().questionsPerMatch, 5);

    // Finger Heart breaks shields/streaks across the whole room; OK restores broken streaks for the whole room
    const p1 = engine._ensurePlayer('u1', 'An');
    const p2 = engine._ensurePlayer('u2', 'Bình');
    p1.streak = 4;
    p2.streak = 2;
    p2.streakShields = 1;
    engine.handleGift({ userId: 'u3', nickname: 'Châu', giftName: 'Bắn tim', diamondCount: 5 });
    assert.equal(p1.streak, 0);
    assert.equal(p1.brokenStreak, 4);
    assert.equal(p2.streakShields, 0);
    assert.equal(p2.streak, 2); // shield absorbed the break

    engine.handleGift({ userId: 'u4', nickname: 'Dũng', giftName: 'OK', diamondCount: 50 });
    assert.equal(p1.streak, 4);
    assert.equal(p1.brokenStreak, 0);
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

test('gifts during PODIUM carry over into next match, pause blocks comments, and IDLE recovers when questions return', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 1 });
  try {
    engine.start();

    // Pause during QUESTION: comments ignored, OK gift adds shield without extending timer
    engine.pause();
    const acceptedWhilePaused = engine.handleComment({ userId: 'u1', nickname: 'A', comment: 'A' });
    assert.equal(acceptedWhilePaused, false);
    engine.handleGift({ userId: 'u1', nickname: 'A', giftName: 'OK', diamondCount: 50, repeatCount: 1 });
    engine.resume();
    assert.equal(engine.getPublicState().remainingMs, 20_000);
    assert.equal(engine.players.get('u1').streakShields, 1);

    // Advance to PODIUM
    advance(20_000); // REVEAL
    advance(5_000);  // PODIUM
    assert.equal(engine.phase, 'PODIUM');

    // Send OK gift during PODIUM -> shield must survive transition into Match 2
    engine.handleGift({ userId: 'u9', nickname: 'Linh', giftName: 'OK', diamondCount: 50, repeatCount: 1 });
    advance(10_000); // Match 2 QUESTION 1
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.matchNumber, 2);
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


test('spin wheel picks a category before each question when 2+ categories exist', () => {
  const { engine, advance, cleanup } = createFixture({ spinDurationSec: 4 });
  try {
    engine.questionStore.add({ category: 'Lịch sử', question: 'LS1?', options: ['1', '2', '3', '4'], correctIndex: 0 });
    engine.questionStore.add({ category: 'Lịch sử', question: 'LS2?', options: ['1', '2', '3', '4'], correctIndex: 0 });
    engine.start();
    assert.equal(engine.phase, 'SPIN');
    const st = engine.getPublicState();
    assert.ok(st.spin.categories.length >= 2);
    assert.equal(st.spin.categories[st.spin.selectedIndex], st.spin.category);
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'U1', comment: 'A' }), false);
    const picked = st.spin.category;
    advance(4000);
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.questionNumber, 1);
    assert.equal(engine.currentQuestion.category, picked);
    assert.equal(engine.getPublicState().spin, null);
  } finally {
    cleanup();
  }
});

test('spin wheel shows every category but only stops on one that still has unused questions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-spin-deck-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'q-1', category: 'A', question: 'A1?', options: ['1', '2', '3', '4'], correctIndex: 0 },
    { id: 'q-2', category: 'A', question: 'A2?', options: ['1', '2', '3', '4'], correctIndex: 1 },
    { id: 'q-3', category: 'B', question: 'B1?', options: ['1', '2', '3', '4'], correctIndex: 2 }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({ lobbyEnabled: false, spinDurationSec: 4, questionDurationSec: 20 });
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => 1_000_000, autoTick: false });

  try {
    // Rút hết câu của chủ đề A trong chu kỳ hiện tại
    questionStore.nextQuestion([], 'A', null, 'quiz');
    questionStore.nextQuestion([], 'A', null, 'quiz');

    engine.start();
    const st = engine.getPublicState();
    assert.deepEqual([...st.spin.categories].sort(), ['A', 'B'], 'Vòng quay vẫn phải hiện đủ chủ đề');
    assert.equal(st.spin.category, 'B', 'Chỉ được dừng ở chủ đề còn câu chưa dùng');
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'U1', comment: 'A' }), false);
    engine.skipPhase();
    assert.equal(engine.currentQuestion.category, 'B');
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('spin wheel is skipped when spinDurationSec is 0', () => {
  const { engine, cleanup } = createFixture({ spinDurationSec: 0 });
  try {
    engine.questionStore.add({ category: 'Lịch sử', question: 'LS1?', options: ['1', '2', '3', '4'], correctIndex: 0 });
    engine.start();
    assert.equal(engine.phase, 'QUESTION');
  } finally {
    cleanup();
  }
});

test('lobby waits for enough players, then counts down into the first question', () => {
  const { engine, advance, cleanup } = createFixture({ lobbyEnabled: true, lobbyMinPlayers: 3 });
  try {
    engine.start();
    assert.equal(engine.phase, 'LOBBY');
    engine.handleMemberJoin({ userId: 'a', nickname: 'An' });
    assert.equal(engine.handleComment({ userId: 'b', nickname: 'Bình', comment: 'hi' }), false);
    advance(60_000);
    assert.equal(engine.phase, 'LOBBY');
    assert.equal(engine.getPublicState().lobby.players, 2);
    engine.setViewerCount(5);
    assert.equal(engine.getPublicState().lobby.counting, true);
    advance(4000);
    assert.equal(engine.phase, 'LOBBY');
    advance(1000);
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.questionNumber, 1);
    assert.equal(engine.getPublicState().lobby, null);
  } finally {
    cleanup();
  }
});

test('lobby with lobbyMinPlayers 0 only starts when admin starts it', () => {
  const { engine, advance, cleanup } = createFixture({ lobbyEnabled: true, lobbyMinPlayers: 0 });
  try {
    engine.start();
    engine.setViewerCount(9999);
    advance(30_000);
    assert.equal(engine.phase, 'LOBBY');
    assert.equal(engine.startFromLobby(), true);
    advance(5000);
    assert.equal(engine.phase, 'QUESTION');
    engine.enterLobby();
    assert.equal(engine.phase, 'LOBBY');
    assert.equal(engine.questionNumber, 0);
  } finally {
    cleanup();
  }
});

test('ttsLevel low/off and tiktokSafeMode curb robotic chatter and gift-baiting speech', () => {
  const { engine, advance, cleanup, settingsStore } = createFixture({
    tiktokSafeMode: true,
    audio: { ttsLevel: 'low', joinCooldownSec: 8 }
  });
  try {
    const voices = [];
    engine.on('voice_announce', (v) => voices.push(v));
    engine.start();

    // In 'low' mode: member joins and small gifts do NOT trigger gift/join TTS
    engine.handleMemberJoin({ userId: 'm1', nickname: 'Tuấn' });
    engine.handleGift({ userId: 'm1', nickname: 'Tuấn', giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
    assert.equal(voices.filter(v => v.category === 'join' || v.category === 'gift').length, 0);

    // Medium/large gift triggers natural safe announcement (no multiplier/point bait)
    engine.handleGift({ userId: 'm2', nickname: 'Minh', giftName: 'OK', diamondCount: 200, repeatCount: 1 });
    const giftVoices = voices.filter(v => v.category === 'gift');
    assert.equal(giftVoices.length, 1);
    assert.doesNotMatch(giftVoices[0].text, /x5|nhân/i);

    // Reveal does NOT trigger TTS in 'low' mode
    advance(20_000);
    assert.equal(engine.phase, 'REVEAL');
    assert.equal(voices.filter(v => v.category === 'reveal').length, 0);

    // In 'off' mode: even Podium emits zero voice announcements
    settingsStore.update({ audio: { ttsLevel: 'off' } });
    advance(5_000); // LEADERBOARD
    advance(6_000); // Q2
    advance(20_000); // REVEAL
    advance(5_000); // PODIUM
    assert.equal(engine.phase, 'PODIUM');
    assert.equal(voices.filter(v => v.category === 'podium').length, 0);
  } finally {
    cleanup();
  }
});

test('lobby follows live viewer count down when people leave and cancels auto countdown', () => {
  const { engine, advance, cleanup } = createFixture({ lobbyEnabled: true, lobbyMinPlayers: 5 });
  try {
    engine.start();
    for (const id of ['a', 'b', 'c', 'd']) engine.handleMemberJoin({ userId: id, nickname: id });
    engine.setViewerCount(6, true);
    assert.equal(engine.getPublicState().lobby.players, 6);
    assert.equal(engine.getPublicState().lobby.counting, true);
    engine.setViewerCount(3, true); // 3 người rời live
    const st = engine.getPublicState().lobby;
    assert.equal(st.players, 3); // không giữ số cũ, cũng không lấy số người từng vào (4)
    assert.equal(st.counting, false);
    advance(10_000);
    assert.equal(engine.phase, 'LOBBY');
    engine.setViewerCount(0, false); // ngắt TikTok → quay về đếm người đã vào phòng
    assert.equal(engine.getPublicState().lobby.players, 4);
  } finally {
    cleanup();
  }
});

test('admin-started lobby countdown is not cancelled when viewers drop', () => {
  const { engine, advance, cleanup } = createFixture({ lobbyEnabled: true, lobbyMinPlayers: 5 });
  try {
    engine.start();
    engine.setViewerCount(2, true);
    assert.equal(engine.startFromLobby(), true);
    engine.setViewerCount(1, true);
    advance(5000);
    assert.equal(engine.phase, 'QUESTION');
  } finally {
    cleanup();
  }
});

test('lobby audience list shrinks with live viewer count', () => {
  const { engine, cleanup } = createFixture({ lobbyEnabled: true, lobbyMinPlayers: 50 });
  try {
    engine.start();
    engine.setViewerCount(3, true);
    for (const id of ['a', 'b', 'c']) engine.handleMemberJoin({ userId: id, nickname: id });
    assert.equal(engine.getPublicState().lobby.joined, 3);
    engine.setViewerCount(1, true); // 2 người rời live
    const st = engine.getPublicState().lobby;
    assert.equal(st.joined, 1);
    assert.deepEqual(st.recent.map(p => p.nickname), ['c']);
  } finally {
    cleanup();
  }
});

test('bots joining during live LOBBY increment player count and appear alongside real viewers', () => {
  const { engine, cleanup } = createFixture({ lobbyEnabled: true, lobbyMinPlayers: 5 });
  try {
    engine.start();
    engine.setViewerCount(1, true); // 1 real viewer on TikTok Live
    engine.handleMemberJoin({ userId: 'real-1', nickname: 'Khán giả thật' });
    assert.equal(engine.getPublicState().lobby.players, 1);

    // Turn on bots: bots must add to live viewer count & appear in lobby recent list
    engine.handleMemberJoin({ userId: 'bot-0', nickname: 'Minh Khôi' });
    engine.handleMemberJoin({ userId: 'bot-1', nickname: 'Ngọc Anh' });
    const st = engine.getPublicState().lobby;
    assert.equal(st.players, 3);
    assert.equal(st.joined, 3);
    assert.ok(st.recent.some(p => p.nickname === 'Minh Khôi'));
    assert.ok(st.recent.some(p => p.nickname === 'Khán giả thật'));

    // Clearing bots restores count back to 1 real viewer
    engine.clearLobbyBots();
    assert.equal(engine.getPublicState().lobby.players, 1);
    assert.equal(engine.getPublicState().lobby.joined, 1);
  } finally {
    cleanup();
  }
});

test('questions never repeat within the same match even when spin wheel switches categories', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 15, spinDurationSec: 2 });
  try {
    // Add 15 more questions across 3 categories (total 18)
    for (let i = 0; i < 5; i++) {
      engine.questionStore.add({ category: 'Đố mẹo', question: `Mẹo ${i}?`, options: ['1', '2', '3', '4'], correctIndex: 0 });
      engine.questionStore.add({ category: 'Lịch sử', question: `Sử ${i}?`, options: ['1', '2', '3', '4'], correctIndex: 1 });
      engine.questionStore.add({ category: 'Khoa học', question: `KH ${i}?`, options: ['1', '2', '3', '4'], correctIndex: 2 });
    }
    engine.start();
    const askedIds = [];
    for (let round = 0; round < 15; round++) {
      if (engine.phase === 'SPIN') advance(2_000);
      assert.equal(engine.phase, 'QUESTION');
      askedIds.push(engine.currentQuestion.id);
      advance(20_000); // REVEAL
      advance(5_000);  // LEADERBOARD or PODIUM
      if (engine.phase === 'LEADERBOARD') advance(6_000);
    }
    assert.equal(askedIds.length, 15);
    assert.equal(new Set(askedIds).size, 15, 'No question should ever repeat within a single match');
  } finally {
    cleanup();
  }
});

test('intermission phase runs between PODIUM and new match with countdown and preserves queued gifts', () => {
  const { engine, advance, cleanup } = createFixture({
    questionsPerMatch: 1,
    intermissionDurationSec: 8,
    spinDurationSec: 0
  });
  try {
    const voices = [];
    engine.on('voice_announce', (v) => voices.push(v));
    engine.start();
    advance(20_000); // REVEAL
    advance(5_000);  // PODIUM
    assert.equal(engine.phase, 'PODIUM');

    // Gift during PODIUM should survive INTERMISSION into Match 2
    engine.handleGift({ userId: 'u8', nickname: 'Hải', giftName: 'Sư tử', diamondCount: 200, repeatCount: 1 });
    advance(10_000); // -> INTERMISSION
    assert.equal(engine.phase, 'INTERMISSION');
    assert.equal(engine.matchNumber, 2);
    assert.equal(engine.questionNumber, 0);
    assert.ok(voices.some(v => v.category === 'intermission'));

    // Still in INTERMISSION after 5s, enters QUESTION after remaining 3s
    advance(5_000);
    assert.equal(engine.phase, 'INTERMISSION');
    advance(3_000);
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.questionNumber, 1);
    assert.equal(engine.players.get('u8')?.streakShields, 1);
  } finally {
    cleanup();
  }
});

test('bot scores are moderately scaled and a late real player is visible but not instantly top 1', () => {
  const { engine, advance, cleanup } = createFixture({ questionsPerMatch: 5 });
  try {
    engine.start();
    const correct = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    const wrong = ['A', 'B', 'C', 'D'][(engine.currentQuestion.correctIndex + 1) % 4];
    // 12 bot trả lời đúng ngay lập tức, người thật trả lời đúng ở giây cuối
    for (let i = 0; i < 12; i++) engine.handleComment({ userId: `bot-${i}`, nickname: `Bot ${i}`, comment: correct });
    advance(19_000);
    engine.handleComment({ userId: 'real-1', nickname: 'Người thật', comment: correct });
    engine.handleComment({ userId: 'real-2', nickname: 'Người sai', comment: wrong });
    advance(1_000);
    const board = engine.getLeaderboard(10, { ensureReal: true });
    assert.equal(board.length, 10);
    const real = board.find(p => p.userId === 'real-1');
    assert.ok(real, 'người thật phải có tên trên bảng');
    assert.ok(real.rank > 1, 'trả lời chậm ở câu đầu không nên nhảy lên hạng 1');
    for (let i = 0; i < 12; i++) {
      const bot = engine.players.get(`bot-${i}`);
      assert.ok(bot.score >= 440 && bot.score <= 860, `bot score ${bot.score}`);
    }
  } finally {
    cleanup();
  }
});

test('ensureReal pulls a low-ranked real scorer into the top list with their true rank', () => {
  const { engine, cleanup } = createFixture();
  try {
    for (let i = 0; i < 12; i++) {
      const p = engine._ensurePlayer(`bot-${i}`, `Bot ${i}`);
      p.score = 1000 - i;
    }
    const real = engine._ensurePlayer('real-x', 'Khán giả');
    real.score = 10;
    const board = engine.getLeaderboard(10, { ensureReal: true });
    assert.equal(board.length, 10);
    assert.equal(board[9].userId, 'real-x');
    assert.equal(board[9].rank, 13);
    assert.equal(engine.getLeaderboard(10).some(p => p.userId === 'real-x'), false);
  } finally {
    cleanup();
  }
});


test('custom preset MC lines speak during intermission (twice when >= 22s) and randomly in-match', () => {
  const { engine, advance, cleanup } = createFixture({
    questionsPerMatch: 4,
    questionDurationSec: 10,
    revealDurationSec: 2,
    leaderboardDurationSec: 2,
    podiumDurationSec: 3,
    intermissionDurationSec: 30,
    audio: {
      ttsEnabled: true,
      ttsLevel: 'low',
      intermissionLines: ['Nghỉ giải lao chuẩn bị trận {match}!', 'Bấm theo dõi kênh nhé cả nhà!'],
      randomMatchLines: ['Nhanh tay chọn đáp án nhé!', 'Đủ {likeTarget} tim mở 50/50!'],
      randomLineEveryQuestions: 2
    }
  });
  try {
    const voices = [];
    engine.on('voice_announce', (v) => voices.push(v));
    engine.start(); // Q1: should NOT fire random line immediately
    assert.equal(voices.filter(v => v.category === 'custom_random').length, 0);

    // Advance through Q1 -> Q2 -> Q3 -> Q4 -> PODIUM -> INTERMISSION
    advance(10_000); // REVEAL Q1
    advance(2_000);  // LB Q1
    advance(2_000);  // Q2 (triggers first custom_random)
    const randomAfterQ2 = voices.filter(v => v.category === 'custom_random');
    assert.equal(randomAfterQ2.length, 1);
    assert.ok(
      randomAfterQ2[0].text === 'Nhanh tay chọn đáp án nhé!' ||
      randomAfterQ2[0].text === 'Đủ 100 tim mở 50/50!'
    );

    // Finish match to enter INTERMISSION
    advance(10_000); advance(2_000); advance(2_000); // Q3
    advance(10_000); advance(2_000); advance(2_000); // Q4
    advance(10_000); // REVEAL Q4
    advance(2_000);  // PODIUM
    advance(3_000);  // INTERMISSION (30s)
    assert.equal(engine.phase, 'INTERMISSION');
    assert.equal(engine.matchNumber, 2);

    const interVoices1 = voices.filter(v => v.category === 'intermission');
    assert.equal(interVoices1.length, 1);
    assert.ok(
      interVoices1[0].text === 'Nghỉ giải lao chuẩn bị trận 2!' ||
      interVoices1[0].text === 'Bấm theo dõi kênh nhé cả nhà!'
    );

    // Halfway through 30s intermission (after 16s), should speak the 2nd distinct preset line
    advance(16_000);
    const interVoices2 = voices.filter(v => v.category === 'intermission');
    assert.equal(interVoices2.length, 2);
    assert.notEqual(interVoices2[0].text, interVoices2[1].text);
  } finally {
    cleanup();
  }
});

test('hallOfFame tracks cumulative match wins for real Top 1 players and ignores bots', () => {
  const { engine, advance, cleanup } = createFixture({
    questionsPerMatch: 1,
    questionDurationSec: 10,
    revealDurationSec: 2,
    leaderboardDurationSec: 2,
    podiumDurationSec: 3,
    intermissionDurationSec: 5,
    botsEnabled: false
  });
  try {
    engine.start();

    // Match 1: real player u1 answers correctly and wins
    let correctLetter = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'u1', nickname: 'Alice', comment: correctLetter });
    engine.handleComment({ userId: 'bot-1', nickname: 'Bot1', comment: correctLetter });
    advance(10_000); // REVEAL
    advance(2_000);  // PODIUM

    assert.equal(engine.phase, 'PODIUM');
    const statePodium1 = engine.getPublicState();
    assert.equal(statePodium1.podium[0].userId, 'u1');
    assert.equal(statePodium1.podium[0].wins, 1);
    assert.equal(statePodium1.hallOfFame.length, 1);
    assert.deepEqual(
      { userId: statePodium1.hallOfFame[0].userId, wins: statePodium1.hallOfFame[0].wins },
      { userId: 'u1', wins: 1 }
    );

    // Enter INTERMISSION -> hallOfFame remains available
    advance(3_000);
    assert.equal(engine.phase, 'INTERMISSION');
    assert.equal(engine.getPublicState().hallOfFame[0].wins, 1);

    // Match 2: bot-2 wins (u1 doesn't play) -> bot must NOT be recorded in hallOfFame
    advance(5_000);
    correctLetter = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'bot-2', nickname: 'Bot2', comment: correctLetter });
    advance(10_000); // REVEAL
    advance(2_000);  // PODIUM
    assert.equal(engine.getPublicState().hallOfFame.length, 1);

    // Match 3: u1 wins again -> wins becomes 2
    advance(3_000); // INTERMISSION
    advance(5_000); // Q1 Match 3
    correctLetter = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'u1', nickname: 'Alice', comment: correctLetter });
    advance(10_000); // REVEAL
    advance(2_000);  // PODIUM
    const statePodium3 = engine.getPublicState();
    assert.equal(statePodium3.podium[0].wins, 2);
    assert.equal(statePodium3.hallOfFame[0].wins, 2);
  } finally {
    cleanup();
  }
});

test('LEADERBOARD voice announcement reads Top 3 players when available', () => {
  const { engine, advance, cleanup } = createFixture({
    questionsPerMatch: 2,
    questionDurationSec: 10,
    revealDurationSec: 2,
    leaderboardDurationSec: 5,
    botsEnabled: false,
    ttsLevel: 'normal'
  });
  const voices = [];
  engine.on('voice_announce', (v) => voices.push(v));
  try {
    engine.start();
    const correctLetter = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'u1', nickname: 'An', comment: correctLetter });
    advance(500);
    engine.handleComment({ userId: 'u2', nickname: 'Bình', comment: correctLetter });
    advance(500);
    engine.handleComment({ userId: 'u3', nickname: 'Châu', comment: correctLetter });

    advance(9_000); // REVEAL
    advance(2_000); // LEADERBOARD
    assert.equal(engine.phase, 'LEADERBOARD');
    const lbVoice = voices.find(v => v.category === 'leaderboard');
    assert.ok(lbVoice);
    assert.ok(lbVoice.text.includes('An'));
    assert.ok(lbVoice.text.includes('Bình'));
    assert.ok(lbVoice.text.includes('Châu'));
  } finally {
    cleanup();
  }
});

test('LEADERBOARD voice commentary calls out rank overtakes, jumps, and score multipliers', () => {
  const { engine, advance, cleanup } = createFixture({
    questionsPerMatch: 3,
    questionDurationSec: 10,
    revealDurationSec: 2,
    leaderboardDurationSec: 4,
    botsEnabled: false,
    ttsLevel: 'normal'
  });
  const voices = [];
  engine.on('voice_announce', (v) => voices.push(v));
  try {
    engine.start();
    // Q1: Long #1, Minh #2, An #3, Phong #4 (wrong/no answer)
    const c1 = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'u_long', nickname: 'Long', comment: c1 });
    advance(1_000);
    engine.handleComment({ userId: 'u_minh', nickname: 'Minh', comment: c1 });
    advance(1_000);
    engine.handleComment({ userId: 'u_an', nickname: 'An', comment: c1 });
    advance(8_000); // REVEAL Q1
    advance(2_000); // LEADERBOARD Q1
    advance(4_000); // Q2

    // Q2: Minh answers fast -> takes #1 from Long; Phong answers -> enters Top 3
    const c2 = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleGift({ userId: 'u_phong', nickname: 'Phong', giftName: 'Chú heo may mắn', diamondCount: 10 });
    engine.handleComment({ userId: 'u_minh', nickname: 'Minh', comment: c2 });
    advance(500);
    engine.handleComment({ userId: 'u_phong', nickname: 'Phong', comment: c2 });
    advance(9_500); // REVEAL Q2
    advance(2_000); // LEADERBOARD Q2

    const lbVoices = voices.filter(v => v.category === 'leaderboard');
    assert.equal(lbVoices.length, 2);
    const secondText = lbVoices[1].text;
    assert.ok(secondText.includes('Minh'), `expected Minh in: ${secondText}`);
    assert.ok(secondText.includes('Long'), `expected Long in: ${secondText}`);
    assert.ok(secondText.includes('Phong'), `expected Phong in: ${secondText}`);
  } finally {
    cleanup();
  }
});

test('LEADERBOARD voice commentary skips unchanged Top 3 and unchanged slots (e.g. Top 1 stays Top 1)', () => {
  const { engine, advance, cleanup } = createFixture({
    questionsPerMatch: 4,
    questionDurationSec: 10,
    revealDurationSec: 2,
    leaderboardDurationSec: 4,
    botsEnabled: false,
    ttsLevel: 'normal'
  });
  const voices = [];
  engine.on('voice_announce', (v) => voices.push(v));
  try {
    engine.start();
    // Q1: An #1, Bình #2, Châu #3
    const c1 = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'u_an', nickname: 'An', comment: c1 });
    advance(1_000);
    engine.handleComment({ userId: 'u_binh', nickname: 'Bình', comment: c1 });
    advance(1_000);
    engine.handleComment({ userId: 'u_chau', nickname: 'Châu', comment: c1 });
    advance(8_000); // REVEAL Q1
    advance(2_000); // LEADERBOARD Q1
    assert.equal(voices.filter(v => v.category === 'leaderboard').length, 1);

    // Q2: Nobody answers -> Top 3 completely unchanged -> should NOT emit leaderboard voice
    advance(4_000); // Q2
    advance(10_000); // REVEAL Q2
    advance(2_000); // LEADERBOARD Q2
    assert.equal(voices.filter(v => v.category === 'leaderboard').length, 1);

    // Q3: An keeps #1, Dung overtakes #2 -> should speak ONLY about the changed slots, NOT An
    advance(4_000); // Q3
    const c3 = ['A', 'B', 'C', 'D'][engine.currentQuestion.correctIndex];
    engine.handleComment({ userId: 'u_an', nickname: 'An', comment: c3 });
    advance(500);
    engine.handleComment({ userId: 'u_dung', nickname: 'Dung', comment: c3 });
    advance(500);
    engine.handleComment({ userId: 'u_dung', nickname: 'Dung', comment: c3 });
    advance(9_000); // REVEAL Q3
    advance(2_000); // LEADERBOARD Q3
    const lbVoices = voices.filter(v => v.category === 'leaderboard');
    assert.equal(lbVoices.length, 2);
    assert.equal(lbVoices[1].text.includes('An'), false, `An kept #1 and should not be read: ${lbVoices[1].text}`);
    assert.ok(lbVoices[1].text.includes('Dung'), `Dung entered Top 3 and should be read: ${lbVoices[1].text}`);
  } finally {
    cleanup();
  }
});

test('word_scramble enforces 1 attempt per round, ignores emoji-only chat, and applies unbundled 1-to-1 gifts + queued reveals', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-ws-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'ws-1', type: 'word_scramble', category: 'Động vật', answer: 'CÁ HEO', hint: 'Thú biển' },
    { id: 'ws-2', type: 'word_scramble', category: 'Ẩm thực', answer: 'PHỞ BÒ', hint: 'Món nước' }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'word_scramble',
    lobbyEnabled: false,
    spinDurationSec: 0,
    questionDurationSec: 20,
    revealDurationSec: 5,
    leaderboardDurationSec: 6,
    podiumDurationSec: 10,
    intermissionDurationSec: 5,
    questionsPerMatch: 2,
    likeTarget: 50,
    wordLikeStep: 10,
    giftMediumDiamonds: 10,
    giftLargeDiamonds: 100
  });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });
  const advance = (ms) => { now += ms; engine.tick(); };

  try {
    engine.start();
    assert.equal(engine.phase, 'QUESTION');
    const pubQ = engine.getPublicState();
    assert.equal(pubQ.gameMode, 'word_scramble');
    assert.equal('answer' in pubQ.question, false);
    assert.ok(Array.isArray(pubQ.modeState.scrambledChars));

    // Emoji-only / punctuation comment does NOT lock player out
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: '🔥🔥 ...' }), false);
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: 'wrong guess' }), true);
    // Second comment (even correct) is ignored because first non-empty comment locked u1
    const correctAnswer = engine.currentQuestion.answer;
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: correctAnswer }), false);

    // Every +10 likes (wordLikeStep = 10) reveals 1 char cumulatively (capped leaving >= 1 hidden)
    const beforeRevealed = engine.modeState.revealedCount;
    engine.handleLike({ userId: 'u4', nickname: 'Dũng', likeCount: 10 });
    assert.equal(engine.modeState.revealedCount, beforeRevealed + 1);
    engine.handleLike({ userId: 'u4', nickname: 'Dũng', likeCount: 10 }); // total 20 -> +1 char
    assert.equal(engine.modeState.revealedCount, beforeRevealed + 2);

    // Rose reveals maximum letters immediately (leaving 1 hidden: 4/5)
    engine.handleGift({ userId: 'u4', nickname: 'Dũng', giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
    assert.equal(engine.modeState.revealedCount, 4);
    engine.handleLike({ userId: 'u4', nickname: 'Dũng', likeCount: 30 }); // stays capped at 4/5
    assert.equal(engine.modeState.revealedCount, 4);

    // u2 answers correctly (no gift multiplier)
    assert.equal(engine.handleComment({ userId: 'u2', nickname: 'Bình', comment: correctAnswer }), true);

    advance(engine.questionTotalMs); // REVEAL
    assert.equal(engine.phase, 'REVEAL');
    assert.equal(engine.players.get('u1').score, 0);
    assert.equal(engine.players.get('u2').score, 1000);
    assert.equal(engine.getPublicState().question.answer, correctAnswer);

    // Rose sent during REVEAL queues max reveal for next question
    engine.handleGift({ userId: 'u4', nickname: 'Dũng', giftName: 'Hoa hồng', diamondCount: 1, repeatCount: 1 });
    assert.equal(engine.pendingRoseHelp, true);

    advance(5_000); // LEADERBOARD
    advance(6_000); // QUESTION 2 -> Rose max reveal applies
    assert.equal(engine.phase, 'QUESTION');
    assert.equal(engine.pendingRoseHelp, false);
    assert.equal(engine.modeState.revealedCount, engine.modeState.totalLetters - 1);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('hidden_word auto-reveals 1 character per interval and keeps >= 1 character hidden until REVEAL', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-hw-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'hw-1', type: 'hidden_word', category: 'Ẩm thực', answer: 'PHỞ', hint: 'Món nước' }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'hidden_word',
    hiddenRevealIntervalSec: 4,
    lobbyEnabled: false,
    questionDurationSec: 20
  });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });
  const progressEvents = [];
  engine.on('mode_progress', (e) => progressEvents.push(e));

  try {
    engine.start();
    assert.equal(engine.modeState.revealedCount, 0);

    now += 4_000;
    engine.tick();
    assert.equal(engine.modeState.revealedCount, 1);
    assert.equal(progressEvents.length, 1);

    now += 4_000;
    engine.tick();
    assert.equal(engine.modeState.revealedCount, 2);

    // PHỞ has 3 chars -> must stop at 2 revealed (keeping >= 1 hidden)
    now += 4_000;
    engine.tick();
    assert.equal(engine.modeState.revealedCount, 2);
    assert.equal('answer' in engine.getPublicState().question, false);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('enterLobby clears modeState & pendingLetterReveals while resetMatch preserves pendingLetterReveals and SPIN clears stale question', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-lifecycle-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'ws-1', type: 'word_scramble', category: 'Động vật', answer: 'CÁ HEO', hint: 'Thú biển' },
    { id: 'ws-2', type: 'word_scramble', category: 'Ẩm thực', answer: 'PHỞ BÒ', hint: 'Món nước' }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'word_scramble',
    lobbyEnabled: false,
    spinDurationSec: 4,
    questionDurationSec: 20,
    revealDurationSec: 5
  });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });
  const progressEvents = [];
  engine.on('mode_progress', (e) => progressEvents.push(e));

  try {
    engine.start(); // -> SPIN (2 categories)
    assert.equal(engine.phase, 'SPIN');
    assert.equal(engine.getPublicState().question, null);
    assert.equal(engine.getPublicState().modeState, null);

    now += 4_000;
    engine.tick(); // -> QUESTION
    assert.equal(engine.phase, 'QUESTION');
    const qId = engine.currentQuestion.id;

    // +50 likes (default wordLikeStep = 50) emits mode_progress with questionId
    engine.handleLike({ userId: 'u1', nickname: 'An', likeCount: 50 });
    assert.equal(progressEvents.length, 1);
    assert.equal(progressEvents[0].questionId, qId);

    // Move to REVEAL, queue a gift (x2), then resetMatch -> SPIN clears question/modeState
    now += engine.questionTotalMs;
    engine.tick();
    assert.equal(engine.phase, 'REVEAL');
    engine.handleGift({ userId: 'u1', nickname: 'An', giftName: 'Hoa', diamondCount: 1, repeatCount: 1 });

    engine.resetMatch();
    assert.equal(engine.phase, 'SPIN');
    assert.equal(engine.getPublicState().question, null);
    assert.equal(engine.getPublicState().modeState, null);

    now += 4_000;
    engine.tick(); // -> QUESTION 1 of reset match
    assert.equal(engine.phase, 'QUESTION');

    // enterLobby clears modeState & pendingLetterReveals
    engine.enterLobby();
    assert.equal(engine.phase, 'LOBBY');
    assert.equal(engine.pendingLetterReveals, 0);
    assert.equal(engine.getPublicState().modeState, null);
    assert.equal(engine.getPublicState().question, null);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('GameEngine dynamically adjusts QUESTION totalMs between short words and long proverbs, defaults hidden_word reveal to 10s, and unlocks 1 tile per +10 likes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-dyn-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'hw-short', type: 'hidden_word', category: 'Ngắn', answer: 'SỐ ĐỎ', hint: 'Tiểu thuyết' },
    { id: 'hw-long', type: 'hidden_word', category: 'Thành ngữ', answer: 'CÓ CÔNG MÀI SẮT CÓ NGÀY NÊN KIM', hint: 'Kiên trì' }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'hidden_word',
    wordDynamicDuration: true,
    revealDurationSec: 3,
    leaderboardDurationSec: 3,
    lobbyEnabled: false,
    spinDurationSec: 0,
    questionsPerMatch: 2
  });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });

  try {
    engine.start();
    const durationsById = {};
    const intervalsById = {};

    const recordRound = () => {
      const pub = engine.getPublicState();
      durationsById[pub.question.id] = pub.totalMs;
      intervalsById[pub.question.id] = pub.hiddenRevealIntervalSec;
      assert.equal(pub.likeTarget, 50);

      // +50 likes unlocks 1 tile immediately; another +100 likes unlocks 2 more tiles!
      assert.equal(engine.modeState.revealedCount, 0);
      engine.handleLike({ userId: 'u1', nickname: 'An', likeCount: 50 });
      assert.equal(engine.modeState.revealedCount, 1);
      engine.handleLike({ userId: 'u2', nickname: 'Bình', likeCount: 100 });
      assert.equal(engine.modeState.revealedCount, 3);

      // Default 10s auto-reveal: +9.9s does not auto-flip yet, +0.1s (10s total) flips 1 more (unless 4-letter word already at 3/4 max!)
      const beforeAuto = engine.modeState.revealedCount;
      const canAutoFlip = engine.modeState.totalLetters - beforeAuto > 1;
      now += 9_900;
      engine.tick();
      assert.equal(engine.modeState.revealedCount, beforeAuto);
      now += 100;
      engine.tick();
      assert.equal(engine.modeState.revealedCount, canAutoFlip ? beforeAuto + 1 : beforeAuto);

      now += pub.totalMs;
      engine.tick(); // -> REVEAL
      now += 3_000;
      engine.tick(); // -> LEADERBOARD or PODIUM
      if (engine.phase === 'LEADERBOARD') {
        now += 3_000;
        engine.tick(); // -> QUESTION 2
      }
    };

    recordRound();
    recordRound();

    assert.equal(durationsById['hw-short'], 30_000);
    assert.equal(durationsById['hw-long'], 60_000);
    assert.equal(intervalsById['hw-short'], 10);
    assert.equal(intervalsById['hw-long'], 10);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mixed 3-in-1 mode announces each upcoming game type before QUESTION and draws across all 3 types in one match', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-mixed-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'q-1', type: 'quiz', category: 'Chung', question: '1+1?', options: ['1', '2', '3', '4'], correctIndex: 1 },
    { id: 'ws-1', type: 'word_scramble', category: 'Động vật', answer: 'CÁ HEO', hint: 'Biển' },
    { id: 'hw-1', type: 'hidden_word', category: 'Ẩm thực', answer: 'PHỞ BÒ', hint: 'Món nước' }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'mixed',
    modeAnnounceDurationSec: 3,
    lobbyEnabled: false,
    spinDurationSec: 0,
    questionDurationSec: 20,
    revealDurationSec: 2,
    leaderboardDurationSec: 2,
    questionsPerMatch: 3,
    likeTarget: 50,
    wordLikeStep: 10
  });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });

  try {
    engine.start();
    const seenTypes = new Set();

    for (let i = 0; i < 3; i++) {
      assert.equal(engine.phase, 'ANNOUNCE');
      const annState = engine.getPublicState();
      assert.ok(annState.announce && annState.announce.gameType);
      assert.equal(annState.question, null);

      now += 3_000;
      engine.tick(); // -> QUESTION
      assert.equal(engine.phase, 'QUESTION');
      const pub = engine.getPublicState();
      assert.equal(pub.gameMode, 'mixed');
      const qType = pub.question.type;
      assert.equal(qType, annState.announce.gameType);
      seenTypes.add(qType);

      if (qType === 'quiz') {
        assert.equal(pub.likeTarget, 50);
        assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: 'B' }), true);
      } else {
        assert.equal(pub.likeTarget, 10);
        const full = questionStore.getAll().find(x => x.id === pub.question.id);
        assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: full.answer }), true);
      }

      now += pub.totalMs;
      engine.tick(); // -> REVEAL
      assert.equal(engine.phase, 'REVEAL');
      now += 2_000;
      engine.tick(); // -> LEADERBOARD or PODIUM
      if (engine.phase === 'LEADERBOARD') {
        now += 2_000;
        engine.tick(); // -> next QUESTION
      }
    }

    assert.equal(seenTypes.size, 3, `Expected all 3 question types in 1 mixed match, got ${[...seenTypes]}`);
    assert.equal(engine.phase, 'PODIUM');
    assert.ok(engine.players.get('u1').score >= 3000);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mixed mode respects subset enabledGameModes and exposes it in getPublicState()', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-subset-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'q-1', type: 'quiz', category: 'Chung', question: '1+1?', options: ['1', '2', '3', '4'], correctIndex: 1 },
    { id: 'ws-1', type: 'word_scramble', category: 'Động vật', answer: 'CÁ HEO', hint: 'Biển' },
    { id: 'hw-1', type: 'hidden_word', category: 'Ẩm thực', answer: 'PHỞ BÒ', hint: 'Món nước' }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'mixed',
    enabledGameModes: ['quiz', 'hidden_word'],
    modeAnnounceDurationSec: 2,
    lobbyEnabled: false,
    spinDurationSec: 0,
    questionDurationSec: 20,
    revealDurationSec: 2,
    leaderboardDurationSec: 2,
    questionsPerMatch: 4
  });
  let now = 2_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });

  try {
    engine.start();
    const seenTypes = new Set();

    for (let i = 0; i < 4; i++) {
      assert.equal(engine.phase, 'ANNOUNCE');
      const annState = engine.getPublicState();
      assert.deepEqual(annState.enabledGameModes, ['quiz', 'hidden_word']);
      assert.ok(['quiz', 'hidden_word'].includes(annState.announce?.gameType));

      now += 2_000;
      engine.tick(); // -> QUESTION
      assert.equal(engine.phase, 'QUESTION');
      const pub = engine.getPublicState();
      assert.ok(['quiz', 'hidden_word'].includes(pub.question.type));
      seenTypes.add(pub.question.type);

      now += pub.totalMs;
      engine.tick(); // -> REVEAL
      now += 2_000;
      engine.tick(); // -> LEADERBOARD or PODIUM
      if (engine.phase === 'LEADERBOARD') {
        now += 2_000;
        engine.tick(); // -> next ANNOUNCE
      }
    }

    assert.deepEqual([...seenTypes].sort(), ['hidden_word', 'quiz']);
    assert.equal(engine.phase, 'PODIUM');
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('streamDelaySec accepts late answers during REVEAL grace window, preserves streak, and rejects after grace expires', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-delay-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'q-1', type: 'quiz', category: 'Chung', question: '1+1?', options: ['1', '2', '3', '4'], correctIndex: 1 },
    { id: 'q-2', type: 'quiz', category: 'Chung', question: '2+2?', options: ['3', '4', '5', '6'], correctIndex: 1 }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({
    gameMode: 'quiz',
    lobbyEnabled: false,
    spinDurationSec: 0,
    questionDurationSec: 10,
    revealDurationSec: 6,
    streamDelaySec: 4,
    leaderboardDurationSec: 2,
    questionsPerMatch: 2
  });
  let now = 3_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });

  try {
    engine.start();
    assert.equal(engine.phase, 'QUESTION');
    // Câu 1: u1 trả lời đúng để có streak = 1
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: 'B' }), true);
    const scoreAfterQ1 = (() => {
      now += 10_000;
      engine.tick(); // -> REVEAL
      return engine.players.get('u1').score;
    })();
    assert.equal(engine.players.get('u1').streak, 1);

    now += 6_000;
    engine.tick(); // -> LEADERBOARD
    now += 2_000;
    engine.tick(); // -> QUESTION 2
    assert.equal(engine.phase, 'QUESTION');

    // Hết giờ câu 2 -> sang REVEAL (cửa sổ độ trễ 4s mở)
    now += 10_000;
    engine.tick();
    assert.equal(engine.phase, 'REVEAL');
    // Lúc mới vào REVEAL, u1 chưa trả lời nên streak tạm bị reset về 0
    assert.equal(engine.players.get('u1').streak, 0);

    // Sau 2 giây (trong cửa sổ 4s): u1 gửi đáp án trễ -> vẫn nhận, giữ streak cũ và tăng lên 2, không có speed bonus (500 * 1.1 = 550)
    now += 2_000;
    assert.equal(engine.handleComment({ userId: 'u1', nickname: 'An', comment: 'B' }), true);
    assert.equal(engine.players.get('u1').streak, 2);
    assert.equal(engine.players.get('u1').score, scoreAfterQ1 + 550);
    assert.equal(engine.lastRevealStats.correctCount, 1);

    // Sau thêm 3 giây (tổng 5s > 4s streamDelaySec, vẫn đang REVEAL 6s): u2 gửi đáp án -> bị từ chối
    now += 3_000;
    assert.equal(engine.phase, 'REVEAL');
    assert.equal(engine.handleComment({ userId: 'u2', nickname: 'Bình', comment: 'B' }), false);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('getLeaderboard reports prevRank as the ranking shown on the previous leaderboard', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-prevrank-'));
  const engine = new GameEngine(new QuestionStore(path.join(dir, 'q.json')), new SettingsStore(path.join(dir, 's.json')), { autoTick: false });
  const add = (userId, score, streak = 0) => engine.players.set(userId, { userId, nickname: userId, score, lastDelta: 0, streak, correctCount: 0, isBot: false });
  const board = () => engine.getLeaderboard().map((p) => [p.userId, p.prevRank, p.rank]);
  try {
    add('a', 900);
    add('b', 900);
    add('c', 700);
    engine._enterLeaderboard(); // lần đầu: không diễn đổi chỗ
    assert.deepEqual(board(), [['a', 1, 1], ['b', 2, 2], ['c', 3, 3]]);

    add('b', 900, 5); // đổi chuỗi thắng không được làm sai thứ tự "cũ"
    add('c', 1500);
    add('d', 100); // người mới xếp nối đuôi
    engine._enterLeaderboard();
    assert.deepEqual(board(), [['c', 3, 1], ['b', 2, 2], ['a', 1, 3], ['d', 4, 4]]);

    engine.resetMatch();
    assert.equal(engine.getLeaderboard().every((p) => p.prevRank === p.rank), true);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('questions expose difficulty & custom odd points to client and score proportionally', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kahoot-pts-'));
  const qFile = path.join(dir, 'questions.json');
  const sFile = path.join(dir, 'settings.json');
  fs.writeFileSync(qFile, JSON.stringify([
    { id: 'q-odd', type: 'quiz', category: 'Chung', difficulty: 'easy', points: 350, question: '1+1?', options: ['1', '2', '3', '4'], correctIndex: 1 }
  ]));
  const questionStore = new QuestionStore(qFile);
  const settingsStore = new SettingsStore(sFile);
  settingsStore.update({ lobbyEnabled: false, spinDurationSec: 0, questionDurationSec: 20, revealDurationSec: 2, leaderboardDurationSec: 2 });
  let now = 1_000_000;
  const engine = new GameEngine(questionStore, settingsStore, { nowFn: () => now, autoTick: false });
  try {
    engine.start();
    const pub = engine.getPublicState();
    assert.equal(pub.question.difficulty, 'easy');
    assert.equal(pub.question.points, 350);

    // Instant answer -> full 350 points; halfway answer (10s left) -> 175 + 88 = 263 points
    engine.handleComment({ userId: 'u1', nickname: 'Nhanh', comment: 'B' });
    now += 10_000;
    engine.tick();
    engine.handleComment({ userId: 'u2', nickname: 'Vừa', comment: 'B' });
    now += 10_000;
    engine.tick(); // REVEAL

    assert.equal(engine.players.get('u1').score, 350);
    assert.equal(engine.players.get('u2').score, 263);
  } finally {
    engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
