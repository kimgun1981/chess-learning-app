import { FILES, NAMES_KO, PIECE_CLASS, pieceGlyph } from '../chess/config.js';

const EMPTY_TARGETS = new Set();

export function ChessBoard({
  board,
  selectedSq = null,
  legalTargets = EMPTY_TARGETS,
  hint = null,
  lastMove = null,
  kingCheckSq = null,
  onSquareClick,
  flipped = false,
  rotateColor = null,
  readOnly = false,
  boardLabel = '체스판',
  children = null,
}) {
  const displayedRanks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const displayedFiles = flipped ? [...FILES].reverse() : FILES;

  return (
    <div className="relative w-full aspect-square">
      <div
        role="grid"
        aria-label={boardLabel}
        className="chess-board-grid grid grid-cols-8 grid-rows-8 w-full h-full rounded-xl overflow-hidden border-4 border-slate-700 shadow-2xl"
      >
        {displayedRanks.map((rank, rowIndex) => displayedFiles.map((file, columnIndex) => {
          const square = `${file}${rank}`;
          const piece = board[8 - rank][FILES.indexOf(file)];
          const isSelected = selectedSq === square;
          const isTarget = legalTargets.has(square);
          const isCaptureTarget = isTarget && Boolean(piece);
          const isHint = hint?.from === square || hint?.to === square;
          const isLastMove = lastMove?.from === square || lastMove?.to === square;
          const isCheck = kingCheckSq === square;
          const isLight = (rowIndex + columnIndex) % 2 === 0;
          const coordColor = isLight ? 'board-coord-light' : 'board-coord-dark';

          let ring = '';
          if (isCheck) ring = 'ring-4 ring-inset ring-red-500 bg-red-400/30';
          else if (isSelected) ring = 'ring-4 ring-inset ring-sky-400 bg-sky-300/20';

          const stateLabel = [
            isSelected ? '선택됨' : '',
            isCaptureTarget ? '잡기 가능' : isTarget ? '이동 가능' : '',
            isLastMove ? '방금 이동한 칸' : '',
            isHint ? '추천 후보수' : '',
            isCheck ? '체크받은 킹' : '',
          ].filter(Boolean).join(', ');

          return (
            <button
              key={square}
              type="button"
              onClick={() => { if (!readOnly && onSquareClick) onSquareClick(square); }}
              aria-label={`${square} ${piece ? `${piece.color === 'w' ? '백' : '흑'} ${NAMES_KO[piece.type]}` : '빈 칸'}${stateLabel ? `, ${stateLabel}` : ''}`}
              aria-pressed={isSelected}
              data-last-move={isLastMove || undefined}
              data-hint={isHint || undefined}
              aria-disabled={readOnly || undefined}
              tabIndex={readOnly ? -1 : 0}
              className={`board-square ${isLight ? 'light-square' : 'dark-square'} relative flex items-center justify-center h-full ${ring} ${readOnly ? '' : 'hover:brightness-105'} transition-all`}
            >
              {columnIndex === 0 && (
                <span aria-hidden="true" className={`board-coord ${coordColor} absolute top-0.5 left-1 font-mono font-bold select-none pointer-events-none`}>
                  {rank}
                </span>
              )}
              {rowIndex === 7 && (
                <span aria-hidden="true" className={`board-coord ${coordColor} absolute bottom-0.5 right-1 font-mono font-bold select-none pointer-events-none`}>
                  {file}
                </span>
              )}
              {rotateColor && rowIndex === 0 && (
                <span
                  aria-hidden="true"
                  style={{ transform:'rotate(180deg)' }}
                  className={`board-coord ${coordColor} absolute top-0.5 right-1 font-mono font-bold select-none pointer-events-none`}
                >
                  {file}
                </span>
              )}
              {rotateColor && columnIndex === 7 && (
                <span
                  aria-hidden="true"
                  style={{ transform:'rotate(180deg)' }}
                  className={`board-coord ${coordColor} absolute bottom-0.5 left-1 font-mono font-bold select-none pointer-events-none`}
                >
                  {rank}
                </span>
              )}
              {piece && (
                <span
                  style={piece.color === rotateColor ? { transform:'rotate(180deg)' } : undefined}
                  className={`chess-piece ${PIECE_CLASS[piece.color]} select-none`}
                >
                  {pieceGlyph(piece)}
                </span>
              )}
              {isTarget && !piece && (
                <span className="absolute w-[26%] h-[26%] rounded-full bg-sky-500/80 shadow-[0_0_8px_rgba(14,165,233,0.75)] pointer-events-none" />
              )}
              {isCaptureTarget && (
                <span className="absolute inset-[7%] rounded-full border-[3.5px] border-sky-400/90 shadow-[0_0_8px_rgba(56,189,248,0.65)] pointer-events-none" />
              )}
            </button>
          );
        }))}
      </div>
      {children}
    </div>
  );
}
