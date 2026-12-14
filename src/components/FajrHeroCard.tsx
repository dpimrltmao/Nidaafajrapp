import { useState } from 'react';
import { MapPin, PhoneCall, PhoneIncoming, BellOff, Clock } from 'lucide-react';
import type { CallSettings, CityLocation, NextFajrCallInfo } from '../types/fajr';
import { formatPrayerTime } from '../utils/prayerTimes';
import { MUEZZIN_PROFILES } from '../utils/adhanAudio';
import type { LockScreenStatus } from '../utils/nativeFajrBridge';

interface FajrHeroCardProps {
  city: CityLocation;
  settings: CallSettings;
  nextCall: NextFajrCallInfo;
  callbackUntil: Date | null;
  isAndroidNative?: boolean;
  lockScreenStatus?: LockScreenStatus | null;
  onToggleArmed: () => void;
  onOpenCityPicker: () => void;
  onTestCall: () => void;
  onCancelCallback: () => void;
}

export function FajrHeroCard({
  city,
  settings,
  nextCall,
  callbackUntil,
  isAndroidNative = false,
  lockScreenStatus = null,
  onToggleArmed,
  onOpenCityPicker,
  onTestCall,
  onCancelCallback,
}: FajrHeroCardProps) {
  const [bannerError, setBannerError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const formattedCallTime = formatPrayerTime(
    nextCall.callTime,
    city.timeZone,
    settings.use24Hour
  );
  const formattedFajrTime = formatPrayerTime(
    nextCall.fajrTime,
    city.timeZone,
    settings.use24Hour
  );
  const muezzin = MUEZZIN_PROFILES[settings.muezzin];

  return (
    <section
      aria-labelledby="hero-fajr-heading"
      className="h-full relative overflow-hidden rounded-3xl border border-white/10 bg-[#121824] flex flex-col justify-between"
    >
      {/* Horizon artwork backdrop with measured scrim */}
      <div className="relative min-h-[210px] sm:min-h-[228px] w-full overflow-hidden bg-gradient-to-br from-[#162038] via-[#111827] to-[#2B2015] flex flex-col justify-end">
        {!bannerError && (
          <img
            src="/src/assets/images/fajr_horizon_banner_1796005222548.jpg"
            alt="Tranquil courtyard colonnade at pre-dawn twilight before Fajr"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#121824] via-[#121824]/60 to-[#0B0F17]/35"
        />

        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 px-5 sm:px-6 pt-8 pb-5">
          <div className="max-w-lg">
            <p className="text-sm font-medium text-[#E2A856]">
              {nextCall.isTomorrow ? 'Tomorrow morning' : 'This dawn'}
              <span aria-hidden="true" className="mx-2 text-white/35">·</span>
              <span>{city.name}, {city.country}</span>
            </p>
            <h1
              id="hero-fajr-heading"
              className="mt-1.5 font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-[#F4F6FA] text-balance"
            >
              People answer phone calls. Alarms get dismissed.
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenCityPicker}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#0B0F17]/80 px-4 py-2 text-sm font-medium text-[#F4F6FA] backdrop-blur-md transition-colors hover:border-white/30 hover:bg-[#0B0F17] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E2A856]"
          >
            <MapPin className="h-4 w-4 text-[#E2A856] shrink-0" aria-hidden="true" />
            <span>Change City</span>
          </button>
        </div>
      </div>

      {/* Main focal call readout */}
      <div className="p-5 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-b border-white/8 pb-6">
          <div>
            <p className="text-sm font-medium text-[#9BA5B7]">
              {settings.offsetMinutes < 0 ? 'Pre-Fajr reminder' : !settings.armed || (isAndroidNative && !lockScreenStatus?.scheduledAtMs)
                ? 'Estimated Fajr wake-up time'
                : 'Next scheduled Fajr wake-up call'}
              {settings.offsetMinutes !== 0 && (
                <span> ({Math.abs(settings.offsetMinutes)}m before prayer)</span>
              )}
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-2">
              <span
                data-testid="next-call-time"
                className="font-mono text-4xl sm:text-5xl font-semibold tracking-tight text-[#F4F6FA] tabular-nums"
              >
                {formattedCallTime}
              </span>
              <span className="font-mono text-lg sm:text-xl font-medium text-[#E2A856] tabular-nums">
                in {nextCall.countdownFormatted}
              </span>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-[#9BA5B7]">
              {nextCall.isTomorrow ? "Tomorrow's Fajr" : "Today's Fajr"}:{' '}
              <span className="font-mono tabular-nums text-[#F4F6FA]">{formattedFajrTime}</span>
              <span aria-hidden="true" className="mx-2 text-white/30">·</span>
              <span>{muezzin.name}</span>
              <span aria-hidden="true" className="mx-2 text-white/30">·</span>
              <span>{muezzin.maqam}</span>
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={settings.armed}
              data-testid="hero-armed-switch"
              onClick={onToggleArmed}
              className={`inline-flex min-h-[44px] items-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E2A856] ${
                settings.armed
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/12 text-[#86EFAC] hover:bg-[#22C55E]/20'
                  : 'border-white/15 bg-white/5 text-[#9BA5B7] hover:text-[#F4F6FA]'
              }`}
            >
              {settings.armed ? (
                <PhoneIncoming className="h-4 w-4 text-[#22C55E] shrink-0" aria-hidden="true" />
              ) : (
                <BellOff className="h-4 w-4 text-[#9BA5B7] shrink-0" aria-hidden="true" />
              )}
              <span>{settings.armed ? 'Fajr Call Enabled' : 'Fajr Call Disabled'}</span>
            </button>
            <p className="text-[11px] text-[#9BA5B7] sm:text-right">
              {!settings.armed
                ? 'Daily alarm is off'
                : !isAndroidNative
                  ? `Enabled · Scheduled for ${formattedCallTime}`
                  : !lockScreenStatus
                    ? 'Waiting for Android schedule status'
                    : !lockScreenStatus.scheduledAtMs
                      ? 'Daily alarm is not registered'
                      : lockScreenStatus.notificationsGranted && lockScreenStatus.channelHigh && lockScreenStatus.fullScreenAllowed
                        ? 'Exact alarm scheduled · Full-screen access available'
                        : 'Exact alarm scheduled · Full-screen display limited'}
            </p>
          </div>
        </div>

        {callbackUntil && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2A856]/30 bg-[#E2A856]/10 px-4 py-3">
            <div className="flex items-center gap-3 text-sm text-[#F4F6FA]">
              <Clock className="h-4 w-4 text-[#E2A856] shrink-0" aria-hidden="true" />
              <span>
                Missed-call retry at{' '}
                <strong className="font-mono tabular-nums">
                  {formatPrayerTime(callbackUntil, city.timeZone, settings.use24Hour)}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelCallback}
              className="min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold text-[#E2A856] hover:bg-[#E2A856]/15 transition-colors whitespace-nowrap"
            >
              Cancel Retry
            </button>
          </div>
        )}

        {/* Incoming Caller Preview Strip + Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#1B2333] flex items-center justify-center">
              {!avatarError ? (
                <img
                  src="/src/assets/images/caller_dawn_avatar_1796005222685.jpg"
                  alt="Fajr Wake Call caller avatar"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <PhoneIncoming className="h-5 w-5 text-[#E2A856]" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F4F6FA] truncate">
                {settings.callerName}
              </p>
              <p className="text-xs text-[#9BA5B7] truncate">
                {settings.offsetMinutes < 0 ? 'Early reminder' : settings.callerSubtitle}
                <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                <span>
                  {settings.offsetMinutes < 0 ? 'Ringtone only' : isAndroidNative || settings.ringBehavior === 'phone_then_adhan'
                    ? 'Rings like a phone call, Adhan on answer'
                    : 'Plays Adhan immediately'}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onTestCall}
            className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-[#22C55E] px-5 py-3 text-sm font-semibold text-[#052E16] transition-transform hover:bg-[#34D36B] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
          >
            <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Preview Incoming Fajr Call</span>
          </button>
        </div>
      </div>
    </section>
  );
}
