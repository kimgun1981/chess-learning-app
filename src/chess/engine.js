import { Chess } from 'chess.js';
import { NAMES_KO, PIECE_VALUES, withJosa } from './config.js';

const MATE_SCORE = 100000;

export function evaluate(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? MATE_SCORE : -MATE_SCORE;
  if (game.isDraw()) return 0;
  let score = 0;
  const bishops = { w:0, b:0 };
  const board = game.board();
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const piece = board[row][column];
      if (!piece) continue;
      const sign = piece.color === 'b' ? 1 : -1;
      const center = (3.5 - Math.abs(column - 3.5) + 3.5 - Math.abs(row - 3.5)) * 0.025;
      const activity = ['n', 'b'].includes(piece.type) ? center * 1.6 : piece.type === 'q' ? center * 0.35 : 0;
      const pawnAdvance = piece.type === 'p' ? (piece.color === 'w' ? 6 - row : row - 1) * 0.035 : 0;
      const rookFileActivity = piece.type === 'r' && [3, 4].includes(column) ? 0.06 : 0;
      const castledKing = piece.type === 'k' && (
        (piece.color === 'w' && row === 7 && [2, 6].includes(column)) ||
        (piece.color === 'b' && row === 0 && [2, 6].includes(column))
      ) ? 0.28 : 0;
      if (piece.type === 'b') bishops[piece.color] += 1;
      score += sign * (PIECE_VALUES[piece.type] + activity + pawnAdvance + rookFileActivity + castledKing);
    }
  }
  if (bishops.b >= 2) score += 0.22;
  if (bishops.w >= 2) score -= 0.22;
  return score;
}

function cloneGame(game) {
  const history = game.history();
  if (history.length > 0) {
    try {
      const replay = new Chess();
      for (const san of history) replay.move(san);
      if (replay.fen() === game.fen()) return replay;
    } catch { /* A game loaded from a custom FEN cannot be replayed from start. */ }
  }
  return new Chess(game.fen());
}

function orderedMoves(game) {
  return game.moves({ verbose:true }).sort((a, b) => {
    const priority = move => (
      (move.san.includes('#') ? 10000 : move.san.includes('+') ? 400 : 0) +
      (move.captured ? PIECE_VALUES[move.captured] * 20 - PIECE_VALUES[move.piece] : 0) +
      (move.promotion ? PIECE_VALUES[move.promotion] * 12 : 0) +
      (move.flags?.includes('k') || move.flags?.includes('q') ? 2 : 0) +
      (['d4', 'd5', 'e4', 'e5'].includes(move.to) ? 0.3 : 0)
    );
    const aPriority = priority(a);
    const bPriority = priority(b);
    return bPriority - aPriority;
  });
}

