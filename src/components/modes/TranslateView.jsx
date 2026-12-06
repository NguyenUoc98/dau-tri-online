import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Languages } from 'lucide-react';
import { EASE, MUTED, NAVY, groupIndexedChars } from './modeTheme.js';
import { AnswerFeedGrid, FastestCorrectCard, QuestionTimerRing } from './SharedStageParts.jsx';

function buildFallbackTiles(answerText) {
  const chars = Array.from(String(answerText || '').trim().toUpperCase());
  let order = 0;
  return chars.map((ch, index) => {
    if (/\s/.test(ch)) return { index, isSpace: true, char: ' ', revealed: true };
    if (ch === '-') return { index, isSpace: false, isPunct: true, char: '-', revealed: true, revealedDuringQuestion: true };
    return { index, isSpace: false, char: ch, revealed: true, revealedDuringQuestion: false, revealOrder: order++ };
  });
}

/**
 * Màn chơi liền mạch cho Dịch Việt -> Anh (QUESTION -> REVEAL):
 * Trong pha QUESTION, hiển thị thẻ từ tiếng Việt kèm dãy ô chữ biểu thị đúng số lượng ký tự
 * của đáp án tiếng Anh cố định (mở dần chữ khi đủ Tim / Quà nhỏ).
 * Khi sang REVEAL, các ô chữ còn ẩn bật nảy từ dưới lên và lật mở đầy đủ đáp án.
 */
