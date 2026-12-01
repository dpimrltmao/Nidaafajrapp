export type FastFajrMode = 'preset' | 'custom_delay' | 'exact_time';

export type FastFajrUnit = 'seconds' | 'minutes';

export interface FastFajrSelection {
  mode: FastFajrMode;
  presetSeconds: number;
  customValue: number;
  customUnit: FastFajrUnit;
  exactTimeHHMM: string; // "HH:MM" 24-hour string
}

export const FAST_FAJR_PRESETS = [
  { label: '5s', seconds: 5 },
  { label: '10s', seconds: 10 },
  { label: '30s', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '5m', seconds: 300 },
] as const;

export function getDefaultExactTimeHHMM(now: Date = new Date()): string {
  const target = new Date(now.getTime() + 2 * 60_000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Computes the target epoch milliseconds for a Fast-Fajr test trigger.
 * Supports quick presets, custom delay (seconds or minutes), or an exact local HH:MM time.
 */
export function computeFastFajrTargetMs(
  selection: FastFajrSelection,
  now: Date = new Date()
): number {
  const nowMs = now.getTime();

  if (selection.mode === 'preset') {
    const safeSec = Math.max(5, Math.min(3600, Math.round(selection.presetSeconds || 10)));
    return nowMs + safeSec * 1000;
  }

  if (selection.mode === 'custom_delay') {
    const raw = Number.isFinite(selection.customValue) ? selection.customValue : 10;
    const clamped = Math.max(1, Math.min(180, Math.round(raw)));
    const multiplier = selection.customUnit === 'minutes' ? 60_000 : 1000;
    const delayMs = Math.max(5_000, clamped * multiplier);
    return nowMs + delayMs;
  }

  // exact_time ("HH:MM" on device local clock)
  const match = /^(\d{1,2}):(\d{2})$/.exec(selection.exactTimeHHMM.trim());
  if (!match) {
    return nowMs + 60_000;
  }
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));

  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );

  // If that clock time has already passed today (or is <= 2 seconds away), schedule for tomorrow
  if (candidate.getTime() <= nowMs + 2000) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate.getTime();
}

export function formatShortDelay(totalSeconds: number): string {
  const sec = Math.max(0, Math.ceil(totalSeconds));
  if (sec < 60) {
    return `${sec}s`;
  }
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m ${String(remSec).padStart(2, '0')}s`;
  }
  return remSec === 0 ? `${mins}m` : `${mins}m ${String(remSec).padStart(2, '0')}s`;
}

export function describeFastFajrSelection(selection: FastFajrSelection): string {
  if (selection.mode === 'preset') {
    return formatShortDelay(selection.presetSeconds);
  }
  if (selection.mode === 'custom_delay') {
    const val = Math.max(1, Math.min(180, Math.round(selection.customValue || 10)));
    return selection.customUnit === 'minutes' ? `${val}m` : `${Math.max(5, val)}s`;
  }
  return selection.exactTimeHHMM ? `at ${selection.exactTimeHHMM}` : 'at selected time';
}
