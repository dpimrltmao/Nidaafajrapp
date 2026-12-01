import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import type { MuezzinId, RingBehavior } from '../types/fajr';

export interface LockScreenStatus {
  notificationsGranted: boolean;
  exactAlarmAllowed: boolean;
  fullScreenAllowed: boolean;
  dndAccessGranted: boolean;
  batteryOptimizationIgnored: boolean;
  scheduledAtMs?: number;
  systemAlarmAtMs?: number;
}

export interface ScheduleCallResult extends LockScreenStatus {
  scheduled: boolean;
  triggerAtMs: number;
}

interface FajrCallPluginInterface {
  scheduleCall(options: {
    triggerAtMs: number;
    callerName: string;
    callerSubtitle: string;
    ringBehavior: RingBehavior;
    muezzin: MuezzinId;
    isCallback: boolean;
  }): Promise<ScheduleCallResult>;
  cancelCall(): Promise<void>;
  triggerCallNow(options: {
    callerName: string;
    callerSubtitle: string;
    ringBehavior: RingBehavior;
    muezzin: MuezzinId;
    isCallback: boolean;
  }): Promise<void>;
  answerCall(options: { muezzin: MuezzinId }): Promise<void>;
  stopCall(): Promise<void>;
  setMuted(options: { muted: boolean }): Promise<void>;
  setSpeaker(options: { speaker: boolean }): Promise<void>;
  consumePendingTrigger(): Promise<{ pending: boolean }>;
  getLockScreenStatus(): Promise<LockScreenStatus>;
  requestLockScreenPermissions(): Promise<void>;
  requestDndAccess(): Promise<void>;
  openBatteryOptimizationSettings(): Promise<void>;
  addListener(
    eventName: 'fajrCallTriggered',
    listenerFunc: (data: { answerImmediately?: boolean; muezzin?: MuezzinId; isCallback?: boolean }) => void
  ): Promise<PluginListenerHandle>;
}

const FajrCall = registerPlugin<FajrCallPluginInterface>('FajrCall');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function scheduleNativeFajrCall(options: {
  triggerAtMs: number;
  callerName: string;
  callerSubtitle: string;
  ringBehavior: RingBehavior;
  muezzin: MuezzinId;
  isCallback: boolean;
}): Promise<ScheduleCallResult | null> {
  if (!isNativeAndroid()) return null;
  return await FajrCall.scheduleCall(options);
}

export async function cancelNativeFajrCall(): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.cancelCall();
}

export async function triggerNativeFajrCallNow(options: {
  callerName: string;
  callerSubtitle: string;
  ringBehavior: RingBehavior;
  muezzin: MuezzinId;
  isCallback: boolean;
}): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.triggerCallNow(options);
}

export async function answerNativeFajrCall(muezzin: MuezzinId): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.answerCall({ muezzin });
}

export async function stopNativeFajrCall(): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.stopCall();
}

export async function setNativeCallMuted(muted: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.setMuted({ muted });
}

export async function setNativeCallSpeaker(speaker: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.setSpeaker({ speaker });
}

export async function consumePendingNativeTrigger(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await FajrCall.consumePendingTrigger();
    return Boolean(res?.pending);
  } catch {
    return false;
  }
}

export async function addNativeCallListener(
  cb: (data: { answerImmediately?: boolean; muezzin?: MuezzinId; isCallback?: boolean }) => void
): Promise<(() => void) | null> {
  if (!isNativeAndroid()) return null;
  const handle = await FajrCall.addListener('fajrCallTriggered', cb);
  return () => {
    handle.remove().catch(() => {});
  };
}

export async function getNativeLockScreenStatus(): Promise<LockScreenStatus | null> {
  if (!isNativeAndroid()) return null;
  try {
    return await FajrCall.getLockScreenStatus();
  } catch {
    return null;
  }
}

export async function requestNativeLockScreenPermissions(): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.requestLockScreenPermissions();
}

export async function requestNativeDndAccess(): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.requestDndAccess();
}

export async function openNativeBatterySettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  await FajrCall.openBatteryOptimizationSettings();
}
