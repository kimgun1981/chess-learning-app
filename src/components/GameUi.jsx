import { useRef } from 'react';
import { NAMES_KO, PIECE_VALUES, formatTime } from '../chess/config.js';
import { getGameOutcome } from '../chess/rules.js';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { ChessPieceSvg } from './ChessPieceSvg.jsx';
import { MoveHistory } from './MoveHistory.jsx';

export function PromotionModal({ color, rotated = false, onSelect, onCancel }) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef, { active:true, onEscape:onCancel });

  return (
    <div
      className="modal-backdrop absolute inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 rounded-xl p-3"
      onClick={event => {
        if (event.target === event.currentTarget && onCancel) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        style={rotated ? { transform:'rotate(180deg)' } : undefined}
        className="bg-slate-800 rounded-2xl p-4 sm:p-5 border border-slate-600 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="승격할 기물 선택"
      >
        <p className="text-center text-sm font-bold text-slate-200 mb-3">승격할 기물을 선택하세요</p>
        <div className="flex gap-2 justify-center">
          {['q', 'r', 'b', 'n'].map(type => (
            <button
              key={type}
              type="button"
              data-autofocus={type === 'q' || undefined}
              onClick={() => onSelect(type)}
              className="w-14 h-14 flex flex-col items-center justify-center bg-slate-700 hover:bg-slate-600 rounded-xl transition-all"
            >
              <ChessPieceSvg type={type} color={color} className="w-8 h-8" />
              <span className="text-[0.65rem] text-slate-300 mt-0.5">{NAMES_KO[type]}</span>
            </button>
          ))}
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-3 w-full min-h-11 rounded-xl bg-slate-700/80 hover:bg-slate-600 text-xs font-bold text-slate-300 transition-colors"
          >
            취소
          </button>
        )}
      </div>
    </div>
  );
}

function describeOutcome(game, mode, timedOut) {
  const outcome = getGameOutcome(game, mode, timedOut);
  let icon = '🤝';
  let title = '무승부!';
  let sub = '';

  if (outcome.kind === 'win' && outcome.reason === 'timeout') {
    icon = '⏰';
    title = '시간 초과!';
    sub = outcome.winner === 'w'
      ? '백(White) 승리 — 흑의 시간이 다 됐습니다'
      : '흑(Black) 승리 — 백의 시간이 다 됐습니다';
  } else if (outcome.reason === 'timeout-insufficient') {
    sub = '시간은 끝났지만 상대에게 체크메이트 가능한 기물이 없습니다';
  } else if (outcome.kind === 'win') {
    if (mode === 'ai') {
      if (outcome.winner === 'w') {
        icon = '🎉'; title = '당신의 승리!'; sub = 'AI를 이겼습니다!';
      } else {
        icon = '😓'; title = 'AI 승리!'; sub = '다시 도전해보세요!';
      }
    } else {
      icon = '🏆';
      title = outcome.winner === 'w' ? '백(White) 승리!' : '흑(Black) 승리!';
      sub = '체크메이트';
    }
  } else if (outcome.reason === 'stalemate') sub = '스테일메이트';
  else if (outcome.reason === 'repetition') sub = '3회 반복';
  else if (outcome.reason === 'insufficient') sub = '체크메이트할 기물 부족';
  else sub = '50수 규칙';

  return { icon, title, sub };
}

export function GameOverBar({ game, mode, timedOut, onReopen, onReview, canReview = false }) {
  const { icon, title, sub } = describeOutcome(game, mode, timedOut);
  return (
    <div
      role="region"
      aria-label="대국 종료 요약 바"
      className="mt-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 shadow-lg flex flex-wrap items-center justify-between gap-2"
    >
      <p className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 min-w-0">
        <span aria-hidden="true">{icon}</span>
        <span className="truncate">{title}</span>
        {sub && <span className="text-xs font-normal text-slate-300">· {sub}</span>}
      </p>
      <div className="flex items-center gap-1.5 ml-auto">
        {canReview && (
          <button
            type="button"
            onClick={onReview}
            className="min-h-11 px-3 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs font-bold text-white whitespace-nowrap transition-colors"
          >
            대국 복기
          </button>
        )}
        <button
          type="button"
          onClick={onReopen}
          className="min-h-11 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white whitespace-nowrap transition-colors"
        >
          결과 창 열기
        </button>
      </div>
    </div>
  );
}

