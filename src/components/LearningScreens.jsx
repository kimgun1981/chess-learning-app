import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  BRAND_PAWN,
  DIFFICULTIES,
  FILES,
  NAMES_KO,
  TIME_OPTIONS,
  formatTime,
  withJosa,
} from '../chess/config.js';
import { playGameSound } from '../chess/audio.js';
import { LESSONS } from '../chess/lessons.js';
import {
  DEFAULT_THEME,
  STORAGE_KEYS,
  getOrCreateDailyReviewPlan,
  localDateKey,
  loadLessonPerformance,
  loadLessonProgress,
  recordLessonAttempt,
  resetLearningProgress,
  saveJSON,
} from '../chess/storage.js';
import { AppHeader } from './AppHeader.jsx';
import { ChessBoard } from './ChessBoard.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { PromotionModal } from './GameUi.jsx';

const PREVIEW_GAME = (() => {
  const sample = new Chess();
  sample.move('e4');
  sample.move('e5');
  sample.move('Nc3');
  return sample;
})();
const PREVIEW_BOARD = PREVIEW_GAME.board();
const PREVIEW_TARGETS = new Set(['d5', 'b5', 'a4', 'e2']);

const BOARD_THEME_OPTIONS = [
  { id:'classic', label:'클래식 우드', light:'#fef3c7', dark:'#b45309' },
  { id:'emerald', label:'포레스트 그린', light:'#ecfdf5', dark:'#2f7d4e' },
  { id:'ocean', label:'오션 슬레이트', light:'#e2e8f0', dark:'#475569' },
];

const LESSON_CHAPTERS = (() => {
  const seen = [];
  for (const lesson of LESSONS) {
    if (!seen.includes(lesson.level)) seen.push(lesson.level);
  }
  return seen;
})();

function formatSavedGameSummary(savedGame) {
  if (!savedGame || !Array.isArray(savedGame.moveSANs) || savedGame.moveSANs.length === 0) return null;
  const moveCount = Math.max(1, Math.ceil(savedGame.moveSANs.length / 2));
  const turnLabel = savedGame.moveSANs.length % 2 === 0 ? '백 차례' : '흑 차례';

  if (savedGame.gameMode === 'ai') {
    const diffLabel = DIFFICULTIES.find(item => item.id === savedGame.difficulty)?.label ?? '중급';
    return `1인용 (${diffLabel}) · ${moveCount}수 진행 중 · ${turnLabel}`;
  }

  const timeLabel = TIME_OPTIONS.find(item => item.seconds === savedGame.timeControl)?.label ?? '무제한';
  if (savedGame.timeControl > 0) {
    const whiteClock = formatTime(Math.ceil((savedGame.whiteTimeMs ?? 0) / 1000));
    const blackClock = formatTime(Math.ceil((savedGame.blackTimeMs ?? 0) / 1000));
    return `2인용 (${timeLabel}) · ${moveCount}수 · 백 ${whiteClock} / 흑 ${blackClock}`;
  }
  return `2인용 (${timeLabel}) · ${moveCount}수 진행 중 · ${turnLabel}`;
}

