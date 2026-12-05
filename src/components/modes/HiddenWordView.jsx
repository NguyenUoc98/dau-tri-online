import React from 'react';
import { motion } from 'motion/react';
import { Check, Eye, Lightbulb } from 'lucide-react';
import { EASE, MUTED, NAVY, groupIndexedChars, rise } from './modeTheme.js';
import { AnswerFeedGrid, FastestCorrectCard, QuestionTimerRing } from './SharedStageParts.jsx';

export function HiddenWordQuestionView({
  question,
  modeState,
  hiddenRevealIntervalSec = 4,
  sec,
  timerFrac,
  isUrgent,
  isTimeUp,
  feed,
  answerCount
}) {
  const tiles = modeState?.tiles || [];
  const words = groupIndexedChars(tiles);
  const totalLetters = modeState?.totalLetters || tiles.filter(t => !t.isSpace).length;
  const revealedCount = modeState?.revealedCount || 0;
  const tileSize = totalLetters > 12 ? 'w-[58px] h-[72px] text-[32px]' : totalLetters > 8 ? 'w-[68px] h-[82px] text-[38px]' : 'w-[80px] h-[94px] text-[44px]';

  return (
    <motion.div
      key={`q-hw-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col gap-[18px] h-full"
    >
      <QuestionTimerRing sec={sec} timerFrac={timerFrac} isUrgent={isUrgent} isTimeUp={isTimeUp} accentColor="#ea580c" />

      <div className="h-[105px] shrink-0" />

      <motion.div
        {...rise(0.15)}
        className="card rounded-[28px] px-9 py-5 flex flex-col gap-3"
        style={{ borderColor: isUrgent || isTimeUp ? '#f4b4ba' : '#fed7aa' }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="pill h-9 px-3.5 text-[19px] font-extrabold bg-[#ffedd5] text-[#c2410c]">
            <Eye className="w-5 h-5" /> Lật ô chữ
          </span>
          <span className="pill pill-grey h-9 px-3 text-[19px]">{question?.category || 'Đoán từ'}</span>
          <span className="pill pill-amber h-9 px-3 text-[19px] ml-auto">
            Mở {revealedCount}/{totalLetters} chữ · tự lật mỗi {hiddenRevealIntervalSec}s
          </span>
        </div>

        {question?.hint ? (
          <div className="flex items-center gap-3 bg-[#fff7ed] border border-[#fed7aa] rounded-2xl px-5 py-3.5">
            <Lightbulb className="w-7 h-7 text-[#ea580c] shrink-0" />
            <span className="text-[28px] font-extrabold leading-snug" style={{ color: NAVY }}>
              Gợi ý: {question.hint}
            </span>
          </div>
        ) : (
          <div className="text-[28px] font-extrabold leading-snug" style={{ color: NAVY }}>
            Đoán nhanh từ khóa ẩn sau các ô chữ (1 lượt bình luận/câu)!
          </div>
        )}
      </motion.div>

      {/* Flipping Hidden Word Tiles */}
      <motion.div
        {...rise(0.22)}
        className="card na-sheen rounded-[32px] px-8 py-9 flex flex-col items-center gap-5 border-2 border-[#fed7aa]"
        style={{ background: 'linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)' }}
      >
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
          {words.map((word, wIdx) => (
            <div key={wIdx} className="flex items-center gap-2.5">
              {word.map((tile) => (
                <motion.div
                  key={tile.index}
                  initial={false}
                  animate={tile.revealed ? { rotateX: [90, 0], scale: [1.12, 1] } : { rotateX: 0, scale: 1 }}
                  transition={{ duration: 0.42, ease: EASE }}
                  className={`${tileSize} rounded-[18px] flex items-center justify-center font-black border-2 select-none ${
                    tile.revealed
                      ? 'bg-[#ea580c] text-white border-[#fdba74]'
                      : 'bg-[#fff7ed] text-[#fb923c] border-[#fdba74]'
                  }`}
                  style={{
                    boxShadow: tile.revealed
                      ? '0 7px 0 #9a3412, 0 12px 26px rgba(234,88,12,0.28)'
                      : '0 6px 0 #fed7aa'
                  }}
                >
                  {tile.revealed ? tile.char : '•'}
                </motion.div>
              ))}
            </div>
          ))}
        </div>

        <span className="text-[22px] font-bold" style={{ color: MUTED }}>
          Comment từ khóa đầy đủ ngay khi đoán ra — Trả lời sớm điểm càng cao!
        </span>
      </motion.div>

      <AnswerFeedGrid feed={feed} answerCount={answerCount} />
    </motion.div>
  );
}

export function HiddenWordRevealView({ question, stats }) {
  const answerText = question?.answer || stats?.correctAnswerDisplay || '';
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  const accuracy = stats?.totalAnswers > 0 ? Math.round((stats.correctCount / stats.totalAnswers) * 100) : 0;

  return (
    <motion.div
      key={`r-hw-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col justify-center gap-[22px] h-full"
    >
      <motion.div
        {...rise(0.1)}
        className="card na-sheen rounded-[32px] px-9 py-8 flex flex-col items-center text-center gap-5 border-2 border-[#fdba74]"
        style={{ background: 'linear-gradient(135deg, #ffffff 0%, #fff7ed 100%)' }}
      >
        <span className="pill h-10 px-4 text-[21px] font-extrabold bg-[#dcfce7] text-[#15803d]">
          <Check className="w-5 h-5" strokeWidth={3} /> Ô chữ bí mật đã mở!
        </span>

        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
          {words.map((word, wIdx) => (
            <div key={wIdx} className="flex items-center gap-2">
              {Array.from(word.toUpperCase()).map((ch, cIdx) => (
                <motion.span
                  key={`${wIdx}-${cIdx}`}
                  initial={{ rotateX: 90, opacity: 0 }}
                  animate={{ rotateX: 0, opacity: 1 }}
                  transition={{ delay: 0.12 + (wIdx * 4 + cIdx) * 0.04, duration: 0.35 }}
                  className="w-[70px] h-[82px] rounded-[18px] bg-[#ea580c] text-white text-[40px] font-black flex items-center justify-center shadow-[0_7px_0_#9a3412]"
                >
                  {ch}
                </motion.span>
              ))}
            </div>
          ))}
        </div>

        {question?.hint && (
          <p className="m-0 text-[24px] font-bold" style={{ color: MUTED }}>
            {question.hint}
          </p>
        )}

        <span className="pill pill-green h-10 px-4 text-[21px]">
          {stats?.correctCount || 0}/{stats?.totalAnswers || 0} đoán đúng ({accuracy}%)
        </span>
      </motion.div>

      <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.4} />
    </motion.div>
  );
}
