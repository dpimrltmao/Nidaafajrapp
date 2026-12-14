import type {
  AsrMethod,
  CalculationMethodId,
  CityLocation,
  DailyPrayerTimes,
  NextFajrCallInfo,
} from '../types/fajr';

export interface CalculationMethodConfig {
  id: CalculationMethodId;
  label: string;
  region: string;
  fajrAngle: number;
  ishaAngle?: number;
  ishaMinutesAfterMaghrib?: number;
  adjustments?: {
    fajr?: number;
    sunrise?: number;
    dhuhr?: number;
    asr?: number;
    maghrib?: number;
    isha?: number;
  };
}

export const CALCULATION_METHODS: Record<CalculationMethodId, CalculationMethodConfig> = {
  ISNA: {
    id: 'ISNA',
    label: 'ISNA (North America)',
    region: '15° Fajr / 15° Isha',
    fajrAngle: 15,
    ishaAngle: 15,
  },
  MWL: {
    id: 'MWL',
    label: 'Muslim World League',
    region: '18° Fajr / 17° Isha',
    fajrAngle: 18,
    ishaAngle: 17,
  },
  UMM_AL_QURA: {
    id: 'UMM_AL_QURA',
    label: 'Umm al-Qura (Makkah)',
    region: '18.5° Fajr / 90m Isha',
    fajrAngle: 18.5,
    ishaMinutesAfterMaghrib: 90,
  },
  EGYPTIAN: {
    id: 'EGYPTIAN',
    label: 'Egyptian General Authority',
    region: '19.5° Fajr / 17.5° Isha',
    fajrAngle: 19.5,
    ishaAngle: 17.5,
  },
  KARACHI: {
    id: 'KARACHI',
    label: 'Univ. of Islamic Sciences, Karachi',
    region: '18° Fajr / 18° Isha',
    fajrAngle: 18,
    ishaAngle: 18,
  },
  DUBAI_AWQAF: {
    id: 'DUBAI_AWQAF',
    label: 'Dubai Awqaf (IACAD / UAE)',
    region: '18.2° Fajr / 18.2° Isha',
    fajrAngle: 18.2,
    ishaAngle: 18.2,
    adjustments: {
      fajr: 0,
      sunrise: 3,
      dhuhr: 3,
      asr: 3,
      maghrib: 3,
      isha: 0,
    },
  },
};

const REGIONAL_METHODS: ReadonlyMap<string, CalculationMethodId> = new Map([
  ['united arab emirates', 'DUBAI_AWQAF'],
  ['saudi arabia', 'UMM_AL_QURA'],
  ['egypt', 'EGYPTIAN'],
  ['pakistan', 'KARACHI'],
  ['united states', 'ISNA'],
  ['canada', 'ISNA'],
]);

const ZONE_METHODS: ReadonlyMap<string, CalculationMethodId> = new Map([
  ['Asia/Dubai', 'DUBAI_AWQAF'],
  ['Asia/Riyadh', 'UMM_AL_QURA'],
  ['Africa/Cairo', 'EGYPTIAN'],
  ['Asia/Karachi', 'KARACHI'],
  ...['New_York', 'Detroit', 'Chicago', 'Denver', 'Phoenix', 'Los_Angeles',
    'Anchorage', 'Toronto', 'Vancouver', 'Edmonton', 'Winnipeg', 'Halifax', 'St_Johns']
    .map(zone => ['America/' + zone, 'ISNA'] as const),
]);

export function suggestedCalculationMethod(city: CityLocation): CalculationMethodId {
  const byCountry = REGIONAL_METHODS.get(city.country.toLowerCase().trim());
  const byZone = ZONE_METHODS.get(city.timeZone);
  // The city returned by a GPS lookup is only a nearby label. Prefer the confirmed zone there.
  return (city.isGps ? byZone ?? byCountry : byCountry ?? byZone) ?? 'MWL';
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function sinDeg(deg: number): number {
  return Math.sin(deg * D2R);
}
function cosDeg(deg: number): number {
  return Math.cos(deg * D2R);
}
function tanDeg(deg: number): number {
  return Math.tan(deg * D2R);
}
function asinDeg(val: number): number {
  return Math.asin(Math.max(-1, Math.min(1, val))) * R2D;
}
function acosDeg(val: number): number {
  return Math.acos(Math.max(-1, Math.min(1, val))) * R2D;
}
function atan2Deg(y: number, x: number): number {
  return Math.atan2(y, x) * R2D;
}
function arccotDeg(x: number): number {
  return Math.atan(1 / x) * R2D;
}
function fixAngle(angle: number): number {
  return angle - 360 * Math.floor(angle / 360);
}
function fixHour(hour: number): number {
  return hour - 24 * Math.floor(hour / 24);
}

/**
 * Extracts calendar date components (year, month 1-12, day) in the given IANA timezone.
 */
export function getLocalDateParts(
  date: Date,
  timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number; second: number; dateKey: string } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = get('hour') % 24;
  const minute = get('minute');
  const second = get('second');
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return { year, month, day, hour, minute, second, dateKey };
}

