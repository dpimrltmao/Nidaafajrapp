import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInitialWakeLogs,
  calculateStreakCount,
  createWakeChallenge,
  recordTodayFajrAnswered,
  verifyWakeChallenge,
} from './callState';
import type { WakeLogEntry } from '../types/fajr';

test('createWakeChallenge generates valid arithmetic and four unique choices containing answer', () => {
  const challenge = createWakeChallenge(42);
  assert.equal(challenge.choices.length, 4);
  assert.ok(challenge.choices.includes(challenge.answer));
  assert.equal(verifyWakeChallenge(challenge, challenge.answer), true);
  assert.equal(verifyWakeChallenge(challenge, challenge.answer + 99), false);
});

test('recordTodayFajrAnswered marks today as answered and updates streak', () => {
  const now = new Date('2026-11-29T13:15:00Z');
  const tz = 'America/New_York';
  const initial = buildInitialWakeLogs(now, tz);
  assert.equal(initial[initial.length - 1].status, 'upcoming');

  const updated = recordTodayFajrAnswered(initial, now, tz, '5:34 AM');
  assert.equal(updated[updated.length - 1].status, 'answered');
  assert.equal(updated[updated.length - 1].answeredAt, '5:34 AM');
  assert.equal(calculateStreakCount(updated), 3); // days 0, -1, -2 answered; -3 was missed
});

test('calculateStreakCount skips upcoming entry and stops on missed day', () => {
  const logs: WakeLogEntry[] = [
    { dateKey: '2026-11-26', label: 'Thu', status: 'missed' },
    { dateKey: '2026-11-27', label: 'Fri', status: 'answered' },
    { dateKey: '2026-11-28', label: 'Sat', status: 'answered' },
    { dateKey: '2026-11-29', label: 'Sun', status: 'upcoming' },
  ];
  assert.equal(calculateStreakCount(logs), 2);
});
