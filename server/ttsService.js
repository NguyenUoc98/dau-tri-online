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

async function googleTtsFallback(text, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' }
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

export class TtsService {
  constructor(options = {}) {
    this.baseUrl = String(options.baseUrl || DEFAULT_CIT_URL).replace(/\/+$/, '');
    this.maxCacheEntries = options.maxCacheEntries || 200;
    this.citTimeoutMs = options.citTimeoutMs || options.timeoutMs || 9000;
    this.edgeTimeoutMs = options.edgeTimeoutMs || 6500;
    this.edgeMaxAttempts = options.edgeMaxAttempts || 3;
    this.edgeRetryBudgetMs = options.edgeRetryBudgetMs || 8500;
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
   * - `hybrid`: Song song thông minh — câu điểm nhấn (`priority === 'high'`) dùng Local CIT khi rảnh;
   *   các câu thường hoặc câu tới lúc CIT đang bận / đang tắt sẽ chạy song song ngay qua Edge Online.
   * - `local`: Ưu tiên Local CIT cho mọi câu; nếu CIT tắt/lỗi tự động chuyển sang Edge để không mất tiếng.
   * - `browser`: Trình duyệt tự phát qua Web Speech API (server trả null).
   */
  async synthesize(rawText, rawVoice = DEFAULT_CIT_VOICE, opts = {}) {
    const text = String(rawText || '').trim().slice(0, 360);
    if (!text) return null;

    const engine = ['edge', 'hybrid', 'local', 'browser'].includes(opts.engine)
      ? opts.engine
      : 'edge';
    if (engine === 'browser') return null;

    const rate = this._normalizeRate(opts.rate);
    const temperature = this._normalizeTemperature(opts.temperature);
    const pitch = this._normalizePitch(opts.pitch);
    const hype = Boolean(opts.hype);
    const priority = opts.priority === 'high' ? 'high' : 'medium';

    const citVoice = this._toCitVoice(rawVoice);
    const edgeVoice = this._toEdgeVoice(rawVoice);

    if (engine === 'edge') {
      return this._synthesizeViaEdgeCached(text, edgeVoice, rate, pitch, hype);
    }

    const citAvailable = Date.now() >= this._citDownUntil;
    const shouldTryCit = engine === 'local'
      ? citAvailable
      : (citAvailable && priority === 'high' && !this._citBusy);

    if (shouldTryCit) {
      const citBuf = await this._synthesizeViaCitCached(text, citVoice, rate, temperature);
      if (citBuf && citBuf.length > 0) {
        return citBuf;
      }
    }

    // Dự phòng tức thời hoặc chia tải song song qua Edge Neural Online
    return this._synthesizeViaEdgeCached(text, edgeVoice, rate, pitch, hype);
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

  async _synthesizeViaEdgeCached(text, edgeVoice, rate, pitch, hype) {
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
      let buf = await this._edgeSynthesizeWithRetry(part, edgeVoice, rate, pitch, hype);
      if (!buf && edgeVoice === EDGE_FEMALE_VOICE) {
        buf = await googleTtsFallback(part, 4000);
      }
      if (!buf) return null;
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

  async _edgeSynthesizeWithRetry(text, voice, rate, pitch, hype) {
    const started = Date.now();
    for (let attempt = 0; attempt < this.edgeMaxAttempts; attempt++) {
      if (attempt > 0 && Date.now() - started > this.edgeRetryBudgetMs) break;
      const buf = await this._edgeSynthesize(text, voice, rate, pitch, hype);
      if (buf && buf.length > 0) return buf;
    }
    return null;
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