export function TranslateStageView({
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
  const fallbackAnswer = question?.answer || stats?.correctAnswerDisplay || '';
  const tiles = modeState?.tiles?.length
    ? modeState.tiles
    : (isReveal ? buildFallbackTiles(fallbackAnswer) : []);
  const words = groupIndexedChars(tiles);
  const totalLetters = modeState?.totalLetters
    || question?.letterCount
    || tiles.filter((t) => !t.isSpace && !t.isPunct).length;
  const revealedCount = modeState?.revealedCount || 0;

  const tileSize = totalLetters > 20
    ? 'w-[48px] h-[60px] text-[26px]'
    : totalLetters > 12
      ? 'w-[58px] h-[70px] text-[32px]'
      : totalLetters > 8
        ? 'w-[68px] h-[82px] text-[38px]'
        : 'w-[78px] h-[92px] text-[44px]';

  const topSpacerClass = isReveal
    ? 'h-[12px] shrink-0'
    : totalLetters > 12 ? 'h-[48px] shrink-0' : 'h-[100px] shrink-0';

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
          accentColor="#0d9488"
        />
      )}

      <div className={`${topSpacerClass} transition-[height] duration-500`} />

      {/* Thẻ nghĩa tiếng Việt cần dịch */}
      <motion.div
        layout="position"
        transition={{ layout: { duration: 0.45, ease: EASE } }}
        className={`card na-sheen rounded-[30px] px-9 ${isReveal ? 'py-5' : 'py-6'} flex flex-col gap-3 border-2`}
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f0fdfa 100%)',
          borderColor: isReveal ? '#5eead4' : (isUrgent || isTimeUp ? '#f4b4ba' : '#99f6e4')
        }}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          {isReveal ? (
            <span className="pill h-9 px-4 text-[19px] font-extrabold bg-[#dcfce7] text-[#15803d]">
              <Check className="w-5 h-5" strokeWidth={3} /> Đáp án tiếng Anh
            </span>
          ) : (
            <span className="pill h-9 px-3.5 text-[19px] font-extrabold bg-[#ccfbf1] text-[#0f766e]">
              <Languages className="w-5 h-5" /> Dịch Việt → Anh
            </span>
          )}
          <span className="pill pill-grey h-9 px-3 text-[19px]">{question?.category || 'Từ vựng'}</span>
          {question?.partOfSpeech && (
            <span className="pill pill-blue h-9 px-3 text-[19px] font-bold">
              ({question.partOfSpeech})
            </span>
          )}
          {isReveal ? (
            <span className="pill pill-green h-9 px-3.5 text-[19px] font-bold ml-auto">
              {stats?.correctCount || 0}/{stats?.totalAnswers || 0} đúng ({accuracy}%)
            </span>
          ) : (
            <span className="pill pill-green h-9 px-3 text-[19px] ml-auto">
              Mở {revealedCount}/{totalLetters} ký tự · 1 lượt/câu
            </span>
          )}
        </div>

        <div className="py-2 text-center flex flex-col items-center gap-1.5">
          <span className="text-[20px] font-bold uppercase tracking-wider text-[#0f766e]">
            Dịch sang tiếng Anh
          </span>
          <h1
            className={`m-0 font-black leading-[1.15] tracking-[-0.5px] transition-[font-size] duration-300 ${
              isReveal
                ? 'text-[44px]'
                : (String(question?.promptVi || '').length > 26 ? 'text-[50px]' : 'text-[62px]')
            }`}
            style={{ color: isReveal ? MUTED : NAVY }}
          >
            “{question?.promptVi}”
          </h1>
        </div>
      </motion.div>

      {/* Bảng ô ký tự đáp án tiếng Anh (giống Lật ô chữ, thả nổi trên nền cảng biển 3D) */}
      <motion.div
        layout="position"
        transition={{ layout: { duration: 0.45, ease: EASE } }}
        className="px-4 py-6 flex flex-col items-center gap-5"
      >
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
          {words.map((word, wIdx) => (
            <div key={wIdx} className="flex flex-wrap items-center justify-center gap-2.5">
              {word.map((tile) => {
                const justFlippedOnReveal = Boolean(isReveal && tile.revealed && !tile.revealedDuringQuestion && !tile.isPunct);
                const waveDelay = justFlippedOnReveal ? (tile.revealOrder || 0) * 0.055 : 0;

                return (
                  <motion.div
                    key={tile.index}
                    initial={false}
                    animate={
                      justFlippedOnReveal
                        ? { y: [75, -16, 0], rotateX: [-95, 0], scale: [0.82, 1.1, 1], opacity: [0.3, 1, 1] }
                        : tile.revealed
                          ? { y: 0, rotateX: [90, 0], scale: [1.08, 1], opacity: 1 }
                          : { y: 0, rotateX: 0, scale: 1, opacity: 1 }
                    }
                    transition={{
                      duration: justFlippedOnReveal ? 0.5 : 0.38,
                      delay: waveDelay,
                      ease: EASE
                    }}
                    className={`${tileSize} rounded-[18px] flex items-center justify-center font-black border-2 select-none ${
                      tile.revealed
                        ? 'bg-[#0d9488] text-white border-[#5eead4]'
                        : 'bg-white/95 text-[#0f766e] border-[#99f6e4]'
                    }`}
                    style={{
                      boxShadow: tile.revealed
                        ? '0 7px 0 #115e59, 0 12px 26px rgba(13,148,136,0.28)'
                        : '0 7px 0 #5eead4, 0 10px 22px rgba(15,27,61,0.08)'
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
          <span className="px-5 py-2 rounded-full bg-white/88 backdrop-blur-sm shadow-xs text-[21px] font-bold text-[#0f766e]">
            Đếm đúng {totalLetters} chữ cái &amp; bình luận từ tiếng Anh chuẩn (1 lượt/câu)!
          </span>
        )}
      </motion.div>

      <AnimatePresence mode="popLayout">
        {isReveal ? (
          <motion.div
            key="ve-fastest"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, ease: EASE, delay: 0.4 }}
          >
            <FastestCorrectCard fastestCorrect={stats?.fastestCorrect} delay={0.42} />
          </motion.div>
        ) : (
          <motion.div key="ve-feed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <AnswerFeedGrid feed={feed} answerCount={answerCount} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function TranslateQuestionView(props) {
  return <TranslateStageView {...props} isReveal={false} />;
}

export function TranslateRevealView(props) {
  return <TranslateStageView {...props} isReveal />;
}
