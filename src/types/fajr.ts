export type CalculationMethodId =
  | 'ISNA'
  | 'MWL'
  | 'UMM_AL_QURA'
  | 'EGYPTIAN'
  | 'KARACHI'
  | 'DUBAI_AWQAF';

export type AsrMethod = 'SHAFI' | 'HANAFI';

export type MuezzinId = 'malmo' | 'bodufolhudhoo';

export type RingBehavior = 'phone_then_adhan' | 'direct_adhan';

export interface NearbyPlace {
  name: string;
  country: string;
}

export interface CityLocation {
  id: string;
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  isGps?: boolean;
  nearby?: NearbyPlace;
  region?: string;
  confirmed?: boolean;
}

export interface CallSettings {
  armed: boolean;
  callerName: string;
  callerSubtitle: string;
  offsetMinutes: number; // 0 = exact Fajr, -10 = 10 min before Fajr
  ringBehavior: RingBehavior;
  muezzin: MuezzinId;
  gentle: boolean;
  maximum: boolean;
  recitation: boolean;
  autoCallbackOnMiss: boolean;
  use24Hour: boolean;
  method: CalculationMethodId;
  methodMode: 'auto' | 'manual';
  asrMethod: AsrMethod;
}

export type PrayerName = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export interface DailyPrayerTimes {
  estimate?: 'polar' | 'seventh';
  dateKey: string; // YYYY-MM-DD in location's timezone
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
}

export interface NextFajrCallInfo {
  callTime: Date;
  fajrTime: Date;
  isTomorrow: boolean;
  remainingMs: number;
  countdownFormatted: string;
}

export type WakeLogStatus = 'answered' | 'confirmed' | 'missed' | 'upcoming' | 'unrecorded';

export interface WakeLogEntry {
  dateKey: string; // YYYY-MM-DD
  label: string;   // e.g. "Mon"
  status: WakeLogStatus;
  answeredAt?: string; // HH:mm formatted
}

export type CallPhase = 'idle' | 'ringing' | 'connected' | 'quiz';

export interface AdhanPhrase {
  arabic: string;
  transliteration: string;
  english: string;
  durationMs: number;
  notes: number[]; // Frequencies in Hz for Maqam synthesis
}
