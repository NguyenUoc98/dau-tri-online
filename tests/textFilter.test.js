import test from 'node:test';
import assert from 'node:assert/strict';
import { containsBanned, maskBanned, speakableName, GiftThanker } from '../server/textFilter.js';

test('bannedWords detects and masks vulgar/scam terms without catching normal Vietnamese words', () => {
  assert.equal(containsBanned('Minh Khôi'), false);
  assert.equal(containsBanned('Cây lớn các buổi'), false);
  assert.equal(containsBanned('shop scam chuyển khoản'), true);
  assert.equal(maskBanned('Tên vcl quá'), 'Tên *** quá');
});

test('speakableName normalizes fancy unicode fonts, emojis, camelCase, stuck names, digits, and banned names', () => {
  assert.equal(speakableName('Bé Na 🌸✨'), 'Bé Na');
  assert.equal(speakableName('𝑵𝒈𝒖𝒚𝒆̂̃𝒏'), 'Nguyễn');
  assert.equal(speakableName('an99'), 'an chín chín');
  assert.equal(speakableName('duyanh'), 'duy anh');
  assert.equal(speakableName('MinhTuan'), 'Minh Tuan');
  assert.equal(speakableName('user_vcl_123'), 'bạn');
});

test('GiftThanker throttles small gifts per user but always thanks big gifts', () => {
  const thanker = new GiftThanker(30_000, 10);
  assert.equal(thanker.shouldThank('u1', 1, 1000), true);
  assert.equal(thanker.shouldThank('u1', 1, 5000), false); // within 30s cooldown
  assert.equal(thanker.shouldThank('u1', 25, 6000), true); // big gift always thanked
  assert.equal(thanker.shouldThank('u1', 1, 40_000), true); // cooldown passed
});
