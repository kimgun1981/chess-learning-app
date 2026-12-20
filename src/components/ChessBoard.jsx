import { useEffect, useRef, useState } from 'react';
import { FILES, NAMES_KO } from '../chess/config.js';
import { ChessPieceSvg } from './ChessPieceSvg.jsx';

const EMPTY_TARGETS = new Set();

function squareCenter(square, flipped) {
  if (!square || square.length < 2) return null;
  const fileIndex = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  if (fileIndex < 0 || !Number.isInteger(rank) || rank < 1 || rank > 8) return null;
  const col = flipped ? 7 - fileIndex : fileIndex;
  const row = flipped ? rank - 1 : 8 - rank;
  return { x:col * 100 + 50, y:row * 100 + 50 };
}

function buildArrowGeometry(hint, flipped) {
  if (!hint?.from || !hint?.to) return null;
  const fromPt = squareCenter(hint.from, flipped);
  const toPt = squareCenter(hint.to, flipped);
  if (!fromPt || !toPt) return null;
  const dx = toPt.x - fromPt.x;
  const dy = toPt.y - fromPt.y;
  const length = Math.hypot(dx, dy);
  if (length < 10) return null;

  const ux = dx / length;
  const uy = dy / length;
  const px = -uy;
  const py = ux;

  const sx = fromPt.x + ux * 20;
  const sy = fromPt.y + uy * 20;
  const tx = toPt.x - ux * 12;
  const ty = toPt.y - uy * 12;
  const bx = tx - ux * 30;
  const by = ty - uy * 30;
  const ex = bx + ux * 5;
  const ey = by + uy * 5;
  const headPoints = `${tx},${ty} ${bx + px * 21},${by + py * 21} ${bx - px * 21},${by - py * 21}`;

  return { fromPt, sx, sy, ex, ey, headPoints };
}

