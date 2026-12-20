import { useState } from 'react';
import { TIME_OPTIONS } from '../chess/config.js';
import { AppHeader } from './AppHeader.jsx';
import { ChessBoard } from './ChessBoard.jsx';
import { GameOverBar, GameOverModal, MoveRecordsModal, PlayerCard, PromotionModal } from './GameUi.jsx';

export function TwoPlayerScreen({
  game,
  board,
  selectedSq,
  legalTargets,
  lastMove,
  kingCheckSq,
  promotion,
  isOver,
  timedOut,
  timeControl,
  whiteTime,
  blackTime,
  capturedByColor,
  materialAdvantage,
  boardView,
  boardFade,
  soundEnabled,
  onToggleSound,
  tip,
  moveSANs,
  pgnStatus,
  onSquareClick,
  onPromote,
  onCancelPromotion,
  onUndo,
  onReset,
  onFlip,
  onMenu,
  onReview,
  onCopyPgn,
  onDownloadPgn,
}) {
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [inspectedAtCount, setInspectedAtCount] = useState(-1);
  const inspectBoard = isOver && inspectedAtCount === moveSANs.length;

  const isCheck = game.isCheck() && !isOver;
  const isBlackTurn = game.turn() === 'b' && !isOver;
  const isWhiteTurn = game.turn() === 'w' && !isOver;
  const bottomColor = boardView;
  const topColor = bottomColor === 'w' ? 'b' : 'w';
  const whiteMaterial = materialAdvantage > 0 ? Math.round(materialAdvantage) : 0;
  const blackMaterial = materialAdvantage < 0 ? Math.round(-materialAdvantage) : 0;

  const cardFor = color => (color === 'w'
    ? {
        color:'w',
        time:whiteTime,
        timeControl,
        isActive:isWhiteTurn,
        inCheck:isCheck && isWhiteTurn,
        capturedTypes:capturedByColor.byWhite,
        advantage:whiteMaterial,
        isTimedOut:timedOut === 'w',
        slim:true,
      }
    : {
        color:'b',
        time:blackTime,
        timeControl,
        isActive:isBlackTurn,
        inCheck:isCheck && isBlackTurn,
        capturedTypes:capturedByColor.byBlack,
        advantage:blackMaterial,
        isTimedOut:timedOut === 'b',
        slim:true,
      });

  const moveBadgeText = moveSANs.length > 0 ? `기보 (${Math.ceil(moveSANs.length / 2)})` : '기보';

  function renderControls() {
    return (
      <>
        <button
          type="button"
          onClick={onUndo}
          disabled={moveSANs.length === 0 || isOver}
          className="min-h-11 px-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-bold text-xs sm:text-sm text-white whitespace-nowrap transition-all"
        >
          무르기
        </button>
        <button
          type="button"
          onClick={onFlip}
          disabled={boardFade}
          className="min-h-11 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-40 rounded-xl font-bold text-xs sm:text-sm text-slate-100 whitespace-nowrap transition-all"
        >
          판 뒤집기
        </button>
        <button
          type="button"
          onClick={() => setRecordsOpen(true)}
          className="min-h-11 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-bold text-xs sm:text-sm text-sky-300 whitespace-nowrap transition-all"
        >
          {moveBadgeText}
        </button>
        <button
          type="button"
          onClick={onReset}
          className="min-h-11 px-2 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold text-xs sm:text-sm text-white whitespace-nowrap transition-all"
        >
          새 게임
        </button>
      </>
    );
  }

  return (
    <div className="app-screen bg-slate-950 text-slate-100 flex flex-col">
      <AppHeader
        variant="game"
        onBack={onMenu}
        backLabel="메뉴"
        rightSlot={(
          <>
            {timeControl > 0 && (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-300 whitespace-nowrap">
                {TIME_OPTIONS.find(item => item.seconds === timeControl)?.label}
              </span>
            )}
            <button
              type="button"
              onClick={onToggleSound}
              className="min-h-11 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 whitespace-nowrap transition-colors"
              aria-pressed={soundEnabled}
            >
              소리 {soundEnabled ? '켬' : '끔'}
            </button>
            <span className="hidden sm:inline-block px-3 py-1 rounded-full text-xs font-bold bg-emerald-900/90 border border-emerald-700/60 text-emerald-200 whitespace-nowrap">
              2인용
            </span>
          </>
        )}
      />

      <main className="two-player-main safe-main flex-1 flex flex-col items-center justify-center gap-1.5 sm:gap-2 px-1.5 sm:px-3 py-1.5 sm:py-2.5 w-full mx-auto">
        <p className="sr-only" aria-live="polite">{tip}</p>

        <div className="two-player-board-only two-player-board-box flex flex-col gap-1.5 w-full mx-auto flex-none">
          <div className="two-player-portrait-card" style={{ transform:'rotate(180deg)' }}>
            <PlayerCard {...cardFor(topColor)} />
          </div>

          <div className="w-full transition-opacity duration-200 ease-in-out" style={{ opacity:boardFade ? 0 : 1 }}>
            <ChessBoard
              board={board}
              selectedSq={selectedSq}
              legalTargets={legalTargets}
              lastMove={lastMove}
              kingCheckSq={kingCheckSq}
              onSquareClick={onSquareClick}
              flipped={bottomColor === 'b'}
              rotateColor={topColor}
              boardLabel="2인용 대국 체스판"
              belowBoard={inspectBoard ? (
                <GameOverBar
                  game={game}
                  mode="human"
                  timedOut={timedOut}
                  onReopen={() => setInspectedAtCount(-1)}
                  onReview={onReview}
                  canReview={moveSANs.length > 0}
                />
              ) : null}
            >
              {promotion && (
                <PromotionModal
                  color={promotion.color}
                  rotated={promotion.color === topColor}
                  onSelect={onPromote}
                  onCancel={onCancelPromotion}
                />
              )}
              {isOver && !inspectBoard && (
                <GameOverModal
                  game={game}
                  mode="human"
                  timedOut={timedOut}
                  onReset={onReset}
                  onMenu={onMenu}
                  onReview={onReview}
                  onInspectBoard={() => setInspectedAtCount(moveSANs.length)}
                  canReview={moveSANs.length > 0}
                />
              )}
            </ChessBoard>
          </div>

          <div className="two-player-portrait-card">
            <PlayerCard {...cardFor(bottomColor)} />
          </div>

          <div className="two-player-portrait-controls grid grid-cols-4 gap-1.5 mt-0.5">
            {renderControls()}
          </div>
        </div>

        <aside className="two-player-side-tower hidden flex-col justify-between gap-3 shrink-0">
          <div style={{ transform:'rotate(180deg)' }}>
            <PlayerCard {...cardFor(topColor)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {renderControls()}
          </div>
          <PlayerCard {...cardFor(bottomColor)} />
        </aside>
      </main>

      <MoveRecordsModal
        open={recordsOpen}
        moves={moveSANs}
        pgnStatus={pgnStatus}
        onCopyPgn={onCopyPgn}
        onDownloadPgn={onDownloadPgn}
        onClose={() => setRecordsOpen(false)}
      />
    </div>
  );
}
