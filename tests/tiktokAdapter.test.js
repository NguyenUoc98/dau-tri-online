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

test('TikTokAdapter supports tiktok-live-connector v2 protobuf v3 fields and prevents stale disconnect races', async () => {
  const conns = [];
  const adapter = new TikTokAdapter({
    connectionFactory: (u) => {
      const c = new MockTikTokConnection(u);
      conns.push(c);
      return c;
    }
  });

  const chats = [];
  const likes = [];
  const gifts = [];
  adapter.on('comment', (e) => chats.push(e));
  adapter.on('like', (e) => likes.push(e));
  adapter.on('gift', (e) => gifts.push(e));

  await adapter.connect('v3_user');
  const firstConn = conns[0];

  // v3 schema: content, user.id, count, gift.type/name/diamondCount, total
  firstConn.emit('chat', { user: { id: '7001', displayId: 'huy_vn', nickname: 'Huy' }, content: 'B' });
  firstConn.emit('like', { user: { id: '7001', nickname: 'Huy' }, count: 25 });
  firstConn.emit('gift', {
    user: { id: '7001', nickname: 'Huy' },
    gift: { type: 1, name: 'Gấu bông', diamondCount: 25 },
    repeatCount: 1,
    repeatEnd: false
  });
  firstConn.emit('gift', {
    user: { id: '7001', nickname: 'Huy' },
    gift: { type: 1, name: 'Gấu bông', diamondCount: 25 },
    repeatCount: 2,
    repeatEnd: true
  });
  firstConn.emit('roomUser', { total: 88 });

  assert.equal(chats.length, 1);
  assert.equal(chats[0].userId, '7001');
  assert.equal(chats[0].comment, 'B');
  assert.equal(likes[0].likeCount, 25);
  assert.equal(gifts.length, 1);
  assert.equal(gifts[0].giftName, 'Gấu bông');
  assert.equal(gifts[0].diamondCount, 25);
  assert.equal(gifts[0].repeatCount, 2);
  assert.equal(adapter.getStatus().viewerCount, 88);

  // Reconnect to a new user: stale disconnected event from firstConn must NOT clobber secondConn
  await adapter.connect('second_user');
  firstConn.emit('disconnected');
  assert.equal(adapter.getStatus().connected, true);
  assert.equal(adapter.getStatus().username, 'second_user');

  adapter.disconnect();
});