export function ChessBoard({
  board,
  selectedSq = null,
  legalTargets = EMPTY_TARGETS,
  hint = null,
  lastMove = null,
  kingCheckSq = null,
  wrongSq = null,
  onSquareClick,
  flipped = false,
  rotateColor = null,
  readOnly = false,
  boardLabel = '체스판',
  belowBoard = null,
  children = null,
}) {
  const displayedRanks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const displayedFiles = flipped ? [...FILES].reverse() : FILES;

  const [focusedSq, setFocusedSq] = useState('e2');
  const [dragVisual, setDragVisual] = useState(null);

  const gridRef = useRef(null);
  const squareRefs = useRef({});
  const dragSessionRef = useRef(null);
  const suppressClickUntilRef = useRef(0);
  const onSquareClickRef = useRef(onSquareClick);
  const selectedSqRef = useRef(selectedSq);
  const flippedRef = useRef(flipped);

  useEffect(() => {
    onSquareClickRef.current = onSquareClick;
    selectedSqRef.current = selectedSq;
    flippedRef.current = flipped;
  }, [onSquareClick, selectedSq, flipped]);

  useEffect(() => {
    function squareAtPoint(clientX, clientY) {
      const grid = gridRef.current;
      if (!grid) return null;
      const rect = grid.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX >= rect.right ||
        clientY < rect.top ||
        clientY >= rect.bottom ||
        rect.width <= 0 ||
        rect.height <= 0
      ) {
        return null;
      }
      const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
      const files = flippedRef.current ? [...FILES].reverse() : FILES;
      const ranks = flippedRef.current ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
      return `${files[col]}${ranks[row]}`;
    }

    function handlePointerMove(event) {
      const session = dragSessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;
      const moved = Math.hypot(event.clientX - session.startX, event.clientY - session.startY);
      if (!session.dragging && moved < 6) return;

      if (!session.dragging) {
        session.dragging = true;
        if (selectedSqRef.current !== session.from) {
          onSquareClickRef.current?.(session.from);
        }
      }

      const hoverSq = squareAtPoint(event.clientX, event.clientY);
      setDragVisual({
        from:session.from,
        piece:session.piece,
        x:event.clientX,
        y:event.clientY,
        size:session.size,
        hoverSq,
      });
    }

    function handlePointerEnd(event) {
      const session = dragSessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;
      dragSessionRef.current = null;

      if (session.dragging) {
        suppressClickUntilRef.current = Date.now() + 260;
        const dropSq = event.type === 'pointercancel'
          ? null
          : squareAtPoint(event.clientX, event.clientY);
        setDragVisual(null);
        if (dropSq && dropSq !== session.from) {
          onSquareClickRef.current?.(dropSq);
        }
      } else {
        setDragVisual(null);
      }
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  const activeFocusSq = selectedSq || focusedSq || 'e2';
  const arrow = buildArrowGeometry(hint, flipped);

  function handlePointerDown(event, square, piece) {
    if (readOnly || !onSquareClick || !piece) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (selectedSq && legalTargets.has(square)) return;

    const gridRect = gridRef.current?.getBoundingClientRect();
    const squareSize = gridRect ? gridRect.width / 8 : 56;
    dragSessionRef.current = {
      pointerId:event.pointerId,
      from:square,
      piece,
      startX:event.clientX,
      startY:event.clientY,
      size:squareSize,
      dragging:false,
    };
  }

  function handleClick(square) {
    if (readOnly || !onSquareClick) return;
    if (Date.now() < suppressClickUntilRef.current) return;
    setFocusedSq(square);
    onSquareClick(square);
  }

  function handleKeyDown(event, rowIndex, columnIndex) {
    if (readOnly) return;
    let nextRow = rowIndex;
    let nextCol = columnIndex;

    if (event.key === 'ArrowUp') nextRow = Math.max(0, rowIndex - 1);
    else if (event.key === 'ArrowDown') nextRow = Math.min(7, rowIndex + 1);
    else if (event.key === 'ArrowLeft') nextCol = Math.max(0, columnIndex - 1);
    else if (event.key === 'ArrowRight') nextCol = Math.min(7, columnIndex + 1);
    else if (event.key === 'Home') nextCol = 0;
    else if (event.key === 'End') nextCol = 7;
    else return;

    event.preventDefault();
    const nextSquare = `${displayedFiles[nextCol]}${displayedRanks[nextRow]}`;
    setFocusedSq(nextSquare);
    squareRefs.current[nextSquare]?.focus();
  }

  return (
    <div className="w-full">
      <div className="relative w-full aspect-square">
        <div
          ref={gridRef}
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
          const isWrong = wrongSq === square;
          const isDragOrigin = dragVisual?.from === square;
          const isDragHover = dragVisual?.hoverSq === square && dragVisual.hoverSq !== dragVisual.from;
          const isLight = (rowIndex + columnIndex) % 2 === 0;
          const coordColor = isLight ? 'board-coord-light' : 'board-coord-dark';

          let ring = '';
          if (isCheck) ring = 'ring-4 ring-inset ring-red-500 bg-red-400/30';
          else if (isWrong) ring = 'ring-4 ring-inset ring-amber-500 bg-amber-400/30';
          else if (isSelected) ring = 'ring-4 ring-inset ring-sky-400 bg-sky-300/20';
          else if (isDragHover && isTarget) ring = 'ring-4 ring-inset ring-sky-300 bg-sky-300/25';

          const stateLabel = [
            isSelected ? '선택됨' : '',
            isCaptureTarget ? '잡기 가능' : isTarget ? '이동 가능' : '',
            isLastMove ? '방금 이동한 칸' : '',
            isHint ? '추천 후보수' : '',
            isCheck ? '체크받은 킹' : '',
          ].filter(Boolean).join(', ');

          const isRovingStop = !readOnly && square === activeFocusSq;

          return (
            <button
              key={square}
              ref={element => { squareRefs.current[square] = element; }}
              type="button"
              onPointerDown={event => handlePointerDown(event, square, piece)}
              onClick={() => handleClick(square)}
              onFocus={() => { if (!readOnly) setFocusedSq(square); }}
              onKeyDown={event => handleKeyDown(event, rowIndex, columnIndex)}
              aria-label={`${square} ${piece ? `${piece.color === 'w' ? '백' : '흑'} ${NAMES_KO[piece.type]}` : '빈 칸'}${stateLabel ? `, ${stateLabel}` : ''}`}
              aria-pressed={isSelected}
              data-last-move={isLastMove || undefined}
              data-hint={isHint || undefined}
              aria-disabled={readOnly || undefined}
              tabIndex={isRovingStop ? 0 : -1}
              className={`board-square ${isLight ? 'light-square' : 'dark-square'} relative flex items-center justify-center h-full ${ring} ${readOnly ? '' : 'hover:brightness-105 cursor-pointer'} transition-all`}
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
                <ChessPieceSvg
                  type={piece.type}
                  color={piece.color}
                  rotated={piece.color === rotateColor}
                  className={`chess-piece-svg ${isDragOrigin ? 'opacity-30' : ''}`}
                />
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

      {arrow && (
        <svg
          viewBox="0 0 800 800"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          <g opacity="0.92" style={{ filter:'drop-shadow(0 2px 4px rgba(2,6,23,0.7))' }}>
            <circle cx={arrow.fromPt.x} cy={arrow.fromPt.y} r="13" fill="#fde047" stroke="#0f172a" strokeWidth="4" />
            <line
              x1={arrow.sx}
              y1={arrow.sy}
              x2={arrow.ex}
              y2={arrow.ey}
              stroke="#0f172a"
              strokeWidth="22"
              strokeLinecap="round"
            />
            <polygon
              points={arrow.headPoints}
              fill="#0f172a"
              stroke="#0f172a"
              strokeWidth="7"
              strokeLinejoin="round"
            />
            <line
              x1={arrow.sx}
              y1={arrow.sy}
              x2={arrow.ex}
              y2={arrow.ey}
              stroke="#fde047"
              strokeWidth="13"
              strokeLinecap="round"
            />
            <polygon
              points={arrow.headPoints}
              fill="#fde047"
              stroke="#fef9c3"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      )}

      {dragVisual && (
        <div
          aria-hidden="true"
          style={{
            left:dragVisual.x,
            top:dragVisual.y,
            width:dragVisual.size * 0.9,
            height:dragVisual.size * 0.9,
            transform:'translate(-50%, -50%)',
          }}
          className="fixed z-[75] pointer-events-none flex items-center justify-center"
        >
          <ChessPieceSvg
            type={dragVisual.piece.type}
            color={dragVisual.piece.color}
            rotated={dragVisual.piece.color === rotateColor}
            className="w-full h-full"
          />
        </div>
      )}

      {children}
      </div>
      {belowBoard}
    </div>
  );
}