/**
 * Returns timezone offset in hours relative to UTC for a given instant and IANA timezone.
 * Positive west? No — standard East-positive (e.g. UTC+3 = +3, UTC-5 = -5).
 */
export function getTimeZoneOffsetHours(date: Date, timeZone: string): number {
  const utcParts = getLocalDateParts(date, 'UTC');
  const tzParts = getLocalDateParts(date, timeZone);

  const utcMs = Date.UTC(
    utcParts.year,
    utcParts.month - 1,
    utcParts.day,
    utcParts.hour,
    utcParts.minute,
    utcParts.second
  );
  const tzMs = Date.UTC(
    tzParts.year,
    tzParts.month - 1,
    tzParts.day,
    tzParts.hour,
    tzParts.minute,
    tzParts.second
  );
  return (tzMs - utcMs) / 3600000;
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { declination: number; equationOfTime: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * sinDeg(g) + 0.02 * sinDeg(2 * g));
  const e = 23.439 - 0.00000036 * D;

  const RA = atan2Deg(cosDeg(e) * sinDeg(L), cosDeg(L)) / 15;
  const declination = asinDeg(sinDeg(e) * sinDeg(L));
  const equationOfTime = q / 15 - fixHour(RA);

  return { declination, equationOfTime };
}

function computeSolarNoonHours(
  jd: number,
  longitude: number,
  tzOffsetHours: number
): number {
  const { equationOfTime } = sunPosition(jd);
  return fixHour(12 + tzOffsetHours - longitude / 15 - equationOfTime);
}

function computeHourAngleHours(
  jd: number,
  latitude: number,
  angleBelowHorizon: number
): number | null {
  const { declination } = sunPosition(jd);
  const numerator = -sinDeg(angleBelowHorizon) - sinDeg(latitude) * sinDeg(declination);
  const denominator = cosDeg(latitude) * cosDeg(declination);
  if (Math.abs(denominator) < 1e-9) return null;
  const ratio = numerator / denominator;
  if (ratio < -1 || ratio > 1) return null;
  return acosDeg(ratio) / 15;
}

function computeAsrHourAngleHours(
  jd: number,
  latitude: number,
  shadowFactor: number
): number {
  const { declination } = sunPosition(jd);
  const solarAltitude = arccotDeg(shadowFactor + tanDeg(Math.abs(latitude - declination)));
  const ha = computeHourAngleHours(jd, latitude, -solarAltitude);
  return ha ?? 4;
}

// The solar calculation already includes the noon offset. Undo that same offset
// once. Applying the event's offset here would shift pre-transition events by an hour.
function solarInstant(year: number, month: number, day: number, hours: number, offset: number) {
  return new Date(Date.UTC(year, month - 1, day) + Math.round((hours - offset) * 3600) * 1000);
}

