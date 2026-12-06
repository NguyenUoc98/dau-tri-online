import { WORD_SCRAMBLE_BANK } from './wordScrambleBank.js';
import { HIDDEN_WORD_BANK } from './hiddenWordBank.js';

const STARTER_PACKS = {
  word_scramble: WORD_SCRAMBLE_BANK,

  vi_to_en: [
    // Cảm xúc & Trạng thái
    { id: 've-starter-01', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Hạnh phúc', partOfSpeech: 'adj', answer: 'happy' },
    { id: 've-starter-02', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Buồn bã', partOfSpeech: 'adj', answer: 'sad' },
    { id: 've-starter-03', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Tức giận', partOfSpeech: 'adj', answer: 'angry' },
    { id: 've-starter-04', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Mệt mỏi', partOfSpeech: 'adj', answer: 'tired' },
    { id: 've-starter-05', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Sợ hãi', partOfSpeech: 'adj', answer: 'scared' },
    { id: 've-starter-06', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Biết ơn', partOfSpeech: 'adj', answer: 'grateful' },
    { id: 've-starter-07', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Lo lắng', partOfSpeech: 'adj', answer: 'worried' },
    { id: 've-starter-08', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Hào hứng', partOfSpeech: 'adj', answer: 'excited' },
    { id: 've-starter-09', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Tự hào', partOfSpeech: 'adj', answer: 'proud' },
    { id: 've-starter-10', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Ngạc nhiên', partOfSpeech: 'adj', answer: 'surprised' },
    { id: 've-starter-11', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Bình tĩnh', partOfSpeech: 'adj', answer: 'calm' },
    { id: 've-starter-12', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Cô đơn', partOfSpeech: 'adj', answer: 'lonely' },

    // Tính cách
    { id: 've-starter-13', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Kiên nhẫn', partOfSpeech: 'adj', answer: 'patient' },
    { id: 've-starter-14', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Tự tin', partOfSpeech: 'adj', answer: 'confident' },
    { id: 've-starter-15', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Thông minh', partOfSpeech: 'adj', answer: 'smart' },
    { id: 've-starter-16', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Dũng cảm', partOfSpeech: 'adj', answer: 'brave' },
    { id: 've-starter-17', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Thân thiện', partOfSpeech: 'adj', answer: 'friendly' },
    { id: 've-starter-18', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Lười biếng', partOfSpeech: 'adj', answer: 'lazy' },
    { id: 've-starter-19', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Trung thực', partOfSpeech: 'adj', answer: 'honest' },
    { id: 've-starter-20', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Hào phóng', partOfSpeech: 'adj', answer: 'generous' },
    { id: 've-starter-21', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Khiêm tốn', partOfSpeech: 'adj', answer: 'humble' },
    { id: 've-starter-22', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Chăm chỉ', partOfSpeech: 'adj', answer: 'hardworking' },
    { id: 've-starter-23', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Lịch sự', partOfSpeech: 'adj', answer: 'polite' },
    { id: 've-starter-24', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Cẩn thận', partOfSpeech: 'adj', answer: 'careful' },

    // Giao tiếp & Hành động
    { id: 've-starter-25', type: 'vi_to_en', category: 'Giao tiếp', promptVi: 'Cảm ơn bạn', partOfSpeech: 'phrase', answer: 'thank you' },
    { id: 've-starter-26', type: 'vi_to_en', category: 'Giao tiếp', promptVi: 'Xin lỗi', partOfSpeech: 'adj', answer: 'sorry' },
    { id: 've-starter-27', type: 'vi_to_en', category: 'Hành động', promptVi: 'Bắt đầu', partOfSpeech: 'v', answer: 'start' },
    { id: 've-starter-28', type: 'vi_to_en', category: 'Hành động', promptVi: 'Hoàn thành', partOfSpeech: 'v', answer: 'finish' },
    { id: 've-starter-29', type: 'vi_to_en', category: 'Hành động', promptVi: 'Giúp đỡ', partOfSpeech: 'v', answer: 'help' },
    { id: 've-starter-30', type: 'vi_to_en', category: 'Hành động', promptVi: 'Sửa chữa', partOfSpeech: 'v', answer: 'repair' },
    { id: 've-starter-31', type: 'vi_to_en', category: 'Hành động', promptVi: 'Nhận được', partOfSpeech: 'v', answer: 'receive' },
    { id: 've-starter-32', type: 'vi_to_en', category: 'Hành động', promptVi: 'Mua', partOfSpeech: 'v', answer: 'buy' },
    { id: 've-starter-33', type: 'vi_to_en', category: 'Hành động', promptVi: 'Xây dựng', partOfSpeech: 'v', answer: 'build' },
    { id: 've-starter-34', type: 'vi_to_en', category: 'Hành động', promptVi: 'Phá hủy', partOfSpeech: 'v', answer: 'destroy' },
    { id: 've-starter-35', type: 'vi_to_en', category: 'Hành động', promptVi: 'Dừng lại', partOfSpeech: 'v', answer: 'stop' },
    { id: 've-starter-36', type: 'vi_to_en', category: 'Hành động', promptVi: 'Cho phép', partOfSpeech: 'v', answer: 'allow' },
    { id: 've-starter-37', type: 'vi_to_en', category: 'Hành động', promptVi: 'Ngăn chặn', partOfSpeech: 'v', answer: 'prevent' },
    { id: 've-starter-38', type: 'vi_to_en', category: 'Hành động', promptVi: 'Giải thích', partOfSpeech: 'v', answer: 'explain' },
    { id: 've-starter-39', type: 'vi_to_en', category: 'Hành động', promptVi: 'Từ chối', partOfSpeech: 'v', answer: 'refuse' },
    { id: 've-starter-40', type: 'vi_to_en', category: 'Hành động', promptVi: 'Thu thập', partOfSpeech: 'v', answer: 'collect' },
    { id: 've-starter-41', type: 'vi_to_en', category: 'Hành động', promptVi: 'Cải thiện', partOfSpeech: 'v', answer: 'improve' },
    { id: 've-starter-42', type: 'vi_to_en', category: 'Hành động', promptVi: 'Đạt được', partOfSpeech: 'v', answer: 'achieve' },
    { id: 've-starter-43', type: 'vi_to_en', category: 'Hành động', promptVi: 'Tăng lên', partOfSpeech: 'v', answer: 'increase' },
    { id: 've-starter-44', type: 'vi_to_en', category: 'Hành động', promptVi: 'Giảm xuống', partOfSpeech: 'v', answer: 'reduce' },
    { id: 've-starter-45', type: 'vi_to_en', category: 'Hành động', promptVi: 'Bảo vệ', partOfSpeech: 'v', answer: 'protect' },
    { id: 've-starter-46', type: 'vi_to_en', category: 'Hành động', promptVi: 'Khuyến khích', partOfSpeech: 'v', answer: 'encourage' },

    // Miêu tả & Tính chất
    { id: 've-starter-47', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Khổng lồ', partOfSpeech: 'adj', answer: 'huge' },
    { id: 've-starter-48', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Nhỏ bé', partOfSpeech: 'adj', answer: 'small' },
    { id: 've-starter-49', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Xuất sắc', partOfSpeech: 'adj', answer: 'excellent' },
    { id: 've-starter-50', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Tồi tệ', partOfSpeech: 'adj', answer: 'terrible' },
    { id: 've-starter-51', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Xinh đẹp', partOfSpeech: 'adj', answer: 'beautiful' },
    { id: 've-starter-52', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Rẻ', partOfSpeech: 'adj', answer: 'cheap' },
    { id: 've-starter-53', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Đắt đỏ', partOfSpeech: 'adj', answer: 'expensive' },
    { id: 've-starter-54', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Nhanh', partOfSpeech: 'adj', answer: 'fast' },
    { id: 've-starter-55', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Chậm', partOfSpeech: 'adj', answer: 'slow' },
    { id: 've-starter-56', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Khó khăn', partOfSpeech: 'adj', answer: 'difficult' },
    { id: 've-starter-57', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Dễ dàng', partOfSpeech: 'adj', answer: 'easy' },
    { id: 've-starter-58', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Quan trọng', partOfSpeech: 'adj', answer: 'important' },
    { id: 've-starter-59', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Cần thiết', partOfSpeech: 'adj', answer: 'necessary' },
    { id: 've-starter-60', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Nổi tiếng', partOfSpeech: 'adj', answer: 'famous' },
    { id: 've-starter-61', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Kỳ lạ', partOfSpeech: 'adj', answer: 'strange' },
    { id: 've-starter-62', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Cổ xưa', partOfSpeech: 'adj', answer: 'ancient' },
    { id: 've-starter-63', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Hiện đại', partOfSpeech: 'adj', answer: 'modern' },
    { id: 've-starter-64', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Sạch sẽ', partOfSpeech: 'adj', answer: 'clean' },
    { id: 've-starter-65', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'An toàn', partOfSpeech: 'adj', answer: 'safe' },
    { id: 've-starter-66', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Nguy hiểm', partOfSpeech: 'adj', answer: 'dangerous' },
    { id: 've-starter-67', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Yên tĩnh', partOfSpeech: 'adj', answer: 'quiet' },
    { id: 've-starter-68', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Rõ ràng', partOfSpeech: 'adj', answer: 'clear' },
    { id: 've-starter-69', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Hiếm', partOfSpeech: 'adj', answer: 'rare' },
    { id: 've-starter-70', type: 'vi_to_en', category: 'Miêu tả', promptVi: 'Đa dạng', partOfSpeech: 'adj', answer: 'diverse' },

    // Công việc & Học tập
    { id: 've-starter-71', type: 'vi_to_en', category: 'Công việc', promptVi: 'Kinh nghiệm', partOfSpeech: 'n', answer: 'experience' },
    { id: 've-starter-72', type: 'vi_to_en', category: 'Công việc', promptVi: 'Cơ hội', partOfSpeech: 'n', answer: 'opportunity' },
    { id: 've-starter-73', type: 'vi_to_en', category: 'Công việc', promptVi: 'Sự nghiệp', partOfSpeech: 'n', answer: 'career' },
    { id: 've-starter-74', type: 'vi_to_en', category: 'Công việc', promptVi: 'Nhiệm vụ', partOfSpeech: 'n', answer: 'task' },
    { id: 've-starter-75', type: 'vi_to_en', category: 'Công việc', promptVi: 'Mục tiêu', partOfSpeech: 'n', answer: 'goal' },
    { id: 've-starter-76', type: 'vi_to_en', category: 'Công việc', promptVi: 'Thành công', partOfSpeech: 'n', answer: 'success' },
    { id: 've-starter-77', type: 'vi_to_en', category: 'Công việc', promptVi: 'Vấn đề', partOfSpeech: 'n', answer: 'problem' },
    { id: 've-starter-78', type: 'vi_to_en', category: 'Công việc', promptVi: 'Giải pháp', partOfSpeech: 'n', answer: 'solution' },
    { id: 've-starter-79', type: 'vi_to_en', category: 'Công việc', promptVi: 'Kết quả', partOfSpeech: 'n', answer: 'result' },
    { id: 've-starter-80', type: 'vi_to_en', category: 'Công việc', promptVi: 'Lợi ích', partOfSpeech: 'n', answer: 'benefit' },
    { id: 've-starter-81', type: 'vi_to_en', category: 'Công việc', promptVi: 'Bất lợi', partOfSpeech: 'n', answer: 'disadvantage' },
    { id: 've-starter-82', type: 'vi_to_en', category: 'Học tập', promptVi: 'Kiến thức', partOfSpeech: 'n', answer: 'knowledge' },
    { id: 've-starter-83', type: 'vi_to_en', category: 'Học tập', promptVi: 'Ý tưởng', partOfSpeech: 'n', answer: 'idea' },
    { id: 've-starter-84', type: 'vi_to_en', category: 'Học tập', promptVi: 'Ý kiến', partOfSpeech: 'n', answer: 'opinion' },
    { id: 've-starter-85', type: 'vi_to_en', category: 'Học tập', promptVi: 'Sai lầm', partOfSpeech: 'n', answer: 'mistake' },
    { id: 've-starter-86', type: 'vi_to_en', category: 'Học tập', promptVi: 'Thông tin', partOfSpeech: 'n', answer: 'information' },

    // Thiên nhiên, Đời sống & Du lịch
    { id: 've-starter-87', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Đại dương', partOfSpeech: 'n', answer: 'ocean' },
    { id: 've-starter-88', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Bình minh', partOfSpeech: 'n', answer: 'sunrise' },
    { id: 've-starter-89', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Hoàng hôn', partOfSpeech: 'n', answer: 'sunset' },
    { id: 've-starter-90', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Môi trường', partOfSpeech: 'n', answer: 'environment' },
    { id: 've-starter-91', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Thời tiết', partOfSpeech: 'n', answer: 'weather' },
    { id: 've-starter-92', type: 'vi_to_en', category: 'Đời sống', promptVi: 'Gia đình', partOfSpeech: 'n', answer: 'family' },
    { id: 've-starter-93', type: 'vi_to_en', category: 'Đời sống', promptVi: 'Bạn bè', partOfSpeech: 'n', answer: 'friend' },
    { id: 've-starter-94', type: 'vi_to_en', category: 'Đời sống', promptVi: 'Đối thủ', partOfSpeech: 'n', answer: 'opponent' },
    { id: 've-starter-95', type: 'vi_to_en', category: 'Đời sống', promptVi: 'Tự do', partOfSpeech: 'n', answer: 'freedom' },
    { id: 've-starter-96', type: 'vi_to_en', category: 'Đời sống', promptVi: 'Sức khỏe', partOfSpeech: 'n', answer: 'health' },
    { id: 've-starter-97', type: 'vi_to_en', category: 'Du lịch', promptVi: 'Khách du lịch', partOfSpeech: 'n', answer: 'tourist' },
    { id: 've-starter-98', type: 'vi_to_en', category: 'Du lịch', promptVi: 'Hành trình', partOfSpeech: 'n', answer: 'journey' },
    { id: 've-starter-99', type: 'vi_to_en', category: 'Du lịch', promptVi: 'Kỷ niệm', partOfSpeech: 'n', answer: 'memory' },
    { id: 've-starter-100', type: 'vi_to_en', category: 'Đời sống', promptVi: 'Mối nguy hiểm', partOfSpeech: 'n', answer: 'danger' }
  ],

  hidden_word: HIDDEN_WORD_BANK
};

export function getStarterQuestions(gameMode) {
  const list = STARTER_PACKS[gameMode];
  return Array.isArray(list) ? structuredClone(list) : [];
}
