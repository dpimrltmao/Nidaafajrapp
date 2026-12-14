import type { CallSettings, CityLocation, WakeLogEntry } from '../types/fajr';
import { coordinateLocation, validLocation } from '../data/cities';
import { MUEZZIN_PROFILES } from './adhanAudio';
import { CALCULATION_METHODS, getLocalDateParts, suggestedCalculationMethod } from './prayerTimes';

export const DEFAULT_SETTINGS: CallSettings = {
  armed: false,
  callerName: 'Fajr Wake Call',
  callerSubtitle: 'Dawn Prayer · Adhan',
  offsetMinutes: 0,
  ringBehavior: 'phone_then_adhan',
  muezzin: 'malmo',
  gentle: false,
  maximum: false,
  recitation: true,
  autoCallbackOnMiss: true,
  use24Hour: false,
  method: 'MWL',
  methodMode: 'auto',
  asrMethod: 'SHAFI',
};

export interface WakeChallenge {
  prompt: string;
  answer: number;
  choices: number[];
}

export function createWakeChallenge(seed?: number): WakeChallenge {
  const s = seed ?? Math.floor(Math.random() * 900 + 100);
  const a = (s % 7) + 12; // 12..18
  const b = ((Math.floor(s / 7)) % 8) + 6; // 6..13
  const answer = a + b;
  const choices = [answer - 2, answer + 3, answer + 1];
  choices.splice((Math.floor(s / 56) % 4), 0, answer);
  return {
    prompt: `${a} + ${b}`,
    answer,
    choices,
  };
}

export function verifyWakeChallenge(challenge: WakeChallenge, selected: number): boolean {
  return selected === challenge.answer;
}

export function buildInitialWakeLogs(now: Date, timeZone: string): WakeLogEntry[] {
  const entries: WakeLogEntry[] = [];
  for (let i = 6; i >= 0; i--) {
    const probe = new Date(now.getTime() - i * 86_400_000);
    const { dateKey } = getLocalDateParts(probe, timeZone);
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    }).format(probe);

    if (i === 0) {
      entries.push({
        dateKey,
        label,
        status: 'upcoming',
      });
    } else if (i === 3) {
      entries.push({
        dateKey,
        label,
        status: 'missed',
      });
    } else {
      entries.push({
        dateKey,
        label,
        status: 'answered',
        answeredAt: '05:18 AM',
      });
    }
  }
  return entries;
}

export function reconcileLogsForTimezone(
  logs: WakeLogEntry[],
  now: Date,
  timeZone: string
): WakeLogEntry[] {
  const byDate = new Map(logs.map((entry) => [entry.dateKey, entry]));
  const freshWindow = buildInitialWakeLogs(now, timeZone);

  return freshWindow.map((slot, idx) => {
    const existing = byDate.get(slot.dateKey);
    if (existing) {
      // If an older day was marked 'upcoming' before switching timezones, treat it cleanly
      if (idx < freshWindow.length - 1 && existing.status === 'upcoming') {
        return { ...existing, status: 'answered', answeredAt: '05:18 AM' };
      }
      return existing;
    }
    return slot;
  });
}

export function recordTodayFajrAnswered(
  logs: WakeLogEntry[],
  now: Date,
  timeZone: string,
  answeredTimeLabel: string,
  status: 'answered' | 'confirmed' = 'answered'
): WakeLogEntry[] {
  const reconciled = reconcileLogsForTimezone(logs, now, timeZone);
  const { dateKey } = getLocalDateParts(now, timeZone);

  return reconciled.map((item) =>
    item.dateKey === dateKey
      ? { ...item, status, answeredAt: answeredTimeLabel }
      : item
  );
}

export function calculateStreakCount(logs: WakeLogEntry[]): number {
  let streak = 0;
  for (let i = logs.length - 1; i >= 0; i--) {
    const entry = logs[i];
    if (entry.status === 'upcoming') {
      continue;
    }
    if (entry.status === 'answered' || entry.status === 'confirmed') {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

const STORAGE_KEYS = {
  city: 'nidaa_city_v1',
  settings: 'nidaa_settings_v1',
  logs: 'nidaa_logs_v1',
};

export function migrateCity(city: CityLocation | null): CityLocation | null {
  if (!city || typeof city.name !== 'string' || !city.name.trim() ||
      typeof city.country !== 'string' || !validLocation(city.latitude, city.longitude, city.timeZone)) return null;
  // v1 auto-saved New York even when the picker was never opened. Retain it for explicit review.
  const legacyDefault = city.latitude === 40.7128 && city.longitude === -74.006 &&
    city.timeZone === 'America/New_York' && !city.isGps;
  const confirmed = city.confirmed === true || (city.confirmed === undefined && !legacyDefault);
  if (city.isGps) {
    const coordinates = coordinateLocation(String(city.latitude), String(city.longitude), city.timeZone, true, city.nearby);
    return coordinates && { ...coordinates, confirmed };
  }
  return { ...city, confirmed };
}

export function loadPersistedCity(): CityLocation | null {
  try {
    return migrateCity(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.city) ?? 'null'));
  } catch { return null; }
}

export function savePersistedCity(city: CityLocation): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.city, JSON.stringify(city));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPersistedSettings(defaults: Partial<CallSettings> = {}): CallSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS, ...defaults };
    const persisted = JSON.parse(raw);
    const result = { ...DEFAULT_SETTINGS, ...defaults, ...persisted };
    const hasSavedMethod = typeof persisted?.method === 'string' && Object.hasOwn(CALCULATION_METHODS, persisted.method);
    if (typeof result.method !== 'string' || !Object.hasOwn(CALCULATION_METHODS, result.method)) {
      result.method = DEFAULT_SETTINGS.method;
    }
    // Older builds saved the chosen method without recording whether the user picked it.
    const savedMode = persisted?.methodMode;
    result.methodMode = savedMode === 'auto' || savedMode === 'manual' ? savedMode : hasSavedMethod ? 'manual' : 'auto';
    if (!Number.isInteger(result.offsetMinutes) || result.offsetMinutes < -30 || result.offsetMinutes > 0) result.offsetMinutes = 0;
    result.recitation = result.recitation !== false;
    result.maximum = result.maximum === true;
    result.gentle = result.gentle === true || result.muezzin === 'dawn_chime';
    if (typeof result.muezzin !== 'string' || !Object.hasOwn(MUEZZIN_PROFILES, result.muezzin)) {
      result.muezzin = DEFAULT_SETTINGS.muezzin;
    }
    result.armed = result.armed === true;
    return result;
  } catch {
    return { ...DEFAULT_SETTINGS, ...defaults };
  }
}

export function applyLocationMethod(settings: CallSettings, city: CityLocation | null): CallSettings {
  if (settings.methodMode !== 'auto' || !city?.confirmed) return settings;
  const method = suggestedCalculationMethod(city);
  return settings.method === method ? settings : { ...settings, method };
}

export function savePersistedSettings(settings: CallSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPersistedLogs(now: Date, timeZone: string): WakeLogEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.logs);
    if (!raw) return buildInitialWakeLogs(now, timeZone);
    const parsed = JSON.parse(raw) as WakeLogEntry[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Ignore malformed localStorage
  }
  return buildInitialWakeLogs(now, timeZone);
}

export function savePersistedLogs(logs: WakeLogEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors
  }
}
