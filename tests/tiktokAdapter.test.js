import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { TikTokAdapter } from '../server/tiktokAdapter.js';

class MockTikTokConnection extends EventEmitter {
  constructor(username, shouldFail = false) {
    super();
    this.username = username;
    this.shouldFail = shouldFail;
    this.disconnected = false;
  }
  async connect() {
    if (this.shouldFail) {
      throw new Error('LIVE_OFFLINE');
    }
    return { roomId: '12345' };
  }
  disconnect() {
    this.disconnected = true;
  }
}

test('TikTokAdapter deduplicates streak gifts and emits non-streak gifts immediately', async () => {
  let conn;
  const adapter = new TikTokAdapter({
    connectionFactory: (u) => {
      conn = new MockTikTokConnection(u);
      return conn;
    }
  });

  const gifts = [];
  adapter.on('gift', (g) => gifts.push(g));

  await adapter.connect('@streamer_vn');
  assert.equal(adapter.getStatus().connected, true);
  assert.equal(adapter.getStatus().username, 'streamer_vn');

  // Streakable gift in progress (repeatEnd: false) -> must NOT emit yet
  conn.emit('gift', {
    userId: 'u1',
    nickname: 'An',
    profilePictureUrl: 'https://img/1.jpg',
    giftName: 'Rose',
    diamondCount: 1,
    repeatCount: 1,
    giftType: 1,
    repeatEnd: false
  });
  assert.equal(gifts.length, 0);

  // Streak ends (repeatEnd: true, repeatCount: 5) -> emits once with repeatCount 5
  conn.emit('gift', {
    userId: 'u1',
    nickname: 'An',
    profilePictureUrl: 'https://img/1.jpg',
    giftName: 'Rose',
    diamondCount: 1,
    repeatCount: 5,
    giftType: 1,
    repeatEnd: true
  });
  assert.equal(gifts.length, 1);
  assert.equal(gifts[0].repeatCount, 5);
  assert.equal(gifts[0].diamondCount, 1);

  // Non-streakable gift (giftType: 0) -> emits immediately
  conn.emit('gift', {
    userId: 'u2',
    nickname: 'Bình',
    profilePictureUrl: 'https://img/2.jpg',
    giftName: 'Lion',
    diamondCount: 200,
    repeatCount: 1,
    giftType: 0
  });
  assert.equal(gifts.length, 2);
  assert.equal(gifts[1].giftName, 'Lion');

  adapter.disconnect();
  assert.equal(conn.disconnected, true);
  assert.equal(adapter.getStatus().connected, false);
});

test('TikTokAdapter normalizes chat, like, member, roomUser and handles connection failure safely', async () => {
  let conn;
  const adapter = new TikTokAdapter({
    connectionFactory: (u) => {
      conn = new MockTikTokConnection(u);
      return conn;
    }
  });

  const events = { chat: [], like: [], member: [] };
  adapter.on('comment', (e) => events.chat.push(e));
  adapter.on('like', (e) => events.like.push(e));
  adapter.on('member', (e) => events.member.push(e));

  await adapter.connect('demo_user');
  conn.emit('chat', { userId: 'u1', uniqueId: 'u1_id', nickname: 'Lan', comment: 'A', profilePictureUrl: 'http://a' });
  conn.emit('like', { userId: 'u1', nickname: 'Lan', likeCount: 15 });
  conn.emit('member', { userId: 'u2', nickname: 'Khoa', profilePictureUrl: 'http://b' });
  conn.emit('roomUser', { viewerCount: 42 });

  assert.equal(events.chat.length, 1);
  assert.equal(events.chat[0].comment, 'A');
  assert.equal(events.like[0].likeCount, 15);
  assert.equal(events.member[0].nickname, 'Khoa');
  assert.equal(adapter.getStatus().viewerCount, 42);
  adapter.disconnect();

  // Failing connection must NOT crash and should report error in status
  const failAdapter = new TikTokAdapter({
    connectionFactory: (u) => new MockTikTokConnection(u, true)
  });
  const res = await failAdapter.connect('offline_user');
  assert.equal(res.ok, false);
  assert.equal(failAdapter.getStatus().connected, false);
  assert.ok(failAdapter.getStatus().error);
});
