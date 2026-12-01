import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { CallPhase, CallSettings, CityLocation, MuezzinId, RingBehavior, WakeLogEntry } from './types/fajr';
import {
  calculatePrayerTimesForDate,
  formatPrayerTime,
  formatCountdown,
  getLocalDateParts,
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
import { adhanAudio } from './utils/adhanAudio';
import {
  computeFastFajrTargetMs,
  describeFastFajrSelection,
  formatShortDelay,
  getDefaultExactTimeHHMM,
  type FastFajrSelection,
} from './utils/fastFajr';
import {
  FajrCall,
  isNativeAndroid,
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
  const [settings, setSettings] = useState<CallSettings>(() => loadPersistedSettings(isNativeAndroid() ? { armed: false } : {}));
  const [logs, setLogs] = useState<WakeLogEntry[]>(() =>
    isNativeAndroid() ? [] : loadPersistedLogs(new Date(), loadPersistedCity().timeZone)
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
  const [nativeError, setNativeError] = useState<string | null>(null);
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
  const androidNative = isNativeAndroid();

  useEffect(() => {
    savePersistedCity(city);
  }, [city]);

  useEffect(() => {
    savePersistedSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!androidNative) savePersistedLogs(logs);
  }, [androidNative, logs]);

  const todayTimes = useMemo(
    () => calculatePrayerTimesForDate(now, city, settings.method, settings.asrMethod),
    [now, city, settings.method, settings.asrMethod]
  );

  const webNextCall = useMemo(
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

  const nativeCallTime = lockScreenStatus?.scheduledAtMs;
  const nextCall = nativeCallTime && nativeCallTime > now.getTime()
    ? {
        callTime: new Date(nativeCallTime),
        fajrTime: new Date(nativeCallTime - settings.offsetMinutes * 60_000),
        isTomorrow: getLocalDateParts(new Date(nativeCallTime - settings.offsetMinutes * 60_000), city.timeZone).dateKey
          !== todayTimes.dateKey,
        countdownFormatted: formatCountdown(nativeCallTime - now.getTime()),
        remainingMs: nativeCallTime - now.getTime(),
      }
    : webNextCall;

  const secondsLeft = lockScreenStatus?.testAtMs && lockScreenStatus.testAtMs > now.getTime()
    ? Math.ceil((lockScreenStatus.testAtMs - now.getTime()) / 1000)
    : null;
  const nativeSnooze = lockScreenStatus?.snoozeAtMs && lockScreenStatus.snoozeAtMs > now.getTime()
    ? new Date(lockScreenStatus.snoozeAtMs)
    : null;

  const reportNativeError = (error: unknown) =>
    setNativeError(error instanceof Error ? error.message : 'Android could not complete the alarm request.');

  useEffect(() => {
    if (!androidNative) return;
    let disposed = false;
    setNativeError(null);
    FajrCall.configureDaily({
      enabled: settings.armed,
      latitude: city.latitude,
      longitude: city.longitude,
      timeZone: city.timeZone,
      method: settings.method,
      offsetMinutes: settings.offsetMinutes,
      callerName: settings.callerName,
      callerSubtitle: settings.callerSubtitle,
      muezzin: settings.muezzin,
      callback: settings.autoCallbackOnMiss,
    }).then((status) => {
      if (!disposed) setLockScreenStatus(status);
    }).catch((error) => {
      if (!disposed) {
        setLockScreenStatus(null);
        reportNativeError(error);
      }
    });
    return () => { disposed = true; };
  }, [
    androidNative, city, settings.armed, settings.method, settings.offsetMinutes,
    settings.callerName, settings.callerSubtitle, settings.muezzin, settings.autoCallbackOnMiss,
  ]);

  const refreshNativeStatus = useCallback(async () => {
    try {
      setLockScreenStatus(await FajrCall.getLockScreenStatus());
    } catch {
      setLockScreenStatus(null);
    }
  }, []);

  useEffect(() => {
    if (!androidNative) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshNativeStatus();
      } else {
        adhanAudio.stop();
        setPreviewingMuezzin(null);
      }
    };
    window.addEventListener('focus', onVisibility);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onVisibility);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [androidNative, refreshNativeStatus]);

  useEffect(() => {
    if (!androidNative || !lockScreenStatus) return;
    const upcoming = [lockScreenStatus.scheduledAtMs, lockScreenStatus.snoozeAtMs, lockScreenStatus.testAtMs]
      .filter((time) => time > Date.now());
    if (!upcoming.length) return;
    const timer = window.setTimeout(refreshNativeStatus, Math.min(...upcoming) - Date.now() + 2_000);
    return () => window.clearTimeout(timer);
  }, [androidNative, lockScreenStatus, refreshNativeStatus]);

  const visibleLogs = useMemo(() => {
    if (!androidNative) return logs;
    const outcomes = new Map(lockScreenStatus?.history.map((entry) => [entry.dateKey, entry.answeredAtMs]));
    const today = new Date(`${todayTimes.dateKey}T12:00:00Z`);
    return Array.from({ length: 7 }, (_, i): WakeLogEntry => {
      const day = new Date(today.getTime() - (6 - i) * 86_400_000);
      const dateKey = day.toISOString().slice(0, 10);
      const answered = outcomes.get(dateKey);
      return {
        dateKey,
        label: day.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        status: answered === undefined ? (i === 6 ? 'upcoming' : 'unrecorded') : answered > 0 ? 'answered' : 'missed',
        answeredAt: answered && answered > 0
          ? formatPrayerTime(new Date(answered), city.timeZone, settings.use24Hour)
          : undefined,
      };
    });
  }, [androidNative, logs, lockScreenStatus, todayTimes.dateKey, city.timeZone, settings.use24Hour]);

  const startIncomingCall = useCallback(
    (asCallback = false, ringOverride?: RingBehavior) => {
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
    },
    [settings.ringBehavior, settings.muezzin]
  );

  // The browser demo uses a foreground timer. Android uses the OS alarm for Fast Fajr.
  useEffect(() => {
    if (androidNative || fastFajrEndsAt === null) return;
    const tick = () => {
      const remainingMs = fastFajrEndsAt - Date.now();
      if (remainingMs <= 0) {
        setWakeBanner(null);
        startIncomingCall();
      } else {
        setFastFajrSecondsLeft(Math.ceil(remainingMs / 1000));
      }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [androidNative, fastFajrEndsAt, startIncomingCall]);

  // URL demo trigger & audio cleanup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!androidNative && params.get('demoCall') === '1') {
      startIncomingCall();
    }
    return () => {
      adhanAudio.stop();
    };
  }, [androidNative, startIncomingCall]);

  // 1-second clock tick + web fallback scheduler
  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = new Date();
      setNow(current);

      if (androidNative) return;
      if (callPhase === 'connected') setCallSeconds((prev) => prev + 1);

      if (callPhase === 'idle') {
        if (snoozeUntil && current.getTime() >= snoozeUntil.getTime()) {
          startIncomingCall(true);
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
            startIncomingCall();
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    androidNative,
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

    adhanAudio.setMuted(false);
    adhanAudio.setSpeakerphone(isSpeakerphone);
    adhanAudio.startAdhan(settings.muezzin, setActivePhraseIndex);
  };

  const handleDeclineCall = () => {
    adhanAudio.stop();
    setCallPhase('idle');
    if (settings.autoCallbackOnMiss) {
      setSnoozeUntil(new Date(Date.now() + 2 * 60_000));
    }
  };

  const handleSnooze5Min = () => {
    adhanAudio.stop();
    setCallPhase('idle');
    setSnoozeUntil(new Date(Date.now() + 5 * 60_000));
  };

  const handleSilenceRing = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    adhanAudio.setMuted(nextMuted);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    adhanAudio.setMuted(nextMuted);
  };

  const handleToggleSpeaker = () => {
    const nextSpeaker = !isSpeakerphone;
    setIsSpeakerphone(nextSpeaker);
    adhanAudio.setSpeakerphone(nextSpeaker);
  };

  const handleReplayAdhan = () => {
    setActivePhraseIndex(0);
    adhanAudio.startAdhan(settings.muezzin, setActivePhraseIndex);
  };

  const handleConfirmAwakeAndEnd = () => {
    adhanAudio.stop();
    setCallPhase('idle');
    const current = new Date();
    const answeredLabel = formatPrayerTime(current, city.timeZone, settings.use24Hour);
    setLogs((prev) => recordTodayFajrAnswered(prev, current, city.timeZone, answeredLabel));
    setWakeBanner(`Fajr call answered at ${answeredLabel} · Today marked awake`);
  };

  const handleSelectCity = (newCity: CityLocation) => {
    setCity(newCity);
    if (!androidNative) setLogs((prev) => reconcileLogsForTimezone(prev, new Date(), newCity.timeZone));
  };

  const handleRequestPermissions = () => {
    FajrCall.requestLockScreenPermissions().then(refreshNativeStatus).catch(reportNativeError);
  };

  const handleOpenBatterySettings = () => {
    FajrCall.openBatteryOptimizationSettings().catch(reportNativeError);
  };

  const handleUpdateFastFajrSelection = (patch: Partial<FastFajrSelection>) => {
    setFastFajrSelection((prev) => ({ ...prev, ...patch }));
  };

  const nativeVoice = {
    callerName: settings.callerName,
    callerSubtitle: settings.callerSubtitle,
    muezzin: settings.muezzin,
  };

  const handleStartFastFajr = () => {
    if (androidNative) {
      setNativeError(null);
      setWakeBanner(null);
    }
    if (androidNative && secondsLeft !== null) {
      FajrCall.cancelTest().then(setLockScreenStatus).catch(reportNativeError);
      return;
    }
    if (fastFajrEndsAt !== null) {
      setFastFajrEndsAt(null);
      setFastFajrSecondsLeft(null);
      adhanAudio.clearPrimed();
      setWakeBanner(null);
      return;
    }
    const nowDate = new Date();
    const target = computeFastFajrTargetMs(fastFajrSelection, nowDate);
    const secondsUntil = Math.max(1, Math.ceil((target - nowDate.getTime()) / 1000));
    const summaryLabel = describeFastFajrSelection(fastFajrSelection);
    const delayFormatted = formatShortDelay(secondsUntil);
    if (androidNative) {
      FajrCall.scheduleTest({ ...nativeVoice, triggerAtMs: target }).then((status) => {
        setLockScreenStatus(status);
        setWakeBanner(`Fast Fajr test scheduled (${summaryLabel}, in ${delayFormatted}). Lock your screen now.`);
      }).catch(reportNativeError);
      return;
    }
    adhanAudio.primeForDelayedStart(settings.muezzin);
    setFastFajrEndsAt(target);
    setFastFajrSecondsLeft(secondsUntil);
    setWakeBanner(`Fast-Fajr test armed — incoming Fajr call will ring in ${delayFormatted}.`);
  };

  const handleTestFajrCall = () => {
    if (androidNative) {
      setNativeError(null);
      adhanAudio.stop();
      setPreviewingMuezzin(null);
      FajrCall.testNow(nativeVoice).catch(reportNativeError);
    } else {
      startIncomingCall();
    }
  };

  const handleToggleArmed = () => {
    const nextArmed = !settings.armed;
    handleUpdateSettings({ armed: nextArmed });
    if (androidNative) {
      setWakeBanner(null);
      return;
    }
    setWakeBanner(
      nextArmed
        ? `Fajr Wake-Up Call enabled — scheduled for ${formatPrayerTime(webNextCall.callTime, city.timeZone, settings.use24Hour)}.`
        : 'Fajr Wake-Up Call disabled — dawn wake calls are paused.'
    );
  };

  const missingCriticalAndroidPerms =
    androidNative &&
    lockScreenStatus !== null &&
    (!lockScreenStatus.notificationsGranted ||
      !lockScreenStatus.channelHigh ||
      !lockScreenStatus.fullScreenAllowed ||
      !lockScreenStatus.exactAlarmAllowed);

  return (
    <div id="top" className="min-h-screen bg-[#0B0F17] text-[#F4F6FA] pl-[var(--safe-left)] pr-[var(--safe-right)] pb-[calc(5rem+var(--safe-bottom))] md:pb-[calc(3.5rem+var(--safe-bottom))]">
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
                  Android alarm setup needs attention
                </p>
                <p className="text-xs text-[#CBD3E1] mt-0.5">
                  {!lockScreenStatus.exactAlarmAllowed
                    ? 'Grant exact alarm access to schedule Fajr and Fast Fajr.'
                    : !lockScreenStatus.notificationsGranted
                      ? 'The alarm can ring. The call screen and notification controls need notifications.'
                      : 'The alarm can ring. Enable full-screen alerts and set the Fajr notification channel to high priority for the locked-screen call.'}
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

        {nativeError && (
          <div role="alert" className="flex items-center justify-between gap-4 rounded-2xl border border-[#E2A856]/50 bg-[#E2A856]/12 px-4 py-3 text-sm text-[#FDE68A]">
            <span>{nativeError}</span>
            <button type="button" aria-label="Dismiss error" onClick={() => setNativeError(null)} className="flex h-10 w-10 shrink-0 items-center justify-center">
              <X className="h-4 w-4" aria-hidden="true" />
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
              snoozeUntil={androidNative ? nativeSnooze : snoozeUntil}
              isAndroidNative={androidNative}
              lockScreenStatus={lockScreenStatus}
              onToggleArmed={handleToggleArmed}
              onOpenCityPicker={() => setCityModalOpen(true)}
              onTestCall={handleTestFajrCall}
              onCancelSnooze={() => {
                if (androidNative) FajrCall.cancelSnooze().then(setLockScreenStatus).catch(reportNativeError);
                else setSnoozeUntil(null);
              }}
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
          onOpenBatterySettings={handleOpenBatterySettings}
          fastFajrSelection={fastFajrSelection}
          onUpdateFastFajrSelection={handleUpdateFastFajrSelection}
          fastFajrSecondsLeft={androidNative ? secondsLeft : fastFajrSecondsLeft}
          onStartFastFajr={handleStartFastFajr}
        />

        {/* 7-Day Fajr Consistency */}
        <StreakPanel logs={visibleLogs} nativeHistory={androidNative} />
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-10 pb-6 text-xs text-[#647084] flex flex-wrap items-center justify-between gap-4 border-t border-white/8 mt-10">
        <span>Nidaa · Astronomical Fajr Wake-Up Call</span>
        <span>
          {androidNative
            ? 'Android schedules wake-up calls on this device.'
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
