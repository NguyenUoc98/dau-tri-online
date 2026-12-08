import React from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Check, Lightbulb, Shuffle } from 'lucide-react';
import { EASE, MUTED, NAVY, groupIndexedChars, rise } from './modeTheme.js';
import { AnswerFeedGrid, FastestCorrectCard, QuestionPointsPill, QuestionTimerRing } from './SharedStageParts.jsx';

function buildFallbackSlots(answerText) {
  const chars = Array.from(String(answerText || '').trim().toUpperCase());
  let order = 0;
  return chars.map((ch, index) => (
    /\s/.test(ch)
      ? { index, isSpace: true, char: ' ', locked: true, tileIndex: null }
      : { index, isSpace: false, char: ch, locked: true, tileIndex: null, revealOrder: order++ }
  ));
}

/**
 * Màn chơi liền mạch cho Sắp xếp từ (giữ nguyên mount qua QUESTION -> REVEAL):
 * Khi có gợi ý hoặc khi sang REVEAL, các quân chữ ở khay dưới bay thẳng lên (layoutId)
 * ghép khớp vào đúng vị trí của chúng trên khung đáp án phía trên.
 */
export function ScrambleStageView({
  isReveal = false,
  question,
  modeState,
  stats,
  sec = 0,
  timerFrac = 0,
  isUrgent = false,
  isTimeUp = false,
  feed = [],
  answerCount = 0
}) {
  const qId = question?.id || 'ws';
  const fallbackAnswer = question?.answer || stats?.correctAnswerDisplay || '';
  const rawSlots = modeState?.answerSlots?.length
    ? modeState.answerSlots
    : (isReveal ? buildFallbackSlots(fallbackAnswer) : []);
  const scrambledChars = modeState?.scrambledChars || [];
  const slotWords = groupIndexedChars(rawSlots);
  const totalLetters = modeState?.totalLetters
    || rawSlots.filter((s) => !s.isSpace).length
    || scrambledChars.length;

  const tileSize = totalLetters > 20
    ? 'w-[46px] h-[54px] text-[24px]'
    : totalLetters > 12
      ? 'w-[56px] h-[64px] text-[28px]'
      : totalLetters > 8
        ? 'w-[68px] h-[78px] text-[36px]'
        : 'w-[78px] h-[88px] text-[42px]';

  const topSpacerClass = isReveal
    ? 'h-[12px] shrink-0'
    : totalLetters > 12 ? 'h-[40px] shrink-0' : 'h-[100px] shrink-0';

  const accuracy = stats?.totalAnswers > 0 ? Math.round((stats.correctCount / stats.totalAnswers) * 100) : 0;

  return (
    <LayoutGroup id={`ws-stage-${qId}`}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, y: -16 }}
        className={`flex flex-col ${isReveal ? 'justify-center gap-[22px]' : 'gap-[18px]'} h-full`}
      >
        {!isReveal && (
          <QuestionTimerRing
            sec={sec}
            timerFrac={timerFrac}
            isUrgent={isUrgent}
            isTimeUp={isTimeUp}
            accentColor="#7c3aed"
          />
        )}

        <div className={`${topSpacerClass} transition-[height] duration-500`} />

        {/* Thẻ đề bài / trạng thái công bố */}
        <motion.div
          layout="position"
          transition={{ layout: { duration: 0.45, ease: EASE } }}
          className="card rounded-[28px] px-9 py-5 flex flex-col gap-3"
          style={{ borderColor: isReveal ? '#86efac' : (isUrgent || isTimeUp ? '#f4b4ba' : '#e9d5ff') }}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            {isReveal ? (
              <span className="pill h-9 px-4 text-[19px] font-extrabold bg-[#dcfce7] text-[#15803d]">
                <Check className="w-5 h-5" strokeWidth={3} /> Đáp án chính xác
              </span>
            ) : (
              <span className="pill h-9 px-3.5 text-[19px] font-extrabold bg-[#f3e8ff] text-[#6d28d9]">
                <Shuffle className="w-5 h-5" /> Sắp xếp từ
              </span>
            )}
            <span className="pill pill-grey h-9 px-3 text-[19px]">{question?.category || 'Từ vựng'}</span>
            {!isReveal && <QuestionPointsPill question={question} />}

            {isReveal ? (
              <span className="pill pill-green h-9 px-3.5 text-[19px] font-bold ml-auto">
                {stats?.correctCount || 0}/{stats?.totalAnswers || 0} đoán đúng ({accuracy}%)
              </span>
            ) : (
              <span className="pill pill-blue h-9 px-3 text-[19px] ml-auto">
                {totalLetters} chữ cái · 1 lượt/câu
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 pt-0.5">
            {question?.hint && <Lightbulb className="w-7 h-7 text-[#9333ea] shrink-0" />}
            <span className="text-[27px] font-extrabold leading-snug" style={{ color: NAVY }}>
              {question?.hint
                ? `Gợi ý: ${question.hint}`
                : (isReveal ? 'Các chữ cái đã bay về đúng vị trí!' : 'Xếp lại các chữ cái bên dưới thành từ khóa đúng!')}
            </span>
          </div>
        </motion.div>

        {/* Khay đáp án trung tâm: nơi các chữ bay từ dưới lên lắp vào */}
        <motion.div
          layout="position"
          transition={{ layout: { duration: 0.45, ease: EASE } }}
          className={`self-center rounded-[30px] px-8 py-5 backdrop-blur-md border-2 flex flex-col items-center gap-3.5 transition-colors duration-500 ${
            isReveal
              ? 'bg-white/94 border-[#a7f3d0] shadow-[0_16px_40px_rgba(22,163,74,0.16)]'
              : 'bg-white/84 border-white/90 shadow-[0_10px_28px_rgba(28,45,90,0.08)]'
          }`}
        >
          <span
            className="text-[18px] font-extrabold uppercase tracking-wider"
            style={{ color: isReveal ? '#15803d' : MUTED }}
          >
            {isReveal
              ? '✨ Từ khóa hoàn chỉnh'
              : `Khung đáp án (${modeState?.revealedCount || 0}/${totalLetters} đã khóa)`}
          </span>

          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
            {slotWords.map((word, wIdx) => (
              <div key={wIdx} className="flex flex-wrap items-center justify-center gap-2.5">
                {word.map((slot) => {
                  const hasTile = Boolean(slot.locked && slot.char);
                  const flyDelay = slot.lockedDuringQuestion ? 0 : (slot.revealOrder || 0) * 0.06;
                  const sharedId = slot.tileIndex !== null && slot.tileIndex !== undefined
                    ? `ws-tile-${qId}-${slot.tileIndex}`
                    : undefined;

                  return (
                    <div
                      key={slot.index}
                      className={`${tileSize} rounded-[18px] relative flex items-center justify-center`}
                    >
                      {/* Đế ô trống ? nằm dưới */}
                      <div
                        className={`absolute inset-0 rounded-[18px] border-2 border-dashed flex items-center justify-center font-black transition-opacity duration-300 ${
                          hasTile ? 'opacity-0 border-transparent' : 'opacity-100 bg-[#f8fafc] border-[#cbd5e1] text-[#94a3b8]'
                        }`}
                      >
                        ?
                      </div>

                      {/* Quân chữ bay từ khay xáo trộn dưới lên thẳng đúng ô này */}
                      {hasTile && (
                        <motion.div
                          layoutId={sharedId}
                          initial={sharedId ? false : { y: 155, opacity: 0, scale: 0.8, rotate: slot.index % 2 === 0 ? -10 : 10 }}
                          animate={{ y: 0, opacity: 1, scale: 1, rotate: 0 }}
                          transition={{
                            layout: { type: 'spring', stiffness: 250, damping: 23, delay: flyDelay },
                            y: { type: 'spring', stiffness: 260, damping: 22, delay: flyDelay },
                            rotate: { type: 'spring', stiffness: 260, damping: 22, delay: flyDelay },
                            opacity: { duration: 0.25, delay: flyDelay }
                          }}
                          className={`${tileSize} relative z-10 rounded-[18px] flex items-center justify-center font-black border-2 text-white select-none ${
                            isReveal && !slot.lockedDuringQuestion
                              ? 'bg-[#7c3aed] border-[#ddd6fe]'
                              : 'bg-[#6d28d9] border-[#c4b5fd]'
                          }`}
                          style={{
                            boxShadow: isReveal
                              ? '0 7px 0 #4c1d95, 0 12px 26px rgba(124,58,237,0.28)'
                              : '0 6px 0 #5b21b6'
                          }}
                        >
                          {slot.char}
                        </motion.div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Vùng dưới: khi đang hỏi là khay quân chữ xáo trộn; khi REVEAL các chữ bay lên hết rồi nhường chỗ cho Top nhanh nhất */}
        <AnimatePresence mode="popLayout">
          {!isReveal ? (
            <motion.div
              key="scramble-pool"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.35, delay: 0.35 } }}
              className="px-4 py-2 flex flex-col items-center gap-4"
            >
              <span className="px-4 py-1.5 rounded-full bg-white/88 shadow-xs text-[18px] font-extrabold uppercase tracking-wider text-[#6d28d9]">
                Chữ cái đang xáo trộn — Gõ đáp án vào bình luận!
              </span>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {scrambledChars.map((tile, idx) => (
                  <div
                    key={tile.index}
                    className={`${tileSize} relative flex items-center justify-center`}
                  >
                    {/* Dấu chân mờ giữ chỗ để các chữ còn lại không bị xô lệch khi 1 chữ bay lên */}
                    <div className="absolute inset-0 rounded-[18px] border-2 border-dashed border-[#d8b4fe]/55 bg-white/30" />

                    {!tile.locked && (
                      <motion.div
                        layoutId={`ws-tile-${qId}-${tile.index}`}
                        initial={{ opacity: 0, y: 18, rotate: idx % 2 === 0 ? -5 : 5 }}
                        animate={{ opacity: 1, y: 0, rotate: 0 }}
                        transition={{
                          layout: { type: 'spring', stiffness: 250, damping: 23 },
                          duration: 0.32,
                          delay: idx * 0.025,
                          ease: EASE
                        }}
                        className={`${tileSize} relative z-10 rounded-[18px] bg-white text-[#4c1d95] border-2 border-[#d8b4fe] flex items-center justify-center font-black select-none`}
                        style={{ boxShadow: '0 7px 0 #8b5cf6, 0 12px 24px rgba(124,58,237,0.18)' }}
                      >
                        {tile.char}
                      </motion.div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="scramble-fastest"
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE, delay: 0.45 }}
            >
              <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.5} />
            </motion.div>
          )}
        </AnimatePresence>

        {!isReveal && <AnswerFeedGrid feed={feed} answerCount={answerCount} />}
      </motion.div>
    </LayoutGroup>
  );
}

export function ScrambleQuestionView(props) {
  return <ScrambleStageView {...props} isReveal={false} />;
}

export function ScrambleRevealView(props) {
  return <ScrambleStageView {...props} isReveal />;
}
