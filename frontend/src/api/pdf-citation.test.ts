import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findCitationRanges } from '../features/study/pdfCitation.ts';

test('matches a Vietnamese citation across text runs and normalized whitespace', () => {
  assert.deepEqual(findCitationRanges(['Mở đầu. Tên', 'đề ta\u0300i:', 'Cơ sở dữ liệu. Kết thúc.'],
    'Tên đề tài: Cơ sở dữ liệu.'), [
    { item: 0, start: 8, end: 11 },
    { item: 1, start: 0, end: 8 },
    { item: 2, start: 0, end: 14 },
  ]);
});

test('skips missing, empty and ambiguous evidence', () => {
  assert.deepEqual(findCitationRanges(['đề tài', 'đề tài'], 'đề tài'), []);
  assert.deepEqual(findCitationRanges(['đề tài'], 'tác giả'), []);
  assert.deepEqual(findCitationRanges(['đề tài'], ' '), []);
});
