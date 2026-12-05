const DEFAULT_CIT_URL = process.env.CIT_VOICE_STUDIO_URL || 'http://127.0.0.1:8001';
const DEFAULT_VOICE = 'Mỹ Duyên';
const DEFAULT_RATE = 1.3;
const DEFAULT_TEMPERATURE = 1.0;

const LEGACY_VOICE_MAP = new Map([
  ['vi-VN-HoaiMyNeural', 'Mỹ Duyên'],
  ['vi-VN-NamMinhNeural', 'Mỹ Duyên'],
]);

export function splitText(text, max = 360) {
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
    this.timeoutMs = options.timeoutMs || 15000;
    this.maxAttempts = options.maxAttempts || 2;
    this.cache = new Map();
    this._queue = Promise.resolve();
  }

  _normalizeVoice(voice) {
    const raw = String(voice || '').trim();
    if (!raw) return DEFAULT_VOICE;
    return LEGACY_VOICE_MAP.get(raw) || raw;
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

  _setCache(key, buffer) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, buffer);
  }

  async synthesize(rawText, rawVoice = DEFAULT_VOICE, opts = {}) {
    const text = String(rawText || '').trim().slice(0, 360);
    if (!text) return null;

    const voice = this._normalizeVoice(rawVoice);
    const speed = this._normalizeRate(opts.rate);
    const temperature = this._normalizeTemperature(opts.temperature);
    const cacheKey = `${voice}|${speed}|${temperature}::${text}`;

    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      this._setCache(cacheKey, cached);
      return cached;
    }

    // CIT Voice Studio xử lý tuần tự từng yêu cầu trên CPU/GPU
    const runTask = async () => {
      if (this.cache.has(cacheKey)) {
        return this.cache.get(cacheKey);
      }
      for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
        const buf = await this._generateFromCit(text, voice, speed, temperature);
        if (buf && buf.length > 0) {
          this._setCache(cacheKey, buf);
          return buf;
        }
      }
      return null;
    };

    const resultPromise = this._queue.then(runTask, runTask);
    this._queue = resultPromise.catch(() => null);
    return resultPromise;
  }

  async _generateFromCit(text, voiceId, speed, temperature) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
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
          use_pronunciation_dict: true,
        }),
        signal: controller.signal,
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
}
