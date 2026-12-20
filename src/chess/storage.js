import { Chess } from 'chess.js';

export const STORAGE_KEYS = {
  game: 'chess-classroom-current-game-v2',
  preferences: 'chess-classroom-preferences-v1',
  lessons: 'chess-classroom-lessons-v1',
  lessonPerformance: 'chess-classroom-lesson-performance-v1',
  dailyReview: 'chess-classroom-daily-review-v1',
  stats: 'chess-classroom-stats-v1',
  recordedGames: 'chess-classroom-recorded-games-v1',
  gameArchive: 'chess-classroom-game-archive-v1',
  theme: 'chess-classroom-theme-v1',
};

export const DEFAULT_THEME = {
  colorMode: 'dark',
  boardTheme: 'classic',
};

export const DEFAULT_ACCESSIBILITY = {
  largeText: false,
  largePieces: false,
  highContrast: false,
  reducedMotion: false,
};

export const DEFAULT_STATS = {
  gamesPlayed: 0,
  aiGames: 0,
  humanGames: 0,
  playerWins: 0,
  aiWins: 0,
  draws: 0,
  aiDraws: 0,
  humanDraws: 0,
  whiteWins: 0,
  blackWins: 0,
};

function getStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function loadJSON(key, fallback) {
  try {
    const value = getStorage()?.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try { getStorage()?.setItem(key, JSON.stringify(value)); } catch { /* private mode or full storage */ }
}

export function removeStoredGame() {
  try { getStorage()?.removeItem(STORAGE_KEYS.game); } catch { /* storage may be unavailable */ }
}

export function loadStats() {
  const stored = loadJSON(STORAGE_KEYS.stats, {});
  const safe = {};
  for (const key of Object.keys(DEFAULT_STATS)) {
    const value = Number(stored?.[key]);
    safe[key] = Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  }
  safe.draws = Math.max(safe.draws, safe.aiDraws + safe.humanDraws);
  safe.aiGames = Math.max(safe.aiGames, safe.playerWins + safe.aiWins + safe.aiDraws);
  safe.humanGames = Math.max(safe.humanGames, safe.whiteWins + safe.blackWins + safe.humanDraws);
  const resultTotal = safe.playerWins + safe.aiWins + safe.draws + safe.whiteWins + safe.blackWins;
  safe.gamesPlayed = Math.max(safe.gamesPlayed, safe.aiGames + safe.humanGames, resultTotal);
  return safe;
}

export function recordResult(result, gameId = null, mode = null) {
  const stats = loadStats();
  const resultKeys = ['playerWins', 'aiWins', 'draws', 'whiteWins', 'blackWins'];
  if (!resultKeys.includes(result)) return stats;
  const recorded = loadJSON(STORAGE_KEYS.recordedGames, []);
  const safeRecorded = Array.isArray(recorded) ? recorded.filter(id => typeof id === 'string') : [];
  if (gameId && safeRecorded.includes(gameId)) return stats;
  stats.gamesPlayed += 1;
  stats[result] += 1;
  if (mode === 'ai') {
    stats.aiGames += 1;
    if (result === 'draws') stats.aiDraws += 1;
  } else if (mode === 'human') {
    stats.humanGames += 1;
    if (result === 'draws') stats.humanDraws += 1;
  }
  saveJSON(STORAGE_KEYS.stats, stats);
  if (gameId) saveJSON(STORAGE_KEYS.recordedGames, [...safeRecorded.slice(-199), gameId]);
  return stats;
}

export function resetLearningProgress() {
  try {
    getStorage()?.removeItem(STORAGE_KEYS.lessons);
    getStorage()?.removeItem(STORAGE_KEYS.lessonPerformance);
    getStorage()?.removeItem(STORAGE_KEYS.dailyReview);
  } catch { /* storage may be unavailable */ }
}

export function localDateKey(timestamp = Date.now()) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function rotateByDay(items, dateKey) {
  if (items.length < 2) return items;
  const seed = Number(dateKey.replaceAll('-', '')) || 0;
  const offset = seed % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

export function getOrCreateDailyReviewPlan(allLessonIds, completedIds, performance, timestamp = Date.now()) {
  const validIds = [...new Set(allLessonIds.filter(id => Number.isInteger(id) && id > 0))];
  const validIdSet = new Set(validIds);
  const date = localDateKey(timestamp);
  const stored = loadJSON(STORAGE_KEYS.dailyReview, null);
  const storedLessonIds = stored?.lessonIds;
  if (
    stored?.date === date &&
    Array.isArray(storedLessonIds) &&
    storedLessonIds.length === Math.min(5, validIds.length) &&
    new Set(storedLessonIds).size === storedLessonIds.length &&
    storedLessonIds.every(id => validIdSet.has(id))
  ) {
    return storedLessonIds;
  }

  const completed = new Set(completedIds);
  const weak = validIds
    .filter(id => performance[id]?.mistakes > 0 && performance[id]?.masteryStreak < 2)
    .sort((a, b) => (
      (performance[b]?.mistakes ?? 0) - (performance[a]?.mistakes ?? 0) ||
      (performance[a]?.lastAttemptAt ?? 0) - (performance[b]?.lastAttemptAt ?? 0)
    ));
  const weakSet = new Set(weak);
  const incomplete = rotateByDay(validIds.filter(id => !completed.has(id) && !weakSet.has(id)), date);
  const remaining = rotateByDay(validIds.filter(id => completed.has(id) && !weakSet.has(id)), date);
  const lessonIds = [...new Set([...weak, ...incomplete, ...remaining])].slice(0, 5);
  saveJSON(STORAGE_KEYS.dailyReview, { date, lessonIds });
  return lessonIds;
}

export function loadPreferences() {
  const stored = loadJSON(STORAGE_KEYS.preferences, {});
  const difficulty = ['easy', 'medium', 'hard'].includes(stored?.difficulty) ? stored.difficulty : 'medium';
  const validTimes = new Set([0, 60, 180, 300, 600, 1800]);
  const timeControl = validTimes.has(Number(stored?.timeControl)) ? Number(stored.timeControl) : 300;
  return {
    difficulty,
    timeControl,
    soundEnabled:stored?.soundEnabled !== false,
    accessibility:{
      largeText:stored?.accessibility?.largeText === true,
      largePieces:stored?.accessibility?.largePieces === true,
      highContrast:stored?.accessibility?.highContrast === true,
      reducedMotion:stored?.accessibility?.reducedMotion === true,
    },
  };
}

export function loadLessonProgress() {
  const stored = loadJSON(STORAGE_KEYS.lessons, []);
  if (!Array.isArray(stored)) return [];
  return [...new Set(stored.filter(id => Number.isInteger(id) && id > 0 && id <= 100))];
}

export function loadLessonPerformance() {
  const stored = loadJSON(STORAGE_KEYS.lessonPerformance, {});
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const safe = {};
  for (const [lessonId, value] of Object.entries(stored)) {
    const id = Number(lessonId);
    if (!Number.isInteger(id) || id <= 0 || !value || typeof value !== 'object') continue;
    const attempts = Math.max(0, Math.floor(Number(value.attempts) || 0));
    const mistakes = Math.min(attempts, Math.max(0, Math.floor(Number(value.mistakes) || 0)));
    const correct = Math.min(attempts, Math.max(0, Math.floor(Number(value.correct) || 0)));
    safe[id] = {
      attempts,
      mistakes,
      correct,
      masteryStreak:Math.max(0, Math.min(9, Math.floor(Number(value.masteryStreak) || 0))),
      lastAttemptAt:Number.isFinite(Number(value.lastAttemptAt)) ? Number(value.lastAttemptAt) : 0,
      lastCorrectAt:Number.isFinite(Number(value.lastCorrectAt)) ? Number(value.lastCorrectAt) : 0,
    };
  }
  return safe;
}

export function recordLessonAttempt(lessonId, isCorrect) {
  const id = Number(lessonId);
  if (!Number.isInteger(id) || id <= 0) return loadLessonPerformance();
  const performance = loadLessonPerformance();
  const previous = performance[id] ?? { attempts:0, mistakes:0, correct:0, masteryStreak:0, lastAttemptAt:0, lastCorrectAt:0 };
  const attemptedAt = Date.now();
  performance[id] = {
    attempts:previous.attempts + 1,
    mistakes:previous.mistakes + (isCorrect ? 0 : 1),
    correct:previous.correct + (isCorrect ? 1 : 0),
    masteryStreak:isCorrect ? previous.masteryStreak + 1 : 0,
    lastAttemptAt:attemptedAt,
    lastCorrectAt:isCorrect ? attemptedAt : previous.lastCorrectAt,
  };
  saveJSON(STORAGE_KEYS.lessonPerformance, performance);
  return performance;
}

export function loadSavedGame() {
  const stored = loadJSON(STORAGE_KEYS.game, null);
  if (!stored || typeof stored !== 'object' || !Array.isArray(stored.moveSANs) || stored.moveSANs.length === 0) return null;
  const replay = new Chess();
  try {
    for (const san of stored.moveSANs) {
      if (typeof san !== 'string') {
        removeStoredGame();
        return null;
      }
      replay.move(san);
    }
  } catch {
    removeStoredGame();
    return null;
  }
  const preferences = loadPreferences();
  const gameMode = stored.gameMode === 'human' ? 'human' : 'ai';
  const difficulty = ['easy', 'medium', 'hard'].includes(stored.difficulty) ? stored.difficulty : preferences.difficulty;
  const validTimes = new Set([0, 60, 180, 300, 600, 1800]);
  const timeControl = validTimes.has(Number(stored.timeControl)) ? Number(stored.timeControl) : 0;
  const maximumMilliseconds = Math.max(timeControl * 1000, 0);
  const safeMilliseconds = (milliseconds, seconds) => {
    const candidate = Number.isFinite(Number(milliseconds)) ? Number(milliseconds) : Number(seconds) * 1000;
    if (!Number.isFinite(candidate)) return maximumMilliseconds;
    return Math.min(maximumMilliseconds, Math.max(0, candidate));
  };
  return {
    ...stored,
    gameMode,
    difficulty,
    timeControl,
    moveSANs:[...stored.moveSANs],
    whiteTimeMs:safeMilliseconds(stored.whiteTimeMs, stored.whiteTime),
    blackTimeMs:safeMilliseconds(stored.blackTimeMs, stored.blackTime),
    boardView:stored.boardView === 'b' ? 'b' : 'w',
    gameId:typeof stored.gameId === 'string' && stored.gameId ? stored.gameId : null,
  };
}

function normalizeArchivedGame(entry) {
  if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id) return null;
  if (!Array.isArray(entry.moveSANs) || entry.moveSANs.length === 0 || entry.moveSANs.length > 1000) return null;
  const replay = new Chess();
  try {
    for (const san of entry.moveSANs) {
      if (typeof san !== 'string') return null;
      replay.move(san);
    }
  } catch {
    return null;
  }
  return {
    id:entry.id,
    mode:entry.mode === 'human' ? 'human' : 'ai',
    difficulty:['easy', 'medium', 'hard'].includes(entry.difficulty) ? entry.difficulty : 'medium',
    timeControl:Math.max(0, Math.floor(Number(entry.timeControl) || 0)),
    moveSANs:[...entry.moveSANs],
    result:typeof entry.result === 'string' && entry.result ? entry.result.slice(0, 40) : '대국 종료',
    endedAt:Number.isFinite(Number(entry.endedAt)) ? Number(entry.endedAt) : Date.now(),
    boardView:entry.boardView === 'b' ? 'b' : 'w',
  };
}

export function loadGameArchive() {
  const stored = loadJSON(STORAGE_KEYS.gameArchive, []);
  if (!Array.isArray(stored)) return [];
  return stored.map(normalizeArchivedGame).filter(Boolean).slice(-20);
}

export function recordGameArchive(entry) {
  const normalized = normalizeArchivedGame(entry);
  const archive = loadGameArchive();
  if (!normalized || archive.some(game => game.id === normalized.id)) return archive;
  const updated = [...archive, normalized].slice(-20);
  saveJSON(STORAGE_KEYS.gameArchive, updated);
  return updated;
}

export function clearGameArchive() {
  try { getStorage()?.removeItem(STORAGE_KEYS.gameArchive); } catch { /* storage may be unavailable */ }
}

const VALID_COLOR_MODES = new Set(['dark', 'light']);
const VALID_BOARD_THEMES = new Set(['classic', 'emerald', 'ocean']);

export function loadThemePreferences() {
  const stored = loadJSON(STORAGE_KEYS.theme, {});
  return {
    colorMode:VALID_COLOR_MODES.has(stored?.colorMode) ? stored.colorMode : DEFAULT_THEME.colorMode,
    boardTheme:VALID_BOARD_THEMES.has(stored?.boardTheme) ? stored.boardTheme : DEFAULT_THEME.boardTheme,
  };
}
