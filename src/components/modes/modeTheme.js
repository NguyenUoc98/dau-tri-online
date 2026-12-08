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

export function buildGiftTiers() {
  return [
    {
      key: 'rose',
      gift: { name: 'Hoa hồng', emoji: '🌹' },
      label: 'Hoa hồng',
      coins: '1 xu',
      mult: 'Mở tối đa gợi ý',
      shortExtra: '',
      detail: 'Mở ngay 50/50 (Trắc nghiệm) hoặc tối đa chữ cái'
    },
    {
      key: 'doughnut',
      gift: { name: 'Bánh vòng', emoji: '🍩' },
      label: 'Bánh vòng',
      coins: 'Đổi câu',
      mult: 'Đổi câu hỏi',
      shortExtra: '',
      detail: 'Đổi ngay sang một câu hỏi mới'
    },
    {
      key: 'piggy',
      gift: { name: 'Chú heo may mắn', emoji: '🐷' },
      label: 'Chú heo may mắn',
      coins: '+1 câu',
      mult: 'Tăng 1 câu hỏi',
      shortExtra: '',
      detail: 'Kéo dài trận đấu thêm 1 câu hỏi'
    },
    {
      key: 'clover',
      gift: { name: 'Cỏ bốn lá', emoji: '🍀' },
      label: 'Cỏ bốn lá',
      coins: '-1 câu',
      mult: 'Bớt 1 câu hỏi',
      shortExtra: '',
      detail: 'Rút ngắn trận đấu đi 1 câu hỏi'
    },
    {
      key: 'heart_shoot',
      gift: { name: 'Bắn tim', emoji: '🫰' },
      label: 'Bắn tim',
      coins: 'Phá chuỗi',
      mult: 'Phá khiên / chuỗi',
      shortExtra: '',
      detail: 'Phá khiên hoặc phá chuỗi thắng của mọi người'
    },
    {
      key: 'ok',
      gift: { name: 'OK', emoji: '👌' },
      label: 'OK',
      coins: 'Cứu cả sân',
      mult: 'Khôi phục chuỗi',
      shortExtra: '',
      detail: 'Khôi phục lại chuỗi thắng cho cả sân',
      hot: true
    }
  ];
}

export const DIFFICULTY_META = {
  easy: { label: 'Dễ', pillClass: 'pill-green' },
  medium: { label: 'Trung bình', pillClass: 'pill-amber' },
  hard: { label: 'Khó', pillClass: 'pill-red' }
};

