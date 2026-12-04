import { EventEmitter } from 'node:events';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

function extractUser(data = {}) {
  const u = data.user || data;
  const userId = String(
    u.id || u.idStr || u.userId || u.uniqueId || u.displayId ||
    data.userId || data.uniqueId || 'anon'
  );
  const nickname = String(
    u.nickname || data.nickname || u.displayId || u.uniqueId || data.uniqueId || 'Người xem'
  ).trim();
  const avatar = String(
    data.profilePictureUrl ||
    u.profilePictureUrl ||
    u.profilePicture?.url?.[0] ||
    u.avatarLarge?.urlList?.[0] ||
    u.avatarMedium?.urlList?.[0] ||
    u.avatarThumb?.urlList?.[0] ||
    u.avatarLarge?.url?.[0] ||
    u.avatarMedium?.url?.[0] ||
    u.avatarThumb?.url?.[0] ||
    ''
  );
  return { userId, nickname, avatar };
}

export class TikTokAdapter extends EventEmitter {
  constructor(options = {}) {
    super();
    this.connectionFactory = options.connectionFactory || ((username) => new TikTokLiveConnection(username, {
      processInitialData: true,
      enableExtendedGiftInfo: false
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
    this._connSeq = 0;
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

  _scheduleReconnect() {
    if (this._manualDisconnect || !this.username || this._reconnectAttempts >= this.maxReconnectAttempts) {
      return;
    }
    this._reconnectAttempts += 1;
    const delayMs = Math.min(15_000, 3000 * this._reconnectAttempts);
    this._clearReconnect();
    this._reconnectTimer = setTimeout(() => {
      if (!this._manualDisconnect && this.username) {
        this._connectInternal(this.username, true);
      }
    }, delayMs);
  }

  async connect(rawUsername) {
    const clean = String(rawUsername || '').trim().replace(/^@+/, '');
    if (!clean) {
      this.error = 'Vui lòng nhập @username TikTok hợp lệ';
      this._emitStatus();
      return { ok: false, error: this.error };
    }
    this._reconnectAttempts = 0;
    return this._connectInternal(clean, false);
  }

  async _connectInternal(clean, isReconnect) {
    this._teardownCurrentConnection();
    this._manualDisconnect = false;
    this.username = clean;
    this.connecting = true;
    this.error = null;
    const seq = ++this._connSeq;
    this._emitStatus();

    const conn = this.connectionFactory(clean);
    this.connection = conn;
    this._bindEvents(conn, seq);

    try {
      if (typeof conn.fetchIsLive === 'function') {
        const isLive = await conn.fetchIsLive().catch(() => true);
        if (!isLive) {
          throw new Error('TikTok báo tài khoản này CHƯA LIVE. Hãy bật Phát trực tiếp rồi mới kết nối.');
        }
      }
      let connectTimer;
      await Promise.race([
        conn.connect(),
        new Promise((_, reject) => {
          connectTimer = setTimeout(() => reject(new Error('Quá 25 giây không vào được phòng live')), 25_000);
        })
      ]).finally(() => clearTimeout(connectTimer));
      if (this._connSeq !== seq || this.connection !== conn) {
        try { conn.disconnect(); } catch {}
        return { ok: false, error: 'Kết nối đã bị thay thế' };
      }
      this.connected = true;
      this.connecting = false;
      this._reconnectAttempts = 0;
      this.error = null;
      this._emitStatus();
      return { ok: true, status: this.getStatus() };
    } catch (err) {
      if (this._connSeq !== seq || this.connection !== conn) {
        return { ok: false, error: 'Kết nối đã bị thay thế' };
      }
      this.connected = false;
      this.connecting = false;
      this.error = err?.exception?.message || err?.message || 'Không thể kết nối TikTok Live (kiểm tra kênh có đang live không)';
      this._emitStatus();
      if (isReconnect) {
        this._scheduleReconnect();
      }
      return { ok: false, error: this.error };
    }
  }

  _bindEvents(conn, seq) {
    const isStale = () => this._connSeq !== seq || this.connection !== conn;
    const chatEvent = WebcastEvent?.CHAT || 'chat';
    const likeEvent = WebcastEvent?.LIKE || 'like';
    const giftEvent = WebcastEvent?.GIFT || 'gift';
    const memberEvent = WebcastEvent?.MEMBER || 'member';
    const roomUserEvent = WebcastEvent?.ROOM_USER || 'roomUser';
    const disconnectedEvent = ControlEvent?.DISCONNECTED || 'disconnected';
    const streamEndEvent = WebcastEvent?.STREAM_END || 'streamEnd';
    const errorEvent = ControlEvent?.ERROR || 'error';

    conn.on(chatEvent, (data) => {
      if (isStale()) return;
      try {
        const user = extractUser(data);
        const comment = String(data?.content ?? data?.comment ?? '').trim();
        if (comment) {
          this.emit('comment', { ...user, comment });
        }
      } catch {
        // Ignore malformed chat event
      }
    });

    conn.on(likeEvent, (data) => {
      if (isStale()) return;
      try {
        const user = extractUser(data);
        const likeCount = Math.max(1, Number(data?.count ?? data?.likeCount) || 1);
        this.emit('like', { ...user, likeCount });
      } catch {
        // Ignore malformed like event
      }
    });

    conn.on(giftEvent, (data) => {
      if (isStale()) return;
      try {
        const giftType = data?.gift?.type ?? data?.extendedGiftInfo?.type ?? data?.giftType ?? data?.giftDetails?.giftType ?? 0;
        if (giftType === 1 && !data?.repeatEnd) {
          return;
        }
        const user = extractUser(data);
        const giftName = String(
          data?.gift?.name || data?.extendedGiftInfo?.name || data?.giftName || data?.giftDetails?.giftName || 'Quà tặng'
        );
        const diamondCount = Math.max(
          1,
          Number(
            data?.gift?.diamondCount ?? data?.extendedGiftInfo?.diamond_count ?? data?.diamondCount ?? data?.giftDetails?.diamondCount
          ) || 1
        );
        const repeatCount = Math.max(1, Number(data?.repeatCount) || 1);
        this.emit('gift', { ...user, giftName, diamondCount, repeatCount });
      } catch {
        // Ignore malformed gift event
      }
    });

    conn.on(memberEvent, (data) => {
      if (isStale()) return;
      try {
        const user = extractUser(data);
        const memberCount = Number(data?.memberCount);
        if (Number.isFinite(memberCount) && memberCount > this.viewerCount) {
          this.viewerCount = memberCount;
          this._emitStatus();
        }
        this.emit('member', user);
      } catch {
        // Ignore malformed member event
      }
    });

    const followEvent = WebcastEvent?.FOLLOW || 'follow';
    const shareEvent = WebcastEvent?.SHARE || 'share';
    conn.on(followEvent, (data) => {
      if (isStale()) return;
      try {
        this.emit('member', extractUser(data));
      } catch {}
    });
    conn.on(shareEvent, (data) => {
      if (isStale()) return;
      try {
        this.emit('member', extractUser(data));
      } catch {}
    });

    conn.on(roomUserEvent, (data) => {
      if (isStale()) return;
      try {
        const count = Number(data?.total ?? data?.viewerCount ?? data?.totalUser);
        if (Number.isFinite(count) && count >= 0) {
          this.viewerCount = count;
          this._emitStatus();
        }
      } catch {
        // Ignore malformed roomUser event
      }
    });

    conn.on(streamEndEvent, () => {
      if (isStale()) return;
      this._manualDisconnect = true;
      this._clearReconnect();
      this.connected = false;
      this.connecting = false;
      this.error = 'Phiên livestream đã kết thúc';
      this._emitStatus();
    });

    conn.on(disconnectedEvent, () => {
      if (isStale()) return;
      this.connected = false;
      this.connecting = false;
      this._emitStatus();
      this._scheduleReconnect();
    });

    conn.on(errorEvent, (err) => {
      if (isStale()) return;
      this.error = err?.exception?.message || err?.message || err?.info || 'Lỗi kết nối TikTok Live';
      this._emitStatus();
    });
  }

  _teardownCurrentConnection() {
    this._clearReconnect();
    if (this.connection) {
      const old = this.connection;
      this.connection = null;
      try { old.removeAllListeners?.(); } catch {}
      try { old.disconnect?.(); } catch {}
    }
  }

  disconnect() {
    this._manualDisconnect = true;
    this._connSeq += 1;
    this._teardownCurrentConnection();
    this.connected = false;
    this.connecting = false;
    this.viewerCount = 0;
    this._emitStatus();
  }
}
