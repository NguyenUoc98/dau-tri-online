const STARTER_PACKS = {
  word_scramble: [
    { id: 'ws-starter-01', type: 'word_scramble', category: 'Động vật', answer: 'HẢI CẨU', hint: 'Loài thú sống ở vùng biển lạnh' },
    { id: 'ws-starter-02', type: 'word_scramble', category: 'Động vật', answer: 'CHIM CÁNH CỤT', hint: 'Loài chim không biết bay, đi lạch bạch' },
    { id: 'ws-starter-03', type: 'word_scramble', category: 'Ẩm thực', answer: 'BÁNH CHƯNG', hint: 'Món bánh truyền thống ngày Tết miền Bắc' },
    { id: 'ws-starter-04', type: 'word_scramble', category: 'Ẩm thực', answer: 'BÚN BÒ HUẾ', hint: 'Đặc sản cố đô với hương sả ớt đậm đà' },
    { id: 'ws-starter-05', type: 'word_scramble', category: 'Địa danh', answer: 'VỊNH HẠ LONG', hint: 'Di sản thiên nhiên thế giới tại Quảng Ninh' },
    { id: 'ws-starter-06', type: 'word_scramble', category: 'Địa danh', answer: 'PHỐ CỔ HỘI AN', hint: 'Đô thị cổ nổi tiếng với đèn lồng rực rỡ' },
    { id: 'ws-starter-07', type: 'word_scramble', category: 'Khoa học', answer: 'MẶT TRỜI', hint: 'Ngôi sao trung tâm của hệ hành tinh chúng ta' },
    { id: 'ws-starter-08', type: 'word_scramble', category: 'Khoa học', answer: 'QUANG HỢP', hint: 'Quá trình cây xanh tạo năng lượng từ ánh sáng' },
    { id: 'ws-starter-09', type: 'word_scramble', category: 'Văn hóa', answer: 'ÁO DÀI', hint: 'Trang phục truyền thống biểu tượng của Việt Nam' },
    { id: 'ws-starter-10', type: 'word_scramble', category: 'Văn hóa', answer: 'TRỐNG ĐỒNG', hint: 'Hiện vật tiêu biểu thời văn minh Đông Sơn' },
    { id: 'ws-starter-11', type: 'word_scramble', category: 'Thiên nhiên', answer: 'CẦU VỒNG', hint: 'Dải bảy sắc thường hiện lên sau cơn mưa' },
    { id: 'ws-starter-12', type: 'word_scramble', category: 'Đồ vật', answer: 'ĐỒNG HỒ', hint: 'Vật dụng quen thuộc dùng để xem giờ' }
  ],
  vi_to_en: [
    { id: 've-starter-01', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Kiên nhẫn', partOfSpeech: 'adj', acceptedAnswers: ['patient', 'persevering'] },
    { id: 've-starter-02', type: 'vi_to_en', category: 'Tính cách', promptVi: 'Tự tin', partOfSpeech: 'adj', acceptedAnswers: ['confident', 'self-confident', 'assured'] },
    { id: 've-starter-03', type: 'vi_to_en', category: 'Giao tiếp', promptVi: 'Cảm ơn', partOfSpeech: 'v/n', acceptedAnswers: ['thank you', 'thanks', 'thank'] },
    { id: 've-starter-04', type: 'vi_to_en', category: 'Giao tiếp', promptVi: 'Xin lỗi', partOfSpeech: 'v/n', acceptedAnswers: ['sorry', 'apologize', 'apology', 'excuse me'] },
    { id: 've-starter-05', type: 'vi_to_en', category: 'Cuộc sống', promptVi: 'Hạnh phúc', partOfSpeech: 'adj/n', acceptedAnswers: ['happy', 'happiness', 'joyful'] },
    { id: 've-starter-06', type: 'vi_to_en', category: 'Cuộc sống', promptVi: 'Thành công', partOfSpeech: 'n/v', acceptedAnswers: ['success', 'succeed', 'successful'] },
    { id: 've-starter-07', type: 'vi_to_en', category: 'Công việc', promptVi: 'Kinh nghiệm', partOfSpeech: 'n', acceptedAnswers: ['experience', 'expertise'] },
    { id: 've-starter-08', type: 'vi_to_en', category: 'Công việc', promptVi: 'Cơ hội', partOfSpeech: 'n', acceptedAnswers: ['opportunity', 'chance'] },
    { id: 've-starter-09', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Đại dương', partOfSpeech: 'n', acceptedAnswers: ['ocean', 'sea'] },
    { id: 've-starter-10', type: 'vi_to_en', category: 'Thiên nhiên', promptVi: 'Bình minh', partOfSpeech: 'n', acceptedAnswers: ['sunrise', 'dawn', 'daybreak'] },
    { id: 've-starter-11', type: 'vi_to_en', category: 'Học tập', promptVi: 'Kiến thức', partOfSpeech: 'n', acceptedAnswers: ['knowledge', 'wisdom'] },
    { id: 've-starter-12', type: 'vi_to_en', category: 'Cảm xúc', promptVi: 'Biết ơn', partOfSpeech: 'adj', acceptedAnswers: ['grateful', 'thankful', 'appreciative'] }
  ],
  hidden_word: [
    { id: 'hw-starter-01', type: 'hidden_word', category: 'Ẩm thực', answer: 'PHỞ BÒ', hint: 'Món nước quốc hồn quốc túy của Việt Nam' },
    { id: 'hw-starter-02', type: 'hidden_word', category: 'Ẩm thực', answer: 'BÁNH MÌ', hint: 'Món ăn đường phố nổi tiếng khắp thế giới' },
    { id: 'hw-starter-03', type: 'hidden_word', category: 'Địa danh', answer: 'ĐÀ LẠT', hint: 'Thành phố ngàn hoa trên cao nguyên Lâm Viên' },
    { id: 'hw-starter-04', type: 'hidden_word', category: 'Địa danh', answer: 'PHÚ QUỐC', hint: 'Đảo ngọc lớn nhất Việt Nam ở Kiên Giang' },
    { id: 'hw-starter-05', type: 'hidden_word', category: 'Động vật', answer: 'SƯ TỬ', hint: 'Loài thú mệnh danh là chúa tể sơn lâm' },
    { id: 'hw-starter-06', type: 'hidden_word', category: 'Động vật', answer: 'CÁ HEO', hint: 'Loài thú biển thông minh và thân thiện' },
    { id: 'hw-starter-07', type: 'hidden_word', category: 'Thiên nhiên', answer: 'HOÀNG HÔN', hint: 'Khoảnh khắc mặt trời lặn cuối ngày' },
    { id: 'hw-starter-08', type: 'hidden_word', category: 'Thiên nhiên', answer: 'THÁC NƯỚC', hint: 'Dòng nước đổ từ vách đá cao xuống' },
    { id: 'hw-starter-09', type: 'hidden_word', category: 'Âm nhạc', answer: 'ĐÀN BẦU', hint: 'Nhạc cụ truyền thống chỉ có một dây' },
    { id: 'hw-starter-10', type: 'hidden_word', category: 'Thể thao', answer: 'BÓNG ĐÁ', hint: 'Môn thể thao vua được yêu thích nhất' },
    { id: 'hw-starter-11', type: 'hidden_word', category: 'Khoa học', answer: 'VŨ TRỤ', hint: 'Không gian bao la chứa hàng tỷ thiên hà' },
    { id: 'hw-starter-12', type: 'hidden_word', category: 'Văn hóa', answer: 'TẾT NGUYÊN ĐÁN', hint: 'Dịp lễ đoàn viên lớn nhất trong năm của người Việt' }
  ]
};

export function getStarterQuestions(gameMode) {
  const list = STARTER_PACKS[gameMode];
  return Array.isArray(list) ? structuredClone(list) : [];
}
