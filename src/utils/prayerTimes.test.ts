import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePrayerTimesForDate,
  formatCountdown,
  getLocalDateParts,
  getNextFajrCallInfo,
} from './prayerTimes';
import { GLOBAL_CITIES } from '../data/cities';

test('calculates chronological prayer times for Makkah on June 21', () => {
  const makkah = GLOBAL_CITIES.find((c) => c.id === 'makkah')!;
  const date = new Date('2026-06-21T12:00:00Z');
  const times = calculatePrayerTimesForDate(date, makkah, 'UMM_AL_QURA', 'SHAFI');

  assert.equal(times.dateKey, '2026-06-21');
  assert.ok(times.fajr < times.sunrise, 'Fajr must be before Sunrise');
  assert.ok(times.sunrise < times.dhuhr, 'Sunrise must be before Dhuhr');
  assert.ok(times.dhuhr < times.asr, 'Dhuhr must be before Asr');
  assert.ok(times.asr < times.maghrib, 'Asr must be before Maghrib');
  assert.ok(times.maghrib < times.isha, 'Maghrib must be before Isha');

  // Umm al-Qura Isha is strictly 90 minutes after Maghrib
  const diffMin = Math.round((times.isha.getTime() - times.maghrib.getTime()) / 60000);
  assert.equal(diffMin, 90);
});

test('calculates accurate local date and Fajr window for New York in November', () => {
  const nyc = GLOBAL_CITIES.find((c) => c.id === 'new-york')!;
  const date = new Date('2026-11-29T18:00:00Z'); // 1:00 PM EST
  const times = calculatePrayerTimesForDate(date, nyc, 'ISNA', 'SHAFI');
  const fajrLocal = getLocalDateParts(times.fajr, nyc.timeZone);
  const sunriseLocal = getLocalDateParts(times.sunrise, nyc.timeZone);

  // Late November in NYC: Fajr around 5:30-5:45 AM, Sunrise around 7:00 AM
  assert.equal(fajrLocal.hour, 5);
  assert.ok(fajrLocal.minute >= 20 && fajrLocal.minute <= 55, `Unexpected Fajr minute ${fajrLocal.minute}`);
  assert.ok(sunriseLocal.hour === 6 || sunriseLocal.hour === 7);
});

test('Hanafi Asr is strictly later than Shafi Asr', () => {
  const cairo = GLOBAL_CITIES.find((c) => c.id === 'cairo')!;
  const date = new Date('2026-04-15T10:00:00Z');
  const shafi = calculatePrayerTimesForDate(date, cairo, 'EGYPTIAN', 'SHAFI');
  const hanafi = calculatePrayerTimesForDate(date, cairo, 'EGYPTIAN', 'HANAFI');

  assert.ok(hanafi.asr.getTime() > shafi.asr.getTime());
});

test('getNextFajrCallInfo rolls over to tomorrow when today call time passed and honors offset', () => {
  const london = GLOBAL_CITIES.find((c) => c.id === 'london')!;
  // 14:00 UTC in London -> today's Fajr already passed
  const afternoon = new Date('2026-11-29T14:00:00Z');
  const nextCall = getNextFajrCallInfo(afternoon, london, 'MWL', 'SHAFI', -15);

  assert.equal(nextCall.isTomorrow, true);
  assert.ok(nextCall.remainingMs > 0);
  assert.equal(
    nextCall.callTime.getTime(),
    nextCall.fajrTime.getTime() - 15 * 60_000
  );

  // At 02:00 UTC in London -> today's Fajr is still upcoming
  const preDawn = new Date('2026-11-29T02:00:00Z');
  const sameDayCall = getNextFajrCallInfo(preDawn, london, 'MWL', 'SHAFI', 0);
  assert.equal(sameDayCall.isTomorrow, false);
  assert.ok(sameDayCall.callTime.getTime() > preDawn.getTime());
});

test('formatCountdown formats HH:MM:SS cleanly', () => {
  assert.equal(formatCountdown(0), '00:00:00');
  assert.equal(formatCountdown((5 * 3600 + 9 * 60 + 4) * 1000), '05:09:04');
});

test('calculates Dubai Awqaf (IACAD) prayer times with 18.2° Fajr/Isha and UAE adjustments', () => {
  const dubai = GLOBAL_CITIES.find((c) => c.id === 'dubai')!;
  const date = new Date('2026-11-30T10:00:00Z');
  const times = calculatePrayerTimesForDate(date, dubai, 'DUBAI_AWQAF', 'SHAFI');
  const fajrLocal = getLocalDateParts(times.fajr, dubai.timeZone);
  const maghribLocal = getLocalDateParts(times.maghrib, dubai.timeZone);

  assert.equal(times.dateKey, '2026-11-30');
  assert.ok(times.fajr < times.sunrise && times.sunrise < times.dhuhr);
  assert.ok(times.dhuhr < times.asr && times.asr < times.maghrib && times.maghrib < times.isha);
  // Late November in Dubai (UTC+4): Fajr around 5:20-5:35 AM, Maghrib around 5:25-5:40 PM
  assert.equal(fajrLocal.hour, 5);
  assert.ok(fajrLocal.minute >= 15 && fajrLocal.minute <= 40, `Unexpected Dubai Fajr minute ${fajrLocal.minute}`);
  assert.equal(maghribLocal.hour, 17);
});