function moveKey(move) {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

function findMateInOne(game) {
  for (const move of orderedMoves(game)) {
    game.move(move);
    const isMate = game.isCheckmate();
    game.undo();
    if (isMate) return move;
  }
  return null;
}

function strongestImmediateThreat(game) {
  const threats = game.moves({ verbose:true })
    .map(move => ({
      move,
      priority:(move.san.includes('#') ? 10000 : 0) +
        (move.captured ? PIECE_VALUES[move.captured] * 100 : 0) +
        (move.promotion ? PIECE_VALUES[move.promotion] * 40 : 0) +
        (move.san.includes('+') ? 20 : 0),
    }))
    .filter(item => item.priority > 0)
    .sort((a, b) => b.priority - a.priority);
  return threats[0]?.move ?? null;
}

function searchExpired(context, deadline) {
  context.nodes += 1;
  if (Date.now() < deadline) return false;
  context.timedOut = true;
  return true;
}

function quiescence(game, alpha, beta, maximizing, deadline, context, remainingDepth = 2) {
  const standing = evaluate(game);
  if (remainingDepth <= 0 || game.isGameOver() || searchExpired(context, deadline)) return standing;
  const tacticalMoves = orderedMoves(game).filter(move => move.captured || move.promotion || move.san.includes('+'));
  if (!tacticalMoves.length) return standing;

  if (maximizing) {
    let best = standing;
    if (best >= beta) return best;
    alpha = Math.max(alpha, best);
    for (const move of tacticalMoves) {
      game.move(move);
      const score = quiescence(game, alpha, beta, false, deadline, context, remainingDepth - 1);
      game.undo();
      if (context.timedOut) return best;
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = standing;
  if (best <= alpha) return best;
  beta = Math.min(beta, best);
  for (const move of tacticalMoves) {
    game.move(move);
    const score = quiescence(game, alpha, beta, true, deadline, context, remainingDepth - 1);
    game.undo();
    if (context.timedOut) return best;
    best = Math.min(best, score);
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

export function minimax(game, depth, alpha, beta, maximizing, deadline = Infinity, suppliedContext = null) {
  const context = suppliedContext ?? { nodes:0, timedOut:false, table:new Map() };
  if (game.isGameOver()) return evaluate(game);
  if (searchExpired(context, deadline)) return evaluate(game);
  if (depth === 0) return quiescence(game, alpha, beta, maximizing, deadline, context);

  const key = `${game.fen()}|${depth}|${maximizing ? 'max' : 'min'}`;
  if (context.table.has(key)) return context.table.get(key);
  const moves = orderedMoves(game);
  let cutOff = false;
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      game.move(move);
      const score = minimax(game, depth - 1, alpha, beta, false, deadline, context);
      game.undo();
      if (context.timedOut) break;
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (beta <= alpha) { cutOff = true; break; }
    }
    const result = best === -Infinity ? evaluate(game) : best;
    if (!context.timedOut && !cutOff) context.table.set(key, result);
    return result;
  }
  let best = Infinity;
  for (const move of moves) {
    game.move(move);
    const score = minimax(game, depth - 1, alpha, beta, true, deadline, context);
    game.undo();
    if (context.timedOut) break;
    best = Math.min(best, score);
    beta = Math.min(beta, best);
    if (beta <= alpha) { cutOff = true; break; }
  }
  const result = best === Infinity ? evaluate(game) : best;
  if (!context.timedOut && !cutOff) context.table.set(key, result);
  return result;
}

function searchAtDepth(game, depth, deadline, preferredMoveKey = null) {
  const maximizing = game.turn() === 'b';
  const context = { nodes:0, timedOut:false, table:new Map() };
  const moves = orderedMoves(game);
  if (preferredMoveKey) {
    moves.sort((a, b) => Number(moveKey(b) === preferredMoveKey) - Number(moveKey(a) === preferredMoveKey));
  }
  let bestMove = moves[0] ?? null;
  let bestScore = maximizing ? -Infinity : Infinity;
  const candidates = [];

  for (const move of moves) {
    if (Date.now() >= deadline) {
      context.timedOut = true;
      break;
    }
    game.move(move);
    const score = minimax(game, depth - 1, -Infinity, Infinity, !maximizing, deadline, context);
    game.undo();
    if (context.timedOut) break;
    candidates.push({ move, score });
    const isBetter = maximizing ? score > bestScore : score < bestScore;
    if (isBetter) {
      bestMove = move;
      bestScore = score;
    }
  }

  return {
    bestMove,
    bestScore,
    candidates,
    depth,
    nodes:context.nodes,
    complete:!context.timedOut && candidates.length === moves.length,
  };
}

export function findBestMove(game, { timeMs = 250, maxDepth = 3 } = {}) {
  const moves = orderedMoves(game);
  if (!moves.length) return { bestMove:null, bestScore:evaluate(game), candidates:[], depth:0, nodes:0 };
  const deadline = Date.now() + Math.max(10, timeMs);
  let best = { bestMove:moves[0], bestScore:evaluate(game), candidates:[], depth:0, nodes:0 };
  let preferredMoveKey = moveKey(best.bestMove);
  let totalNodes = 0;

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const result = searchAtDepth(game, depth, deadline, preferredMoveKey);
    totalNodes += result.nodes;
    if (!result.complete) break;
    best = { ...result, nodes:totalNodes };
    preferredMoveKey = moveKey(result.bestMove);
    if (Math.abs(result.bestScore) >= MATE_SCORE) break;
  }
  return best;
}

export function getAIMove(game, difficulty) {
  const moves = game.moves({ verbose:true });
  if (!moves.length) return null;
  if (difficulty === 'easy') return moves[Math.floor(Math.random() * moves.length)];
  const result = difficulty === 'medium'
    ? findBestMove(game, { timeMs:140, maxDepth:2 })
    : findBestMove(game, { timeMs:520, maxDepth:4 });
  if (difficulty === 'medium' && result.candidates.length > 1 && Math.random() < 0.18) {
    const sorted = [...result.candidates].sort((a, b) => b.score - a.score);
    const nearBest = sorted.filter(candidate => sorted[0].score - candidate.score <= 0.8).slice(0, 3);
    return nearBest[Math.floor(Math.random() * nearBest.length)]?.move ?? result.bestMove;
  }
  return result.bestMove;
}

function explainRecommendedMove(move, after) {
  if (after.isCheckmate()) return '상대 킹이 피할 수 없는 체크메이트입니다.';
  if (move.flags?.includes('k') || move.flags?.includes('q')) return '킹을 보호하고 룩을 활성화하는 캐슬링입니다.';
  if (move.captured) return `상대의 ${withJosa(NAMES_KO[move.captured], '을/를')} 잡아 기물 점수에서 이득을 얻는 수입니다.`;
  if (after.isCheck()) return '상대 킹에게 체크를 걸어 응수를 강제합니다.';
  if (['d4','d5','e4','e5'].includes(move.to)) return '중앙을 차지해 기물이 움직일 공간을 넓히는 수입니다.';
  if (['n','b'].includes(move.piece) && ['1','8'].includes(move.from[1])) return '나이트나 비숍을 첫자리에서 꺼내 공격과 방어에 참여시키는 수입니다.';
  return '기물 점수와 상대의 다음 대응을 함께 계산한 참고용 후보수입니다.';
}

export function getHintAnalysis(game) {
  const moves = orderedMoves(game);
  if (!moves.length) return null;
  // Always spot a mate in one before the time-limited deeper search.
  for (const move of moves) {
    const next = cloneGame(game);
    const result = next.move(move);
    if (next.isCheckmate()) {
      return {
        from:result.from,
        to:result.to,
        san:result.san,
        reason:explainRecommendedMove(result, next),
        label:'추천 후보수',
      };
    }
  }
  const analysis = findBestMove(game, { timeMs:280, maxDepth:moves.length <= 14 ? 3 : 2 });
  const best = analysis.bestMove;
  if (!best) return null;
  const bestGame = cloneGame(game);
  const played = bestGame.move(best);
  return {
    from:played.from,
    to:played.to,
    san:played.san,
    reason:explainRecommendedMove(played, bestGame),
    label:'추천 후보수',
  };
}

export function analyzeMoveChoice(game, playedSan, { timeMs = 55, maxDepth = 2 } = {}) {
  const legalMoves = game.moves({ verbose:true });
  const playedMove = legalMoves.find(move => move.san === playedSan);
  if (!playedMove) return null;

  const side = game.turn();
  const analysis = findBestMove(game, { timeMs, maxDepth });
  const bestMove = analysis.bestMove ?? playedMove;
  const playedCandidate = analysis.candidates.find(candidate => moveKey(candidate.move) === moveKey(playedMove));
  let playedScore = playedCandidate?.score;
  if (!Number.isFinite(playedScore)) {
    game.move(playedMove);
    playedScore = evaluate(game);
    game.undo();
  }
  const bestScore = Number.isFinite(analysis.bestScore) ? analysis.bestScore : playedScore;
  const scoreLoss = Math.max(0, side === 'b' ? bestScore - playedScore : playedScore - bestScore);
  const after = cloneGame(game);
  after.move(playedMove);
  const exactBest = moveKey(playedMove) === moveKey(bestMove);
  const isBest = exactBest || after.isCheckmate();
  const replyMate = after.isGameOver() ? null : findMateInOne(after);
  const bestAfter = cloneGame(game);
  bestAfter.move(bestMove);
  const bestReplyMate = bestAfter.isGameOver() ? null : findMateInOne(bestAfter);
  const avoidableMate = Boolean(replyMate && !bestReplyMate && !exactBest);
  const replyThreat = after.isGameOver() ? null : strongestImmediateThreat(after);
  const recommendedReason = explainRecommendedMove(bestMove, bestAfter);

  let severity = 'best';
  let label = '최선의 수';
  if (avoidableMate) { severity = 'blunder'; label = '큰 실수'; }
  else if (!isBest && scoreLoss < 0.8) { severity = 'good'; label = '좋은 수'; }
  else if (!isBest && scoreLoss < 1.8) { severity = 'inaccuracy'; label = '아쉬운 수'; }
  else if (!isBest && scoreLoss < 3.5) { severity = 'mistake'; label = '실수'; }
  else if (!isBest) { severity = 'blunder'; label = '큰 실수'; }

  let message;
  if (after.isCheckmate()) message = '체크메이트를 완성한 결정적인 수입니다.';
  else if (avoidableMate) message = `${replyMate.san} 체크메이트를 바로 허용했습니다. ${bestMove.san}처럼 킹의 안전을 지키는 수가 필요했습니다.`;
  else if (isBest) message = explainRecommendedMove(playedMove, after);
  else if (bestAfter.isCheckmate()) message = `${withJosa(bestMove.san, '으로/로')} 끝낼 수 있었던 체크메이트 기회를 놓쳤습니다.`;
  else if (replyThreat?.captured && replyThreat.to === playedMove.to) message = `${withJosa(replyThreat.san, '으로/로')} 방금 움직인 ${withJosa(NAMES_KO[playedMove.piece], '이/가')} 잡힐 수 있습니다. ${withJosa(bestMove.san, '이/가')} 더 안전했습니다.`;
  else if (bestMove.captured && !playedMove.captured) message = `${withJosa(bestMove.san, '으로/로')} 상대의 ${withJosa(NAMES_KO[bestMove.captured], '을/를')} 잡을 기회를 놓쳤습니다.`;
  else if (bestMove.flags?.includes('k') || bestMove.flags?.includes('q')) message = `${bestMove.san} 캐슬링으로 킹을 보호하는 편이 더 안전했습니다.`;
  else if (bestMove.san.includes('+') && !playedMove.san.includes('+')) message = `${bestMove.san} 체크로 상대의 응수를 먼저 강제할 수 있었습니다.`;
  else if (playedMove.captured && scoreLoss >= 1.8) message = `기물을 잡았지만 상대의 반격이 더 강합니다. ${withJosa(bestMove.san, '을/를')} 먼저 살펴보세요.`;
  else message = `${withJosa(bestMove.san, '이/가')} 더 안정적인 후보수였습니다. 상대의 체크·잡기·위협 순서로 다시 확인해 보세요.`;

  const details = [];
  if (!isBest) details.push(`추천 이유: ${recommendedReason}`);
  if (!isBest && scoreLoss >= 0.8 && scoreLoss < MATE_SCORE / 2) {
    details.push(`후보수 비교: 기물 가치 기준 약 ${scoreLoss.toFixed(1)}점 차이가 납니다.`);
  }
  if (!isBest && !avoidableMate && replyThreat?.captured) {
    details.push(`상대의 강한 대응: ${withJosa(replyThreat.san, '으로/로')} ${withJosa(NAMES_KO[replyThreat.captured], '을/를')} 잡을 수 있습니다.`);
  }

  return {
    ply:null,
    color:side,
    played:{ from:playedMove.from, to:playedMove.to, san:playedMove.san },
    recommended:{ from:bestMove.from, to:bestMove.to, san:bestMove.san },
    severity,
    label,
    message,
    details,
    scoreLoss:Number(scoreLoss.toFixed(2)),
    depth:analysis.depth,
  };
}

export function getCommentary(move, game) {
  if (!move) return '';
  const name = NAMES_KO[move.piece];
  if (game.isCheckmate()) return `체크메이트! AI의 ${withJosa(name, '이/가')} 결정적인 수를 완성했습니다.`;
  if (game.isCheck()) return `체크! AI의 ${withJosa(name, '이/가')} 킹을 위협합니다. 반드시 피하세요.`;
  if (move.flags?.includes('e')) return '앙파상(En Passant)! 폰만 사용하는 특수 잡기 기술입니다.';
  if (move.flags?.includes('k')) return 'AI가 킹사이드 캐슬링으로 킹을 보호했습니다.';
  if (move.flags?.includes('q')) return 'AI가 퀸사이드 캐슬링으로 킹을 보호하고 룩을 활성화했습니다.';
  if (move.captured) return `AI의 ${withJosa(name, '이/가')} 당신의 ${withJosa(NAMES_KO[move.captured], '을/를')} 잡았습니다.`;
  if (['d4','d5','e4','e5'].includes(move.to)) return `AI가 중앙 ${withJosa(move.to, '을/를')} 장악하는 수를 뒀습니다.`;
  if (['n','b'].includes(move.piece) && move.from[1] === '8') return `AI가 ${withJosa(name, '을/를')} 전개해 공격과 방어에 참여시켰습니다.`;
  return `AI가 ${withJosa(name, '을/를')} ${move.from} → ${withJosa(move.to, '으로/로')} 이동했습니다. 공격받는 기물과 빈틈을 확인하세요.`;
}

export function getTip(game, totalMoves) {
  if (game.isCheck()) return '⚠️ 체크! 킹을 이동하거나 체크를 막아야 합니다.';
  const pieces = game.board().flat().filter(Boolean);
  if (pieces.length <= 10) return '💡 [엔드게임] 킹을 중앙으로 이동하고 폰 승격을 준비하세요.';
  if (totalMoves < 8 && game.get('e2')?.type === 'p' && game.get('d2')?.type === 'p') return '💡 [중앙] e폰이나 d폰을 움직여 기물이 나올 길을 만드세요.';
  if (game.get('b1')?.type === 'n' || game.get('g1')?.type === 'n' || game.get('c1')?.type === 'b' || game.get('f1')?.type === 'b') return '💡 [기물 전개] 첫자리에 남은 나이트·비숍을 먼저 꺼내세요.';
  if (totalMoves < 24 && game.get('e1')?.type === 'k') return '💡 [킹 보호] 조건이 된다면 캐슬링으로 킹을 보호하세요.';
  return '💡 상대의 다음 체크·잡기 수를 먼저 확인한 뒤 공격하세요.';
}

export function getUserMoveFeedback(move, gameAfter) {
  if (gameAfter.isCheckmate()) return '훌륭합니다. 상대 킹이 피할 수 없는 체크메이트를 완성했습니다.';
  if (move.flags?.includes('k') || move.flags?.includes('q')) return '좋은 캐슬링입니다. 킹을 보호하고 룩을 활성화했습니다.';
  if (move.captured) return `${withJosa(NAMES_KO[move.captured], '을/를')} 잡았습니다. 이동한 ${withJosa(NAMES_KO[move.piece], '이/가')} 다시 잡히지 않는지도 확인하세요.`;
  if (gameAfter.isCheck()) return '좋은 체크입니다. AI는 킹을 피하거나 공격을 막아야 합니다.';
  if (['d4','d5','e4','e5'].includes(move.to)) return '중앙으로 진출했습니다. 중앙을 장악하면 다른 기물의 이동이 편해집니다.';
  if (['n','b'].includes(move.piece) && move.from[1] === '1') return `${withJosa(NAMES_KO[move.piece], '을/를')} 전개했습니다. 현재 칸에서 중앙을 공격하는지 살펴보세요.`;
  return `${move.from} → ${move.to} 이동을 완료했습니다. AI의 다음 체크·잡기 수를 예상해보세요.`;
}