export function calculatePrayerTimesForDate(
  referenceDate: Date,
  location: CityLocation,
  methodId: CalculationMethodId,
  asrMethod: AsrMethod
): DailyPrayerTimes {
  const method = CALCULATION_METHODS[methodId];
  const { year, month, day, dateKey } = getLocalDateParts(referenceDate, location.timeZone);
  const noonProbe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const tzOffset = getTimeZoneOffsetHours(noonProbe, location.timeZone);

  // Base Julian date at local noon for iterative precision
  const jdMidnight = julianDate(year, month, day) - location.longitude / 360;

  const solarNoonH = computeSolarNoonHours(jdMidnight + 0.5, location.longitude, tzOffset);
  const dhuhrH = solarNoonH + (method.adjustments?.dhuhr ?? 1) / 60;
  const sunriseAngle = computeHourAngleHours(jdMidnight + 0.25, location.latitude, 0.833);
  const sunriseHa = sunriseAngle ?? 6;
  const sunsetAngle = computeHourAngleHours(jdMidnight + 0.75, location.latitude, 0.833);
  const sunsetHa = sunsetAngle ?? 6;

  const sunriseH = solarNoonH - sunriseHa + (method.adjustments?.sunrise ?? 0) / 60;
  const maghribH = solarNoonH + sunsetHa + (method.adjustments?.maghrib ?? 0) / 60;

  // High-latitude fallback: 1/7th of night when solar depression isn't reached
  const nightDuration = 24 - (maghribH - sunriseH);

  const fajrHa = computeHourAngleHours(jdMidnight + 0.2, location.latitude, method.fajrAngle);
  const fajrH =
    (fajrHa !== null ? solarNoonH - fajrHa : sunriseH - nightDuration / 7) +
    (method.adjustments?.fajr ?? 0) / 60;

  const shadowFactor = asrMethod === 'HANAFI' ? 2 : 1;
  const asrH =
    solarNoonH +
    computeAsrHourAngleHours(jdMidnight + 0.65, location.latitude, shadowFactor) +
    (method.adjustments?.asr ?? 0) / 60;

  let ishaH: number;
  if (method.ishaMinutesAfterMaghrib !== undefined) {
    ishaH = maghribH + method.ishaMinutesAfterMaghrib / 60;
  } else {
    const ishaAngle = method.ishaAngle ?? 17;
    const ishaHa = computeHourAngleHours(jdMidnight + 0.8, location.latitude, ishaAngle);
    ishaH =
      (ishaHa !== null ? solarNoonH + ishaHa : maghribH + nightDuration / 7) +
      (method.adjustments?.isha ?? 0) / 60;
  }

  return {
    dateKey,
    estimate: sunriseAngle === null || sunsetAngle === null ? 'polar' : fajrHa === null ? 'seventh' : undefined,
    fajr: solarInstant(year, month, day, fajrH, tzOffset),
    sunrise: solarInstant(year, month, day, sunriseH, tzOffset),
    dhuhr: solarInstant(year, month, day, dhuhrH, tzOffset),
    asr: solarInstant(year, month, day, asrH, tzOffset),
    maghrib: solarInstant(year, month, day, maghribH, tzOffset),
    isha: solarInstant(year, month, day, ishaH, tzOffset),
  };
}

export function formatCountdown(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatPrayerTime(
  date: Date,
  timeZone: string,
  use24Hour = false
): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: use24Hour ? '2-digit' : 'numeric',
    minute: '2-digit',
    hour12: !use24Hour,
  }).format(date);
}

export function formatLocalClock(
  date: Date,
  timeZone: string,
  use24Hour = false
): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: use24Hour ? '2-digit' : 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24Hour,
  }).format(date);
}

export function getNextFajrCallInfo(
  now: Date,
  location: CityLocation,
  methodId: CalculationMethodId,
  asrMethod: AsrMethod,
  offsetMinutes: number
): NextFajrCallInfo {
  const local = getLocalDateParts(now, location.timeZone);
  let next: NextFajrCallInfo | undefined;
  // Like FajrTime.next, allow a lead time to cross midnight and advance by civil days.
  for (let delta = -1; delta <= 2; delta++) {
    const noon = Date.UTC(local.year, local.month - 1, local.day + delta, 12);
    const probe = new Date(noon - getTimeZoneOffsetHours(new Date(noon), location.timeZone) * 3600000);
    const times = calculatePrayerTimesForDate(probe, location, methodId, asrMethod);
    const callTime = new Date(times.fajr.getTime() + offsetMinutes * 60000);
    const remainingMs = callTime.getTime() - now.getTime();
    if (remainingMs <= 0 || (next && remainingMs >= next.remainingMs)) continue;
    next = { callTime, fajrTime: times.fajr, isTomorrow: times.dateKey > local.dateKey,
      remainingMs, countdownFormatted: formatCountdown(remainingMs) };
  }
  if (!next) throw new Error('Unable to calculate the next Fajr.');
  return next;
}
