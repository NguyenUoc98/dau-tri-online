import React from 'react';
import { motion } from 'motion/react';
import { Check, Languages, MessageCircle, Sparkles } from 'lucide-react';
import { MUTED, NAVY, rise } from './modeTheme.js';
import { AnswerFeedGrid, FastestCorrectCard, QuestionTimerRing } from './SharedStageParts.jsx';

export function TranslateQuestionView({
  question,
  modeState,
  sec,
  timerFrac,
  isUrgent,
  isTimeUp,
  feed,
  answerCount
}) {
  const sampleHint = modeState?.sampleHint || null;

  return (
    <motion.div
      key={`q-ve-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col gap-[18px] h-full"
    >
      <QuestionTimerRing sec={sec} timerFrac={timerFrac} isUrgent={isUrgent} isTimeUp={isTimeUp} accentColor="#0d9488" />

      <div className="h-[110px] shrink-0" />

      {/* Vietnamese Prompt Card — NEVER displays fixed blank boxes upfront */}
      <motion.div
        {...rise(0.16)}
        className="card na-sheen rounded-[32px] px-10 py-8 flex flex-col gap-5 border-2"
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f0fdfa 100%)',
          borderColor: isUrgent || isTimeUp ? '#f4b4ba' : '#99f6e4'
        }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="pill h-9 px-3.5 text-[19px] font-extrabold bg-[#ccfbf1] text-[#0f766e]">
            <Languages className="w-5 h-5" /> Dịch Việt → Anh
          </span>
          <span className="pill pill-grey h-9 px-3 text-[19px]">{question?.category || 'Từ vựng'}</span>
          {question?.partOfSpeech && (
            <span className="pill pill-blue h-9 px-3 text-[19px] font-bold">
              ({question.partOfSpeech})
            </span>
          )}
          {isTimeUp && <span className="pill pill-red h-9 px-3 text-[20px] ml-auto">Hết giờ!</span>}
        </div>

        <div className="py-4 text-center flex flex-col items-center gap-3">
          <span className="text-[22px] font-bold uppercase tracking-wider text-[#0f766e]">
            Từ tiếng Việt cần dịch
          </span>
          <h1
            className={`m-0 font-black leading-[1.15] tracking-[-0.5px] ${
              String(question?.promptVi || '').length > 26 ? 'text-[52px]' : 'text-[68px]'
            }`}
            style={{ color: NAVY }}
          >
            “{question?.promptVi}”
          </h1>
        </div>

        <div className="rounded-2xl bg-white/90 border border-[#ccfbf1] px-6 py-4 flex items-center justify-center gap-3 text-[23px] font-bold text-[#0f766e]">
          <MessageCircle className="w-6 h-6 shrink-0" />
          <span>Gõ từ tiếng Anh tương ứng (chấp nhận mọi từ đồng nghĩa · 1 lượt/câu)</span>
        </div>
      </motion.div>

      {/* Optional Sample Hint (only appears when unlocked via likes or Small Gift) */}
      {sampleHint && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="card rounded-[26px] px-8 py-5 flex flex-col items-center text-center gap-2 border-2 border-[#fcd34d]"
          style={{ background: '#fffbeb' }}
        >
          <span className="flex items-center gap-2 text-[20px] font-extrabold text-[#b45309]">
            <Sparkles className="w-5 h-5" /> Gợi ý 1 cách dịch (từ đồng nghĩa khác vẫn đúng!)
          </span>
          <span className="num text-[42px] font-black tracking-[6px]" style={{ color: NAVY }}>
            {sampleHint}
          </span>
        </motion.div>
      )}

      <AnswerFeedGrid feed={feed} answerCount={answerCount} />
    </motion.div>
  );
}

export function TranslateRevealView({ question, stats }) {
  const accepted = question?.acceptedAnswers || stats?.acceptedAnswers || [];
  const accuracy = stats?.totalAnswers > 0 ? Math.round((stats.correctCount / stats.totalAnswers) * 100) : 0;

  return (
    <motion.div
      key={`r-ve-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col justify-center gap-[22px] h-full"
    >
      <motion.div
        {...rise(0.1)}
        className="card na-sheen rounded-[32px] px-10 py-8 flex flex-col items-center text-center gap-5 border-2 border-[#5eead4]"
        style={{ background: 'linear-gradient(135deg, #ffffff 0%, #f0fdfa 100%)' }}
      >
        <div className="flex items-center gap-3">
          <span className="pill h-10 px-4 text-[21px] font-extrabold bg-[#dcfce7] text-[#15803d]">
            <Check className="w-5 h-5" strokeWidth={3} /> Các đáp án được chấp nhận
          </span>
          {question?.partOfSpeech && (
            <span className="pill pill-blue h-10 px-3.5 text-[20px]">({question.partOfSpeech})</span>
          )}
        </div>

        <div className="text-[34px] font-bold" style={{ color: MUTED }}>
          “{question?.promptVi}”
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {accepted.map((ans, idx) => (
            <motion.span
              key={ans}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.15 + idx * 0.08, type: 'spring', stiffness: 300, damping: 20 }}
              className={`rounded-2xl px-6 py-3 font-black border-2 ${
                idx === 0
                  ? 'bg-[#0d9488] text-white border-[#5eead4] text-[44px] shadow-[0_8px_24px_rgba(13,148,136,0.28)]'
                  : 'bg-white text-[#0f766e] border-[#99f6e4] text-[34px]'
              }`}
            >
              {ans}
            </motion.span>
          ))}
        </div>

        <span className="pill pill-green h-10 px-4 text-[21px] font-bold">
          {stats?.correctCount || 0}/{stats?.totalAnswers || 0} trả lời đúng ({accuracy}%)
        </span>
      </motion.div>

      <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.4} />
    </motion.div>
  );
}
