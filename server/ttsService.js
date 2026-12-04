import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const FEMALE_VOICE = 'vi-VN-HoaiMyNeural';

const ALLOWED_VOICES = new Set([
  'vi-VN-HoaiMyNeural',
  'vi-VN-NamMinhNeural'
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

export function splitText(text, max = 190) {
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

async function googleTtsFallback(text, timeoutMs = 4500) {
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
    this.maxCacheEntries = options.maxCacheEntries || 200;
    this.timeoutMs = options.timeoutMs || 6500;
    this.maxAttempts = options.maxAttempts || 4;
    this.retryBudgetMs = options.retryBudgetMs || 9000;
    this.cache = new Map();
  }

  _normalizeVoice(voice) {
    return ALLOWED_VOICES.has(voice) ? voice : 'vi-VN-HoaiMyNeural';
  }

  _normalizeRate(rate) {
    const n = Number(rate);
    if (!Number.isFinite(n)) return 1.05;
    return Math.min(1.4, Math.max(0.75, n));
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

  async synthesize(rawText, rawVoice = 'vi-VN-HoaiMyNeural', opts = {}) {
    const text = String(rawText || '').trim().slice(0, 360);
    if (!text) return null;

    const voice = this._normalizeVoice(rawVoice);
    const rate = this._normalizeRate(opts.rate);
    const pitch = this._normalizePitch(opts.pitch);
    const hype = Boolean(opts.hype);
    const cacheKey = `${voice}|${rate}|${pitch}|${hype ? 1 : 0}::${text}`;

    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      this._setCache(cacheKey, cached);
      return cached;
    }

    const parts = splitText(text, 190);
    const buffers = [];

    for (const part of parts) {
      let buf = await this._edgeSynthesizeWithRetry(part, voice, rate, pitch, hype);
      // Google TTS chỉ có giọng nữ: chỉ dùng làm dự phòng khi người dùng chọn giọng nữ,
      // để giọng nam không bao giờ bị đọc thành giọng nữ.
      if (!buf && voice === FEMALE_VOICE) {
        buf = await googleTtsFallback(part, 4000);
      }
      if (!buf) return null;
      buffers.push(buf);
    }

    const finalBuf = Buffer.concat(buffers);
    if (finalBuf.length > 0) {
      this._setCache(cacheKey, finalBuf);
      return finalBuf;
    }
    return null;
  }

  /**
   * Edge TTS thỉnh thoảng đóng kết nối giữa chừng ("no turn.end received").
   * Thử lại với kết nối mới tới khi thành công hoặc hết thời gian chờ.
   */
  async _edgeSynthesizeWithRetry(text, voice, rate, pitch, hype) {
    const started = Date.now();
    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      if (attempt > 0 && Date.now() - started > this.retryBudgetMs) break;
      const buf = await this._edgeSynthesize(text, voice, rate, pitch, hype);
      if (buf) return buf;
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
        this._generateBuffer(tts, escapeXml(text), voice, prosody),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('TTS_TIMEOUT')), this.timeoutMs);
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

  async _generateBuffer(tts, escapedText, voice, prosody) {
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
