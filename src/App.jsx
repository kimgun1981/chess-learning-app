import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { FILES, PIECE_VALUES } from './chess/config.js';
import {
  getAIMove,
  getCommentary,
  getHintAnalysis,
  getTip,
  getUserMoveFeedback,
} from './chess/engine.js';
import { LESSONS } from './chess/lessons.js';
import { playGameSound, vibrate } from './chess/audio.js';
import { createPgn, downloadTextFile, formatLocalDate } from './chess/pgn.js';
import {
  STORAGE_KEYS,
  clearGameArchive,
  loadGameArchive,
  loadLessonProgress,
  loadPreferences,
  loadSavedGame,
  loadStats,
  loadThemePreferences,
  recordGameArchive,
  recordResult,
  removeStoredGame,
  saveJSON,
} from './chess/storage.js';
import { getGameOutcome, outcomeToStat } from './chess/rules.js';
import { useChessClock } from './hooks/useChessClock.js';
import { AiGameScreen } from './components/AiGameScreen.jsx';
import { ConfirmDialog } from './components/ConfirmDialog.jsx';
import { GameArchive } from './components/GameArchive.jsx';
import { GameReview } from './components/GameReview.jsx';
import {
  AccessibilitySettings,
  DifficultySelect,
  LessonPractice,
  LessonSelect,
  ModeSelect,
  TimeSelect,
} from './components/LearningScreens.jsx';
import { TwoPlayerScreen } from './components/TwoPlayerScreen.jsx';

function createGameId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function pgnResult(outcome) {
  if (outcome.kind === 'draw') return '1/2-1/2';
  if (outcome.kind === 'win') return outcome.winner === 'w' ? '1-0' : '0-1';
  return '*';
}

function archiveResult(outcome, mode) {
  if (outcome.kind === 'draw') return '무승부';
  if (outcome.kind !== 'win') return '대국 종료';
  if (mode === 'ai') return outcome.winner === 'w' ? '나의 승리' : 'AI 승리';
  return outcome.winner === 'w' ? '백 승리' : '흑 승리';
}

