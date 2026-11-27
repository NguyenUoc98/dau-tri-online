import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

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

export class TtsService {
  constructor(options = {}) {
    this.maxCacheEntries = options.maxCacheEntries || 100;
    this.timeoutMs = options.timeoutMs || 4500;
    this.cache = new Map();
  }

  _normalizeVoice(voice) {
    return ALLOWED_VOICES.has(voice) ? voice : 'vi-VN-HoaiMyNeural';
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

  async synthesize(rawText, rawVoice = 'vi-VN-HoaiMyNeural') {
    const text = String(rawText || '').trim().slice(0, 260);
    if (!text) return null;
    const voice = this._normalizeVoice(rawVoice);
    const cacheKey = `${voice}::${text}`;

    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      this._setCache(cacheKey, cached);
      return cached;
    }

    const tts = new MsEdgeTTS();
    let timeoutId;
    try {
      const result = await Promise.race([
        this._generateBuffer(tts, escapeXml(text), voice),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('TTS_TIMEOUT')), this.timeoutMs);
        })
      ]);
      if (result && result.length > 0) {
        this._setCache(cacheKey, result);
        return result;
      }
      return null;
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

  async _generateBuffer(tts, text, voice) {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks = [];
    return await new Promise((resolve, reject) => {
      audioStream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      audioStream.on('end', () => resolve(Buffer.concat(chunks)));
      audioStream.on('error', reject);
    });
  }
}
