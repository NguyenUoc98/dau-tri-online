import React from 'react';
import { motion } from 'motion/react';
import { Check, Lightbulb, Lock, Shuffle } from 'lucide-react';
import { EASE, MUTED, NAVY, groupIndexedChars, rise } from './modeTheme.js';
import { AnswerFeedGrid, FastestCorrectCard, QuestionTimerRing } from './SharedStageParts.jsx';

export function ScrambleQuestionView({
  question,
  modeState,
  sec,
  timerFrac,
  isUrgent,
  isTimeUp,
  feed,
  answerCount
}) {
  const answerSlots = modeState?.answerSlots || [];
  const scrambledChars = modeState?.scrambledChars || [];
  const slotWords = groupIndexedChars(answerSlots);
  const totalLetters = modeState?.totalLetters || scrambledChars.length;
  const tileSize = totalLetters > 12 ? 'w-[58px] h-[68px] text-[30px]' : totalLetters > 8 ? 'w-[68px] h-[78px] text-[36px]' : 'w-[78px] h-[88px] text-[42px]';
  const slotSize = totalLetters > 12 ? 'w-[54px] h-[66px] text-[30px]' : totalLetters > 8 ? 'w-[64px] h-[74px] text-[36px]' : 'w-[72px] h-[84px] text-[40px]';

  return (
    <motion.div
      key={`q-ws-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col gap-[18px] h-full"
    >
      <QuestionTimerRing sec={sec} timerFrac={timerFrac} isUrgent={isUrgent} isTimeUp={isTimeUp} accentColor="#7c3aed" />

      <div className="h-[100px] shrink-0" />

      {/* Header & Hint card */}
      <motion.div
        {...rise(0.14)}
        className="card rounded-[28px] px-9 py-5 flex flex-col gap-3"
        style={{ borderColor: isUrgent || isTimeUp ? '#f4b4ba' : '#e9d5ff' }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="pill h-9 px-3.5 text-[19px] font-extrabold bg-[#f3e8ff] text-[#6d28d9]">
            <Shuffle className="w-5 h-5" /> Sắp xếp từ
          </span>
          <span className="pill pill-grey h-9 px-3 text-[19px]">{question?.category || 'Từ vựng'}</span>
          <span className="pill pill-blue h-9 px-3 text-[19px] ml-auto">
            {totalLetters} chữ cái · 1 lượt/câu
          </span>
        </div>

        {question?.hint ? (
          <div className="flex items-center gap-3 bg-[#faf5ff] border border-[#e9d5ff] rounded-2xl px-5 py-3.5">
            <Lightbulb className="w-7 h-7 text-[#9333ea] shrink-0" />
            <span className="text-[28px] font-extrabold leading-snug" style={{ color: NAVY }}>
              Gợi ý: {question.hint}
            </span>
          </div>
        ) : (
          <div className="text-[28px] font-extrabold leading-snug" style={{ color: NAVY }}>
            Xếp lại các chữ cái bên dưới thành từ khóa đúng!
          </div>
        )}
      </motion.div>

      {/* Locked Answer Slots Bar */}
      <motion.div
        {...rise(0.2)}
        className="card rounded-[28px] px-7 py-6 flex flex-col items-center gap-4"
      >
        <span className="text-[19px] font-bold uppercase tracking-wider" style={{ color: MUTED }}>
          Khung đáp án ({modeState?.revealedCount || 0}/{totalLetters} đã khóa)
        </span>
        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
          {slotWords.map((word, wIdx) => (
            <div key={wIdx} className="flex items-center gap-2">
              {word.map((slot) => (
                <motion.div
                  key={slot.index}
                  animate={slot.locked ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className={`${slotSize} rounded-[16px] flex items-center justify-center font-black border-2 transition-colors ${
                    slot.locked
                      ? 'bg-[#7c3aed] text-white border-[#c4b5fd] shadow-[0_6px_0_#5b21b6]'
                      : 'bg-[#f8fafc] text-[#94a3b8] border-dashed border-[#cbd5e1]'
                  }`}
                >
                  {slot.locked ? slot.char : '?'}
                </motion.div>
              ))}
            </div>
          ))}
        </div>
      </motion.div>

      {/* Scrambled Letter Tiles */}
      <motion.div
        {...rise(0.26)}
        className="card rounded-[28px] px-7 py-6 flex flex-col items-center gap-4"
        style={{ background: 'linear-gradient(135deg, #ffffff 0%, #faf5ff 100%)', borderColor: '#e9d5ff' }}
      >
        <span className="text-[19px] font-bold uppercase tracking-wider text-[#6d28d9]">
          Chữ cái đang xáo trộn — Gõ đáp án vào bình luận!
        </span>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {scrambledChars.map((tile, idx) => (
            <motion.div
              key={`${tile.index}-${tile.char}`}
              initial={{ opacity: 0, y: 16, rotate: (idx % 2 === 0 ? -4 : 4) }}
              animate={{
                opacity: tile.locked ? 0.32 : 1,
                y: 0,
                rotate: 0,
                scale: tile.locked ? 0.88 : 1
              }}
              transition={{ duration: 0.35, delay: idx * 0.03, ease: EASE }}
              className={`${tileSize} rounded-[18px] flex items-center justify-center font-black relative border-2 ${
                tile.locked
                  ? 'bg-[#e2e8f0] text-[#64748b] border-[#cbd5e1]'
                  : 'bg-white text-[#4c1d95] border-[#d8b4fe]'
              }`}
              style={tile.locked ? undefined : { boxShadow: '0 7px 0 #8b5cf6, 0 12px 24px rgba(124,58,237,0.18)' }}
            >
              {tile.char}
              {tile.locked && (
                <Lock className="w-4 h-4 absolute top-1.5 right-1.5 text-[#64748b]" />
              )}
            </motion.div>
          ))}
        </div>
      </motion.div>

      <AnswerFeedGrid feed={feed} answerCount={answerCount} />
    </motion.div>
  );
}

export function ScrambleRevealView({ question, stats }) {
  const answerText = question?.answer || stats?.correctAnswerDisplay || '';
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  const accuracy = stats?.totalAnswers > 0 ? Math.round((stats.correctCount / stats.totalAnswers) * 100) : 0;

  return (
    <motion.div
      key={`r-ws-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col justify-center gap-[22px] h-full"
    >
      <motion.div
        {...rise(0.1)}
        className="card na-sheen rounded-[32px] px-9 py-8 flex flex-col items-center text-center gap-5 border-2 border-[#c4b5fd]"
        style={{ background: 'linear-gradient(135deg, #ffffff 0%, #f5f3ff 100%)' }}
      >
        <span className="pill h-10 px-4 text-[21px] font-extrabold bg-[#dcfce7] text-[#15803d]">
          <Check className="w-5 h-5" strokeWidth={3} /> Đáp án chính xác
        </span>

        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
          {words.map((word, wIdx) => (
            <div key={wIdx} className="flex items-center gap-2">
              {Array.from(word.toUpperCase()).map((ch, cIdx) => (
                <motion.span
                  key={`${wIdx}-${cIdx}`}
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.15 + (wIdx * 4 + cIdx) * 0.04, type: 'spring', stiffness: 320, damping: 20 }}
                  className="w-[68px] h-[78px] rounded-[18px] bg-[#7c3aed] text-white text-[38px] font-black flex items-center justify-center shadow-[0_7px_0_#5b21b6]"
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

        <div className="flex items-center gap-4 text-[22px] font-bold" style={{ color: NAVY }}>
          <span className="pill pill-green h-10 px-4 text-[21px]">
            {stats?.correctCount || 0}/{stats?.totalAnswers || 0} đoán đúng ({accuracy}%)
          </span>
        </div>
      </motion.div>

      <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.4} />
    </motion.div>
  );
}