export function ModeSelect({
  onSelect,
  onResume,
  savedGame = null,
  hasSavedGame,
  completedLessons,
  stats,
  onOpenAccessibility,
  onOpenArchive,
  archivedGames,
}) {
  const savedSummary = formatSavedGameSummary(savedGame);

  return (
    <div className="app-screen safe-page bg-slate-950 flex flex-col items-center justify-start sm:justify-center gap-4 sm:gap-7 px-4 py-5 sm:py-8">
      <div className="text-center">
        <div
          aria-hidden="true"
          className="text-5xl sm:text-7xl mb-2 select-none text-emerald-300 [text-shadow:0_0_24px_rgba(52,211,153,0.4)] leading-none"
        >
          {BRAND_PAWN}
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold text-emerald-400 mb-1.5">체스 교실</h1>
        <p className="text-sm sm:text-base text-slate-400">배우고 연습할 방법을 선택하세요</p>
      </div>

      {hasSavedGame && (
        <button
          type="button"
          onClick={onResume}
          className="resume-cta w-full max-w-md min-h-14 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white shadow-lg transition-all text-center"
        >
          <span className="block font-bold text-base">▶ 지난 게임 이어하기</span>
          {savedSummary && (
            <span className="resume-cta-sub block text-xs font-medium text-amber-100 mt-0.5">
              {savedSummary}
            </span>
          )}
        </button>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5 w-full max-w-4xl">
        <button
          type="button"
          onClick={() => onSelect('learn')}
          className="mode-card bg-slate-800/90 hover:bg-slate-700 border-2 border-amber-500/40 hover:border-amber-400 rounded-2xl p-4 sm:p-6 text-left transition-all shadow-xl"
        >
          <div className="text-3xl sm:text-4xl mb-1.5" aria-hidden="true">🎓</div>
          <h2 className="text-lg sm:text-xl font-bold text-amber-400 mb-1.5">체스 학습</h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            기물 이동부터 체크메이트까지 {LESSONS.length}단계로 연습합니다.
          </p>
          <p className="text-xs font-semibold text-amber-300 mt-2.5">{completedLessons}/{LESSONS.length} 완료</p>
        </button>

        <button
          type="button"
          onClick={() => onSelect('ai')}
          className="mode-card bg-slate-800/90 hover:bg-slate-700 border-2 border-sky-500/40 hover:border-sky-400 rounded-2xl p-4 sm:p-6 text-left transition-all shadow-xl"
        >
          <div className="text-3xl sm:text-4xl mb-1.5" aria-hidden="true">🤖</div>
          <h2 className="text-lg sm:text-xl font-bold text-sky-400 mb-1.5">1인용</h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            AI와 대결하며 체스를 배웁니다.
            <br />
            초급·중급·심화 · 힌트 · AI 수 설명
          </p>
          <p className="text-xs font-semibold text-sky-300 mt-2.5">
            {stats.aiGames}경기 · 나 {stats.playerWins}승 · AI {stats.aiWins}승 · 무 {stats.aiDraws}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelect('human')}
          className="mode-card bg-slate-800/90 hover:bg-slate-700 border-2 border-emerald-500/40 hover:border-emerald-400 rounded-2xl p-4 sm:p-6 text-left transition-all shadow-xl"
        >
          <div className="text-3xl sm:text-4xl mb-1.5" aria-hidden="true">👥</div>
          <h2 className="text-lg sm:text-xl font-bold text-emerald-400 mb-1.5">2인용</h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            두 명이 같은 화면에서 대결합니다.
            <br />
            타이머 · 잡은 기물 · 점수판 제공
          </p>
          <p className="text-xs font-semibold text-emerald-300 mt-2.5">
            {stats.humanGames}경기 · 백 {stats.whiteWins}승 · 흑 {stats.blackWins}승 · 무 {stats.humanDraws}
          </p>
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={onOpenArchive}
          className="min-h-11 px-5 rounded-xl border border-slate-700 bg-slate-900 text-sm font-bold text-sky-300 hover:border-sky-500 hover:text-white whitespace-nowrap transition-colors"
        >
          최근 대국 {archivedGames > 0 ? `(${archivedGames})` : ''}
        </button>
        <button
          type="button"
          onClick={onOpenAccessibility}
          className="min-h-11 px-5 rounded-xl border border-slate-700 bg-slate-900 text-sm font-bold text-slate-200 hover:border-sky-500 hover:text-white whitespace-nowrap transition-colors"
        >
          보기·접근성 설정
        </button>
      </div>
    </div>
  );
}

export function AccessibilitySettings({
  value,
  onChange,
  theme = DEFAULT_THEME,
  onChangeTheme,
  onBack,
}) {
  const options = [
    { key:'largeText', label:'글자 크게 보기', description:'안내문과 버튼 글자를 조금 더 크게 표시합니다.' },
    { key:'largePieces', label:'기물 크게 보기', description:'체스판의 기물을 더 크게 표시해 구분하기 쉽게 합니다.' },
    { key:'highContrast', label:'색상 구분 강화', description:'체스판과 안내 글자의 명암 차이를 더 크게 만듭니다.' },
    { key:'reducedMotion', label:'움직임 줄이기', description:'깜박임과 화면 전환 효과를 최소화합니다.' },
  ];

  return (
    <div className="app-screen safe-page bg-slate-950 text-slate-100 flex flex-col items-center px-4 py-5 sm:p-8">
      <AppHeader
        title="보기·접근성 설정"
        subtitle="설정은 이 기기에 자동 저장됩니다"
        titleColor="text-sky-400"
        onBack={onBack}
        maxWidthClass="max-w-2xl"
      />

      {onChangeTheme && (
        <section className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-4 mb-4">
          <h2 className="text-sm font-bold text-white mb-3">화면 및 체스판 테마</h2>

          <div className="mb-3.5">
            <p className="text-xs font-semibold text-slate-400 mb-2">화면 배경</p>
            <div role="group" aria-label="화면 배경 선택" className="grid grid-cols-2 gap-2">
              {[
                { id:'dark', label:'🌙 어두운 화면' },
                { id:'light', label:'☀️ 밝은 화면' },
              ].map(mode => {
                const selected = theme.colorMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeTheme({ ...theme, colorMode:mode.id })}
                    className={`min-h-11 px-3 rounded-xl border-2 text-sm font-bold whitespace-nowrap transition-colors ${
                      selected
                        ? 'border-sky-400 bg-sky-700 text-white'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-400 mb-2">체스판 색상</p>
            <div role="group" aria-label="체스판 색상 선택" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {BOARD_THEME_OPTIONS.map(boardOption => {
                const selected = theme.boardTheme === boardOption.id;
                return (
                  <button
                    key={boardOption.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChangeTheme({ ...theme, boardTheme:boardOption.id })}
                    className={`min-h-11 px-3 rounded-xl border-2 flex items-center justify-between sm:justify-center gap-2 text-sm font-bold whitespace-nowrap transition-colors ${
                      selected
                        ? 'border-sky-400 bg-sky-700 text-white'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <span aria-hidden="true" className="inline-grid grid-cols-2 w-6 h-6 rounded-md overflow-hidden border border-black/30 shrink-0">
                      <span style={{ backgroundColor:boardOption.light }} />
                      <span style={{ backgroundColor:boardOption.dark }} />
                      <span style={{ backgroundColor:boardOption.dark }} />
                      <span style={{ backgroundColor:boardOption.light }} />
                    </span>
                    <span>{boardOption.label}</span>
                  </button>
                );
              })}
            </div>
            {value.highContrast && (
              <p className="mt-2 text-xs text-amber-300">
                색상 구분 강화가 켜져 있어 고대비 체스판이 우선 적용됩니다.
              </p>
            )}
          </div>
        </section>
      )}

      <div className="w-full max-w-2xl grid gap-3">
        {options.map(option => {
          const enabled = value[option.key];
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => onChange({ ...value, [option.key]:!enabled })}
              aria-pressed={enabled}
              className={`min-h-20 rounded-2xl border-2 p-4 text-left flex items-center justify-between gap-4 transition-colors ${
                enabled ? 'border-sky-400 bg-sky-950/50' : 'border-slate-700 bg-slate-800 hover:border-slate-500'
              }`}
            >
              <span>
                <span className="block font-bold text-white">{option.label}</span>
                <span className="block mt-1 text-sm leading-relaxed text-slate-300">{option.description}</span>
              </span>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
                enabled ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-200'
              }`}>
                {enabled ? '켬' : '끔'}
              </span>
            </button>
          );
        })}
      </div>

      <div
        aria-live="polite"
        className="w-full max-w-2xl mt-5 rounded-2xl border border-slate-700 bg-slate-900 p-4 flex flex-col sm:flex-row items-center gap-4"
      >
        <div className="w-56 shrink-0">
          <ChessBoard
            board={PREVIEW_BOARD}
            selectedSq="c3"
            legalTargets={PREVIEW_TARGETS}
            lastMove={{ from:'e7', to:'e5' }}
            hint={{ from:'g1', to:'f3' }}
            readOnly
            boardLabel="접근성 설정 미리보기 체스판"
          />
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <p className="font-bold text-amber-300">실시간 체스판 미리 보기</p>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
            테마와 접근성 설정을 바꾸면 미리 보기 체스판의 기물 크기, 칸 색상, 최근 수(초록)와 추천 화살표(노란색)가 즉시 반영됩니다.
          </p>
          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
            체스판 안에서 방향키로 칸을 이동하고, 마우스나 손가락으로 기물을 끌어서 놓을 수도 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}

export function DifficultySelect({ onSelect, onBack }) {
  return (
    <div className="app-screen safe-page bg-slate-950 text-slate-100 flex flex-col items-center px-4 py-5 sm:p-8">
      <AppHeader
        title="난이도 선택"
        subtitle="AI의 강도를 선택하세요"
        titleColor="text-emerald-400"
        onBack={onBack}
        maxWidthClass="max-w-lg"
      />
      <div className="flex flex-col gap-3.5 w-full max-w-lg my-auto">
        {DIFFICULTIES.map(difficulty => (
          <button
            key={difficulty.id}
            type="button"
            onClick={() => onSelect(difficulty.id)}
            className="bg-slate-800 hover:bg-slate-700 border-2 border-slate-600 hover:border-sky-400 rounded-2xl p-5 sm:p-6 text-left transition-all shadow-lg flex items-start gap-4 group"
          >
            <span className="text-4xl mt-0.5 group-hover:scale-110 transition-transform select-none" aria-hidden="true">
              {difficulty.icon}
            </span>
            <div>
              <h2 className="text-xl font-bold text-white mb-1">{difficulty.label}</h2>
              <p className="text-slate-300 text-sm leading-relaxed">{difficulty.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function TimeSelect({ onSelect, onBack }) {
  return (
    <div className="app-screen safe-page bg-slate-950 text-slate-100 flex flex-col items-center px-4 py-5 sm:p-8">
      <AppHeader
        title="시간 선택"
        subtitle="플레이어당 제한 시간을 선택하세요"
        titleColor="text-emerald-400"
        onBack={onBack}
        maxWidthClass="max-w-lg"
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full max-w-lg my-auto">
        {TIME_OPTIONS.map(option => (
          <button
            key={option.label}
            type="button"
            onClick={() => onSelect(option.seconds)}
            className="bg-slate-800 hover:bg-slate-700 border-2 border-slate-600 hover:border-emerald-400 rounded-2xl p-4 text-center transition-all shadow-lg group"
          >
            <div className="text-3xl mb-1.5 group-hover:scale-110 transition-transform select-none text-emerald-300" aria-hidden="true">
              {option.icon}
            </div>
            <div className="text-lg font-bold text-white">{option.label}</div>
            <div className="text-xs text-slate-300 mt-0.5">{option.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function LessonSelect({ onSelect, onBack }) {
  const [completed, setCompleted] = useState(() => new Set(
    loadLessonProgress().filter(id => LESSONS.some(lesson => lesson.id === id)),
  ));
  const [performance, setPerformance] = useState(loadLessonPerformance);
  const [dailyPlan, setDailyPlan] = useState(() => getOrCreateDailyReviewPlan(
    LESSONS.map(lesson => lesson.id),
    [...completed],
    performance,
  ));
  const [filter, setFilter] = useState('daily');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const today = localDateKey();
  const weakLessons = LESSONS
    .filter(lesson => performance[lesson.id]?.mistakes > 0 && performance[lesson.id]?.masteryStreak < 2)
    .sort((a, b) => performance[b.id].mistakes - performance[a.id].mistakes);
  const dailyLessons = dailyPlan
    .map(id => LESSONS.find(lesson => lesson.id === id))
    .filter(Boolean);
  const dailyCompleted = dailyLessons.filter(lesson => (
    performance[lesson.id]?.lastCorrectAt > 0 && localDateKey(performance[lesson.id].lastCorrectAt) === today
  )).length;
  const lessons = filter === 'incomplete'
    ? LESSONS.filter(lesson => !completed.has(lesson.id))
    : filter === 'weak' ? weakLessons
      : filter === 'daily' ? dailyLessons : LESSONS;
  const percentage = Math.round((completed.size / LESSONS.length) * 100);
  const sequenceIds = lessons.map(item => item.id);
  const showGroupedChapters = filter === 'all' || filter === 'incomplete';

  const chapterGroups = showGroupedChapters
    ? LESSON_CHAPTERS
      .map((level, chapterIndex) => {
        const items = lessons.filter(lesson => lesson.level === level);
        const allInChapter = LESSONS.filter(lesson => lesson.level === level);
        const doneInChapter = allInChapter.filter(lesson => completed.has(lesson.id)).length;
        return {
          level,
          chapterNumber:chapterIndex + 1,
          items,
          totalCount:allInChapter.length,
          doneCount:doneInChapter,
        };
      })
      .filter(group => group.items.length > 0)
    : [];

  function confirmResetProgress() {
    resetLearningProgress();
    setCompleted(new Set());
    setPerformance({});
    setDailyPlan(getOrCreateDailyReviewPlan(LESSONS.map(lesson => lesson.id), [], {}));
    setFilter('daily');
    setConfirmResetOpen(false);
  }

  function renderLessonCard(lesson) {
    const index = LESSONS.findIndex(item => item.id === lesson.id);
    const done = completed.has(lesson.id);
    const record = performance[lesson.id];
    const needsReview = record?.mistakes > 0 && record?.masteryStreak < 2;
    const completedToday = record?.lastCorrectAt > 0 && localDateKey(record.lastCorrectAt) === today;
    return (
      <button
        key={lesson.id}
        type="button"
        onClick={() => onSelect(index, sequenceIds)}
        className={`min-h-20 rounded-xl border-2 p-4 text-left transition-all ${
          filter === 'daily' && completedToday
            ? 'bg-sky-950/50 border-sky-600'
            : done
              ? 'bg-emerald-950/50 border-emerald-600'
              : 'bg-slate-800 border-slate-700 hover:border-amber-400'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">{lesson.id}단계 · {lesson.level}</p>
            <p className="font-bold text-white mt-1">{lesson.title}</p>
          </div>
          <span className={`text-sm font-bold whitespace-nowrap shrink-0 ${
            filter === 'daily' && completedToday
              ? 'text-sky-300'
              : needsReview
                ? 'text-rose-300'
                : done
                  ? 'text-emerald-400'
                  : 'text-slate-400'
          }`}>
            {filter === 'daily' && completedToday
              ? '오늘 완료'
              : needsReview
                ? `복습 권장 · 오답 ${record.mistakes}`
                : done
                  ? '완료'
                  : '시작'}
          </span>
        </div>
      </button>
    );
  }

  return (
    <div className="app-screen safe-page bg-slate-950 text-slate-100 flex flex-col items-center px-4 py-5 sm:p-8">
      <AppHeader
        title={`체스 학습 ${LESSONS.length}단계`}
        subtitle={`${completed.size}/${LESSONS.length} 완료`}
        titleColor="text-amber-400"
        onBack={onBack}
        maxWidthClass="max-w-3xl"
      />

      <div
        className="w-full max-w-3xl h-2 rounded-full bg-slate-800 overflow-hidden mb-4"
        aria-label={`학습 진행도 ${completed.size}/${LESSONS.length}`}
      >
        <div
          className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
          style={{ width:`${percentage}%` }}
        />
      </div>

      <div role="group" aria-label="학습 문제 선택" className="w-full max-w-3xl grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
        {[
          ['daily', `오늘의 5문제 ${dailyCompleted}/${dailyLessons.length}`],
          ['all', `전체 ${LESSONS.length}문제`],
          ['incomplete', '미완료 단계'],
          ['weak', `오답 복습 (${weakLessons.length})`],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className="min-h-11 px-2 rounded-xl text-sm font-bold border bg-slate-800 border-slate-700 text-slate-200 aria-pressed:bg-sky-700 aria-pressed:border-sky-400 aria-pressed:text-white transition-colors"
          >
            {label}
          </button>
        ))}
      </div>

      {lessons.length === 0 ? (
        <div className="w-full max-w-3xl rounded-2xl border border-emerald-600 bg-emerald-950/40 p-8 text-center">
          <p className="text-xl font-bold text-emerald-300">
            {filter === 'weak' ? '현재 복습이 필요한 취약 문제가 없습니다.' : '모든 단계를 완료했습니다.'}
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-4 min-h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 font-bold text-white transition-colors"
          >
            전체 단계 보기
          </button>
        </div>
      ) : showGroupedChapters ? (
        <div className="w-full max-w-3xl flex flex-col gap-6">
          {chapterGroups.map(group => (
            <section key={group.level} aria-label={`${group.level} 챕터`}>
              <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-500/20 border border-amber-500/40 text-amber-300">
                    챕터 {group.chapterNumber}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-white">{group.level}</h2>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                  group.doneCount === group.totalCount
                    ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}>
                  {group.doneCount}/{group.totalCount} 완료
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {group.items.map(renderLessonCard)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-3xl">
          {lessons.map(renderLessonCard)}
        </div>
      )}

      <div className="w-full max-w-3xl mt-5 text-right">
        <button
          type="button"
          onClick={() => setConfirmResetOpen(true)}
          className="min-h-11 px-3 rounded-xl text-sm font-semibold text-slate-400 hover:text-rose-300 hover:bg-slate-900 transition-colors"
        >
          학습 기록 초기화
        </button>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="학습 기록을 초기화할까요?"
        message="완료 표시와 오답 복습 기록을 모두 지우고 처음부터 다시 시작합니다."
        confirmLabel="초기화"
        tone="danger"
        onConfirm={confirmResetProgress}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}

export function LessonPractice({
  lesson,
  onBack,
  onNext,
  hasNext = lesson.id < LESSONS.length,
  soundEnabled = true,
}) {
  const initialFen = lesson.fen === 'start' ? new Chess().fen() : lesson.fen;
  const [fen, setFen] = useState(initialFen);
  const [selected, setSelected] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [wrongSq, setWrongSq] = useState(null);
  const [feedback, setFeedback] = useState('체스판 가장자리의 좌표(a~h, 1~8)를 확인하고 기물을 누르거나 끌어 이동하세요.');
  const [isWrong, setIsWrong] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [promotion, setPromotion] = useState(null);
  const [mistakeCount, setMistakeCount] = useState(0);

  const game = useMemo(() => new Chess(fen), [fen]);
  const board = useMemo(() => game.board(), [game]);
  const legalMoves = useMemo(
    () => (selected ? game.moves({ square:selected, verbose:true }) : []),
    [game, selected],
  );
  const legalTargets = useMemo(() => new Set(legalMoves.map(move => move.to)), [legalMoves]);
  const kingCheckSq = useMemo(() => {
    if (!game.isCheck()) return null;
    for (let row = 0; row < 8; row += 1) {
      for (let column = 0; column < 8; column += 1) {
        const piece = board[row][column];
        if (piece?.type === 'k' && piece.color === game.turn()) return `${FILES[column]}${8 - row}`;
      }
    }
    return null;
  }, [game, board]);

  function resetLesson() {
    setFen(initialFen);
    setSelected(null);
    setLastMove(null);
    setWrongSq(null);
    setPromotion(null);
    setCompleted(false);
    setIsWrong(false);
    setMistakeCount(0);
    setFeedback('다시 풀어보세요. 이동할 기물을 먼저 누르거나 끌어서 놓으세요.');
  }

  function attemptMove(from, to, promotedTo = '') {
    const moveCode = `${from}${to}${promotedTo}`;
    if (!lesson.answers.includes(moveCode)) {
      recordLessonAttempt(lesson.id, false);
      setMistakeCount(value => value + 1);
      setIsWrong(true);
      setWrongSq(to);
      setFeedback(`이번 문제의 목표와 다른 수입니다. ${lesson.wrongHint}`);
      setSelected(null);
      setPromotion(null);
      return;
    }
    const next = new Chess(game.fen());
    const result = next.move({ from, to, promotion:promotedTo || undefined });
    setFen(next.fen());
    setLastMove({ from, to });
    setWrongSq(null);
    setSelected(null);
    setPromotion(null);
    setIsWrong(false);
    setCompleted(true);
    playGameSound(soundEnabled, next.isCheck() ? 'check' : result?.captured ? 'capture' : 'move');
    recordLessonAttempt(lesson.id, true);
    setFeedback(
      `정답입니다! ${lesson.explanation}${
        mistakeCount > 0 ? ' 이 문제는 오답 복습에 표시되며, 두 번 연속 맞히면 목록에서 빠집니다.' : ''
      }`,
    );
    const saved = new Set(loadLessonProgress());
    saved.add(lesson.id);
    saveJSON(STORAGE_KEYS.lessons, [...saved]);
  }

  function clickSquare(square) {
    if (completed || promotion) return;
    if (selected && legalTargets.has(square)) {
      const isPromotion = legalMoves.some(move => move.to === square && move.promotion);
      if (isPromotion) setPromotion({ from:selected, to:square, color:'w' });
      else attemptMove(selected, square);
      return;
    }
    const piece = game.get(square);
    if (piece?.color === 'w') {
      setSelected(square);
      setWrongSq(null);
      setIsWrong(false);
      setFeedback(`${square} ${withJosa(NAMES_KO[piece.type], '을/를')} 선택했습니다. 파란 표시의 칸을 누르거나 놓으세요.`);
    } else {
      setSelected(null);
    }
  }

  return (
    <div className="app-screen bg-slate-950 text-slate-100 flex flex-col">
      <AppHeader
        variant="bar"
        onBack={onBack}
        backLabel="목록"
        title={`${lesson.id}단계 · ${lesson.title}`}
        titleColor="text-amber-400"
        rightSlot={(
          <span className="text-xs font-mono font-semibold text-slate-400 whitespace-nowrap">
            {lesson.id}/{LESSONS.length}
          </span>
        )}
      />

      <main className="safe-main flex-1 w-full max-w-4xl mx-auto p-3 sm:p-5 flex flex-col md:flex-row items-center md:items-start gap-4">
        <div className="lesson-board w-full max-w-[520px] flex-shrink-0">
          <ChessBoard
            board={board}
            selectedSq={selected}
            legalTargets={legalTargets}
            lastMove={lastMove}
            kingCheckSq={kingCheckSq}
            wrongSq={wrongSq}
            onSquareClick={clickSquare}
            readOnly={completed}
            boardLabel={`${lesson.id}단계 학습 체스판`}
          >
            {promotion && (
              <PromotionModal
                color="w"
                onSelect={type => attemptMove(promotion.from, promotion.to, type)}
                onCancel={() => setPromotion(null)}
              />
            )}
          </ChessBoard>
        </div>

        <section className="w-full md:flex-1 bg-slate-800 border border-slate-700 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-bold text-amber-400">이번 목표</p>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-300">
              {lesson.level}
            </span>
          </div>
          <p className="text-lg font-bold leading-relaxed text-white">{lesson.objective}</p>

          <div
            aria-live="polite"
            className={`mt-4 rounded-xl p-3.5 text-sm leading-relaxed border ${
              completed
                ? 'bg-emerald-950/90 text-emerald-100 border-emerald-500'
                : isWrong
                  ? 'bg-amber-950/70 text-amber-100 border-amber-500/70'
                  : 'bg-slate-900 text-slate-200 border-slate-700/80'
            }`}
          >
            {feedback}
          </div>

          <div className="flex gap-2 mt-4">
            <button
              type="button"
              onClick={resetLesson}
              className="min-h-12 px-4 rounded-xl bg-slate-700 hover:bg-slate-600 font-bold text-sm text-white whitespace-nowrap transition-colors"
            >
              다시 풀기
            </button>
            {completed && (
              <button
                type="button"
                onClick={onNext}
                className="flex-1 min-h-12 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-sm text-white whitespace-nowrap transition-colors"
              >
                {hasNext ? '다음 문제로 →' : '학습 목록으로'}
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
