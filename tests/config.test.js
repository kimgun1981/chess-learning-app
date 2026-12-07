import test from 'node:test';
import assert from 'node:assert/strict';

import { BRAND_PAWN, FILES, RANKS, formatTime, pieceGlyph, withJosa } from '../src/chess/config.js';

test('체스판 좌표와 기물 표시는 8×8 구성을 유지한다', () => {
  assert.deepEqual(FILES, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  assert.deepEqual(RANKS, [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(pieceGlyph({ type:'k' }), '♚︎');
  assert.equal(pieceGlyph(null), null);
});

test('초 단위 시간을 분:초 형식으로 안전하게 표시한다', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(61.9), '1:01');
  assert.equal(formatTime(1800), '30:00');
  assert.equal(formatTime(-10), '0:00');
});

test('단색 체스 심볼과 한국어 받침 조사를 정확하게 결합한다', () => {
  assert.equal(BRAND_PAWN, '♟\uFE0E');
  assert.equal(withJosa('폰', '을/를'), '폰을');
  assert.equal(withJosa('나이트', '을/를'), '나이트를');
  assert.equal(withJosa('비숍', '이/가'), '비숍이');
  assert.equal(withJosa('Kg8', '이/가'), 'Kg8이');
  assert.equal(withJosa('e4', '을/를'), 'e4를');
  assert.equal(withJosa('a6', '으로/로'), 'a6으로');
  assert.equal(withJosa('a8', '으로/로'), 'a8로');
  assert.equal(withJosa('Rxd4', '으로/로'), 'Rxd4로');
  assert.equal(withJosa('Nf3+', '으로/로'), 'Nf3+으로');
});
