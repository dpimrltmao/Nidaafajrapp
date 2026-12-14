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
  applyLocationMethod,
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
import { AlarmVolumePanel } from './components/AlarmVolumePanel';
import { TopBar } from './components/TopBar';
import { DawnBackdrop, FajrHeroCard } from './components/FajrHeroCard';
import { PrayerScheduleCard } from './components/PrayerScheduleCard';
import { CallSettingsPanel } from './components/CallSettingsPanel';
import { StreakPanel } from './components/StreakPanel';
import { CityPickerModal } from './components/CityPickerModal';
import { IncomingCallOverlay } from './components/IncomingCallOverlay';
import { AppNavigation } from './components/AppNavigation';
import { MuezzinPanel } from './components/MuezzinPanel';
import { PrayerCalculationSettings } from './components/PrayerCalculationSettings';
import { readAppTab } from './utils/appNavigation';

export default function App() {
  const [activeTab, setActiveTab] = useState(() => readAppTab(window.location.hash));
  const [now, setNow] = useState<Date>(() => new Date());
  const [savedCity, setCity] = useState(loadPersistedCity);
  const city = savedCity?.confirmed ? savedCity : null;
  const zone = city?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [settings, setSettings] = useState<CallSettings>(() => {
    const stored = loadPersistedSettings();
    return city ? applyLocationMethod(stored, city) : { ...stored, armed: false };
  });
  const [logs, setLogs] = useState<WakeLogEntry[]>(() =>
    isNativeAndroid() ? [] : loadPersistedLogs(new Date(), zone)
  );

  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const webCall = useRef<{ phase: CallPhase; test: boolean; answered: boolean }>({
    phase: 'idle', test: false, answered: false,
  });
  const setWebCallPhase = useCallback((phase: CallPhase) => {
    webCall.current.phase = phase;
    setCallPhase(phase);
  }, []);
  const [activePhraseIndex, setActivePhraseIndex] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerphone, setIsSpeakerphone] = useState(true);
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
    const navigate = () => {
      setActiveTab(readAppTab(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useEffect(() => {
    if (activeTab !== 'muezzin' && previewingMuezzin) {
      adhanAudio.stop();
      setPreviewingMuezzin(null);
    }
  }, [activeTab, previewingMuezzin]);

  useEffect(() => {
    if (city) savePersistedCity(city);
  }, [city]);

  useEffect(() => {
    adhanAudio.gentle = settings.gentle && !settings.maximum;
    savePersistedSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!androidNative) savePersistedLogs(logs);
  }, [androidNative, logs]);

  const todayTimes = useMemo(
    () => city && calculatePrayerTimesForDate(now, city, settings.method, settings.asrMethod),
    [now, city, settings.method, settings.asrMethod]
  );

  const webNextCall = useMemo(
    () =>
      city && getNextFajrCallInfo(
        now,
        city,
        settings.method,
        settings.asrMethod,
        settings.offsetMinutes
      ),
    [now, city, settings.method, settings.asrMethod, settings.offsetMinutes]
  );

  const nativeCallTime = lockScreenStatus?.scheduledAtMs;
  const nextCall = todayTimes && nativeCallTime && nativeCallTime > now.getTime()
    ? {
        callTime: new Date(nativeCallTime),
        fajrTime: new Date(nativeCallTime - settings.offsetMinutes * 60_000),
        isTomorrow: getLocalDateParts(new Date(nativeCallTime - settings.offsetMinutes * 60_000), zone).dateKey
          !== todayTimes.dateKey,
        countdownFormatted: formatCountdown(nativeCallTime - now.getTime()),
        remainingMs: nativeCallTime - now.getTime(),
      }
    : webNextCall;

  const secondsLeft = lockScreenStatus?.testAtMs && lockScreenStatus.testAtMs > now.getTime()
    ? Math.ceil((lockScreenStatus.testAtMs - now.getTime()) / 1000)
    : null;
  const nativeCallback = lockScreenStatus?.callbackAtMs && lockScreenStatus.callbackAtMs > now.getTime()
    ? new Date(lockScreenStatus.callbackAtMs)
    : null;

  const reportNativeError = (error: unknown) =>
    setNativeError(error instanceof Error ? error.message : 'Android could not complete the alarm request.');

  useEffect(() => {
    if (!androidNative) return;
    let disposed = false;
    setNativeError(null);
    setLockScreenStatus(null);
    const update = city ? FajrCall.configureDaily({
      locationConfirmed: true,
      enabled: settings.armed,
      latitude: city.latitude,
      longitude: city.longitude,
      timeZone: zone,
      method: settings.method,
      offsetMinutes: settings.offsetMinutes,
      callerName: settings.callerName,
      callerSubtitle: settings.callerSubtitle,
      muezzin: settings.muezzin,
      gentle: settings.gentle,
      maximum: settings.maximum,
      recitation: settings.recitation,
      callback: settings.autoCallbackOnMiss,
    }) : FajrCall.disableDaily({ maximum: settings.maximum, recitation: settings.recitation });
    update.then((status) => {
      if (!disposed) setLockScreenStatus(status);
    }).catch((error) => {
      if (!disposed) {
        setLockScreenStatus(null);
        reportNativeError(error);
      }
    });
    return () => { disposed = true; };
  }, [
    androidNative, city, zone, settings.armed, settings.method, settings.offsetMinutes,
    settings.callerName, settings.callerSubtitle, settings.muezzin, settings.gentle, settings.maximum, settings.recitation, settings.autoCallbackOnMiss,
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
    const upcoming = [lockScreenStatus.scheduledAtMs, lockScreenStatus.callbackAtMs, lockScreenStatus.testAtMs]
      .filter((time) => time > Date.now());
    if (!upcoming.length) return;
    const timer = window.setTimeout(refreshNativeStatus, Math.min(...upcoming) - Date.now() + 2_000);
    return () => window.clearTimeout(timer);
  }, [androidNative, lockScreenStatus, refreshNativeStatus]);

  const dateKeyToday = todayTimes?.dateKey ?? getLocalDateParts(now, zone).dateKey;
  const visibleLogs = useMemo(() => {
    if (!androidNative) return logs;
    const outcomes = new Map(lockScreenStatus?.history.map((entry) => [entry.dateKey, entry]));
    const today = new Date(`${dateKeyToday}T12:00:00Z`);
    return Array.from({ length: 7 }, (_, i): WakeLogEntry => {
      const day = new Date(today.getTime() - (6 - i) * 86_400_000);
      const dateKey = day.toISOString().slice(0, 10);
      const outcome = outcomes.get(dateKey);
      return {
        dateKey,
        label: day.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        status: outcome?.status ?? (i === 6 ? 'upcoming' : 'unrecorded'),
        answeredAt: outcome && outcome.atMs > 0
          ? formatPrayerTime(new Date(outcome.atMs), zone, settings.use24Hour)
          : undefined,
      };
    });
  }, [androidNative, logs, lockScreenStatus, dateKeyToday, zone, settings.use24Hour]);

  const startIncomingCall = useCallback(
    (test = false) => {
      if (webCall.current.phase !== 'idle') return;
      webCall.current.test = test;
      webCall.current.answered = false;
      setPreviewingMuezzin(null);
      setIsMuted(false);
      setIsSpeakerphone(true);
      setActivePhraseIndex(0);
      setCallSeconds(0);
      setFastFajrEndsAt(null);
      setFastFajrSecondsLeft(null);
      const behavior = !test && settings.offsetMinutes < 0 ? 'phone_then_adhan' : settings.ringBehavior;
      setActiveRingBehavior(behavior);
      setWebCallPhase('ringing');

      adhanAudio.setMuted(false);
      adhanAudio.setSpeakerphone(true);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([400, 250, 400, 250, 400]);
        } catch {
          // Ignore unsupported vibration
        }
      }
      adhanAudio.startRinging(behavior, settings.muezzin, (idx) => {
        setActivePhraseIndex(idx);
      });
    },
    [settings.offsetMinutes, settings.ringBehavior, settings.muezzin, setWebCallPhase]
  );

  // The browser demo uses a foreground timer. Android uses the OS alarm for Fast Fajr.
  useEffect(() => {
    if (androidNative || fastFajrEndsAt === null) return;
    const tick = () => {
      const remainingMs = fastFajrEndsAt - Date.now();
      if (remainingMs <= 0) {
        setWakeBanner(null);
        setFastFajrEndsAt(null);
        setFastFajrSecondsLeft(null);
        startIncomingCall(true);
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
      startIncomingCall(true);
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
        if (settings.armed && webNextCall) {
          const target = webNextCall.callTime.getTime();
          const diffMs = current.getTime() - target;
          if (diffMs >= 0 && diffMs < 45_000 && lastTriggeredMinuteRef.current !== String(target)) {
            lastTriggeredMinuteRef.current = String(target);
            startIncomingCall();
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    androidNative,
    callPhase,
    settings.armed,
    settings.offsetMinutes,
    webNextCall,
    startIncomingCall,
  ]);

  const handleUpdateSettings = (patch: Partial<CallSettings>) => {
    if (patch.armed && !city) {
      setCityModalOpen(true);
      return;
    }
    if (patch.armed && androidNative) window.scrollTo({ top: 0, behavior: 'instant' });
    setSettings((prev) => applyLocationMethod({ ...prev, ...patch }, city));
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

  const handleAdhanComplete = () => {
    if (webCall.current.phase === 'connected') setWebCallPhase('quiz');
  };

  const startWebAdhan = (answered: boolean) => {
    if (webCall.current.phase !== 'ringing') return;
    webCall.current.answered = answered;
    if (!webCall.current.test && settings.offsetMinutes < 0) {
      adhanAudio.stop();
      setWebCallPhase('quiz');
      return;
    }
    setWebCallPhase(answered ? 'connected' : 'quiz');
    setCallSeconds(0);
    setActivePhraseIndex(0);
    setIsMuted(false);
    adhanAudio.setMuted(false);
    adhanAudio.setSpeakerphone(isSpeakerphone);
    adhanAudio.startAdhan(settings.muezzin, setActivePhraseIndex, handleAdhanComplete);
  };

  const handleEndCall = () => {
    if (webCall.current.phase === 'connected') setWebCallPhase('quiz');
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
    adhanAudio.startAdhan(settings.muezzin, setActivePhraseIndex, handleAdhanComplete);
  };

  const handleConfirmAwakeAndEnd = () => {
    if (webCall.current.phase !== 'quiz') return;
    adhanAudio.stop();
    setWebCallPhase('idle');
    if (webCall.current.test) {
      setWakeBanner('Test call complete.');
      return;
    }
    const label = formatPrayerTime(new Date(), zone, settings.use24Hour);
    const status = webCall.current.answered ? 'answered' : 'confirmed';
    setLogs((prev) => recordTodayFajrAnswered(prev, new Date(), zone, label, status));
    setWakeBanner(`Wake-up confirmed at ${label}.`);
  };

  const handleSelectCity = (newCity: CityLocation) => {
    setCity(newCity);
    setSettings((prev) => applyLocationMethod(prev, newCity));
    if (!androidNative) setLogs((prev) => reconcileLogsForTimezone(prev, new Date(), newCity.timeZone));
  };

  const handleRequestPermissions = () => {
    FajrCall.requestLockScreenPermissions().then(refreshNativeStatus).catch(reportNativeError);
  };

  const handleRequestStepPermission = () => {
    FajrCall.requestStepPermission().then(setLockScreenStatus).catch(reportNativeError);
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
    gentle: settings.gentle,
    maximum: settings.maximum,
    recitation: settings.recitation,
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
      startIncomingCall(true);
    }
  };

  const handleToggleArmed = () => {
    if (!webNextCall) {
      setCityModalOpen(true);
      return;
    }
    const nextArmed = !settings.armed;
    handleUpdateSettings({ armed: nextArmed });
    if (androidNative) {
      setWakeBanner(null);
      return;
    }
    setWakeBanner(
      nextArmed
        ? `Fajr Wake-Up Call enabled — scheduled for ${formatPrayerTime(webNextCall.callTime, zone, settings.use24Hour)}.`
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
        activeTab={activeTab}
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

        {androidNative && (activeTab === 'call' || settings.armed) && (
          <AlarmVolumePanel compact={activeTab !== 'call'} status={lockScreenStatus} maximum={settings.maximum}
            onChange={maximum => handleUpdateSettings({ maximum })} onTest={handleTestFajrCall}
            onSettings={() => FajrCall.openSoundSettings().catch(reportNativeError)} />
        )}

        {activeTab === 'schedule' && (
          <>
            {!city || !todayTimes || !nextCall ? (
              <section className="relative isolate flex min-h-[270px] flex-col justify-end overflow-hidden rounded-3xl border border-white/10 bg-[#121824]">
                <DawnBackdrop />
                <div className="relative space-y-4 p-6">
                  <h1 className="font-display text-2xl">Choose your prayer location</h1>
                  <p className="text-sm text-[#CBD3E1]">Confirm a city or coordinates to see prayer times. Daily calls are off until you enable them.</p>
                  {savedCity && <button className="block min-h-11 text-[#E2A856]" onClick={() => handleSelectCity({ ...savedCity, confirmed: true })}>
                    Confirm saved location · {[savedCity.name, savedCity.country].filter(Boolean).join(', ')}
                  </button>}
                  <button className="min-h-11 rounded-xl px-5 bg-[#E2A856] text-[#0B0F17] font-semibold" onClick={() => setCityModalOpen(true)}>Choose location</button>
                </div>
              </section>
            ) : <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7">
                <FajrHeroCard
                  city={city}
                  settings={settings}
                  nextCall={nextCall}
                  callbackUntil={nativeCallback}
                  isAndroidNative={androidNative}
                  lockScreenStatus={lockScreenStatus}
                  onToggleArmed={handleToggleArmed}
                  onOpenCityPicker={() => setCityModalOpen(true)}
                  onTestCall={handleTestFajrCall}
                  onCancelCallback={() => FajrCall.cancelCallback().then(setLockScreenStatus).catch(reportNativeError)}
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
            </div>}

            <PrayerCalculationSettings settings={settings} hasLocation={Boolean(city)} onUpdateSettings={handleUpdateSettings} />
          </>
        )}

        {activeTab === 'call' && (
          <CallSettingsPanel
            settings={settings}
            isAndroidNative={androidNative}
            lockScreenStatus={lockScreenStatus}
            onUpdateSettings={handleUpdateSettings}
            onTestCall={handleTestFajrCall}
            onRequestStepPermission={handleRequestStepPermission}
            onRequestLockScreenPermissions={handleRequestPermissions}
            onOpenBatterySettings={handleOpenBatterySettings}
            fastFajrSelection={fastFajrSelection}
            onUpdateFastFajrSelection={handleUpdateFastFajrSelection}
            fastFajrSecondsLeft={androidNative ? secondsLeft : fastFajrSecondsLeft}
            onStartFastFajr={handleStartFastFajr}
          />
        )}

        {activeTab === 'muezzin' && (
          <MuezzinPanel settings={settings} previewingMuezzin={previewingMuezzin}
            onUpdateSettings={handleUpdateSettings} onPreviewMuezzin={handlePreviewMuezzin} />
        )}
        {activeTab === 'streak' && <StreakPanel logs={visibleLogs} usesStepGoal={androidNative} />}
      </main>

      <footer className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-10 pb-6 text-xs text-[#647084] flex flex-wrap items-center justify-between gap-4 border-t border-white/8 mt-10">
        <span>Nidaa · Astronomical Fajr Wake-Up Call</span>
        <span>
          {androidNative
            ? 'Android schedules wake-up calls on this device.'
            : 'Keep this tab open overnight on web, or install the Android APK for locked-screen wake calls.'}
        </span>
        <a href="/privacy.html" className="inline-flex min-h-[44px] items-center text-sm text-[#E2A856] underline underline-offset-4">
          Privacy Policy
        </a>
      </footer>

      <AppNavigation activeTab={activeTab} mobile />

      {cityModalOpen && <CityPickerModal
        currentCity={city}
        onClose={() => setCityModalOpen(false)}
        onSelectCity={handleSelectCity}
      />}

      <IncomingCallOverlay
        phase={callPhase}
        early={!webCall.current.test && settings.offsetMinutes < 0}
        settings={settings}
        activeRingBehavior={activeRingBehavior}
        city={city}
        fajrTime={todayTimes?.fajr}
        now={now}
        activePhraseIndex={activePhraseIndex}
        callSeconds={callSeconds}
        isMuted={isMuted}
        isSpeakerphone={isSpeakerphone}
        onAnswer={() => startWebAdhan(true)}
        onDecline={() => startWebAdhan(false)}
        onEnd={handleEndCall}
        onSilenceRing={handleSilenceRing}
        onToggleMute={handleToggleMute}
        onToggleSpeaker={handleToggleSpeaker}
        onReplayAdhan={handleReplayAdhan}
        onConfirmAwakeAndEnd={handleConfirmAwakeAndEnd}
      />
    </div>
  );
}
