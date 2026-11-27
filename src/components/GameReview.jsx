import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { analyzeMoveChoice } from '../chess/engine.js';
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

export function GameReview({ moveSANs, mode, boardView = 'w', onBack, onMenu, backLabel = '결과 화면' }) {
  const [currentPly, setCurrentPly] = useState(moveSANs.length);
  const [entries, setEntries] = useState(() => Array(moveSANs.length).fill(null));
  const [progress, setProgress] = useState(0);
  const reviewGame = useMemo(() => replayGame(moveSANs, currentPly), [moveSANs, currentPly]);
  const board = useMemo(() => reviewGame.board(), [reviewGame]);
  const lastMove = useMemo(() => reviewGame.history({ verbose:true }).at(-1) ?? null, [reviewGame]);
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
      <header className="safe-header grid grid-cols-[auto_1fr_auto] items-start gap-2 px-3 sm:px-5 py-2 sm:py-3 border-b border-slate-800">
        <button onClick={onBack} className="min-h-11 px-2 text-slate-400 hover:text-white">← {backLabel}</button>
        <div className="text-center min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-sky-400">대국 복기</h1>
          <p className="text-xs text-slate-400">초록색은 실제 수, 노란색은 추천 후보수입니다</p>
        </div>
        <button onClick={onMenu} className="min-h-11 px-2 text-slate-400 hover:text-white">메뉴</button>
      </header>
      <main className="safe-main flex-1 w-full max-w-6xl mx-auto p-3 sm:p-5 flex flex-col lg:flex-row gap-4 items-start">
        <div className="ai-board w-full lg:w-[52%] mx-auto lg:mx-0">
          <ChessBoard
            board={board}
            selectedSq={null}
            legalTargets={new Set()}
            hint={recommended}
            lastMove={lastMove}
            kingCheckSq={null}
            onSquareClick={() => {}}
            flipped={boardView === 'b'}
            promotion={null}
            onPromote={() => {}}
            game={reviewGame}
            gameMode={mode}
            timedOut={null}
            isOver={false}
            onReset={() => {}}
            onMenu={onMenu}
            readOnly
            boardLabel={`대국 복기 ${currentPly}수째 위치`}
          />
        </div>
        <section className="w-full lg:flex-1 flex flex-col gap-3">
          <div className="rounded-2xl border border-slate-700 bg-slate-800 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span>경량 분석 진행</span>
              <span>{progress}/{moveSANs.length}수</span>
            </div>
            <div className="h-2 rounded-full bg-slate-700 overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax={moveSANs.length} aria-valuenow={progress}>
              <div className="h-full bg-sky-500 transition-all" style={{ width:`${moveSANs.length ? (progress / moveSANs.length) * 100 : 100}%` }} />
            </div>
          </div>

          <div aria-live="polite" className={`min-h-36 rounded-2xl border p-4 ${currentStyle?.badge ?? 'bg-slate-900 border-slate-700'}`}>
            {currentPly === 0 ? (
              <>
                <p className="font-bold text-slate-200">대국 시작 위치</p>
                <p className="text-sm text-slate-400 mt-2">다음 수 버튼을 눌러 수순별 설명을 확인하세요.</p>
              </>
            ) : selectedEntry ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p className={`font-bold ${currentStyle.color}`}>{moveNumber}수 · {moveSide} · {selectedEntry.label}</p>
                  <span className="font-mono text-sm text-white">{selectedEntry.played.san}</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-200 mt-3">{selectedEntry.message}</p>
                {selectedEntry.details?.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-300">
                    {selectedEntry.details.map(detail => <li key={detail}>· {detail}</li>)}
                  </ul>
                )}
                {recommended && <p className="text-xs text-yellow-300 mt-3">추천 후보수: {recommended.san}</p>}
              </>
            ) : (
              <>
                <p className="font-bold text-sky-300">이 수를 분석하고 있습니다.</p>
                <p className="text-sm text-slate-400 mt-2">잠시 후 실수 여부와 추천 후보수가 표시됩니다.</p>
              </>
            )}
          </div>

          <div className="grid grid-cols-5 gap-2">
            <button onClick={() => setCurrentPly(0)} disabled={currentPly === 0} className="min-h-11 rounded-xl bg-slate-800 disabled:opacity-40" aria-label="처음 위치">처음</button>
            <button onClick={() => setCurrentPly(value => Math.max(0, value - 1))} disabled={currentPly === 0} className="min-h-11 rounded-xl bg-slate-700 disabled:opacity-40" aria-label="이전 수">이전</button>
            <span className="min-h-11 rounded-xl bg-slate-900 flex items-center justify-center text-sm font-bold">{currentPly}/{moveSANs.length}</span>
            <button onClick={() => setCurrentPly(value => Math.min(moveSANs.length, value + 1))} disabled={currentPly === moveSANs.length} className="min-h-11 rounded-xl bg-slate-700 disabled:opacity-40" aria-label="다음 수">다음</button>
            <button onClick={() => setCurrentPly(moveSANs.length)} disabled={currentPly === moveSANs.length} className="min-h-11 rounded-xl bg-slate-800 disabled:opacity-40" aria-label="마지막 위치">마지막</button>
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-3">
            <p className="text-xs font-bold text-slate-400 mb-2">분석 요약</p>
            <div className="grid grid-cols-5 gap-1 text-center text-xs">
              {Object.entries(REVIEW_STYLE).map(([key, style]) => (
                <div key={key} className="rounded-lg bg-slate-800 p-2">
                  <span className={`block font-bold ${style.color}`}>{summary[key]}</span>
                  <span className="text-slate-500">{style.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-800 p-3 max-h-48 overflow-y-auto" aria-label="복기 수순 목록">
            <div className="grid grid-cols-2 gap-2">
              {moveSANs.map((san, index) => {
                const entry = entries[index];
                const style = entry ? REVIEW_STYLE[entry.severity] : null;
                return (
                  <button key={`${san}-${index}`} onClick={() => setCurrentPly(index + 1)} className={`min-h-10 rounded-lg px-3 text-left text-sm ${currentPly === index + 1 ? 'ring-2 ring-sky-400 bg-slate-700' : 'bg-slate-900'}`}>
                    <span className="text-slate-500 mr-2">{Math.ceil((index + 1) / 2)}{index % 2 === 0 ? '.' : '...'}</span>
                    <span className="font-mono text-white">{san}</span>
                    <span className={`float-right text-xs ${style?.color ?? 'text-slate-600'}`}>{entry?.label ?? '분석 중'}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[0.7rem] leading-relaxed text-slate-500">복기 평가는 기기 안에서 빠르게 계산하는 학습용 참고 결과이며, 대용량 외부 엔진이나 클라우드를 사용하지 않습니다.</p>
        </section>
      </main>
    </div>
  );
}
