import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_STATS,
  DEFAULT_ACCESSIBILITY,
  DEFAULT_THEME,
  STORAGE_KEYS,
  clearGameArchive,
  getOrCreateDailyReviewPlan,
  loadGameArchive,
  loadJSON,
  loadPreferences,
  loadThemePreferences,
  loadLessonPerformance,
  loadSavedGame,
  loadStats,
  localDateKey,
  recordGameArchive,
  recordResult,
  recordLessonAttempt,
  removeStoredGame,
  resetLearningProgress,
  saveJSON,
} from '../src/chess/storage.js';

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

afterEach(() => {
  delete globalThis.localStorage;
});

test('JSON 값을 저장하고 다시 읽으며 깨진 값은 기본값으로 복구한다', () => {
  saveJSON('sample', { difficulty:'hard' });
  assert.deepEqual(loadJSON('sample', null), { difficulty:'hard' });

  globalThis.localStorage.setItem('broken', '{');
  assert.deepEqual(loadJSON('broken', { safe:true }), { safe:true });
  assert.equal(loadJSON('missing', 'fallback'), 'fallback');
});

test('대국 결과를 누적하고 기존 통계의 빠진 항목은 기본값으로 채운다', () => {
  saveJSON(STORAGE_KEYS.stats, { gamesPlayed:2, playerWins:1 });
  assert.deepEqual(loadStats(), {
    ...DEFAULT_STATS,
    gamesPlayed:2,
    aiGames:1,
    playerWins:1,
  });

  const updated = recordResult('aiWins', null, 'ai');
  assert.equal(updated.gamesPlayed, 3);
  assert.equal(updated.aiGames, 2);
  assert.equal(updated.playerWins, 1);
  assert.equal(updated.aiWins, 1);
  assert.deepEqual(loadStats(), updated);
});

test('문자열 통계를 숫자로 복구하고 같은 경기 결과는 한 번만 기록한다', () => {
  saveJSON(STORAGE_KEYS.stats, { gamesPlayed:'2', draws:'1' });
  const first = recordResult('draws', 'game-1');
  const duplicate = recordResult('draws', 'game-1');

  assert.equal(first.gamesPlayed, 3);
  assert.equal(first.draws, 2);
  assert.deepEqual(duplicate, first);
});

test('AI와 2인용 경기 통계를 각각 구분한다', () => {
  recordResult('playerWins', 'ai-game', 'ai');
  recordResult('draws', 'human-game', 'human');
  const stats = loadStats();

  assert.equal(stats.gamesPlayed, 2);
  assert.equal(stats.aiGames, 1);
  assert.equal(stats.humanGames, 1);
  assert.equal(stats.playerWins, 1);
  assert.equal(stats.humanDraws, 1);
});

test('손상된 환경설정과 저장 게임을 안전한 기본값으로 복구한다', () => {
  saveJSON(STORAGE_KEYS.preferences, null);
  assert.deepEqual(loadPreferences(), {
    difficulty:'medium',
    timeControl:300,
    soundEnabled:true,
    accessibility:DEFAULT_ACCESSIBILITY,
  });

  saveJSON(STORAGE_KEYS.game, {
    gameMode:'human',
    moveSANs:['e4', '잘못된 수'],
    timeControl:60,
  });
  assert.equal(loadSavedGame(), null);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.game), null);
});

test('이어하기 기록과 학습 진도를 각각 초기화한다', () => {
  saveJSON(STORAGE_KEYS.game, { fen:'sample' });
  saveJSON(STORAGE_KEYS.lessons, [1, 2, 3]);
  saveJSON(STORAGE_KEYS.lessonPerformance, { 1:{ attempts:2, mistakes:1 } });
  saveJSON(STORAGE_KEYS.dailyReview, { date:'2026-11-27', lessonIds:[1, 2, 3] });

  removeStoredGame();
  resetLearningProgress();

  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.game), null);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.lessons), null);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.lessonPerformance), null);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEYS.dailyReview), null);
});

test('접근성 설정은 올바른 불리언 값만 저장 설정으로 사용한다', () => {
  saveJSON(STORAGE_KEYS.preferences, {
    difficulty:'hard',
    timeControl:60,
    soundEnabled:false,
    accessibility:{ largeText:true, largePieces:'yes', highContrast:true, reducedMotion:true },
  });

  assert.deepEqual(loadPreferences(), {
    difficulty:'hard',
    timeControl:60,
    soundEnabled:false,
    accessibility:{ largeText:true, largePieces:false, highContrast:true, reducedMotion:true },
  });
});