export default function ChessApp() {
  const [initialPreferences] = useState(loadPreferences);
  const [screen, setScreen] = useState('menu');
  const [gameMode, setGameMode] = useState('ai');
  const [difficulty, setDifficulty] = useState(initialPreferences.difficulty);
  const [moveSANs, setMoveSANs] = useState([]);
  const [selectedSq, setSelectedSq] = useState(null);
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [commentary, setCommentary] = useState('');
  const [userFeedback, setUserFeedback] = useState('');
  const [tip, setTip] = useState('');
  const [hint, setHint] = useState(null);
  const [hintBusy, setHintBusy] = useState(false);
  const [timeControl, setTimeControl] = useState(initialPreferences.timeControl);
  const [boardView, setBoardView] = useState('w');
  const [boardFade, setBoardFade] = useState(false);
  const [promotion, setPromotion] = useState(null);
  const [savedGame, setSavedGame] = useState(loadSavedGame);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [lessonSequence, setLessonSequence] = useState(() => LESSONS.map(lesson => lesson.id));
  const [soundEnabled, setSoundEnabled] = useState(initialPreferences.soundEnabled);
  const [accessibility, setAccessibility] = useState(initialPreferences.accessibility);
  const [theme, setTheme] = useState(loadThemePreferences);
  const [pgnStatus, setPgnStatus] = useState('');
  const [gameArchive, setGameArchive] = useState(loadGameArchive);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const aiInProgress = useRef(false);
  const aiTimer = useRef(null);
  const hintTimer = useRef(null);
  const flipTimer = useRef(null);
  const announcedResult = useRef(null);
  const gameId = useRef(createGameId());

  const game = useMemo(() => {
    const replay = new Chess();
    for (const san of moveSANs) replay.move(san);
    return replay;
  }, [moveSANs]);
  const board = useMemo(() => game.board(), [game]);

  const preliminaryGameOver = game.isGameOver();
  const {
    whiteTime,
    blackTime,
    timedOut,
    settleClockBeforeMove,
    snapshotClockMs,
    resetClock,
    loadClock,
  } = useChessClock({
    initialTimeControl:initialPreferences.timeControl,
    timeControl,
    active:screen === 'game' && gameMode === 'human',
    turn:game.turn(),
    isOver:preliminaryGameOver,
    soundEnabled,
    moveTrigger:moveSANs.length,
  });

  const outcome = useMemo(() => getGameOutcome(game, gameMode, timedOut), [game, gameMode, timedOut]);
  const isOver = outcome.kind !== 'playing';
  const aiThinking = gameMode === 'ai' && screen === 'game' && game.turn() === 'b' && !preliminaryGameOver && !timedOut;

  const legalMoves = useMemo(() => {
    if (!selectedSq) return [];
    try {
      return game.moves({ square:selectedSq, verbose:true });
    } catch {
      return [];
    }
  }, [game, selectedSq]);
  const legalTargets = useMemo(() => new Set(legalMoves.map(move => move.to)), [legalMoves]);

  const kingCheckSq = useMemo(() => {
    if (!game.isCheck()) return null;
    for (let row = 0; row < 8; row += 1) {
      for (let column = 0; column < 8; column += 1) {
        const piece = board[row][column];
        if (piece?.type === 'k' && piece.color === game.turn()) return `${FILES[column]}${8 - row}`;
      }
    }
    return null;
  }, [game, board]);

  const capturedByColor = useMemo(() => {
    const byWhite = [];
    const byBlack = [];
    for (const move of game.history({ verbose:true })) {
      if (!move.captured) continue;
      (move.color === 'w' ? byWhite : byBlack).push(move.captured);
    }
    return { byWhite, byBlack };
  }, [game]);

  const materialAdvantage = useMemo(() => {
    const white = capturedByColor.byWhite.reduce((total, piece) => total + PIECE_VALUES[piece], 0);
    const black = capturedByColor.byBlack.reduce((total, piece) => total + PIECE_VALUES[piece], 0);
    return white - black;
  }, [capturedByColor]);

  const lastMove = useMemo(() => game.history({ verbose:true }).at(-1) ?? null, [game]);

  useEffect(() => {
    saveJSON(STORAGE_KEYS.preferences, { difficulty, timeControl, soundEnabled, accessibility });
  }, [difficulty, timeControl, soundEnabled, accessibility]);

  useEffect(() => {
    saveJSON(STORAGE_KEYS.theme, theme);
    const root = document.documentElement;
    const isLight = theme.colorMode === 'light';
    root.classList.toggle('theme-light', isLight);
    root.dataset.boardTheme = theme.boardTheme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isLight ? '#f1f5f9' : '#020617');
    return () => {
      root.classList.remove('theme-light');
      delete root.dataset.boardTheme;
    };
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    const classes = {
      'a11y-large-text':accessibility.largeText,
      'a11y-large-pieces':accessibility.largePieces,
      'a11y-high-contrast':accessibility.highContrast,
      'a11y-reduce-motion':accessibility.reducedMotion,
    };
    for (const [className, enabled] of Object.entries(classes)) root.classList.toggle(className, enabled);
    return () => Object.keys(classes).forEach(className => root.classList.remove(className));
  }, [accessibility]);

  useEffect(() => {
    if (screen !== 'game' || moveSANs.length === 0 || isOver) {
      if (screen === 'game' && isOver) removeStoredGame();
      return;
    }
    const { whiteTimeMs, blackTimeMs } = snapshotClockMs();
    saveJSON(STORAGE_KEYS.game, {
      gameMode,
      difficulty,
      moveSANs,
      timeControl,
      whiteTime,
      blackTime,
      whiteTimeMs,
      blackTimeMs,
      boardView,
      gameId:gameId.current,
      savedAt:Date.now(),
    });
  }, [screen, gameMode, difficulty, moveSANs, timeControl, whiteTime, blackTime, boardView, isOver, snapshotClockMs]);

  useEffect(() => {
    if (screen !== 'game' || gameMode !== 'ai' || game.turn() !== 'b' || game.isGameOver() || timedOut) return undefined;
    if (aiInProgress.current) return undefined;
    aiInProgress.current = true;
    const currentGame = game;
    const currentMoveCount = moveSANs.length;
    aiTimer.current = window.setTimeout(() => {
      const aiMove = getAIMove(currentGame, difficulty);
      if (aiMove) {
        const next = new Chess();
        for (const san of currentGame.history()) next.move(san);
        const result = next.move(aiMove);
        setMoveSANs(previous => [...previous, result.san]);
        setCommentary(getCommentary(result, next));
        playGameSound(soundEnabled, next.isCheck() ? 'check' : result.captured ? 'capture' : 'move');
        if (!next.isGameOver()) setTip(getTip(next, currentMoveCount + 1));
      }
      aiInProgress.current = false;
    }, difficulty === 'hard' ? 300 : 360);
    return () => {
      window.clearTimeout(aiTimer.current);
      aiInProgress.current = false;
    };
    // game is reconstructed from moveSANs, which is already in the dependency list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveSANs, gameMode, screen, difficulty, soundEnabled, timedOut]);

  useEffect(() => {
    if (screen !== 'game' || outcome.kind === 'playing') return;
    const stat = outcomeToStat(outcome, gameMode);
    if (stat) recordResult(stat, gameId.current, gameMode);
    if (moveSANs.length > 0) {
      recordGameArchive({
        id:gameId.current,
        mode:gameMode,
        difficulty,
        timeControl,
        moveSANs,
        result:archiveResult(outcome, gameMode),
        endedAt:Date.now(),
        boardView,
      });
    }
    if (announcedResult.current !== gameId.current) {
      announcedResult.current = gameId.current;
      playGameSound(soundEnabled, 'end');
      if (gameMode === 'human') vibrate([70, 50, 100]);
    }
  }, [screen, outcome, gameMode, soundEnabled, moveSANs, difficulty, timeControl, boardView]);

  useEffect(() => () => {
    window.clearTimeout(aiTimer.current);
    window.clearTimeout(hintTimer.current);
    window.clearTimeout(flipTimer.current);
  }, []);

  function requestConfirm(config) {
    setConfirmDialog(config);
  }

  function closeConfirm() {
    setConfirmDialog(null);
  }

  function applyMove(from, to, promotedTo) {
    if (gameMode === 'human' && !settleClockBeforeMove(game.turn())) return;
    const next = new Chess();
    for (const san of moveSANs) next.move(san);
    const result = next.move({ from, to, promotion:promotedTo });
    if (!result) return;
    setMoveSANs(previous => [...previous, result.san]);
    setPgnStatus('');
    playGameSound(soundEnabled, next.isCheck() ? 'check' : result.captured ? 'capture' : 'move');
    if (gameMode === 'human') vibrate(result.captured || next.isCheck() ? 35 : 18);
    if (gameMode === 'ai' && result.color === 'w') setUserFeedback(getUserMoveFeedback(result, next));
    if (gameMode === 'ai' && !next.isGameOver()) {
      setTip('AI가 다음 수를 계산하고 있습니다...');
      setCommentary('');
    } else if (gameMode === 'human' && !next.isGameOver()) {
      setTip(next.turn() === 'w' ? '백(White) 차례입니다' : '흑(Black) 차례입니다');
    }
  }

  function handlePromote(type) {
    if (!promotion) return;
    applyMove(promotion.from, promotion.to, type);
    setPromotion(null);
  }

  function handleSquareClick(square) {
    if (isOver || aiThinking || timedOut || promotion || hintBusy) return;
    if (gameMode === 'ai' && game.turn() !== 'w') return;
    setHint(null);
    if (selectedSq && legalTargets.has(square)) {
      const requiresPromotion = legalMoves.some(move => move.to === square && move.promotion);
      if (requiresPromotion) setPromotion({ from:selectedSq, to:square, color:game.turn() });
      else applyMove(selectedSq, square);
      setSelectedSq(null);
      setSelectedPiece(null);
      return;
    }
    const piece = game.get(square);
    if (!piece) {
      setSelectedSq(null);
      setSelectedPiece(null);
      return;
    }
    const isMovable = gameMode === 'human' ? piece.color === game.turn() : piece.color === 'w';
    if (isMovable) {
      setSelectedSq(square);
      setSelectedPiece(piece);
    } else {
      setSelectedSq(null);
      setSelectedPiece(null);
    }
  }

  function handleHint() {
    if (hintBusy) return;
    setHintBusy(true);
    setTip('추천 후보수를 계산하고 있습니다...');
    hintTimer.current = window.setTimeout(() => {
      const best = getHintAnalysis(game);
      if (best) {
        setHint(best);
        setTip(`${best.label} ${best.san}: ${best.reason}`);
      }
      setHintBusy(false);
    }, 30);
  }

  function handleUndo() {
    window.clearTimeout(aiTimer.current);
    window.clearTimeout(hintTimer.current);
    aiInProgress.current = false;
    if (gameMode === 'human') settleClockBeforeMove(game.turn());
    setBoardFade(false);
    setPromotion(null);
    setHint(null);
    setHintBusy(false);
    setSelectedSq(null);
    setSelectedPiece(null);
    setCommentary('');
    setUserFeedback('');
    setTip('한 수 물렀습니다. 이미 사용한 시간은 돌아오지 않습니다.');
    setMoveSANs(previous => {
      const removeCount = gameMode === 'ai' ? 2 : 1;
      return previous.slice(0, Math.max(0, previous.length - removeCount));
    });
  }

  function handleFlip() {
    const prefersReducedMotion = accessibility.reducedMotion ||
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (prefersReducedMotion) {
      window.clearTimeout(flipTimer.current);
      setBoardFade(false);
      setBoardView(value => (value === 'w' ? 'b' : 'w'));
      return;
    }
    if (boardFade) return;
    window.clearTimeout(flipTimer.current);
    setBoardFade(true);
    flipTimer.current = window.setTimeout(() => {
      setBoardView(value => (value === 'w' ? 'b' : 'w'));
      setBoardFade(false);
    }, 220);
  }

  function startFreshGame(mode, selectedDifficulty, selectedTimeControl) {
    const nextTimeControl = selectedTimeControl ?? timeControl;
    window.clearTimeout(aiTimer.current);
    window.clearTimeout(hintTimer.current);
    window.clearTimeout(flipTimer.current);
    aiInProgress.current = false;
    gameId.current = createGameId();
    announcedResult.current = null;
    resetClock(nextTimeControl);
    setGameMode(mode);
    if (selectedDifficulty !== undefined) setDifficulty(selectedDifficulty);
    setTimeControl(nextTimeControl);
    setBoardView('w');
    setBoardFade(false);
    setPromotion(null);
    setMoveSANs([]);
    setSelectedSq(null);
    setSelectedPiece(null);
    setCommentary('');
    setUserFeedback('');
    setHint(null);
    setHintBusy(false);
    setPgnStatus('');
    removeStoredGame();
    setSavedGame(null);
    setTip(mode === 'ai' ? '중앙 폰(e4 또는 d4)을 먼저 전진시켜보세요!' : '백(White) 차례입니다');
    setScreen('game');
  }

  function prepareFreshGame(mode, selectedDifficulty, selectedTimeControl) {
    const previousGame = loadSavedGame();
    if (previousGame) {
      requestConfirm({
        title:'새 게임을 시작할까요?',
        message:'저장되어 있던 지난 게임을 지우고 새 대국을 시작합니다.',
        confirmLabel:'새 게임 시작',
        tone:'danger',
        onConfirm:() => {
          closeConfirm();
          startFreshGame(mode, selectedDifficulty, selectedTimeControl);
        },
      });
      return;
    }
    startFreshGame(mode, selectedDifficulty, selectedTimeControl);
  }

  function recordCurrentResult() {
    const stat = outcomeToStat(outcome, gameMode);
    if (stat) recordResult(stat, gameId.current, gameMode);
    if (outcome.kind !== 'playing' && moveSANs.length > 0) {
      recordGameArchive({
        id:gameId.current,
        mode:gameMode,
        difficulty,
        timeControl,
        moveSANs,
        result:archiveResult(outcome, gameMode),
        endedAt:Date.now(),
        boardView,
      });
    }
  }

  function openReview() {
    if (moveSANs.length === 0) return;
    recordCurrentResult();
    setReviewTarget(null);
    setSelectedSq(null);
    setSelectedPiece(null);
    setScreen('review');
  }

  function openArchivedReview(archivedGame) {
    setReviewTarget(archivedGame);
    setScreen('review');
  }

  function clearArchive() {
    requestConfirm({
      title:'최근 대국 기록을 삭제할까요?',
      message:'보관된 대국 기보를 모두 삭제하며 복구할 수 없습니다.',
      confirmLabel:'전체 삭제',
      tone:'danger',
      onConfirm:() => {
        clearGameArchive();
        setGameArchive([]);
        closeConfirm();
      },
    });
  }

  function handleReset() {
    const executeReset = () => {
      if (isOver) recordCurrentResult();
      removeStoredGame();
      setSavedGame(null);
      startFreshGame(gameMode, difficulty, timeControl);
    };
    if (moveSANs.length > 0 && !isOver) {
      requestConfirm({
        title:'현재 대국을 다시 시작할까요?',
        message:'진행 중인 수순을 지우고 처음 위치부터 새로 시작합니다.',
        confirmLabel:'새로 시작',
        tone:'danger',
        onConfirm:() => {
          closeConfirm();
          executeReset();
        },
      });
      return;
    }
    executeReset();
  }

  function handleModeSelect(mode) {
    if (mode === 'learn') setScreen('lessons');
    else if (mode === 'ai') {
      setGameMode('ai');
      setScreen('difficulty');
    } else {
      setGameMode('human');
      setScreen('timeSelect');
    }
  }

  function resumeGame() {
    const saved = loadSavedGame();
    if (!saved) {
      setSavedGame(null);
      return;
    }
    window.clearTimeout(aiTimer.current);
    gameId.current = saved.gameId || createGameId();
    announcedResult.current = null;
    loadClock({ whiteTimeMs:saved.whiteTimeMs, blackTimeMs:saved.blackTimeMs });
    setGameMode(saved.gameMode);
    setDifficulty(saved.difficulty);
    setTimeControl(saved.timeControl);
    setBoardView(saved.boardView);
    setMoveSANs(saved.moveSANs);
    setPromotion(null);
    setSelectedSq(null);
    setSelectedPiece(null);
    setCommentary('');
    setUserFeedback('저장한 지점에서 게임을 이어갑니다.');
    setHint(null);
    setHintBusy(false);
    setPgnStatus('');
    setTip(saved.gameMode === 'human' ? '저장한 2인용 게임을 재개했습니다.' : '상대의 다음 체크·잡기 수를 확인하세요.');
    setScreen('game');
  }

  function performGoMenu() {
    window.clearTimeout(hintTimer.current);
    setHintBusy(false);
    if (moveSANs.length > 0 && !isOver) {
      if (gameMode === 'human') settleClockBeforeMove(game.turn());
      const { whiteTimeMs, blackTimeMs } = snapshotClockMs();
      saveJSON(STORAGE_KEYS.game, {
        gameMode,
        difficulty,
        moveSANs,
        timeControl,
        whiteTime,
        blackTime,
        whiteTimeMs,
        blackTimeMs,
        boardView,
        gameId:gameId.current,
        savedAt:Date.now(),
      });
    } else if (isOver) {
      recordCurrentResult();
      removeStoredGame();
    }
    window.clearTimeout(aiTimer.current);
    window.clearTimeout(flipTimer.current);
    setPromotion(null);
    setSavedGame(loadSavedGame());
    setGameArchive(loadGameArchive());
    setReviewTarget(null);
    setScreen('menu');
  }

  function goMenu() {
    if (moveSANs.length > 0 && !isOver) {
      requestConfirm({
        title:'메뉴로 돌아갈까요?',
        message:'현재 대국은 자동 저장되며 메인 메뉴의 이어하기로 언제든 복귀할 수 있습니다.',
        confirmLabel:'메뉴로 이동',
        tone:'primary',
        onConfirm:() => {
          closeConfirm();
          performGoMenu();
        },
      });
      return;
    }
    performGoMenu();
  }

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(createPgn(moveSANs, { mode:gameMode, result:pgnResult(outcome) }));
      setPgnStatus('기보를 클립보드에 복사했습니다.');
    } catch {
      setPgnStatus('복사할 수 없습니다. PGN 저장을 이용하세요.');
    }
  }

  function downloadPgn() {
    const date = formatLocalDate();
    downloadTextFile(`chess-classroom-${date}.pgn`, createPgn(moveSANs, { mode:gameMode, result:pgnResult(outcome) }));
    setPgnStatus('PGN 파일을 저장했습니다.');
  }

  let content = null;

  if (screen === 'menu') {
    const completedLessons = loadLessonProgress().filter(id => id <= LESSONS.length).length;
    content = (
      <ModeSelect
        onSelect={handleModeSelect}
        onResume={resumeGame}
        savedGame={savedGame}
        hasSavedGame={Boolean(savedGame)}
        completedLessons={completedLessons}
        stats={loadStats()}
        onOpenAccessibility={() => setScreen('accessibility')}
        onOpenArchive={() => setScreen('archive')}
        archivedGames={gameArchive.length}
      />
    );
  } else if (screen === 'accessibility') {
    content = (
      <AccessibilitySettings
        value={accessibility}
        onChange={setAccessibility}
        theme={theme}
        onChangeTheme={setTheme}
        onBack={() => setScreen('menu')}
      />
    );
  } else if (screen === 'archive') {
    content = (
      <GameArchive
        games={gameArchive}
        onReview={openArchivedReview}
        onClear={clearArchive}
        onBack={() => setScreen('menu')}
      />
    );
  } else if (screen === 'difficulty') {
    content = (
      <DifficultySelect
        onSelect={selected => prepareFreshGame('ai', selected)}
        onBack={() => setScreen('menu')}
      />
    );
  } else if (screen === 'timeSelect') {
    content = (
      <TimeSelect
        onSelect={selected => prepareFreshGame('human', undefined, selected)}
        onBack={() => setScreen('menu')}
      />
    );
  } else if (screen === 'lessons') {
    content = (
      <LessonSelect
        onSelect={(index, sequence) => {
          setLessonIndex(index);
          setLessonSequence(sequence);
          setScreen('lesson');
        }}
        onBack={() => setScreen('menu')}
      />
    );
  } else if (screen === 'lesson') {
    const currentLessonId = LESSONS[lessonIndex].id;
    const sequencePosition = lessonSequence.indexOf(currentLessonId);
    const nextLessonId = sequencePosition >= 0 ? lessonSequence[sequencePosition + 1] : null;
    content = (
      <LessonPractice
        key={LESSONS[lessonIndex].id}
        lesson={LESSONS[lessonIndex]}
        soundEnabled={soundEnabled}
        onBack={() => setScreen('lessons')}
        hasNext={Boolean(nextLessonId)}
        onNext={() => (nextLessonId
          ? setLessonIndex(LESSONS.findIndex(lesson => lesson.id === nextLessonId))
          : setScreen('lessons'))}
      />
    );
  } else if (screen === 'review') {
    const target = reviewTarget ?? { moveSANs, mode:gameMode, boardView };
    content = (
      <GameReview
        moveSANs={target.moveSANs}
        boardView={target.boardView}
        backLabel={reviewTarget ? '최근 대국' : '결과 화면'}
        onBack={() => setScreen(reviewTarget ? 'archive' : 'game')}
        onMenu={() => {
          setReviewTarget(null);
          setSavedGame(loadSavedGame());
          setGameArchive(loadGameArchive());
          setScreen('menu');
        }}
      />
    );
  } else if (gameMode === 'ai') {
    content = (
      <AiGameScreen
        game={game}
        board={board}
        selectedSq={selectedSq}
        selectedPiece={selectedPiece}
        legalTargets={legalTargets}
        hint={hint}
        hintBusy={hintBusy}
        lastMove={lastMove}
        kingCheckSq={kingCheckSq}
        promotion={promotion}
        isOver={isOver}
        aiThinking={aiThinking}
        difficulty={difficulty}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled(value => !value)}
        tip={tip}
        commentary={commentary}
        userFeedback={userFeedback}
        moveSANs={moveSANs}
        pgnStatus={pgnStatus}
        onSquareClick={handleSquareClick}
        onPromote={handlePromote}
        onCancelPromotion={() => setPromotion(null)}
        onHint={handleHint}
        onUndo={handleUndo}
        onReset={handleReset}
        onMenu={goMenu}
        onReview={openReview}
        onCopyPgn={copyPgn}
        onDownloadPgn={downloadPgn}
      />
    );
  } else {
    content = (
      <TwoPlayerScreen
        game={game}
        board={board}
        selectedSq={selectedSq}
        legalTargets={legalTargets}
        lastMove={lastMove}
        kingCheckSq={kingCheckSq}
        promotion={promotion}
        isOver={isOver}
        timedOut={timedOut}
        timeControl={timeControl}
        whiteTime={whiteTime}
        blackTime={blackTime}
        capturedByColor={capturedByColor}
        materialAdvantage={materialAdvantage}
        boardView={boardView}
        boardFade={boardFade}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled(value => !value)}
        tip={tip}
        moveSANs={moveSANs}
        pgnStatus={pgnStatus}
        onSquareClick={handleSquareClick}
        onPromote={handlePromote}
        onCancelPromotion={() => setPromotion(null)}
        onUndo={handleUndo}
        onReset={handleReset}
        onFlip={handleFlip}
        onMenu={goMenu}
        onReview={openReview}
        onCopyPgn={copyPgn}
        onDownloadPgn={downloadPgn}
      />
    );
  }

  return (
    <>
      {content}
      <ConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title ?? ''}
        message={confirmDialog?.message ?? ''}
        confirmLabel={confirmDialog?.confirmLabel}
        cancelLabel={confirmDialog?.cancelLabel}
        tone={confirmDialog?.tone}
        onConfirm={() => confirmDialog?.onConfirm?.()}
        onCancel={closeConfirm}
      />
    </>
  );
}
