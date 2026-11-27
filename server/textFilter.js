/**
 * Bộ lọc từ cấm và chuẩn hóa tên TikTok cho giọng đọc MC tự nhiên.
 * Tham khảo thực chiến từ ve-tranh-duong-pho.
 */

const BANNED_TOKENS = new Set([
  'lồn', 'lìn', 'cặc', 'buồi', 'đéo', 'địt', 'đụ', 'đĩ', 'cứt', 'đm', 'đmm', 'đcm', 'đkm',
  'dm', 'dmm', 'dcm', 'dkm', 'vcl', 'vkl', 'vcc', 'clgt', 'loz', 'dit', 'ditme', 'dume', 'cmm',
  'fuck', 'fck', 'fuk', 'shit', 'bitch', 'dick', 'pussy', 'sex', 'sexy', 'porn', 'nude', 'xxx', 'cave',
  'giết', 'chém', 'casino', 'scam'
]);

const BANNED_PHRASES = [
  'địt mẹ', 'đụ má', 'đù má', 'đéo mẹ', 'con đĩ', 'dit me', 'du ma',
  'ma túy', 'ma tuý', 'thuốc lắc', 'cần sa', 'cá độ', 'lô đề', 'cờ bạc', 'chuyển khoản', 'lừa đảo'
];

const DIGITS = {
  '0': 'không', '1': 'một', '2': 'hai', '3': 'ba', '4': 'bốn',
  '5': 'năm', '6': 'sáu', '7': 'bảy', '8': 'tám', '9': 'chín'
};

const NAME_STARTS = [
  'hoang', 'tuyet', 'thanh', 'trung', 'quang', 'minh', 'ngoc', 'phuc', 'xuan', 'quoc',
  'viet', 'tien', 'tuan', 'hong', 'duy', 'van', 'kim', 'hai', 'nam', 'bao', 'khanh', 'thao'
];

const normalize = (text) => String(text || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
const tokensOf = (text) => normalize(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

export function containsBanned(text) {
  if (!text) return false;
  const tokens = tokensOf(text);
  if (tokens.some((t) => BANNED_TOKENS.has(t))) return true;
  const joined = ` ${tokens.join(' ')} `;
  return BANNED_PHRASES.some((p) => joined.includes(` ${p} `));
}

export function maskBanned(text) {
  const str = String(text || '').trim();
  if (!str) return 'Người chơi';
  if (!containsBanned(str)) return str;
  let out = str.replace(/[\p{L}\p{M}\p{N}]+/gu, (w) =>
    BANNED_TOKENS.has(w.normalize('NFC').toLowerCase()) ? '***' : w
  );
  for (const p of BANNED_PHRASES) {
    out = out.replace(new RegExp(p.replace(/ /g, '\\s+'), 'giu'), '***');
  }
  return out;
}

export function speakableName(nickname) {
  if (!nickname) return 'bạn';
  let clean = String(nickname)
    .normalize('NFKC')
    .replace(/[\u{FE00}-\u{FE0F}\u200D\u20E3]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}\s._-]/gu, ' ')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean || containsBanned(clean)) return 'bạn';

  clean = clean
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{L})(\d)/gu, '$1 $2')
    .replace(/(\d)(\p{L})/gu, '$1 $2')
    .replace(/[._-]+/g, ' ');

  const out = [];
  for (const w of clean.split(/\s+/).filter(Boolean)) {
    if (/^\d+$/.test(w)) {
      if (w.length <= 4) out.push(w.split('').map((d) => DIGITS[d]).join(' '));
      continue;
    }
    const start = /^[a-z]+$/.test(w)
      ? NAME_STARTS.find((p) => w.startsWith(p) && w.length - p.length >= 2)
      : undefined;
    if (start) out.push(start, w.slice(start.length));
    else out.push(w);
  }

  return out.slice(0, 5).join(' ').trim() || 'bạn';
}

export class GiftThanker {
  constructor(cooldownMs = 30_000, bigDiamonds = 10) {
    this.cooldownMs = cooldownMs;
    this.bigDiamonds = bigDiamonds;
    this.lastByUser = new Map();
  }

  shouldThank(userId, diamonds, now = Date.now()) {
    const key = String(userId || '').toLowerCase();
    if (diamonds >= this.bigDiamonds) {
      this.lastByUser.set(key, now);
      return true;
    }
    const prev = this.lastByUser.get(key) ?? -Infinity;
    if (now - prev < this.cooldownMs) return false;
    this.lastByUser.set(key, now);
    return true;
  }

  reset() {
    this.lastByUser.clear();
  }
}
