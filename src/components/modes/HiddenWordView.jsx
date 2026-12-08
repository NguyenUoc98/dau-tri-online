import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Eye, Lightbulb } from 'lucide-react';
import { EASE, MUTED, NAVY, groupIndexedChars, rise } from './modeTheme.js';
import { AnswerFeedGrid, FastestCorrectCard, QuestionPointsPill, QuestionTimerRing } from './SharedStageParts.jsx';

function buildFallbackTiles(answerText) {
  const chars = Array.from(String(answerText || '').trim().toUpperCase());
  let order = 0;
  return chars.map((ch, index) => (
    /\s/.test(ch)
      ? { index, isSpace: true, char: ' ', revealed: true }
      : { index, isSpace: false, char: ch, revealed: true, revealedDuringQuestion: false, revealOrder: order++ }
  ));
}

/**
 * Màn chơi liền mạch cho Lật ô chữ (QUESTION -> REVEAL):
 * Giữ nguyên bảng quân bài trên sân khấu; khi hết giờ, những ô còn ẩn đồng loạt
 * bật nảy từ dưới lên và lật mở 3D theo làn sóng domino sang trái -> phải.
 */
export function HiddenWordStageView({
  isReveal = false,
  question,
  modeState,
  stats,
  hiddenRevealIntervalSec = 10,
  sec = 0,
  timerFrac = 0,
  isUrgent = false,
  isTimeUp = false,
  feed = [],
  answerCount = 0
}) {
  const fallbackAnswer = question?.answer || stats?.correctAnswerDisplay || '';
  const tiles = modeState?.tiles?.length
    ? modeState.tiles
    : (isReveal ? buildFallbackTiles(fallbackAnswer) : []);
  const words = groupIndexedChars(tiles);
  const totalLetters = modeState?.totalLetters || tiles.filter((t) => !t.isSpace).length;
  const revealedCount = modeState?.revealedCount || 0;

  const tileSize = totalLetters > 20
    ? 'w-[48px] h-[60px] text-[26px]'
    : totalLetters > 12
      ? 'w-[58px] h-[70px] text-[32px]'
      : totalLetters > 8
        ? 'w-[68px] h-[82px] text-[38px]'
        : 'w-[80px] h-[94px] text-[44px]';

  const topSpacerClass = isReveal
    ? 'h-[14px] shrink-0'
    : totalLetters > 12 ? 'h-[48px] shrink-0' : 'h-[105px] shrink-0';

  const accuracy = stats?.totalAnswers > 0 ? Math.round((stats.correctCount / stats.totalAnswers) * 100) : 0;

  return (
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
          accentColor="#ea580c"
        />
      )}

      <div className={`${topSpacerClass} transition-[height] duration-500`} />

      {/* Thẻ đề bài / trạng thái mở ô chữ */}
      <motion.div
        layout="position"
        transition={{ layout: { duration: 0.45, ease: EASE } }}
        className="card rounded-[28px] px-9 py-5 flex flex-col gap-3"
        style={{ borderColor: isReveal ? '#86efac' : (isUrgent || isTimeUp ? '#f4b4ba' : '#fed7aa') }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          {isReveal ? (
            <span className="pill h-9 px-4 text-[19px] font-extrabold bg-[#dcfce7] text-[#15803d]">
              <Check className="w-5 h-5" strokeWidth={3} /> Ô chữ bí mật đã mở!
            </span>
          ) : (
            <span className="pill h-9 px-3.5 text-[19px] font-extrabold bg-[#ffedd5] text-[#c2410c]">
              <Eye className="w-5 h-5" /> Lật ô chữ
            </span>
          )}
          <span className="pill pill-grey h-9 px-3 text-[19px]">{question?.category || 'Đoán từ'}</span>
          {!isReveal && <QuestionPointsPill question={question} />}

          {isReveal ? (
            <span className="pill pill-green h-9 px-3.5 text-[19px] font-bold ml-auto">
              {stats?.correctCount || 0}/{stats?.totalAnswers || 0} đoán đúng ({accuracy}%)
            </span>
          ) : (
            <span className="pill pill-amber h-9 px-3 text-[19px] ml-auto">
              Mở {revealedCount}/{totalLetters} chữ · tự lật mỗi {hiddenRevealIntervalSec}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 pt-0.5">
          {question?.hint && <Lightbulb className="w-7 h-7 text-[#ea580c] shrink-0" />}
          <span className="text-[28px] font-extrabold leading-snug" style={{ color: NAVY }}>
            {question?.hint ? `Gợi ý: ${question.hint}` : 'Đoán nhanh từ khóa ẩn sau các ô chữ (1 lượt bình luận/câu)!'}
          </span>
        </div>
      </motion.div>

      {/* Bảng quân bài ô chữ nổi trên sân khấu: các ô mới mở khi REVEAL nảy từ dưới lên & lật 3D theo sóng */}
      <motion.div
        layout="position"
        transition={{ layout: { duration: 0.45, ease: EASE } }}
        className="px-4 py-6 flex flex-col items-center gap-6"
      >
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
          {words.map((word, wIdx) => (
            <div key={wIdx} className="flex flex-wrap items-center justify-center gap-2.5">
              {word.map((tile) => {
                const justFlippedOnReveal = Boolean(isReveal && tile.revealed && !tile.revealedDuringQuestion);
                const waveDelay = justFlippedOnReveal ? (tile.revealOrder || 0) * 0.065 : 0;

                return (
                  <motion.div
                    key={tile.index}
                    initial={false}
                    animate={
                      justFlippedOnReveal
                        ? { y: [75, -16, 0], rotateX: [-95, 0], scale: [0.82, 1.1, 1], opacity: [0.3, 1, 1] }
                        : tile.revealed
                          ? { y: 0, rotateX: [90, 0], scale: [1.1, 1], opacity: 1 }
                          : { y: 0, rotateX: 0, scale: 1, opacity: 1 }
                    }
                    transition={{
                      duration: justFlippedOnReveal ? 0.52 : 0.4,
                      delay: waveDelay,
                      ease: EASE
                    }}
                    className={`${tileSize} rounded-[18px] flex items-center justify-center font-black border-2 select-none ${
                      tile.revealed
                        ? (justFlippedOnReveal
                          ? 'bg-[#16a34a] text-white border-[#bbf7d0]'
                          : 'bg-[#ea580c] text-white border-[#fdba74]')
                        : 'bg-[#1e293b] text-[#fbbf24] border-[#334155]'
                    }`}
                    style={{
                      boxShadow: tile.revealed
                        ? (justFlippedOnReveal
                          ? '0 7px 0 #15803d, 0 12px 26px rgba(22,163,74,0.3)'
                          : '0 7px 0 #9a3412, 0 12px 26px rgba(234,88,12,0.28)')
                        : '0 7px 0 #0f172a, 0 12px 22px rgba(15,23,42,0.22)'
                    }}
                  >
                    {tile.revealed ? tile.char : '?'}
                  </motion.div>
                );
              })}
            </div>
          ))}
        </div>

        {!isReveal && (
          <span className="px-5 py-2 rounded-full bg-white/88 backdrop-blur-sm shadow-xs text-[21px] font-bold" style={{ color: NAVY }}>
            Comment từ khóa đầy đủ ngay khi đoán ra — Trả lời sớm điểm càng cao!
          </span>
        )}
      </motion.div>

      <AnimatePresence mode="popLayout">
        {isReveal ? (
          <motion.div
            key="hw-fastest"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, ease: EASE, delay: 0.42 }}
          >
            <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.45} />
          </motion.div>
        ) : (
          <motion.div key="hw-feed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <AnswerFeedGrid feed={feed} answerCount={answerCount} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function HiddenWordQuestionView(props) {
  return <HiddenWordStageView {...props} isReveal={false} />;
}

export function HiddenWordRevealView(props) {
  return <HiddenWordStageView {...props} isReveal />;
}
