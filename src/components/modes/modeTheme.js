export const NAVY = '#0f1b3d';
export const MUTED = '#5b6680';
export const BLUE = '#1f3a8a';
export const EASE = [0.2, 0.8, 0.2, 1];

export const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 32 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, ease: EASE, delay }
});

export function optionFontSize(text, big = 42) {
  const len = String(text || '').length;
  if (len > 40) return big - 10;
  if (len > 22) return big - 5;
  return big;
}

export const TIKTOK_GIFTS = [
  { name: 'Rose', emoji: '🌹', d: 1 },
  { name: 'Finger Heart', emoji: '🫰', d: 5 },
  { name: 'Perfume', emoji: '🧴', d: 20 },
  { name: 'Doughnut', emoji: '🍩', d: 30 },
  { name: 'Hand Hearts', emoji: '🫶', d: 100 },
  { name: 'Confetti', emoji: '🎊', d: 100 },
  { name: 'Money Gun', emoji: '💸', d: 500 }
];

export function buildGiftTiers(gameMode = 'quiz', medium = 10, large = 100) {
  const pick = (lo, hi) => TIKTOK_GIFTS.find((g) => g.d >= lo && g.d < hi);
  if (gameMode === 'quiz') {
    return [
      {
        key: 'small',
        gift: pick(0, medium),
        label: 'Quà nhỏ',
        coins: '1+ xu',
        mult: 'x2 điểm',
        shortExtra: '',
        detail: 'Nhân đôi điểm nếu trả lời đúng'
      },
      {
        key: 'medium',
        gift: pick(medium, large),
        label: 'Quà vừa',
        coins: `${medium}+ xu`,
        mult: 'x3 điểm',
        shortExtra: '+5 giây',
        detail: 'Nhân 3 điểm & thêm 5 giây suy nghĩ'
      },
      {
        key: 'large',
        gift: pick(large, Infinity),
        label: 'Quà lớn',
        coins: `${large}+ xu`,
        mult: 'x5 điểm',
        shortExtra: '🛡️ Giữ chuỗi',
        detail: 'Nhân 5 điểm + Khiên bảo vệ chuỗi',
        hot: true
      }
    ];
  }

  return [
    {
      key: 'small',
      gift: pick(0, medium),
      label: 'Quà nhỏ',
      coins: '1+ xu',
      mult: 'Mở 1 ký tự',
      shortExtra: '',
      detail: 'Mở ngay 1 chữ cái gợi ý cho cả phòng'
    },
    {
      key: 'medium',
      gift: pick(medium, large),
      label: 'Quà vừa',
      coins: `${medium}+ xu`,
      mult: 'x3 điểm',
      shortExtra: '',
      detail: 'Nhân 3 điểm cho người tặng ở câu này'
    },
    {
      key: 'large',
      gift: pick(large, Infinity),
      label: 'Quà lớn',
      coins: `${large}+ xu`,
      mult: 'x5 điểm',
      shortExtra: '',
      detail: 'Nhân 5 điểm cho người tặng ở câu này',
      hot: true
    }
  ];
}