export const MODE_THEMES = {
  mixed: {
    id: 'mixed',
    label: 'Đấu Trí Online',
    shortLabel: 'Đấu Trí',
    accent: '#6366f1',
    accentSecondary: '#ec4899',
    accentDark: '#3730a3',
    accentSoft: '#eef2ff',
    accentBorder: '#c7d2fe',
    heroBg: 'linear-gradient(135deg, #ffffff 0%, #f5f3ff 55%, #fdf2f8 100%)',
    pillClass: 'pill-blue',
    lobbyTitle: 'Đấu Trí Online',
    lobbySubtitle: 'Trắc nghiệm · Sắp xếp từ · Lật ô chữ',
    lobbyJoinHint: 'Comment bất kỳ hoặc thả tim để lên sân khấu Đấu Trí Online!',
    readyBanner: '⚡ Sẵn sàng ứng biến qua cả 3 thể loại câu hỏi ngẫu nhiên!',
    intermissionPrompt: 'Sẵn sàng chinh phục cả 3 thể loại!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Tham gia trả lời câu hỏi ngay!',
    commentRuleLabel: 'A–D hoặc gõ từ khóa',
    likeTitle: '50/50 hoặc Mở chữ',
    likeDetail: (n) => `Trắc nghiệm ${n} tim · Game chữ +10 tim`,
    likeHeaderPending: 'trợ giúp cộng đồng',
    likeHeaderDone: 'Đã mở tối đa trợ giúp',
    guideLikeTitle: (n) => `Trắc nghiệm ${n} tim · Chữ +10 tim`,
    guideLikeDesc: 'Loại 2 đáp án sai (Quiz) hoặc lật mở ngay 1 chữ cái (Game chữ)',
    showShieldExplainer: true
  },
  quiz: {
    id: 'quiz',
    label: 'Trắc nghiệm A/B/C/D',
    shortLabel: 'Trắc nghiệm',
    accent: '#2f6fed',
    accentSecondary: '#6366f1',
    accentDark: '#1f3a8a',
    accentSoft: '#e8efff',
    accentBorder: '#c7d7fe',
    heroBg: 'linear-gradient(135deg, #ffffff 0%, #f5f8ff 100%)',
    pillClass: 'pill-blue',
    lobbyTitle: 'Đấu Trí Live sắp bắt đầu!',
    lobbySubtitle: 'Trả lời nhanh · Tích chuỗi thắng · Tranh Top 1 bảng vàng',
    lobbyJoinHint: 'Comment A, B, C hoặc thả tim để điểm danh lên sân ngay!',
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
    accentSecondary: '#d946ef',
    accentDark: '#5b21b6',
    accentSoft: '#f3e8ff',
    accentBorder: '#ddd6fe',
    heroBg: 'linear-gradient(135deg, #ffffff 0%, #faf5ff 100%)',
    pillClass: 'pill-blue',
    lobbyTitle: 'Vua Ghép Chữ sắp bắt đầu!',
    lobbySubtitle: 'Xếp lại chữ cái · Chốt 1 lần duy nhất · Đua Top 1 tốc độ',
    lobbyJoinHint: 'Comment bất kỳ để điểm danh vào phòng đấu ghép chữ!',
    readyBanner: '⚡ Sẵn sàng gõ từ khóa hoàn chỉnh ngay khi chữ cái hiện ra!',
    intermissionPrompt: 'Sẵn sàng ghép chữ & gõ đáp án!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Nhìn chữ xáo trộn và gõ đáp án ngay!',
    commentRuleLabel: 'Gõ từ đúng (1 lượt/câu)',
    likeTitle: 'Khóa 1 chữ cái',
    likeDetail: (n) => `Cứ +${n} tim khóa 1 chữ đúng`,
    likeHeaderPending: 'khóa 1 chữ cái',
    likeHeaderDone: 'Đã mở tối đa chữ gợi ý',
    guideLikeTitle: (n) => `Mỗi +${n} tim → Khóa 1 chữ cái`,
    guideLikeDesc: 'Cứ đủ nhịp tim cộng dồn sẽ đặt sẵn 1 chữ đúng vị trí',
    showShieldExplainer: true
  },
  hidden_word: {
    id: 'hidden_word',
    label: 'Lật ô chữ',
    shortLabel: 'Ô chữ ẩn',
    accent: '#ea580c',
    accentSecondary: '#f59e0b',
    accentDark: '#9a3412',
    accentSoft: '#ffedd5',
    accentBorder: '#fed7aa',
    heroBg: 'linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)',
    pillClass: 'pill-amber',
    lobbyTitle: 'Đoán Ô Chữ Bí Mật sắp bắt đầu!',
    lobbySubtitle: 'Ô chữ mở dần theo giây · Đoán sớm ăn điểm cao · 1 lượt/câu',
    lobbyJoinHint: 'Comment bất kỳ để điểm danh trước giờ mở ô chữ bí mật!',
    readyBanner: '⚡ Sẵn sàng gõ từ khóa khi các ô chữ bắt đầu lật mở!',
    intermissionPrompt: 'Sẵn sàng đoán ô chữ bí mật!',
    emptyLeaderboardPrompt: 'Chưa có ai ghi điểm — Đoán nhanh ô chữ bí mật ngay!',
    commentRuleLabel: 'Đoán từ ẩn (1 lượt/câu)',
    likeTitle: 'Lật ngay 1 ô chữ',
    likeDetail: (n) => `Cứ +${n} tim lật mở 1 ô chữ`,
    likeHeaderPending: 'lật 1 ô chữ',
    likeHeaderDone: 'Đã lật tối đa ô gợi ý',
    guideLikeTitle: (n) => `Mỗi +${n} tim → Lật 1 ô chữ`,
    guideLikeDesc: 'Cứ đủ nhịp tim cộng dồn sẽ lật mở ngay 1 ô chữ bí mật',
    showShieldExplainer: true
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