test('틀린 학습 문제는 취약 기록에 남고 두 번 연속 정답으로 숙련도를 높인다', () => {
  recordLessonAttempt(3, false);
  recordLessonAttempt(3, true);
  recordLessonAttempt(3, true);
  const performance = loadLessonPerformance();

  assert.equal(performance[3].attempts, 3);
  assert.equal(performance[3].mistakes, 1);
  assert.equal(performance[3].correct, 2);
  assert.equal(performance[3].masteryStreak, 2);
  assert.ok(performance[3].lastCorrectAt > 0);
  assert.equal(localDateKey(performance[3].lastCorrectAt), localDateKey());
});

test('오늘의 맞춤 문제는 취약 문제를 우선해 5개를 고르고 하루 동안 유지한다', () => {
  const timestamp = new Date(2026, 10, 27, 12, 0, 0).getTime();
  const first = getOrCreateDailyReviewPlan(
    [1, 2, 3, 4, 5, 6, 7],
    [1, 2],
    { 2:{ mistakes:3, masteryStreak:0, lastAttemptAt:10 } },
    timestamp,
  );
  const sameDay = getOrCreateDailyReviewPlan(
    [1, 2, 3, 4, 5, 6, 7],
    [1, 2, 3, 4, 5, 6, 7],
    {},
    timestamp,
  );

  assert.equal(first.length, 5);
  assert.equal(first[0], 2);
  assert.deepEqual(sameDay, first);
  assert.equal(loadJSON(STORAGE_KEYS.dailyReview, null).date, '2026-11-27');
});

test('손상된 오늘의 문제만 다시 만들고 완료 기록과 오답 기록을 보존한다', () => {
  const date = localDateKey();
  const completed = [2];
  const performance = { 2:{ mistakes:1, masteryStreak:0 } };
  saveJSON(STORAGE_KEYS.lessons, completed);
  saveJSON(STORAGE_KEYS.lessonPerformance, performance);
  const ids = [1, 2, 3, 4, 5, 6];
  for (const lessonIds of [undefined, null, '오류', [2], [2, 2, 3, 4, 5], [1, 2, 3, 4, 99]]) {
    saveJSON(STORAGE_KEYS.dailyReview, { date, lessonIds });
    const repaired = getOrCreateDailyReviewPlan(ids, completed, performance);
    assert.equal(new Set(repaired).size, 5);
    assert.equal(repaired[0], 2);
    assert.ok(repaired.every(id => ids.includes(id)));
    assert.deepEqual(loadJSON(STORAGE_KEYS.dailyReview), { date, lessonIds:repaired });
    assert.deepEqual(loadJSON(STORAGE_KEYS.lessons), completed);
    assert.deepEqual(loadJSON(STORAGE_KEYS.lessonPerformance), performance);
  }
});

test('최근 대국은 유효한 기보 20개만 보관하고 같은 경기를 중복 저장하지 않는다', () => {
  for (let index = 0; index < 22; index += 1) {
    recordGameArchive({
      id:`game-${index}`,
      mode:index % 2 ? 'human' : 'ai',
      difficulty:'hard',
      timeControl:300,
      moveSANs:['e4', 'e5'],
      result:'대국 종료',
      endedAt:index + 1,
      boardView:'w',
    });
  }
  recordGameArchive({ id:'game-21', moveSANs:['d4', 'd5'] });
  saveJSON(STORAGE_KEYS.gameArchive, [
    ...loadGameArchive(),
    { id:'broken', moveSANs:['잘못된 수'] },
  ]);

  const archive = loadGameArchive();
  assert.equal(archive.length, 20);
  assert.equal(archive[0].id, 'game-2');
  assert.equal(archive.at(-1).id, 'game-21');
  assert.deepEqual(archive.at(-1).moveSANs, ['e4', 'e5']);

  clearGameArchive();
  assert.deepEqual(loadGameArchive(), []);
});

test('화면 배경 및 체스판 색상 테마는 허용된 값만 불러오고 잘못된 값은 기본값으로 복구한다', () => {
  assert.deepEqual(loadThemePreferences(), DEFAULT_THEME);

  saveJSON(STORAGE_KEYS.theme, { colorMode:'light', boardTheme:'emerald' });
  assert.deepEqual(loadThemePreferences(), { colorMode:'light', boardTheme:'emerald' });

  saveJSON(STORAGE_KEYS.theme, { colorMode:'neon', boardTheme:'invalid' });
  assert.deepEqual(loadThemePreferences(), DEFAULT_THEME);
});
