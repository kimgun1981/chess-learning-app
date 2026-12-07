import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { FILES } from '../chess/config.js';
import { analyzeMoveChoice } from '../chess/engine.js';
import { AppHeader } from './AppHeader.jsx';
import { ChessBoard } from './ChessBoard.jsx';

const REVIEW_STYLE = {
  best: { label:'최선의 수', color:'text-emerald-300', badge:'bg-emerald-950 border-emerald-600' },
  good: { label:'좋은 수', color:'text-sky-300', badge:'bg-sky-950 border-sky-600' },
  inaccuracy: { label:'아쉬운 수', color:'text-amber-300', badge:'bg-amber-950 border-amber-600' },
  mistake: { label:'실수', color:'text-orange-300', badge:'bg-orange-950 border-orange-600' },
  blunder: { label:'큰 실수', color:'text-rose-300', badge:'bg-rose-950 border-rose-600' },
};

function replayGame(moveSANs, ply) {
  const game = new Chess();
  for (let index = 0; index < ply; index += 1) game.move(moveSANs[index]);
  return game;
}

export function GameReview({ moveSANs, boardView = 'w', onBack, onMenu, backLabel = '결과 화면' }) {
  const [currentPly, setCurrentPly] = useState(moveSANs.length);
  const [entries, setEntries] = useState(() => Array(moveSANs.length).fill(null));
  const [progress, setProgress] = useState(0);

  const reviewGame = useMemo(() => replayGame(moveSANs, currentPly), [moveSANs, currentPly]);
  const board = useMemo(() => reviewGame.board(), [reviewGame]);
  const lastMove = useMemo(() => reviewGame.history({ verbose:true }).at(-1) ?? null, [reviewGame]);
  const kingCheckSq = useMemo(() => {
    if (!reviewGame.isCheck()) return null;
    for (let row = 0; row < 8; row += 1) {
      for (let column = 0; column < 8; column += 1) {
        const piece = board[row][column];
        if (piece?.type === 'k' && piece.color === reviewGame.turn()) return `${FILES[column]}${8 - row}`;
      }
    }
    return null;
  }, [reviewGame, board]);

  const selectedEntry = currentPly > 0 ? entries[currentPly - 1] : null;
  const recommended = selectedEntry && selectedEntry.played.san !== selectedEntry.recommended.san
    ? selectedEntry.recommended
    : null;
  const summary = useMemo(() => entries.reduce((counts, entry) => {
    if (entry) counts[entry.severity] += 1;
    return counts;
  }, { best:0, good:0, inaccuracy:0, mistake:0, blunder:0 }), [entries]);

  useEffect(() => {
    let cancelled = false;

    async function analyzeGame() {
      const replay = new Chess();
      for (let index = 0; index < moveSANs.length; index += 1) {
        await new Promise(resolve => window.setTimeout(resolve, 0));
        if (cancelled) return;
        const legalMoveCount = replay.moves().length;
        const entry = analyzeMoveChoice(replay, moveSANs[index], {
          timeMs:legalMoveCount <= 18 ? 90 : 65,
          maxDepth:legalMoveCount <= 14 ? 3 : 2,
        });
        replay.move(moveSANs[index]);
        if (cancelled) return;
        setEntries(previous => {
          const next = [...previous];
          next[index] = entry ? { ...entry, ply:index + 1 } : null;
          return next;
        });
        setProgress(index + 1);
      }
    }

    analyzeGame();
    return () => { cancelled = true; };
  }, [moveSANs]);

  const currentStyle = selectedEntry ? REVIEW_STYLE[selectedEntry.severity] : null;
  const moveNumber = currentPly > 0 ? Math.ceil(currentPly / 2) : 0;
  const moveSide = currentPly % 2 === 1 ? '백' : '흑';

  return (
    <div className="app-screen bg-slate-950 text-slate-100 flex flex-col">
      <AppHeader
        variant="bar"
        onBack={onBack}
        backLabel={backLabel}
        title="대국 복기"
        subtitle="초록 실선은 실제 수, 노란 점선은 추천 수입니다"
        titleColor="text-sky-400"
        rightSlot={(
          <button
            type="button"
            onClick={onMenu}
            className="min-h-11 px-3 -mr-1 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 whitespace-nowrap shrink-0 transition-colors"
          >
            메뉴
          </button>
        )}
      />

      <main className="safe-main flex-1 w-full max-w-6xl mx-auto p-3 sm:p-5 flex flex-col lg:flex-row gap-4 items-start">
        <div className="ai-board w-full lg:w-[52%] mx-auto lg:mx-0">
          <ChessBoard
            board={board}
            hint={recommended}
            lastMove={lastMove}
            kingCheckSq={kingCheckSq}
            flipped={boardView === 'b'}
            readOnly
            boardLabel={`대국 복기 ${currentPly}수째 위치`}
          />
          <div className="mt-3 grid grid-cols-5 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCurrentPly(0)}
              disabled={currentPly === 0}
              className="min-h-11 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
              aria-label="처음 위치"
            >
              처음
            </button>
            <button
              type="button"
              onClick={() => setCurrentPly(value => Math.max(0, value - 1))}
              disabled={currentPly === 0}
              className="min-h-11 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
              aria-label="이전 수"
            >
              이전
            </button>
            <span className="min-h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-xs sm:text-sm font-mono font-bold whitespace-nowrap">
              {currentPly}/{moveSANs.length}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPly(value => Math.min(moveSANs.length, value + 1))}
              disabled={currentPly === moveSANs.length}
              className="min-h-11 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
              aria-label="다음 수"
            >
              다음
            </button>
            <button
              type="button"
              onClick={() => setCurrentPly(moveSANs.length)}
              disabled={currentPly === moveSANs.length}
              className="min-h-11 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
              aria-label="마지막 위치"
            >
              마지막
            </button>
          </div>
        </div>

        <section className="w-full lg:flex-1 flex flex-col gap-3 min-w-0">
          <div className="rounded-2xl border border-slate-700 bg-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
              <span>경량 분석 진행</span>
              <span className="font-mono">{progress}/{moveSANs.length}수</span>
            </div>
            <div
              className="h-2 rounded-full bg-slate-700 overflow-hidden"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax={moveSANs.length}
              aria-valuenow={progress}
            >
              <div
                className="h-full bg-sky-500 transition-all"
                style={{ width:`${moveSANs.length ? (progress / moveSANs.length) * 100 : 100}%` }}
              />
            </div>
          </div>

          <div aria-live="polite" className={`min-h-36 rounded-2xl border p-4 ${currentStyle?.badge ?? 'bg-slate-900 border-slate-700'}`}>
            {currentPly === 0 ? (
              <>
                <p className="font-bold text-slate-200">대국 시작 위치</p>
                <p className="text-sm text-slate-300 mt-2">다음 수 버튼을 눌러 수순별 설명을 확인하세요.</p>
              </>
            ) : selectedEntry ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p className={`font-bold ${currentStyle.color}`}>
                    {moveNumber}수 · {moveSide} · {selectedEntry.label}
                  </p>
                  <span className="font-mono text-sm font-bold text-white">{selectedEntry.played.san}</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-100 mt-3">{selectedEntry.message}</p>
                {selectedEntry.details?.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-white/15 pt-3 text-xs leading-relaxed text-slate-200">
                    {selectedEntry.details.map(detail => <li key={detail}>· {detail}</li>)}
                  </ul>
                )}
                {recommended && <p className="text-xs font-semibold text-yellow-300 mt-3">추천 후보수: {recommended.san}</p>}
              </>
            ) : (
              <>
                <p className="font-bold text-sky-300">이 수를 분석하고 있습니다.</p>
                <p className="text-sm text-slate-300 mt-2">잠시 후 실수 여부와 추천 후보수가 표시됩니다.</p>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-3">
            <p className="text-xs font-bold text-slate-300 mb-2">분석 요약</p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 text-center text-xs">
              {Object.entries(REVIEW_STYLE).map(([key, style]) => (
                <div key={key} className="rounded-xl bg-slate-800 px-2 py-2.5">
                  <span className={`block text-sm font-bold ${style.color}`}>{summary[key]}</span>
                  <span className="text-slate-300 whitespace-nowrap">{style.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="scroll-panel rounded-2xl border border-slate-700 bg-slate-800 p-3 max-h-52 overflow-y-auto" aria-label="복기 수순 목록">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {moveSANs.map((san, index) => {
                const entry = entries[index];
                const style = entry ? REVIEW_STYLE[entry.severity] : null;
                return (
                  <button
                    key={`${san}-${index}`}
                    type="button"
                    onClick={() => setCurrentPly(index + 1)}
                    className={`min-h-11 rounded-xl px-3 flex items-center justify-between gap-2 text-left text-sm transition-colors ${
                      currentPly === index + 1 ? 'ring-2 ring-sky-400 bg-slate-700' : 'bg-slate-900 hover:bg-slate-900/70'
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className="text-slate-400 mr-1.5 font-mono">
                        {Math.ceil((index + 1) / 2)}{index % 2 === 0 ? '.' : '...'}
                      </span>
                      <span className="font-mono font-semibold text-white">{san}</span>
                    </span>
                    <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${style?.color ?? 'text-slate-400'}`}>
                      {entry?.label ?? '분석 중'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[0.72rem] leading-relaxed text-slate-400">
            복기 평가는 기기 안에서 빠르게 계산하는 학습용 참고 결과이며, 대용량 외부 엔진이나 클라우드를 사용하지 않습니다.
          </p>
        </section>
      </main>
    </div>
  );
}
