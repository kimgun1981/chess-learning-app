import { BRAND_PAWN } from '../chess/config.js';

export function AppHeader({
  variant = 'page',
  onBack,
  backLabel = '메뉴',
  title,
  titleColor = 'text-sky-400',
  subtitle,
  rightSlot = null,
  maxWidthClass = 'max-w-3xl',
}) {
  if (variant === 'game') {
    return (
      <header className="safe-header flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-11 px-3 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-200 hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              ← {backLabel}
            </button>
          )}
          <h1 className="text-base sm:text-lg font-bold text-emerald-400 whitespace-nowrap truncate">
            <span className="mr-1 select-none" aria-hidden="true">{BRAND_PAWN}</span>
            체스 교실
          </h1>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {rightSlot}
        </div>
      </header>
    );
  }

  if (variant === 'bar') {
    return (
      <header className="safe-header grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-5 py-2 border-b border-slate-800 flex-shrink-0">
        <div className="justify-self-start">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-11 px-3 -ml-1 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 whitespace-nowrap shrink-0 transition-colors"
            >
              ← {backLabel}
            </button>
          )}
        </div>
        <div className="text-center min-w-0">
          <h1 className={`text-base sm:text-xl font-bold ${titleColor}`}>{title}</h1>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        <div className="justify-self-end flex items-center gap-1.5">
          {rightSlot}
        </div>
      </header>
    );
  }

  return (
    <header className={`w-full ${maxWidthClass} grid grid-cols-[1fr_auto_1fr] items-center gap-2 mb-5`}>
      <div className="justify-self-start">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 px-3 -ml-2 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 whitespace-nowrap shrink-0 transition-colors"
          >
            ← {backLabel}
          </button>
        )}
      </div>
      <div className="text-center min-w-0">
        <h1 className={`text-2xl sm:text-3xl font-bold ${titleColor}`}>{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-slate-400 mt-1">{subtitle}</p>}
      </div>
      <div className="justify-self-end flex items-center gap-1.5">
        {rightSlot}
      </div>
    </header>
  );
}
