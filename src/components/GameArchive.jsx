import { DIFFICULTIES, TIME_OPTIONS } from '../chess/config.js';
import { AppHeader } from './AppHeader.jsx';

function formatEndedAt(timestamp) {
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      month:'numeric',
      day:'numeric',
      hour:'2-digit',
      minute:'2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '날짜 정보 없음';
  }
}

function gameSetting(game) {
  if (game.mode === 'ai') {
    return `1인용 · ${DIFFICULTIES.find(item => item.id === game.difficulty)?.label ?? '중급'}`;
  }
  return `2인용 · ${TIME_OPTIONS.find(item => item.seconds === game.timeControl)?.label ?? '무제한'}`;
}

export function GameArchive({ games, onReview, onClear, onBack }) {
  const newestFirst = [...games].reverse();

  return (
    <div className="app-screen safe-page bg-slate-950 text-slate-100 flex flex-col items-center px-4 py-5 sm:p-8">
      <AppHeader
        title="최근 대국"
        subtitle="이 기기에 최근 20경기까지만 보관합니다"
        titleColor="text-sky-400"
        onBack={onBack}
        maxWidthClass="max-w-3xl"
        rightSlot={games.length > 0 ? (
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 px-3 -mr-2 rounded-xl text-xs font-bold text-rose-300 hover:text-rose-200 hover:bg-rose-950/40 whitespace-nowrap shrink-0 transition-colors"
          >
            전체 삭제
          </button>
        ) : null}
      />

      {newestFirst.length === 0 ? (
        <div className="w-full max-w-3xl rounded-2xl border border-slate-700 bg-slate-900 p-8 text-center">
          <p className="font-bold text-slate-200">아직 보관된 대국이 없습니다.</p>
          <p className="text-sm text-slate-400 mt-2">대국이 끝나면 기보가 자동으로 여기에 보관됩니다.</p>
        </div>
      ) : (
        <div className="w-full max-w-3xl grid gap-3">
          {newestFirst.map(game => (
            <article
              key={game.id}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="font-bold text-white">{game.result}</h2>
                  <span className="text-xs text-slate-400">{formatEndedAt(game.endedAt)}</span>
                </div>
                <p className="text-sm text-slate-300 mt-1">
                  {gameSetting(game)} · {Math.ceil(game.moveSANs.length / 2)}수
                </p>
              </div>
              <button
                type="button"
                onClick={() => onReview(game)}
                className="shrink-0 min-h-11 px-4 rounded-xl bg-sky-700 hover:bg-sky-600 font-bold text-sm text-white whitespace-nowrap transition-colors"
              >
                다시 복기
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
