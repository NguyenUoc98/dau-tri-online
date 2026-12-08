import React from 'react';
import { motion } from 'motion/react';
import { Check, Circle, Diamond, Square, Triangle } from 'lucide-react';
import { EASE, MUTED, NAVY, optionFontSize, rise } from './modeTheme.js';
import { AnswerFeedGrid, CountUp, FastestCorrectCard, QuestionPointsPill, QuestionTimerRing } from './SharedStageParts.jsx';

export const QUIZ_LETTERS = ['A', 'B', 'C', 'D'];
export const QUIZ_OPTIONS = [
  { light: '#ff8a8d', tint: '#ffd6d7', bg: '#e5484d', fg: '#ffffff', ink: '#c4202f', glow: 'rgba(229,72,77,.18)', sheen: 'rgba(229,72,77,.12)', Icon: Triangle },
  { light: '#7aa6ff', tint: '#d3e1ff', bg: '#2f6fed', fg: '#ffffff', ink: '#1f4fc4', glow: 'rgba(47,111,237,.18)', sheen: 'rgba(47,111,237,.12)', Icon: Diamond },
  { light: '#ffd36a', tint: '#ffe6ad', bg: '#f2a91a', fg: '#ffffff', ink: '#b77a00', glow: 'rgba(242,169,26,.2)', sheen: 'rgba(242,169,26,.16)', Icon: Circle },
  { light: '#5fd89a', tint: '#c9eed9', bg: '#22a565', fg: '#ffffff', ink: '#15784a', glow: 'rgba(34,165,101,.18)', sheen: 'rgba(34,165,101,.12)', Icon: Square }
];

export function QuizQuestionView({
  question,
  eliminatedIndices = [],
  sec,
  timerFrac,
  isUrgent,
  isTimeUp,
  feed,
  answerCount
}) {
  return (
    <motion.div
      key={`q-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col gap-[18px] h-full"
    >
      <QuestionTimerRing sec={sec} timerFrac={timerFrac} isUrgent={isUrgent} isTimeUp={isTimeUp} />

      <div className="h-[120px] shrink-0" />

      <motion.div
        {...rise(0.18)}
        className="card rounded-[28px] px-10 pt-6 pb-7 flex flex-col gap-3 transition-[border-color] duration-300"
        style={isUrgent || isTimeUp ? { borderColor: '#f4b4ba' } : undefined}
      >
        <span className="flex items-center gap-2.5 flex-wrap">
          <span className="pill pill-grey h-9 px-3 text-[20px]">{question?.category || 'Kiến thức chung'}</span>
          <QuestionPointsPill question={question} />
          {isTimeUp && <span className="pill pill-red h-9 px-3 text-[20px] ml-auto">Hết giờ!</span>}
        </span>
        <h1 className={`m-0 font-extrabold leading-[1.28] tracking-[-0.3px] [text-wrap:balance] ${String(question?.question || '').length > 90 ? 'text-[35px]' : 'text-[41px]'}`}>
          {question?.question}
        </h1>
      </motion.div>

      <div className="grid grid-cols-2 gap-[18px]">
        {(question?.options || []).map((opt, idx) => {
          const o = QUIZ_OPTIONS[idx];
          const isEliminated = eliminatedIndices.includes(idx);
          return (
            <motion.div key={idx} {...rise(0.24 + idx * 0.08)}>
              <motion.div
                animate={{
                  scale: isEliminated ? 0.94 : 1,
                  opacity: isEliminated ? 0.45 : 1,
                  filter: isEliminated ? 'grayscale(1)' : 'grayscale(0)'
                }}
                transition={{ duration: 0.6, ease: EASE }}
                className="na-sheen rounded-[26px] h-[168px] px-6 py-5 box-border flex flex-col justify-between border border-white"
                style={{
                  color: NAVY,
                  background: `linear-gradient(135deg, #ffffff 0%, #ffffff 35%, ${o.tint} 100%)`,
                  '--sheen': 'rgba(255,255,255,.7)',
                  boxShadow: `0 14px 32px ${o.glow}, 0 2px 6px rgba(28,45,90,.06)`
                }}
              >
                <span className="flex items-center justify-between">
                  <span className="w-[50px] h-[50px] rounded-[15px] flex items-center justify-center" style={{ background: o.bg }}>
                    <o.Icon className="w-[25px] h-[25px] text-white fill-white" />
                  </span>
                  {isEliminated && <span className="pill h-9 px-3 text-[19px] bg-[#eef1f6] text-[#5b6680]">Đã loại</span>}
                </span>
                <span
                  className={`relative z-[1] font-extrabold leading-[1.15] line-clamp-2 ${isEliminated ? 'line-through' : ''}`}
                  style={{ fontSize: optionFontSize(opt, 36) }}
                >
                  {opt}
                </span>
                <span aria-hidden="true" className="absolute right-[16px] -bottom-[28px] text-[154px] font-extrabold leading-none opacity-[.14]" style={{ color: o.bg }}>
                  {QUIZ_LETTERS[idx]}
                </span>
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      <AnswerFeedGrid feed={feed} answerCount={answerCount} />
    </motion.div>
  );
}

