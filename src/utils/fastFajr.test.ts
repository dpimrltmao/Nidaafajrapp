import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFastFajrTargetMs,
  describeFastFajrSelection,
  formatShortDelay,
  type FastFajrSelection,
} from './fastFajr';

test('computeFastFajrTargetMs handles presets and clamps minimum 5s', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0, 0);
  const sel: FastFajrSelection = {
    mode: 'preset',
    presetSeconds: 30,
    customValue: 45,
    customUnit: 'seconds',
    exactTimeHHMM: '10:05',
  };
  assert.equal(computeFastFajrTargetMs(sel, now), now.getTime() + 30_000);

  const clamped = computeFastFajrTargetMs({ ...sel, presetSeconds: 1 }, now);
  assert.equal(clamped, now.getTime() + 5_000);
});

test('computeFastFajrTargetMs computes custom seconds and custom minutes accurately', () => {
  const now = new Date(2026, 11, 1, 10, 0, 0, 0);
  const customSec: FastFajrSelection = {
    mode: 'custom_delay',
    presetSeconds: 10,
    customValue: 45,
    customUnit: 'seconds',
    exactTimeHHMM: '10:05',
  };
  assert.equal(computeFastFajrTargetMs(customSec, now), now.getTime() + 45_000);

  const customMin: FastFajrSelection = {
    ...customSec,
    customValue: 3,
    customUnit: 'minutes',
  };
  assert.equal(computeFastFajrTargetMs(customMin, now), now.getTime() + 180_000);
});

test('computeFastFajrTargetMs schedules exact_time today when upcoming and tomorrow when passed', () => {
  const now = new Date(2026, 11, 1, 10, 30, 0, 0);
  const upcoming: FastFajrSelection = {
    mode: 'exact_time',
    presetSeconds: 10,
    customValue: 45,
    customUnit: 'seconds',
    exactTimeHHMM: '10:35',
  };
  const upcomingTarget = new Date(computeFastFajrTargetMs(upcoming, now));
  assert.equal(upcomingTarget.getDate(), 1);
  assert.equal(upcomingTarget.getHours(), 10);
  assert.equal(upcomingTarget.getMinutes(), 35);

  const passed: FastFajrSelection = {
    ...upcoming,
    exactTimeHHMM: '10:15',
  };
  const passedTarget = new Date(computeFastFajrTargetMs(passed, now));
  assert.equal(passedTarget.getDate(), 2);
  assert.equal(passedTarget.getHours(), 10);
  assert.equal(passedTarget.getMinutes(), 15);
});

test('formatShortDelay and describeFastFajrSelection format cleanly', () => {
  assert.equal(formatShortDelay(10), '10s');
  assert.equal(formatShortDelay(90), '1m 30s');
  assert.equal(formatShortDelay(120), '2m');
  assert.equal(
    describeFastFajrSelection({
      mode: 'exact_time',
      presetSeconds: 10,
      customValue: 45,
      customUnit: 'seconds',
      exactTimeHHMM: '05:15',
    }),
    'at 05:15'
  );
});
