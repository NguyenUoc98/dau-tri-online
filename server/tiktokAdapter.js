import { EventEmitter } from 'node:events';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

function extractUser(data = {}) {
  const u = data.user || data;
  const userId = String(u.userId || u.uniqueId || data.userId || data.uniqueId || 'anon');
  const nickname = String(u.nickname || data.nickname || u.uniqueId || data.uniqueId || 'Người xem').trim();
  const avatar = String(
    data.profilePictureUrl ||
    u.profilePictureUrl ||
    u.profilePicture?.url?.[0] ||
    u.avatarThumb?.urlList?.[0] ||
    ''
  );
  return { userId, nickname, avatar };
}

export class TikTokAdapter extends EventEmitter {
  constructor(options = {}) {
    super();
    this.connectionFactory = options.connectionFactory || ((username) => new TikTokLiveConnection(username, {
      processInitialData: false,
      enableExtendedGiftInfo: true
    }));
    this.connection = null;
    this.username = '';
    this.connected = false;
    this.connecting = false;
    this.viewerCount = 0;
    this.error = null;
    this._manualDisconnect = false;
    this._reconnectAttempts = 0;
    this._reconnectTimer = null;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 5;
  }

  getStatus() {
    return {
      connected: this.connected,
      connecting: this.connecting,
      username: this.username,
      viewerCount: this.viewerCount,
      error: this.error
    };
  }

  _emitStatus() {
    this.emit('status', this.getStatus());
  }

  _clearReconnect() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  async connect(rawUsername) {
    const clean = String(rawUsername || '').trim().replace(/^@+/, '');
    if (!clean) {
      this.error = 'Vui lòng nhập @username TikTok hợp lệ';
      this._emitStatus();
      return { ok: false, error: this.error };
    }

    this.disconnect();
    this._manualDisconnect = false;
    this.username = clean;
    this.connecting = true;
    this.error = null;
    this._emitStatus();

    try {
      const conn = this.connectionFactory(clean);
      this.connection = conn;
      this._bindEvents(conn);
      await conn.connect();
      this.connected = true;
      this.connecting = false;
      this._reconnectAttempts = 0;
      this.error = null;
      this._emitStatus();
      return { ok: true, status: this.getStatus() };
    } catch (err) {
      this.connected = false;
      this.connecting = false;
      this.error = err?.message || 'Không thể kết nối TikTok Live (kiểm tra kênh có đang live không)';
      this._emitStatus();
      return { ok: false, error: this.error };
    }
  }

  _bindEvents(conn) {
    const chatEvent = WebcastEvent?.CHAT || 'chat';
    const likeEvent = WebcastEvent?.LIKE || 'like';
    const giftEvent = WebcastEvent?.GIFT || 'gift';
    const memberEvent = WebcastEvent?.MEMBER || 'member';
    const roomUserEvent = WebcastEvent?.ROOM_USER || 'roomUser';
    const disconnectedEvent = ControlEvent?.DISCONNECTED || 'disconnected';
    const streamEndEvent = WebcastEvent?.STREAM_END || 'streamEnd';
    const errorEvent = ControlEvent?.ERROR || 'error';

    conn.on(chatEvent, (data) => {
      try {
        const user = extractUser(data);
        const comment = String(data?.comment || '').trim();
        if (comment) {
          this.emit('comment', { ...user, comment });
        }
      } catch {
        // Ignore malformed chat event
      }
    });

    conn.on(likeEvent, (data) => {
      try {
        const user = extractUser(data);
        const likeCount = Math.max(1, Number(data?.likeCount) || 1);
        this.emit('like', { ...user, likeCount });
      } catch {
        // Ignore malformed like event
      }
    });

    conn.on(giftEvent, (data) => {
      try {
        // TikTok streakable gifts (giftType === 1): wait until repeatEnd === true to avoid double-counting
        const giftType = data?.giftType ?? data?.giftDetails?.giftType ?? 0;
        if (giftType === 1 && !data?.repeatEnd) {
          return;
        }
        const user = extractUser(data);
        const giftName = String(data?.giftName || data?.giftDetails?.giftName || 'Quà tặng');
        const diamondCount = Math.max(1, Number(data?.diamondCount ?? data?.giftDetails?.diamondCount) || 1);
        const repeatCount = Math.max(1, Number(data?.repeatCount) || 1);
        this.emit('gift', { ...user, giftName, diamondCount, repeatCount });
      } catch {
        // Ignore malformed gift event
      }
    });

    conn.on(memberEvent, (data) => {
      try {
        const user = extractUser(data);
        this.emit('member', user);
      } catch {
        // Ignore malformed member event
      }
    });

    conn.on(roomUserEvent, (data) => {
      try {
        const count = Number(data?.viewerCount);
        if (Number.isFinite(count) && count >= 0) {
          this.viewerCount = count;
          this._emitStatus();
        }
      } catch {
        // Ignore malformed roomUser event
      }
    });

    conn.on(streamEndEvent, () => {
      this.connected = false;
      this.error = 'Phiên livestream đã kết thúc';
      this._emitStatus();
    });

    conn.on(disconnectedEvent, () => {
      this.connected = false;
      this.connecting = false;
      this._emitStatus();
      if (!this._manualDisconnect && this.username && this._reconnectAttempts < this.maxReconnectAttempts) {
        this._reconnectAttempts += 1;
        const delayMs = Math.min(15_000, 3000 * this._reconnectAttempts);
        this._clearReconnect();
        this._reconnectTimer = setTimeout(() => {
          if (!this._manualDisconnect && this.username) {
            this.connect(this.username);
          }
        }, delayMs);
      }
    });

    conn.on(errorEvent, (err) => {
      this.error = err?.message || 'Lỗi kết nối TikTok Live';
      this._emitStatus();
    });
  }

  disconnect() {
    this._manualDisconnect = true;
    this._clearReconnect();
    if (this.connection) {
      try {
        this.connection.disconnect();
      } catch {
        // Safe cleanup
      }
      this.connection = null;
    }
    this.connected = false;
    this.connecting = false;
    this.viewerCount = 0;
    this._emitStatus();
  }
}
