import { useState } from 'react';
import { DESCRIPTIONS, DIFFICULTIES, NAMES_KO } from '../chess/config.js';
import { AppHeader } from './AppHeader.jsx';
import { ChessBoard } from './ChessBoard.jsx';
import { ChessPieceSvg } from './ChessPieceSvg.jsx';
import { GameOverBar, GameOverModal, PgnActions, PromotionModal, StatusBanner } from './GameUi.jsx';
import { MoveHistory } from './MoveHistory.jsx';

export function AiGameScreen({
  game,
  board,
  selectedSq,
  selectedPiece,
  legalTargets,
  hint,
  hintBusy,
  lastMove,
  kingCheckSq,
  promotion,
  isOver,
  aiThinking,
  difficulty,
  soundEnabled,
  onToggleSound,
  tip,
  commentary,
  userFeedback,
  moveSANs,
  pgnStatus,
  onSquareClick,
  onPromote,
  onCancelPromotion,
  onHint,
  onUndo,
  onReset,
  onMenu,
  onReview,
  onCopyPgn,
  onDownloadPgn,
}) {
  const [showRecords, setShowRecords] = useState(false);
  const [inspectedAtCount, setInspectedAtCount] = useState(-1);
  const inspectBoard = isOver && inspectedAtCount === moveSANs.length;
  const difficultyInfo = DIFFICULTIES.find(item => item.id === difficulty);

  return (
    <div className="app-screen bg-slate-950 text-slate-100 flex flex-col">
      <AppHeader
        variant="game"
        onBack={onMenu}
        backLabel="메뉴"
        rightSlot={(
          <>
            {aiThinking && <span className="text-xs font-semibold text-sky-300 animate-pulse whitespace-nowrap">AI 생각 중...</span>}
            {difficultyInfo && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 border border-slate-700 text-slate-200 whitespace-nowrap">
                {difficultyInfo.icon} {difficultyInfo.label}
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
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-900/90 border border-sky-700/60 text-sky-200 whitespace-nowrap">
              AI 연습
            </span>
          </>
        )}
      />
      <main className="safe-main flex-1 w-full max-w-5xl mx-auto px-3 py-3 sm:py-4 flex flex-col md:flex-row gap-4 items-start">
        <p className="sr-only" aria-live="polite">
          {aiThinking ? 'AI가 다음 수를 계산하고 있습니다.' : tip || commentary || userFeedback}
        </p>

        <div className="ai-board w-full md:w-[52%] lg:max-w-[520px] flex-shrink-0 mx-auto md:mx-0">
          <ChessBoard
            board={board}
            selectedSq={selectedSq}
            legalTargets={legalTargets}
            hint={hint}
            lastMove={lastMove}
            kingCheckSq={kingCheckSq}
            onSquareClick={onSquareClick}
            boardLabel="AI 연습 체스판"
            belowBoard={inspectBoard ? (
              <GameOverBar
                game={game}
                mode="ai"
                timedOut={null}
                onReopen={() => setInspectedAtCount(-1)}
                onReview={onReview}
                canReview={moveSANs.length > 0}
              />
            ) : null}
          >
            {promotion && (
              <PromotionModal
                color={promotion.color}
                onSelect={onPromote}
                onCancel={onCancelPromotion}
              />
            )}
            {isOver && !inspectBoard && (
              <GameOverModal
                game={game}
                mode="ai"
                timedOut={null}
                onReset={onReset}
                onMenu={onMenu}
                onReview={onReview}
                onInspectBoard={() => setInspectedAtCount(moveSANs.length)}
                canReview={moveSANs.length > 0}
              />
            )}
          </ChessBoard>
        </div>

        <div className="w-full md:flex-1 flex flex-col gap-3 min-w-0">
          <StatusBanner tip={tip} isCheck={game.isCheck() && !isOver} />

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onHint}
              disabled={game.turn() !== 'w' || aiThinking || isOver || hintBusy}
              className="min-h-12 px-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-bold text-sm text-white whitespace-nowrap transition-all"
            >
              {hintBusy ? '계산 중...' : '힌트'}
            </button>
            <button
              type="button"
              onClick={onUndo}
              disabled={moveSANs.length === 0 || aiThinking || game.turn() === 'b' || isOver}
              className="min-h-12 px-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-bold text-sm text-white whitespace-nowrap transition-all"
            >
              무르기
            </button>
            <button
              type="button"
              onClick={onReset}
              className="min-h-12 px-2 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold text-sm text-white whitespace-nowrap transition-all"
            >
              새 게임
            </button>
          </div>

          {commentary && (
            <div className="bg-slate-900 rounded-xl px-4 py-3 border border-sky-500/35">
              <p className="text-xs font-semibold text-sky-400 mb-1">AI 수 설명</p>
              <p className="text-sm text-sky-100 leading-relaxed">{commentary}</p>
            </div>
          )}

          {userFeedback && (
            <div aria-live="polite" className="bg-emerald-950/50 rounded-xl px-4 py-3 border border-emerald-500/35">
              <p className="text-xs font-semibold text-emerald-400 mb-1">내 수 피드백</p>
              <p className="text-sm text-emerald-100 leading-relaxed">{userFeedback}</p>
            </div>
          )}

          <div className="bg-slate-800 rounded-xl px-4 py-3 border border-slate-700 min-h-[76px] flex flex-col justify-center">
            {selectedPiece ? (
              <>
                <div className="flex items-center gap-2 mb-1">
                  <ChessPieceSvg type={selectedPiece.type} color={selectedPiece.color} className="w-7 h-7" />
                  <span className="font-bold text-sky-300">{NAMES_KO[selectedPiece.type]}</span>
                  <span className="text-xs text-slate-400">({selectedPiece.color === 'w' ? '백' : '흑'})</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{DESCRIPTIONS[selectedPiece.type]}</p>
              </>
            ) : (
              <p className="text-xs text-slate-400 text-center">기물을 누르면 이동 규칙이 표시됩니다</p>
            )}
          </div>

          <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
            <button
              type="button"
              onClick={() => setShowRecords(value => !value)}
              aria-expanded={showRecords}
              className="md:hidden w-full min-h-11 flex items-center justify-between text-xs font-semibold text-slate-200"
            >
              <span>기보 및 PGN 보관 ({moveSANs.length}수)</span>
              <span>{showRecords ? '접기 ▲' : '열기 ▼'}</span>
            </button>
            <p className="hidden md:block text-xs font-semibold text-slate-300 mb-2">기보 ({moveSANs.length}수)</p>
            <div className={`${showRecords ? 'block mt-2' : 'hidden'} md:block`}>
              <div className="scroll-panel max-h-36 md:max-h-48 overflow-y-auto text-xs font-mono mb-3 md:mb-0">
                <MoveHistory moves={moveSANs} />
              </div>
              <div className="md:hidden mt-3">
                <PgnActions
                  onCopy={onCopyPgn}
                  onDownload={onDownloadPgn}
                  status={pgnStatus}
                  disabled={moveSANs.length === 0}
                />
              </div>
            </div>
          </div>

          <div className="hidden md:block">
            <PgnActions
              onCopy={onCopyPgn}
              onDownload={onDownloadPgn}
              status={pgnStatus}
              disabled={moveSANs.length === 0}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
