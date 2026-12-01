import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { CallPhase, CallSettings, CityLocation, MuezzinId, RingBehavior, WakeLogEntry } from './types/fajr';
import {
  calculatePrayerTimesForDate,
  formatPrayerTime,
  getNextFajrCallInfo,
} from './utils/prayerTimes';
import {
  loadPersistedCity,
  loadPersistedLogs,
  loadPersistedSettings,
  reconcileLogsForTimezone,
  recordTodayFajrAnswered,
  savePersistedCity,
  savePersistedLogs,
  savePersistedSettings,
} from './utils/callState';
import { adhanAudio, FAJR_ADHAN_PHRASES } from './utils/adhanAudio';
import {
  computeFastFajrTargetMs,
  describeFastFajrSelection,
  formatShortDelay,
  getDefaultExactTimeHHMM,
  type FastFajrSelection,
} from './utils/fastFajr';
import {
  addNativeCallListener,
  answerNativeFajrCall,
  cancelNativeFajrCall,
  consumePendingNativeTrigger,
  getNativeLockScreenStatus,
  isNativeAndroid,
  openNativeBatterySettings,
  requestNativeDndAccess,
  requestNativeLockScreenPermissions,
  scheduleNativeFajrCall,
  setNativeCallMuted,
  setNativeCallSpeaker,
  stopNativeFajrCall,
  triggerNativeFajrCallNow,
  type LockScreenStatus,
} from './utils/nativeFajrBridge';
import { TopBar } from './components/TopBar';
import { FajrHeroCard } from './components/FajrHeroCard';
import { PrayerScheduleCard } from './components/PrayerScheduleCard';
import { CallSettingsPanel } from './components/CallSettingsPanel';
import { StreakPanel } from './components/StreakPanel';
import { CityPickerModal } from './components/CityPickerModal';
import { IncomingCallOverlay } from './components/IncomingCallOverlay';
import { MobileBottomNav } from './components/MobileBottomNav';

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [city, setCity] = useState<CityLocation>(() => loadPersistedCity());
  const [settings, setSettings] = useState<CallSettings>(() => loadPersistedSettings());
  const [logs, setLogs] = useState<WakeLogEntry[]>(() =>
    loadPersistedLogs(new Date(), loadPersistedCity().timeZone)
  );

  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [isCallbackCall, setIsCallbackCall] = useState(false);
  const [activePhraseIndex, setActivePhraseIndex] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerphone, setIsSpeakerphone] = useState(true);
  const [snoozeUntil, setSnoozeUntil] = useState<Date | null>(null);
  const [previewingMuezzin, setPreviewingMuezzin] = useState<MuezzinId | null>(null);
  const [wakeBanner, setWakeBanner] = useState<string | null>(null);
  const [lockScreenStatus, setLockScreenStatus] = useState<LockScreenStatus | null>(null);
  const [fastFajrSelection, setFastFajrSelection] = useState<FastFajrSelection>(() => ({
    mode: 'preset',
    presetSeconds: 10,
    customValue: 45,
    customUnit: 'seconds',
    exactTimeHHMM: getDefaultExactTimeHHMM(),
  }));
  const [fastFajrEndsAt, setFastFajrEndsAt] = useState<number | null>(null);
  const [fastFajrSecondsLeft, setFastFajrSecondsLeft] = useState<number | null>(null);
  const [activeRingBehavior, setActiveRingBehavior] = useState<RingBehavior | undefined>(undefined);

  const lastTriggeredMinuteRef = useRef<string | null>(null);
  const lastScheduledKeyRef = useRef<string | null>(null);
  const nativeServiceActiveRef = useRef(false);
  const androidNative = isNativeAndroid();

  useEffect(() => {
    savePersistedCity(city);
  }, [city]);

  useEffect(() => {
    savePersistedSettings(settings);
  }, [settings]);

  useEffect(() => {
    savePersistedLogs(logs);
  }, [logs]);

  const todayTimes = useMemo(
    () => calculatePrayerTimesForDate(now, city, settings.method, settings.asrMethod),
    [now, city, settings.method, settings.asrMethod]
  );

  const nextCall = useMemo(
    () =>
      getNextFajrCallInfo(
        now,
        city,
        settings.method,
        settings.asrMethod,
        settings.offsetMinutes
      ),
    [now, city, settings.method, settings.asrMethod, settings.offsetMinutes]
  );

  const nextCallTimestamp = nextCall.callTime.getTime();
  const snoozeTimestamp = snoozeUntil ? snoozeUntil.getTime() : null;

  // Sync exact Android AlarmManager schedule ONLY when target timestamp or call config actually changes
  useEffect(() => {
    if (!androidNative) return;
    const targetMs = fastFajrEndsAt
      ? fastFajrEndsAt
      : snoozeTimestamp
        ? snoozeTimestamp
        : settings.armed
          ? nextCallTimestamp
          : null;

    const callerName = settings.callerName || 'Fajr Wake Call';
    const isCallback = Boolean(snoozeTimestamp);
    const scheduleKey =
      targetMs && targetMs > Date.now()
        ? `${targetMs}|${callerName}|${settings.callerSubtitle}|${settings.ringBehavior}|${settings.muezzin}|${isCallback}`
        : 'NONE';

    if (lastScheduledKeyRef.current === scheduleKey) {
      return;
    }
    lastScheduledKeyRef.current = scheduleKey;

    if (targetMs && targetMs > Date.now()) {
      scheduleNativeFajrCall({
        triggerAtMs: targetMs,
        callerName,
        callerSubtitle: settings.callerSubtitle,
        ringBehavior: settings.ringBehavior,
        muezzin: settings.muezzin,
        isCallback,
      })
        .then((status) => {
          if (status) {
            setLockScreenStatus(status);
          }
        })
        .catch(() => {});
    } else {
      cancelNativeFajrCall()
        .then(() => getNativeLockScreenStatus())
        .then((status) => {
          if (status) setLockScreenStatus(status);
        })
        .catch(() => {});
    }
  }, [
    androidNative,
    fastFajrEndsAt,
    settings.armed,
    settings.callerName,
    settings.callerSubtitle,
    settings.ringBehavior,
    settings.muezzin,
    nextCallTimestamp,
    snoozeTimestamp,
  ]);

  const startIncomingCall = useCallback(
    (asCallback = false, fromNativeAlarm = false, ringOverride?: RingBehavior) => {
      setPreviewingMuezzin(null);
      setIsMuted(false);
      setIsSpeakerphone(true);
      setActivePhraseIndex(0);
      setCallSeconds(0);
      setIsCallbackCall(asCallback);
      setSnoozeUntil(null);
      setFastFajrEndsAt(null);
      setFastFajrSecondsLeft(null);
      setActiveRingBehavior(ringOverride ?? settings.ringBehavior);
      setCallPhase('ringing');
      nativeServiceActiveRef.current = fromNativeAlarm;

      if (!fromNativeAlarm) {
        adhanAudio.setMuted(false);
        adhanAudio.setSpeakerphone(true);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate([400, 250, 400, 250, 400]);
          } catch {
            // Ignore unsupported vibration
          }
        }
        adhanAudio.startRinging(ringOverride ?? settings.ringBehavior, settings.muezzin, (idx) => {
          setActivePhraseIndex(idx);
        });
      }
    },
    [settings.ringBehavior, settings.muezzin]
  );

  // Fast-Fajr simulation countdown
  useEffect(() => {
    if (fastFajrEndsAt === null) return;

    let fallbackLaunched = false;
    const tick = () => {
      const remainingMs = fastFajrEndsAt - Date.now();
      if (remainingMs <= 0) {
        if (androidNative) {
          // Give Android AlarmManager 2000ms to fire FajrAlarmReceiver cleanly over lock screen;
          // if the app stayed open in the foreground and AlarmManager hasn't fired yet, trigger native service directly.
          setFastFajrSecondsLeft(0);
          if (remainingMs <= -2000 && !fallbackLaunched) {
            fallbackLaunched = true;
            consumePendingNativeTrigger().then((pending) => {
              setFastFajrEndsAt(null);
              setFastFajrSecondsLeft(null);
              setWakeBanner(null);
              if (pending || nativeServiceActiveRef.current) {
                startIncomingCall(false, true);
              } else {
                startIncomingCall(false, true);
                triggerNativeFajrCallNow({
                  callerName: settings.callerName || 'Fajr Wake Call',
                  callerSubtitle: settings.callerSubtitle,
                  ringBehavior: settings.ringBehavior,
                  muezzin: settings.muezzin,
                  isCallback: false,
                }).catch(() => {});
              }
            });
          }
          return;
        }
        setFastFajrEndsAt(null);
        setFastFajrSecondsLeft(null);
        setWakeBanner(null);
        startIncomingCall(false, false);
        return;
      }
      setFastFajrSecondsLeft(Math.ceil(remainingMs / 1000));
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [
    androidNative,
    fastFajrEndsAt,
    settings.callerName,
    settings.callerSubtitle,
    settings.muezzin,
    settings.ringBehavior,
    startIncomingCall,
  ]);

  // Listen for native Android lock-screen wake triggers & check cold-start trigger
  useEffect(() => {
    if (!androidNative) return;

    const refreshStatus = () => {
      getNativeLockScreenStatus().then(setLockScreenStatus).catch(() => {});
    };
    refreshStatus();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshStatus();
      }
    };
    window.addEventListener('focus', refreshStatus);
    document.addEventListener('visibilitychange', onVisibility);

    consumePendingNativeTrigger().then((pending) => {
      if (pending) {
        startIncomingCall(false, true);
      }
    });

    let cleanup: (() => void) | null = null;
    addNativeCallListener((data) => {
      const asCallback = Boolean(data.isCallback);
      if (data.answerImmediately) {
        nativeServiceActiveRef.current = true;
        setIsCallbackCall(asCallback);
        setCallPhase('connected');
        setCallSeconds(0);
        setActivePhraseIndex(0);
        answerNativeFajrCall(data.muezzin ?? settings.muezzin).catch(() => {});
      } else {
        startIncomingCall(asCallback, true);
      }
    }).then((fn) => {
      cleanup = fn;
    });

    return () => {
      window.removeEventListener('focus', refreshStatus);
      document.removeEventListener('visibilitychange', onVisibility);
      cleanup?.();
    };
  }, [androidNative, settings.muezzin, startIncomingCall]);

  // URL demo trigger & audio cleanup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demoCall') === '1') {
      startIncomingCall(false, false);
    }
    return () => {
      adhanAudio.stop();
    };
  }, [startIncomingCall]);

  // 1-second clock tick + web fallback scheduler
  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = new Date();
      setNow(current);

      if (callPhase === 'connected') {
        setCallSeconds((prev) => {
          const nextSec = prev + 1;
          if (nativeServiceActiveRef.current) {
            const estimatedIdx = Math.min(
              FAJR_ADHAN_PHRASES.length - 1,
              Math.floor(nextSec / 16)
            );
            setActivePhraseIndex(estimatedIdx);
          }
          return nextSec;
        });
      }

      if (callPhase === 'idle') {
        if (snoozeUntil && current.getTime() >= snoozeUntil.getTime()) {
          startIncomingCall(true, false);
          return;
        }

        if (settings.armed) {
          const todayCall = new Date(
            todayTimes.fajr.getTime() + settings.offsetMinutes * 60_000
          );
          const diffMs = current.getTime() - todayCall.getTime();
          const minuteKey = `${todayTimes.dateKey}-${todayCall.getHours()}:${todayCall.getMinutes()}`;

          if (diffMs >= 0 && diffMs < 45_000 && lastTriggeredMinuteRef.current !== minuteKey) {
            lastTriggeredMinuteRef.current = minuteKey;
            startIncomingCall(false, false);
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    callPhase,
    snoozeUntil,
    settings.armed,
    settings.offsetMinutes,
    todayTimes,
    startIncomingCall,
  ]);

  const handleUpdateSettings = (patch: Partial<CallSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handlePreviewMuezzin = (muezzinId: MuezzinId) => {
    if (previewingMuezzin === muezzinId) {
      adhanAudio.stop();
      setPreviewingMuezzin(null);
      return;
    }
    setPreviewingMuezzin(muezzinId);
    adhanAudio.setMuted(false);
    adhanAudio.setSpeakerphone(true);
    adhanAudio.startAdhan(
      muezzinId,
      undefined,
      () => setPreviewingMuezzin(null)
    );
  };

  const handleAnswerCall = () => {
    setCallPhase('connected');
    setCallSeconds(0);
    setActivePhraseIndex(0);
    setIsMuted(false);

    if (nativeServiceActiveRef.current) {
      setNativeCallMuted(false).catch(() => {});
      setNativeCallSpeaker(isSpeakerphone).catch(() => {});
      answerNativeFajrCall(settings.muezzin).catch(() => {});
    } else {
      adhanAudio.setMuted(false);
      adhanAudio.setSpeakerphone(isSpeakerphone);
      adhanAudio.startAdhan(
        settings.muezzin,
        (phraseIdx) => setActivePhraseIndex(phraseIdx),
        undefined
      );
    }
  };

  const handleDeclineCall = () => {
    adhanAudio.stop();
    if (nativeServiceActiveRef.current) {
      stopNativeFajrCall().catch(() => {});
      nativeServiceActiveRef.current = false;
    }
    setCallPhase('idle');
    if (settings.autoCallbackOnMiss) {
      setSnoozeUntil(new Date(Date.now() + 2 * 60_000));
    }
  };

  const handleSnooze5Min = () => {
    adhanAudio.stop();
    if (nativeServiceActiveRef.current) {
      stopNativeFajrCall().catch(() => {});
      nativeServiceActiveRef.current = false;
    }
    setCallPhase('idle');
    setSnoozeUntil(new Date(Date.now() + 5 * 60_000));
  };

  const handleSilenceRing = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nativeServiceActiveRef.current) {
      setNativeCallMuted(nextMuted).catch(() => {});
    } else {
      adhanAudio.setMuted(nextMuted);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nativeServiceActiveRef.current) {
      setNativeCallMuted(nextMuted).catch(() => {});
    } else {
      adhanAudio.setMuted(nextMuted);
    }
  };

  const handleToggleSpeaker = () => {
    const nextSpeaker = !isSpeakerphone;
    setIsSpeakerphone(nextSpeaker);
    if (nativeServiceActiveRef.current) {
      setNativeCallSpeaker(nextSpeaker).catch(() => {});
    } else {
      adhanAudio.setSpeakerphone(nextSpeaker);
    }
  };

  const handleReplayAdhan = () => {
    setActivePhraseIndex(0);
    if (nativeServiceActiveRef.current) {
      answerNativeFajrCall(settings.muezzin).catch(() => {});
    } else {
      adhanAudio.startAdhan(settings.muezzin, (idx) => setActivePhraseIndex(idx));
    }
  };

  const handleConfirmAwakeAndEnd = () => {
    adhanAudio.stop();
    if (nativeServiceActiveRef.current) {
      stopNativeFajrCall().catch(() => {});
      nativeServiceActiveRef.current = false;
    }
    setCallPhase('idle');
    const current = new Date();
    const answeredLabel = formatPrayerTime(current, city.timeZone, settings.use24Hour);
    setLogs((prev) => recordTodayFajrAnswered(prev, current, city.timeZone, answeredLabel));
    setWakeBanner(`Fajr call answered at ${answeredLabel} · Today marked awake`);
  };

  const handleSelectCity = (newCity: CityLocation) => {
    setCity(newCity);
    setLogs((prev) => reconcileLogsForTimezone(prev, new Date(), newCity.timeZone));
  };

  const handleRequestPermissions = async () => {
    await requestNativeLockScreenPermissions();
    const updated = await getNativeLockScreenStatus();
    setLockScreenStatus(updated);
  };

  const handleRequestDndAccess = async () => {
    await requestNativeDndAccess();
    const updated = await getNativeLockScreenStatus();
    setLockScreenStatus(updated);
  };

  const handleOpenBatterySettings = async () => {
    await openNativeBatterySettings();
    const updated = await getNativeLockScreenStatus();
    setLockScreenStatus(updated);
  };

  const handleUpdateFastFajrSelection = (patch: Partial<FastFajrSelection>) => {
    setFastFajrSelection((prev) => ({ ...prev, ...patch }));
  };

  const handleStartFastFajr = () => {
    if (fastFajrEndsAt !== null) {
      setFastFajrEndsAt(null);
      setFastFajrSecondsLeft(null);
      adhanAudio.clearPrimed();
      setWakeBanner(null);
      return;
    }
    adhanAudio.primeForDelayedStart(settings.muezzin);
    const nowDate = new Date();
    const target = computeFastFajrTargetMs(fastFajrSelection, nowDate);
    const secondsUntil = Math.max(1, Math.ceil((target - nowDate.getTime()) / 1000));
    const summaryLabel = describeFastFajrSelection(fastFajrSelection);
    const delayFormatted = formatShortDelay(secondsUntil);

    setFastFajrEndsAt(target);
    setFastFajrSecondsLeft(secondsUntil);
    setWakeBanner(
      androidNative
        ? `Fast-Fajr call armed (${summaryLabel} · in ${delayFormatted}) — lock your screen now to test the incoming wake-up call.`
        : `Fast-Fajr test armed — incoming Fajr call will ring in ${delayFormatted}.`
    );
  };

  const handleTestFajrCall = () => {
    if (androidNative) {
      startIncomingCall(false, true);
      triggerNativeFajrCallNow({
        callerName: settings.callerName || 'Fajr Wake Call',
        callerSubtitle: settings.callerSubtitle,
        ringBehavior: settings.ringBehavior,
        muezzin: settings.muezzin,
        isCallback: false,
      }).catch(() => {});
      return;
    }
    startIncomingCall(false, false);
  };

  const handleToggleArmed = () => {
    const nextArmed = !settings.armed;
    handleUpdateSettings({ armed: nextArmed });
    setWakeBanner(
      nextArmed
        ? `Fajr Wake-Up Call enabled — scheduled for ${formatPrayerTime(nextCall.callTime, city.timeZone, settings.use24Hour)}.`
        : 'Fajr Wake-Up Call disabled — dawn wake calls are paused.'
    );
  };

  const missingCriticalAndroidPerms =
    androidNative &&
    lockScreenStatus !== null &&
    (!lockScreenStatus.notificationsGranted ||
      !lockScreenStatus.fullScreenAllowed ||
      !lockScreenStatus.exactAlarmAllowed);

  return (
    <div id="top" className="min-h-screen bg-[#0B0F17] text-[#F4F6FA] pb-20 md:pb-14">
      <TopBar
        armed={settings.armed}
        onToggleArmed={handleToggleArmed}
        onTestCall={handleTestFajrCall}
      />

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-8">
        {missingCriticalAndroidPerms && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E2A856]/50 bg-[#E2A856]/12 px-4 py-3.5 text-sm text-[#FDE68A]"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-[#E2A856] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#F4F6FA]">
                  Android lock-screen permissions are still needed
                </p>
                <p className="text-xs text-[#CBD3E1] mt-0.5">
                  Android blocks locked-screen calls until{' '}
                  {[
                    !lockScreenStatus?.notificationsGranted && 'Notifications',
                    !lockScreenStatus?.fullScreenAllowed && 'Full-screen lock-screen',
                    !lockScreenStatus?.exactAlarmAllowed && 'Exact alarms',
                  ]
                    .filter(Boolean)
                    .join(', ')}{' '}
                  {([
                    !lockScreenStatus?.notificationsGranted,
                    !lockScreenStatus?.fullScreenAllowed,
                    !lockScreenStatus?.exactAlarmAllowed,
                  ].filter(Boolean).length === 1
                    ? 'is'
                    : 'are')}{' '}
                  allowed.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestPermissions}
              className="min-h-[40px] rounded-xl bg-[#E2A856] px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-[#EBB669] transition-colors whitespace-nowrap shrink-0"
            >
              Fix Permissions
            </button>
          </div>
        )}

        {wakeBanner && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/12 px-4 py-3 text-sm text-[#DCFCE7]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" aria-hidden="true" />
              <span>{wakeBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setWakeBanner(null)}
              aria-label="Dismiss confirmation"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Primary 2-Column Balanced Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7">
            <FajrHeroCard
              city={city}
              settings={settings}
              nextCall={nextCall}
              snoozeUntil={snoozeUntil}
              isAndroidNative={androidNative}
              lockScreenStatus={lockScreenStatus}
              onToggleArmed={handleToggleArmed}
              onOpenCityPicker={() => setCityModalOpen(true)}
              onTestCall={handleTestFajrCall}
              onCancelSnooze={() => setSnoozeUntil(null)}
            />
          </div>

          <div className="lg:col-span-5 flex">
            <div className="w-full flex flex-col">
              <PrayerScheduleCard
                city={city}
                now={now}
                todayTimes={todayTimes}
                method={settings.method}
                use24Hour={settings.use24Hour}
              />
            </div>
          </div>
        </div>

        {/* Call Setup & Muezzin Controls */}
        <CallSettingsPanel
          settings={settings}
          previewingMuezzin={previewingMuezzin}
          isAndroidNative={androidNative}
          lockScreenStatus={lockScreenStatus}
          onUpdateSettings={handleUpdateSettings}
          onPreviewMuezzin={handlePreviewMuezzin}
          onRequestLockScreenPermissions={handleRequestPermissions}
          onRequestDndAccess={handleRequestDndAccess}
          onOpenBatterySettings={handleOpenBatterySettings}
          fastFajrSelection={fastFajrSelection}
          onUpdateFastFajrSelection={handleUpdateFastFajrSelection}
          fastFajrSecondsLeft={fastFajrSecondsLeft}
          onStartFastFajr={handleStartFastFajr}
        />

        {/* 7-Day Fajr Consistency */}
        <StreakPanel logs={logs} />
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-10 pb-6 text-xs text-[#647084] flex flex-wrap items-center justify-between gap-4 border-t border-white/8 mt-10">
        <span>Nidaa · Astronomical Fajr Wake-Up Call</span>
        <span>
          {androidNative
            ? 'Native Android AlarmManager armed for locked-screen Fajr calls.'
            : 'Keep this tab open overnight on web, or install the Android APK for locked-screen wake calls.'}
        </span>
      </footer>

      <MobileBottomNav />

      <CityPickerModal
        open={cityModalOpen}
        currentCity={city}
        onClose={() => setCityModalOpen(false)}
        onSelectCity={handleSelectCity}
      />

      <IncomingCallOverlay
        phase={callPhase}
        settings={settings}
        activeRingBehavior={activeRingBehavior}
        city={city}
        fajrTime={todayTimes.fajr}
        now={now}
        activePhraseIndex={activePhraseIndex}
        callSeconds={callSeconds}
        isMuted={isMuted}
        isSpeakerphone={isSpeakerphone}
        isCallback={isCallbackCall}
        onAnswer={handleAnswerCall}
        onDecline={handleDeclineCall}
        onSnooze5Min={handleSnooze5Min}
        onSilenceRing={handleSilenceRing}
        onToggleMute={handleToggleMute}
        onToggleSpeaker={handleToggleSpeaker}
        onReplayAdhan={handleReplayAdhan}
        onConfirmAwakeAndEnd={handleConfirmAwakeAndEnd}
      />
    </div>
  );
}
