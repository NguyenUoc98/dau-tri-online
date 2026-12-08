import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const DEFAULT_CIT_URL = process.env.CIT_VOICE_STUDIO_URL || 'http://127.0.0.1:8001';
const DEFAULT_CIT_VOICE = 'Mỹ Duyên';
const EDGE_FEMALE_VOICE = 'vi-VN-HoaiMyNeural';
const EDGE_MALE_VOICE = 'vi-VN-NamMinhNeural';
const DEFAULT_RATE = 1.3;
const DEFAULT_TEMPERATURE = 1.0;

const MALE_VOICES = new Set([
  'Hải Đăng',
  'Minh Triết',
  'Đức Trí',
  EDGE_MALE_VOICE
]);

const CIT_FALLBACK_VOICE_MAP = new Map([
  [EDGE_FEMALE_VOICE, 'Mỹ Duyên'],
  [EDGE_MALE_VOICE, 'Hải Đăng']
]);

export function escapeXml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;'
  }[ch]));
}

export function splitText(text, max = 220) {
  const chunks = [];
  let rest = String(text || '').trim();
  while (rest.length > max) {
    const win = rest.slice(0, max + 1);
    let cut = Math.max(win.lastIndexOf('. '), win.lastIndexOf('! '), win.lastIndexOf('? '));
    if (cut < max / 2) cut = Math.max(win.lastIndexOf(', '), win.lastIndexOf('; '));
    if (cut < max / 2) cut = win.lastIndexOf(' ');
    if (cut <= 0) cut = max - 1;
    chunks.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export class TtsService {
  constructor(options = {}) {
    this.baseUrl = String(options.baseUrl || DEFAULT_CIT_URL).replace(/\/+$/, '');
    this.maxCacheEntries = options.maxCacheEntries || 200;
    this.citTimeoutMs = options.citTimeoutMs || options.timeoutMs || 9000;
    this.edgeTimeoutMs = options.edgeTimeoutMs || 6500;
    this.edgeMaxAttempts = options.edgeMaxAttempts || 3;
    // Chỉ gửi lại yêu cầu mới trong khoảng này, để cả lượt Edge kết thúc trước ~9.5s
    this.edgeRetryBudgetMs = options.edgeRetryBudgetMs || 3000;
    this.edgeHedgeMs = options.edgeHedgeMs || 2000;
    this.citFallbackWaitMs = options.citFallbackWaitMs || 6000;
    this.citCooldownMs = options.citCooldownMs ?? 20_000;

    // Cho phép truyền hàm giả lập trong unit test
    this._citFetchImpl = options.citSynthesizeFn || null;
    this._edgeSynthesizeImpl = options.edgeSynthesizeFn || null;

    this.cache = new Map();
    this._citQueue = Promise.resolve();
    this._citBusy = false;
    this._citDownUntil = 0;
  }

  isMaleVoice(voice) {
    return MALE_VOICES.has(String(voice || '').trim());
  }

  _toCitVoice(voice) {
    const raw = String(voice || '').trim();
    if (!raw) return DEFAULT_CIT_VOICE;
    return CIT_FALLBACK_VOICE_MAP.get(raw) || raw;
  }

  _toEdgeVoice(voice) {
    return this.isMaleVoice(voice) ? EDGE_MALE_VOICE : EDGE_FEMALE_VOICE;
  }

  _normalizeRate(rate) {
    const n = Number(rate);
    if (!Number.isFinite(n)) return DEFAULT_RATE;
    return Math.min(1.5, Math.max(0.75, Math.round(n * 100) / 100));
  }

  _normalizeTemperature(temp) {
    const n = Number(temp);
    if (!Number.isFinite(n)) return DEFAULT_TEMPERATURE;
    return Math.min(1.5, Math.max(0.1, Math.round(n * 100) / 100));
  }

  _normalizePitch(pitch) {
    const s = String(pitch || '-4%').trim();
    return /^[+-]?\d{1,2}%$/.test(s) ? s : '-4%';
  }

  _setCache(key, buffer) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, buffer);
  }

  async checkLocalStatus(timeoutMs = 900) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/`, { method: 'GET', signal: controller.signal });
      // Bất kỳ phản hồi HTTP nào từ cổng 8001 đều chứng tỏ server CIT Local đang chạy
      const online = res.status > 0 && res.status < 500;
      if (online) this._citDownUntil = 0;
      return { online, baseUrl: this.baseUrl, busy: this._citBusy };
    } catch {
      return { online: false, baseUrl: this.baseUrl, busy: false };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Tổng hợp giọng đọc theo chế độ `opts.engine`:
   * - `edge`: 100% Cloud Edge Neural TTS (0 MB RAM local, cho phép tắt hẳn CIT Voice Studio).
   * - `hybrid`: Dẫn đôi — giọng nữ đọc bằng Local CIT, giọng nam đọc bằng Edge Online
   *   (client xen kẽ hai giọng theo từng câu). CIT tắt/lỗi thì toàn bộ về luồng Edge (MC nữ chuyển sang Edge nữ).
   * - `local`: Ưu tiên Local CIT cho mọi câu; nếu CIT tắt/lỗi tự động chuyển sang Edge để không mất tiếng.
   * Mọi chế độ: Edge chậm quá 2s thì gửi thêm một yêu cầu song song; không dùng Google Dịch dự phòng.
   * Riêng `hybrid`, nếu Edge lỗi thì trả `null` để im lặng câu đó (không đổi sang giọng CIT khác).
   */
  async synthesize(rawText, rawVoice = DEFAULT_CIT_VOICE, opts = {}) {
    const text = String(rawText || '').trim().slice(0, 360);
    if (!text) return null;

    const engine = ['edge', 'hybrid', 'local'].includes(opts.engine)
      ? opts.engine
      : 'edge';

    const rate = this._normalizeRate(opts.rate);
    const temperature = this._normalizeTemperature(opts.temperature);
    const pitch = this._normalizePitch(opts.pitch);
    const hype = Boolean(opts.hype);

    const citVoice = this._toCitVoice(rawVoice);
    const edgeVoice = this._toEdgeVoice(rawVoice);

    // CIT cùng giới tính đọc thay khi Edge lỗi
    const citBackup = () => this._citBackup(text, citVoice, rate, temperature);

    if (engine === 'edge') {
      return this._synthesizeViaEdgeCached(text, edgeVoice, rate, pitch, hype, citBackup);
    }

    const citAvailable = Date.now() >= this._citDownUntil;
    // Hybrid là dẫn đôi: MC nữ đọc bằng CIT (xếp hàng nếu đang bận để không đổi giọng), MC nam đọc bằng Edge
    const shouldTryCit = citAvailable && (engine === 'local' || !this.isMaleVoice(rawVoice));

    if (shouldTryCit) {
      const citBuf = await this._synthesizeViaCitCached(text, citVoice, rate, temperature);
      if (citBuf && citBuf.length > 0) {
        return citBuf;
      }
    }

    // Edge Neural Online: MC nam của hybrid (nếu Edge lỗi thì im lặng, không fallback CIT/Google),
    // hoặc luồng Edge khi CIT tắt/lỗi ở chế độ hybrid/local
    return this._synthesizeViaEdgeCached(text, edgeVoice, rate, pitch, hype, null);
  }

  async _citBackup(text, citVoice, speed, temperature) {
    let timer;
    const buf = await Promise.race([
      this._synthesizeViaCitCached(text, citVoice, speed, temperature),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), this.citFallbackWaitMs);
      })
    ]);
    clearTimeout(timer);
    return buf;
  }

  async _synthesizeViaCitCached(text, citVoice, speed, temperature) {
    const cacheKey = `cit|${citVoice}|${speed}|${temperature}::${text}`;
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      this._setCache(cacheKey, cached);
      return cached;
    }

    const runTask = async () => {
      if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);
      if (Date.now() < this._citDownUntil) return null;

      this._citBusy = true;
      try {
        const buf = this._citFetchImpl
          ? await this._citFetchImpl(text, citVoice, speed, temperature)
          : await this._generateFromCit(text, citVoice, speed, temperature);
        if (buf && buf.length > 0) {
          this._citDownUntil = 0;
          this._setCache(cacheKey, buf);
          return buf;
        }
        this._citDownUntil = Date.now() + this.citCooldownMs;
        return null;
      } catch {
        this._citDownUntil = Date.now() + this.citCooldownMs;
        return null;
      } finally {
        this._citBusy = false;
      }
    };

    const resultPromise = this._citQueue.then(runTask, runTask);
    this._citQueue = resultPromise.catch(() => null);
    return resultPromise;
  }

  async _synthesizeViaEdgeCached(text, edgeVoice, rate, pitch, hype, citBackup = null) {
    const cacheKey = `edge|${edgeVoice}|${rate}|${pitch}|${hype ? 1 : 0}::${text}`;
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      this._setCache(cacheKey, cached);
      return cached;
    }

    if (this._edgeSynthesizeImpl) {
      const buf = await this._edgeSynthesizeImpl(text, edgeVoice, rate, pitch, hype);
      if (buf && buf.length > 0) {
        this._setCache(cacheKey, buf);
        return buf;
      }
      return null;
    }

    const parts = splitText(text, 200);
    const buffers = [];
    for (const part of parts) {
      const buf = await this._edgeSynthesizeWithRetry(part, edgeVoice, rate, pitch, hype);
      if (!buf) {
        if (citBackup) {
          const citBuf = await citBackup();
          if (citBuf && citBuf.length > 0) return citBuf;
        }
        return null;
      }
      buffers.push(buf);
    }
    const merged = Buffer.concat(buffers);
    if (merged.length > 0) {
      this._setCache(cacheKey, merged);
      return merged;
    }
    return null;
  }

  async _generateFromCit(text, voiceId, speed, temperature) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.citTimeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/api/tts/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice_id: voiceId,
          speed,
          temperature,
          format: 'wav',
          use_pronunciation_dict: true
        }),
        signal: controller.signal
      });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      return arr.byteLength > 0 ? Buffer.from(arr) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Quá `edgeHedgeMs` chưa có tiếng thì gửi thêm một yêu cầu song song, lấy cái nào xong trước. */
  _edgeSynthesizeWithRetry(text, voice, rate, pitch, hype) {
    return new Promise((resolve) => {
      const started = Date.now();
      let attempts = 0;
      let running = 0;
      let done = false;
      let hedgeTimer;
      const finish = (buf) => {
        done = true;
        clearTimeout(hedgeTimer);
        resolve(buf);
      };
      const launch = async () => {
        attempts++;
        running++;
        const buf = await this._edgeSynthesize(text, voice, rate, pitch, hype);
        running--;
        if (done) return;
        if (buf && buf.length > 0) return finish(buf);
        if (attempts < this.edgeMaxAttempts && Date.now() - started <= this.edgeRetryBudgetMs) void launch();
        else if (running === 0) finish(null);
      };
      void launch();
      hedgeTimer = setTimeout(() => {
        if (!done && attempts < this.edgeMaxAttempts) void launch();
      }, this.edgeHedgeMs);
    });
  }

  async _edgeSynthesize(text, voice, rate, pitch, hype) {
    const tts = new MsEdgeTTS();
    let timeoutId;
    try {
      const ratePct = `${rate >= 1 ? '+' : ''}${Math.round((rate - 1) * 100)}%`;
      const prosody = {
        rate: ratePct,
        pitch,
        volume: hype ? '+40%' : '+0%'
      };
      const result = await Promise.race([
        this._generateEdgeBuffer(tts, escapeXml(text), voice, prosody),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('EDGE_TTS_TIMEOUT')), this.edgeTimeoutMs);
        })
      ]);
      return result && result.length > 0 ? result : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
      try {
        tts.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  async _generateEdgeBuffer(tts, escapedText, voice, prosody) {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapedText, prosody);
    const chunks = [];
    return await new Promise((resolve, reject) => {
      audioStream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      audioStream.on('end', () => resolve(Buffer.concat(chunks)));
      audioStream.on('error', reject);
    });
  }
}