export function GameOverModal({
  game,
  mode,
  timedOut,
  onReset,
  onMenu,
  onReview,
  onInspectBoard,
  canReview = false,
}) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef, {
    active:true,
    onEscape:onInspectBoard,
  });

  const { icon, title, sub } = describeOutcome(game, mode, timedOut);

  return (
    <div
      className="modal-backdrop absolute inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 rounded-xl p-3"
      onClick={event => {
        if (event.target === event.currentTarget && onInspectBoard) onInspectBoard();
      }}
    >
      <div
        ref={dialogRef}
        className="bg-slate-800 rounded-2xl p-6 sm:p-7 text-center border border-slate-600 shadow-2xl w-[min(100%,19.5rem)]"
        role="dialog"
        aria-modal="true"
        aria-label="대국 결과"
      >
        <div className="text-5xl sm:text-6xl mb-3 select-none">{icon}</div>
        <h2 className="text-2xl sm:text-3xl font-bold text-white mb-1">{title}</h2>
        <p className="text-slate-300 mb-5 text-sm leading-relaxed">{sub}</p>
        <div className="flex flex-wrap gap-2 justify-center">
          {canReview && (
            <button
              type="button"
              data-autofocus
              onClick={onReview}
              className="min-h-11 px-4 bg-sky-700 hover:bg-sky-600 rounded-xl font-bold text-sm text-white whitespace-nowrap transition-all"
            >
              대국 복기
            </button>
          )}
          <button
            type="button"
            data-autofocus={!canReview || undefined}
            onClick={onReset}
            className="min-h-11 px-4 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-bold text-sm text-white whitespace-nowrap transition-all"
          >
            다시 하기
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="min-h-11 px-4 bg-slate-600 hover:bg-slate-500 rounded-xl font-bold text-sm text-white whitespace-nowrap transition-all"
          >
            메뉴로
          </button>
        </div>
        {onInspectBoard && (
          <button
            type="button"
            onClick={onInspectBoard}
            className="mt-3 w-full min-h-11 rounded-xl border border-slate-600 bg-slate-900/70 hover:bg-slate-700 text-xs font-bold text-slate-200 whitespace-nowrap transition-colors"
          >
            체스판 보기
          </button>
        )}
      </div>
    </div>
  );
}

