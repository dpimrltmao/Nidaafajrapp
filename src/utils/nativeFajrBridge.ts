import { Capacitor, registerPlugin } from '@capacitor/core';
import type { CalculationMethodId, MuezzinId, NearbyPlace } from '../types/fajr';

export interface LockScreenStatus {
  alarmLevel: number;
  alarmMax: number;
  fixedVolume: boolean;
  interruptionFilter: number;
  externalOutput: boolean;
  volumeUnavailable?: boolean;
  notificationsGranted: boolean;
  channelHigh: boolean;
  exactAlarmAllowed: boolean;
  fullScreenAllowed: boolean;
  batteryOptimizationIgnored: boolean;
  scheduledAtMs: number;
  testAtMs: number;
  stepTracking: 'ready' | 'no_sensor' | 'permission_required';
  callbackAtMs: number;
  history: Array<{ dateKey: string; status: 'answered' | 'confirmed' | 'missed'; atMs: number }>;
}

interface Voice {
  callerName: string;
  callerSubtitle: string;
  muezzin: MuezzinId;
  gentle: boolean;
  maximum: boolean;
  recitation: boolean;
}

export interface LocationDiagnostics {
  androidApi: number;
  permission: string;
  location?: string;
  providers: Record<string, string>;
  source?: string;
  lastKnown?: boolean;
  ageMinutes?: number;
  elapsedMs: number;
}

interface FajrCallPlugin {
  lookupNearbyPlace(options: { latitude: number; longitude: number }): Promise<Partial<NearbyPlace>>;
  getApproximateLocation(): Promise<{ latitude: number; longitude: number; diagnostics?: LocationDiagnostics }>;
  openSoundSettings(): Promise<void>;
  disableDaily(options: {maximum: boolean; recitation: boolean}): Promise<LockScreenStatus>;
  configureDaily(options: Voice & {
    enabled: boolean;
    locationConfirmed: true;
    latitude: number;
    longitude: number;
    timeZone: string;
    method: CalculationMethodId;
    offsetMinutes: number;
    callback: boolean;
  }): Promise<LockScreenStatus>;
  scheduleTest(options: Voice & { triggerAtMs: number }): Promise<LockScreenStatus>;
  testNow(options: Voice): Promise<void>;
  cancelTest(): Promise<LockScreenStatus>;
  cancelCallback(): Promise<LockScreenStatus>;
  getLockScreenStatus(): Promise<LockScreenStatus>;
  requestLockScreenPermissions(): Promise<void>;
  requestStepPermission(): Promise<LockScreenStatus>;
  openBatteryOptimizationSettings(): Promise<void>;
}

export const FajrCall = registerPlugin<FajrCallPlugin>('FajrCall');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