export function QuizRevealView({ question, stats }) {
  const correctIdx = stats?.correctIndex ?? -1;
  return (
    <motion.div
      key={`r-${question?.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col justify-center gap-[22px] h-full"
    >
      <div className="grid grid-cols-2 gap-[22px]">
        {(question?.options || []).map((opt, idx) => {
          const o = QUIZ_OPTIONS[idx];
          const isCorrect = idx === correctIdx;
          const count = stats?.counts?.[idx] || 0;
          const pct = stats?.totalAnswers > 0 ? Math.round((count / stats.totalAnswers) * 100) : 0;
          return (
            <motion.div key={idx} {...rise(0.2 + idx * 0.12)} className={isCorrect ? 'z-[2]' : ''}>
              <div
                className={`relative overflow-hidden rounded-[28px] h-[214px] px-7 py-6 box-border flex flex-col justify-between border transition-[transform,opacity,filter] duration-500 ${
                  isCorrect ? 'na-sheen na-win scale-[1.04] border-white' : 'border-white scale-[.95] opacity-55 saturate-[.6]'
                }`}
                style={{
                  color: NAVY,
                  background: `linear-gradient(135deg, #ffffff 0%, #ffffff 35%, ${o.tint} 100%)`,
                  '--win': o.bg,
                  '--win-glow': o.glow.replace(/[\d.]+\)$/, '.5)'),
                  '--sheen': 'rgba(255,255,255,.7)',
                  boxShadow: isCorrect
                    ? `0 0 0 4px #ffffff, 0 0 0 8px ${o.bg}, 0 22px 46px ${o.glow.replace(/[\d.]+\)$/, '.42)')}`
                    : `0 12px 28px ${o.glow}`
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-[52px] h-[52px] rounded-[15px] flex items-center justify-center shrink-0" style={{ background: o.bg }}>
                      {isCorrect
                        ? <Check className="w-8 h-8 text-white" strokeWidth={3.2} />
                        : <o.Icon className="w-6 h-6 text-white fill-white" />}
                    </span>
                    <span className="font-extrabold truncate" style={{ fontSize: optionFontSize(opt, 34) }}>{opt}</span>
                  </span>
                  <span className={`num font-extrabold shrink-0 ${isCorrect ? 'text-[46px]' : 'text-[38px]'}`}>
                    <CountUp value={pct} delay={0.5} />%
                  </span>
                </div>
                <div className="flex flex-col gap-2.5">
                  <div className="h-3.5 rounded-full overflow-hidden bg-[#0f1b3d]/[.07]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 1.3, ease: EASE, delay: 0.5 }}
                      className="h-3.5 rounded-full"
                      style={{ background: o.bg }}
                    />
                  </div>
                  <span className="flex items-center justify-between text-[22px] font-semibold" style={{ color: MUTED }}>
                    <span>{count.toLocaleString('vi-VN')} lượt chọn</span>
                    {isCorrect && <span className="pill h-9 px-3 text-[19px] text-white" style={{ background: o.bg }}>Đúng</span>}
                  </span>
                </div>
                <span aria-hidden="true" className="absolute right-[18px] -bottom-[40px] text-[170px] font-extrabold leading-none opacity-[.12] pointer-events-none" style={{ color: o.bg }}>
                  {QUIZ_LETTERS[idx]}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>

      <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.7} />
    </motion.div>
  );
}