export function PlayerCard({
  color,
  time,
  timeControl,
  isActive,
  inCheck = false,
  capturedTypes,
  advantage,
  isTimedOut,
  compact = false,
  slim = false,
}) {
  const isWhite = color === 'w';
  const isLow = timeControl > 0 && time <= 30;
  const opponentColor = isWhite ? 'b' : 'w';
  const sortedCaptured = [...capturedTypes].sort((a, b) => PIECE_VALUES[b] - PIECE_VALUES[a]);

  if (slim) {
    return (
      <div className={`min-h-12 rounded-xl px-3 py-1.5 border-2 flex items-center justify-between gap-2 transition-all duration-300 ${
        isTimedOut ? 'border-red-500 bg-red-950/50'
          : inCheck && isActive ? 'border-red-400 bg-red-950/50 shadow-[0_0_16px_rgba(248,113,113,0.22)]'
            : isActive ? 'border-emerald-400 bg-slate-700/90 shadow-[0_0_18px_rgba(52,211,153,0.16)]'
              : 'border-slate-700 bg-slate-800'
      }`}>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <span className="text-base sm:text-lg select-none shrink-0 leading-none" aria-hidden="true">
            {isWhite ? '⚪' : '⚫'}
          </span>
          <span className={`font-bold text-sm whitespace-nowrap shrink-0 ${isActive ? 'text-white' : 'text-slate-300'}`}>
            {isWhite ? '백' : '흑'}
          </span>
          {isTimedOut ? (
            <span className="px-1.5 py-0.5 rounded-md bg-red-500/25 border border-red-500/50 text-[0.7rem] font-bold text-red-200 whitespace-nowrap shrink-0">
              시간 초과
            </span>
          ) : inCheck && isActive ? (
            <span className="px-1.5 py-0.5 rounded-md bg-red-500/25 border border-red-500/60 text-[0.7rem] font-bold text-red-200 whitespace-nowrap shrink-0 animate-pulse">
              ⚠️ 체크
            </span>
          ) : isActive ? (
            <span className="text-xs font-bold text-emerald-300 whitespace-nowrap shrink-0 animate-pulse">
              ● 차례
            </span>
          ) : null}

          {sortedCaptured.length > 0 && (
            <span
              aria-label={`잡은 기물 ${sortedCaptured.map(type => NAMES_KO[type]).join(', ')}`}
              className="inline-flex items-center gap-0.5 rounded-md bg-slate-900/55 border border-slate-600/70 px-1.5 py-0.5 min-w-0 overflow-hidden"
            >
              {sortedCaptured.map((type, index) => (
                <ChessPieceSvg
                  key={`${type}-${index}`}
                  type={type}
                  color={opponentColor}
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4"
                />
              ))}
              {advantage > 0 && (
                <span className="text-[0.7rem] font-bold text-emerald-300 ml-0.5 whitespace-nowrap">
                  +{advantage}
                </span>
              )}
            </span>
          )}
        </div>

        {timeControl > 0 && (
          <div className={`text-xl sm:text-2xl font-mono font-bold tabular-nums leading-none shrink-0 ${
            isTimedOut ? 'text-red-400'
              : isLow && isActive ? 'text-red-400 animate-pulse'
                : isActive ? 'text-white' : 'text-slate-400'
          }`}>
            {formatTime(time)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`rounded-2xl ${compact ? 'px-3 py-2' : 'p-4'} border-2 transition-all duration-300 ${
      isTimedOut ? 'border-red-500 bg-red-950/50'
        : isActive ? 'border-emerald-400 bg-slate-700/90 shadow-[0_0_20px_rgba(52,211,153,0.16)]'
          : 'border-slate-700 bg-slate-800'
    }`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xl sm:text-2xl select-none shrink-0" aria-hidden="true">{isWhite ? '⚪' : '⚫'}</span>
          <div className="min-w-0">
            <p className={`font-bold text-sm whitespace-nowrap ${isActive ? 'text-white' : 'text-slate-300'}`}>
              {isWhite ? '백 (White)' : '흑 (Black)'}
            </p>
            {isActive && !isTimedOut && <p className="text-xs text-emerald-300 leading-none mt-0.5 animate-pulse">● 차례</p>}
          </div>
        </div>
        {timeControl > 0 && (
          <div className={`${compact ? 'text-xl sm:text-2xl' : 'text-3xl'} font-mono font-bold tabular-nums shrink-0 ${
            isTimedOut ? 'text-red-400'
              : isLow && isActive ? 'text-red-400 animate-pulse'
                : isActive ? 'text-white' : 'text-slate-400'
          }`}>
            {formatTime(time)}
          </div>
        )}
      </div>
      <div className="mt-1.5 flex items-center flex-wrap gap-1 min-h-[1.5rem]">
        {sortedCaptured.length > 0 ? (
          <span
            aria-label={`잡은 기물 ${sortedCaptured.map(type => NAMES_KO[type]).join(', ')}`}
            className="inline-flex items-center flex-wrap gap-0.5 rounded-lg bg-slate-900/55 border border-slate-600/70 px-1.5 py-0.5"
          >
            {sortedCaptured.map((type, index) => (
              <ChessPieceSvg
                key={`${type}-${index}`}
                type={type}
                color={opponentColor}
                className="w-4 h-4 sm:w-[1.1rem] sm:h-[1.1rem]"
              />
            ))}
          </span>
        ) : (
          <span className="text-[0.7rem] text-slate-500">잡은 기물 없음</span>
        )}
        {advantage > 0 && <span className="text-xs font-bold text-emerald-300 ml-0.5">+{advantage}</span>}
      </div>
    </div>
  );
}

export function PgnActions({ onCopy, onDownload, status, disabled }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-3">
      <p className="text-xs font-semibold text-slate-400 mb-2">기보 보관</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={onCopy}
          className="flex-1 min-h-11 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-xs font-bold text-white whitespace-nowrap transition-colors"
        >
          기보 복사
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onDownload}
          className="flex-1 min-h-11 rounded-lg bg-sky-800 hover:bg-sky-700 disabled:opacity-40 text-xs font-bold text-white whitespace-nowrap transition-colors"
        >
          PGN 저장
        </button>
      </div>
      {status && <p aria-live="polite" className="mt-2 text-xs text-sky-300">{status}</p>}
    </div>
  );
}

export function StatusBanner({ tip, isCheck }) {
  return (
    <div className={`rounded-xl px-4 py-3 border ${isCheck ? 'bg-red-950/85 border-red-500/70' : 'bg-slate-800 border-slate-700'}`}>
      {isCheck && (
        <p className="text-xs font-bold text-red-300 mb-1">⚠️ 체크 상태 — 킹의 안전을 먼저 확보하세요</p>
      )}
      <p className={`text-sm font-semibold leading-relaxed ${isCheck ? 'text-red-100' : 'text-emerald-300'}`}>
        {tip}
      </p>
    </div>
  );
}

export function MoveRecordsModal({
  open,
  moves,
  pgnStatus,
  onCopyPgn,
  onDownloadPgn,
  onClose,
}) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef, { active:open, onEscape:onClose });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="records-modal-title"
        className="w-full max-w-sm rounded-2xl border border-slate-600 bg-slate-800 p-4 sm:p-5 shadow-2xl text-slate-100"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 id="records-modal-title" className="text-base font-bold text-white">
            기보 및 PGN 보관 ({moves.length}수)
          </h2>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            className="min-h-11 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold text-slate-200 whitespace-nowrap transition-colors"
          >
            닫기
          </button>
        </div>

        <div className="scroll-panel max-h-56 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs font-mono mb-3">
          <MoveHistory moves={moves} compact />
        </div>

        <PgnActions
          onCopy={onCopyPgn}
          onDownload={onDownloadPgn}
          status={pgnStatus}
          disabled={moves.length === 0}
        />

        <p className="mt-3 text-[0.7rem] leading-relaxed text-slate-400">
          3회 동일 국면 반복과 50수 규칙은 자동으로 무승부 처리됩니다.
        </p>
      </div>
    </div>
  );
}