export const MODE_THEMES = {
  quiz: {
    id: 'quiz',
    label: 'Trắc nghiệm A/B/C/D',
    shortLabel: 'Trắc nghiệm',
    accent: '#2f6fed',
    accentDark: '#1f3a8a',
    accentSoft: '#e8efff',
    pillClass: 'pill-blue',
    lobbyTitle: 'Đấu Trí Live sắp bắt đầu!',
    lobbySubtitle: 'Trả lời nhanh · Tích chuỗi thắng · Tranh Top 1 bảng vàng',
    readyBanner: '⚡ Sẵn sàng gõ A · B · C · D ngay khi câu hỏi hiện ra!',
    intermissionPrompt: 'Sẵn sàng gõ A · B · C · D!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Comment A / B / C / D ngay!',
    commentRuleLabel: 'Gõ A–D hoặc 1–4',
    likeTitle: 'Trợ giúp 50/50',
    likeDetail: (n) => `Đủ ${n} tim loại 2 câu sai`,
    likeHeaderPending: 'trợ giúp 50/50',
    likeHeaderDone: 'Đã mở trợ giúp 50/50',
    guideLikeTitle: (n) => `Đủ ${n} tim → Mở 50/50`,
    guideLikeDesc: 'Tự động loại bỏ 2 đáp án sai',
    showShieldExplainer: true
  },
  word_scramble: {
    id: 'word_scramble',
    label: 'Sắp xếp từ',
    shortLabel: 'Ghép chữ',
    accent: '#7c3aed',
    accentDark: '#5b21b6',
    accentSoft: '#f3e8ff',
    pillClass: 'pill-blue',
    lobbyTitle: 'Vua Ghép Chữ sắp bắt đầu!',
    lobbySubtitle: 'Xếp lại chữ cái · Chốt 1 lần duy nhất · Đua Top 1 tốc độ',
    readyBanner: '⚡ Sẵn sàng gõ từ khóa hoàn chỉnh ngay khi chữ cái hiện ra!',
    intermissionPrompt: 'Sẵn sàng ghép chữ & gõ đáp án!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Nhìn chữ xáo trộn và gõ đáp án ngay!',
    commentRuleLabel: 'Gõ từ đúng (1 lượt/câu)',
    likeTitle: 'Khóa 1 chữ cái',
    likeDetail: (n) => `Đủ ${n} tim khóa 1 chữ đúng`,
    likeHeaderPending: 'khóa 1 chữ cái',
    likeHeaderDone: 'Đã khóa 1 chữ cái gợi ý',
    guideLikeTitle: (n) => `Đủ ${n} tim → Khóa 1 chữ cái`,
    guideLikeDesc: 'Đặt sẵn 1 chữ cái vào đúng vị trí đáp án',
    showShieldExplainer: false
  },
  vi_to_en: {
    id: 'vi_to_en',
    label: 'Dịch Việt → Anh',
    shortLabel: 'Dịch Việt-Anh',
    accent: '#0d9488',
    accentDark: '#115e59',
    accentSoft: '#ccfbf1',
    pillClass: 'pill-green',
    lobbyTitle: 'Thử Thách Dịch Từ sắp bắt đầu!',
    lobbySubtitle: 'Gõ từ tiếng Anh chuẩn · Chấp nhận đồng nghĩa · Đua tốc độ',
    readyBanner: '⚡ Sẵn sàng gõ nghĩa tiếng Anh ngay khi từ tiếng Việt hiện ra!',
    intermissionPrompt: 'Sẵn sàng gõ từ tiếng Anh!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Gõ từ tiếng Anh tương ứng ngay!',
    commentRuleLabel: 'Gõ từ tiếng Anh (1 lượt/câu)',
    likeTitle: 'Mở 1 chữ gợi ý',
    likeDetail: (n) => `Đủ ${n} tim mở 1 chữ tham khảo`,
    likeHeaderPending: 'gợi ý 1 chữ cái',
    likeHeaderDone: 'Đã mở chữ gợi ý tham khảo',
    guideLikeTitle: (n) => `Đủ ${n} tim → Gợi ý 1 chữ`,
    guideLikeDesc: 'Mở 1 chữ cái của từ tham khảo (từ đồng nghĩa vẫn tính điểm)',
    showShieldExplainer: false
  },
  hidden_word: {
    id: 'hidden_word',
    label: 'Lật ô chữ',
    shortLabel: 'Ô chữ ẩn',
    accent: '#ea580c',
    accentDark: '#9a3412',
    accentSoft: '#ffedd5',
    pillClass: 'pill-amber',
    lobbyTitle: 'Đoán Ô Chữ Bí Mật sắp bắt đầu!',
    lobbySubtitle: 'Ô chữ mở dần theo giây · Đoán sớm ăn điểm cao · 1 lượt/câu',
    readyBanner: '⚡ Sẵn sàng gõ từ khóa khi các ô chữ bắt đầu lật mở!',
    intermissionPrompt: 'Sẵn sàng đoán ô chữ bí mật!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Đoán nhanh ô chữ bí mật ngay!',
    commentRuleLabel: 'Đoán từ ẩn (1 lượt/câu)',
    likeTitle: 'Lật ngay 1 ô chữ',
    likeDetail: (n) => `Đủ ${n} tim lật ngay 1 chữ cái`,
    likeHeaderPending: 'lật thêm 1 ô chữ',
    likeHeaderDone: 'Đã lật thêm 1 ô chữ',
    guideLikeTitle: (n) => `Đủ ${n} tim → Lật 1 ô chữ`,
    guideLikeDesc: 'Lật mở ngay lập tức 1 chữ cái trên bảng ô chữ',
    showShieldExplainer: false
  }
};

export function getModeTheme(gameMode) {
  return MODE_THEMES[gameMode] || MODE_THEMES.quiz;
}

export function groupIndexedChars(items = []) {
  const words = [];
  let current = [];
  for (const item of items) {
    if (item.isSpace) {
      if (current.length > 0) {
        words.push(current);
        current = [];
      }
    } else {
      current.push(item);
    }
  }
  if (current.length > 0) words.push(current);
  return words;
}
