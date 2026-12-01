import { Volume2, ShieldCheck, PhoneIncoming, Smartphone, BatteryCharging, Zap, BellRing } from 'lucide-react';
import type {
  AsrMethod,
  CalculationMethodId,
  CallSettings,
  MuezzinId,
  RingBehavior,
} from '../types/fajr';
import { CALCULATION_METHODS } from '../utils/prayerTimes';
import { MUEZZIN_PROFILES } from '../utils/adhanAudio';
import type { LockScreenStatus } from '../utils/nativeFajrBridge';
import {
  describeFastFajrSelection,
  FAST_FAJR_PRESETS,
  formatShortDelay,
  type FastFajrSelection,
} from '../utils/fastFajr';

interface CallSettingsPanelProps {
  settings: CallSettings;
  previewingMuezzin: MuezzinId | null;
  isAndroidNative?: boolean;
  lockScreenStatus?: LockScreenStatus | null;
  onUpdateSettings: (patch: Partial<CallSettings>) => void;
  onPreviewMuezzin: (muezzin: MuezzinId) => void;
  onRequestLockScreenPermissions?: () => void;
  onOpenBatterySettings?: () => void;
  fastFajrSelection: FastFajrSelection;
  onUpdateFastFajrSelection: (patch: Partial<FastFajrSelection>) => void;
  fastFajrSecondsLeft?: number | null;
  onStartFastFajr?: () => void;
}

const OFFSET_OPTIONS = [
  { label: 'At Fajr', value: 0 },
  { label: '5m early', value: -5 },
  { label: '10m early', value: -10 },
  { label: '15m early', value: -15 },
  { label: '20m early', value: -20 },
  { label: '30m early', value: -30 },
];

const CALLER_PRESETS = [
  { name: 'Fajr Wake Call', subtitle: 'Dawn Prayer · Adhan' },
  { name: 'Masjid Al-Haram', subtitle: 'Fajr Call · Mobile' },
  { name: 'Mom Calling', subtitle: 'Time for Fajr · Mobile' },
];

export function CallSettingsPanel({
  settings,
  previewingMuezzin,
  isAndroidNative = false,
  lockScreenStatus = null,
  onUpdateSettings,
  onPreviewMuezzin,
  onRequestLockScreenPermissions,
  onOpenBatterySettings,
  fastFajrSelection,
  onUpdateFastFajrSelection,
  fastFajrSecondsLeft = null,
  onStartFastFajr,
}: CallSettingsPanelProps) {
  const fastSelectionSummary = describeFastFajrSelection(fastFajrSelection);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Call Behavior & Timing */}
      <section
        id="call-setup"
        aria-labelledby="call-setup-heading"
        className="rounded-3xl border border-white/10 bg-[#121824] p-6 sm:p-7 space-y-6"
      >
        <div className="border-b border-white/8 pb-4">
          <h2
            id="call-setup-heading"
            className="font-display text-xl font-semibold text-[#F4F6FA]"
          >
            Call Behavior &amp; Timing
          </h2>
          <p className="mt-1 text-sm text-[#9BA5B7]">
            Configure how Nidaa calls you so your mind responds instead of dismissing an alarm.
          </p>
        </div>

        {/* Master Feature Status Toggle */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0B0F17]/70 px-4 py-3.5">
          <div className="flex items-start gap-3">
            <BellRing
              className={`h-4 w-4 mt-0.5 shrink-0 ${
                settings.armed ? 'text-[#22C55E]' : 'text-[#9BA5B7]'
              }`}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-[#F4F6FA]">
                Fajr Wake-Up Call Feature
              </p>
              <p className="text-xs text-[#9BA5B7]">
                {settings.armed
                  ? 'Daily Fajr wake-up is enabled.'
                  : 'Disabled — Fajr wake-up calls are paused until you enable this.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.armed}
            aria-label="Fajr Wake-Up Call Feature"
            data-testid="settings-armed-switch"
            onClick={() => onUpdateSettings({ armed: !settings.armed })}
            className={`min-h-[38px] min-w-[84px] rounded-xl px-3.5 text-xs font-semibold transition-colors shrink-0 ${
              settings.armed
                ? 'bg-[#22C55E] text-[#052E16]'
                : 'bg-white/10 text-[#CBD3E1] hover:bg-white/15'
            }`}
          >
            {settings.armed ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        {/* Caller Identity */}
        <div className="space-y-3">
          <label
            htmlFor="caller-name-input"
            className="block text-sm font-medium text-[#F4F6FA]"
          >
            Incoming Caller Name
          </label>
          <input
            id="caller-name-input"
            type="text"
            maxLength={32}
            value={settings.callerName}
            onChange={(e) => onUpdateSettings({ callerName: e.target.value })}
            placeholder="Fajr Wake Call"
            className="w-full min-h-[44px] rounded-xl border border-white/15 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-[#F4F6FA] placeholder:text-[#647084] focus:border-[#E2A856] focus:outline-none"
          />
          <div className="flex flex-wrap gap-2">
            {CALLER_PRESETS.map((preset) => {
              const active = settings.callerName === preset.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      callerName: preset.name,
                      callerSubtitle: preset.subtitle,
                    })
                  }
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E2A856] text-[#0B0F17]'
                      : 'bg-white/6 text-[#9BA5B7] hover:bg-white/10 hover:text-[#F4F6FA]'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>

        {!isAndroidNative && (
          <div className="space-y-2.5">
            <span className="block text-sm font-medium text-[#F4F6FA]">
              When Fajr arrives
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'phone_then_adhan',
                    title: 'Ring Like Phone Call',
                    desc: 'Plays phone ringtone first, Adhan starts when you answer',
                  },
                  {
                    id: 'direct_adhan',
                    title: 'Adhan on Ring',
                    desc: 'Calls screen opens and plays Adhan immediately',
                  },
                ] as { id: RingBehavior; title: string; desc: string }[]
              ).map((opt) => {
                const active = settings.ringBehavior === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ringBehavior: opt.id })}
                    className={`text-left rounded-2xl border p-3.5 transition-colors min-h-[44px] ${
                      active
                        ? 'border-[#E2A856] bg-[#E2A856]/10'
                        : 'border-white/10 bg-[#0B0F17]/60 hover:border-white/20'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#F4F6FA]">{opt.title}</p>
                    <p className="mt-1 text-xs text-[#9BA5B7] leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Call Offset */}
        <div className="space-y-2.5">
          <span className="block text-sm font-medium text-[#F4F6FA]">
            Call Lead Time
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {OFFSET_OPTIONS.map((opt) => {
              const active = settings.offsetMinutes === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ offsetMinutes: opt.value })}
                  className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#E2A856] bg-[#E2A856] text-[#0B0F17]'
                      : 'border-white/10 bg-[#0B0F17]/60 text-[#CBD3E1] hover:border-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Safeguards */}
        <div className="divide-y divide-white/8 border-t border-white/8 pt-2">
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div className="flex items-start gap-3">
              <PhoneIncoming className="h-4 w-4 text-[#E2A856] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-[#F4F6FA]">Auto-callback if missed</p>
                <p className="text-xs text-[#9BA5B7]">
                  {isAndroidNative ? 'Calls back once after 2 minutes if dismissed or unanswered' : 'Rings again 2 minutes after you decline'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoCallbackOnMiss}
              aria-label="Auto-callback if missed"
              onClick={() =>
                onUpdateSettings({ autoCallbackOnMiss: !settings.autoCallbackOnMiss })
              }
              className={`min-h-[36px] min-w-[64px] rounded-xl px-3 text-xs font-semibold transition-colors shrink-0 ${
                settings.autoCallbackOnMiss
                  ? 'bg-[#22C55E] text-[#052E16]'
                  : 'bg-white/10 text-[#9BA5B7]'
              }`}
            >
              {settings.autoCallbackOnMiss ? 'On' : 'Off'}
            </button>
          </div>

          {!isAndroidNative && (
            <div className="flex items-center justify-between gap-4 py-3.5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-4 w-4 text-[#E2A856] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-[#F4F6FA]">Wake-up check to end call</p>
                  <p className="text-xs text-[#9BA5B7]">
                    Requires solving a quick addition before hanging up
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.wakeChallengeEnabled}
                aria-label="Wake-up check to end call"
                onClick={() =>
                  onUpdateSettings({ wakeChallengeEnabled: !settings.wakeChallengeEnabled })
                }
                className={`min-h-[36px] min-w-[64px] rounded-xl px-3 text-xs font-semibold transition-colors shrink-0 ${
                  settings.wakeChallengeEnabled
                    ? 'bg-[#22C55E] text-[#052E16]'
                    : 'bg-white/10 text-[#9BA5B7]'
                }`}
              >
                {settings.wakeChallengeEnabled ? 'On' : 'Off'}
              </button>
            </div>
          )}

          {onStartFastFajr && (
            <div className="py-4 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Zap className="h-4 w-4 text-[#E2A856] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-[#F4F6FA]">
                      Fast-Fajr Incoming Call Test
                    </p>
                    <p className="text-xs text-[#9BA5B7]">
                      {fastFajrSecondsLeft !== null
                        ? `Countdown active — incoming Fajr call will ring in ${formatShortDelay(fastFajrSecondsLeft)}.`
                        : isAndroidNative
                          ? 'Choose a delay, tap Start, then lock your phone to test the incoming call.'
                          : 'Choose a delay, tap Start, and keep this tab open.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="fast-fajr-button"
                  onClick={onStartFastFajr}
                  className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    fastFajrSecondsLeft !== null
                      ? 'bg-[#E2A856] text-[#0B0F17] hover:bg-[#EBB669]'
                      : 'border border-[#E2A856]/60 bg-[#E2A856]/12 text-[#E2A856] hover:bg-[#E2A856] hover:text-[#0B0F17]'
                  }`}
                >
                  {fastFajrSecondsLeft !== null
                    ? `Incoming Call in ${formatShortDelay(fastFajrSecondsLeft)} · Cancel`
                    : `Start Fast-Fajr (${fastSelectionSummary})`}
                </button>
              </div>

              {isAndroidNative && lockScreenStatus &&
                (!lockScreenStatus.exactAlarmAllowed || !lockScreenStatus.notificationsGranted ||
                  !lockScreenStatus.fullScreenAllowed || !lockScreenStatus.channelHigh) && (
                  <div className="pl-7 text-xs text-[#FDE68A]">
                    <p>{lockScreenStatus.exactAlarmAllowed
                      ? 'The test can ring, but Android may hide the incoming-call screen until its notification permissions are allowed.'
                      : 'Allow Alarms & reminders to schedule a countdown test.'}</p>
                    {onRequestLockScreenPermissions && (
                      <button type="button" onClick={onRequestLockScreenPermissions}
                        className="mt-1 min-h-[36px] font-semibold text-[#E2A856] underline">
                        Open Android permissions
                      </button>
                    )}
                  </div>
                )}

              {/* Delay Presets / Custom Delay / Exact Time Selector */}
              <div className="pl-7 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {FAST_FAJR_PRESETS.map((preset) => {
                    const active =
                      fastFajrSelection.mode === 'preset' &&
                      fastFajrSelection.presetSeconds === preset.seconds;
                    return (
                      <button
                        key={preset.seconds}
                        type="button"
                        disabled={fastFajrSecondsLeft !== null}
                        onClick={() =>
                          onUpdateFastFajrSelection({
                            mode: 'preset',
                            presetSeconds: preset.seconds,
                          })
                        }
                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-[#E2A856] bg-[#E2A856] text-[#0B0F17]'
                            : 'border-white/12 bg-[#0B0F17]/70 text-[#CBD3E1] hover:border-white/25'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={fastFajrSecondsLeft !== null}
                    onClick={() => onUpdateFastFajrSelection({ mode: 'custom_delay' })}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      fastFajrSelection.mode === 'custom_delay'
                        ? 'border-[#E2A856] bg-[#E2A856] text-[#0B0F17]'
                        : 'border-white/12 bg-[#0B0F17]/70 text-[#CBD3E1] hover:border-white/25'
                    }`}
                  >
                    Custom
                  </button>

                  <button
                    type="button"
                    disabled={fastFajrSecondsLeft !== null}
                    onClick={() => onUpdateFastFajrSelection({ mode: 'exact_time' })}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      fastFajrSelection.mode === 'exact_time'
                        ? 'border-[#E2A856] bg-[#E2A856] text-[#0B0F17]'
                        : 'border-white/12 bg-[#0B0F17]/70 text-[#CBD3E1] hover:border-white/25'
                    }`}
                  >
                    Pick Time
                  </button>
                </div>

                {fastFajrSelection.mode === 'custom_delay' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="fast-fajr-custom-value" className="text-xs text-[#9BA5B7]">
                      Ring in
                    </label>
                    <input
                      id="fast-fajr-custom-value"
                      type="number"
                      min={fastFajrSelection.customUnit === 'seconds' ? 5 : 1}
                      max={180}
                      disabled={fastFajrSecondsLeft !== null}
                      value={fastFajrSelection.customValue}
                      onChange={(e) =>
                        onUpdateFastFajrSelection({
                          customValue: Math.max(1, Math.min(180, Number(e.target.value) || 5)),
                        })
                      }
                      className="w-20 min-h-[36px] rounded-lg border border-white/15 bg-[#0B0F17] px-2.5 py-1 font-mono text-xs text-[#F4F6FA] focus:border-[#E2A856] focus:outline-none disabled:opacity-50"
                    />
                    <select
                      aria-label="Custom delay unit"
                      disabled={fastFajrSecondsLeft !== null}
                      value={fastFajrSelection.customUnit}
                      onChange={(e) =>
                        onUpdateFastFajrSelection({
                          customUnit: e.target.value as 'seconds' | 'minutes',
                        })
                      }
                      className="min-h-[36px] rounded-lg border border-white/15 bg-[#0B0F17] px-2.5 py-1 text-xs text-[#F4F6FA] focus:border-[#E2A856] focus:outline-none disabled:opacity-50"
                    >
                      <option value="seconds">seconds</option>
                      <option value="minutes">minutes</option>
                    </select>
                  </div>
                )}

                {fastFajrSelection.mode === 'exact_time' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label htmlFor="fast-fajr-exact-time" className="text-xs text-[#9BA5B7]">
                      Test call at clock time
                    </label>
                    <input
                      id="fast-fajr-exact-time"
                      type="time"
                      disabled={fastFajrSecondsLeft !== null}
                      value={fastFajrSelection.exactTimeHHMM}
                      onChange={(e) =>
                        onUpdateFastFajrSelection({
                          exactTimeHHMM: e.target.value,
                        })
                      }
                      className="min-h-[36px] rounded-lg border border-white/15 bg-[#0B0F17] px-2.5 py-1 font-mono text-xs text-[#F4F6FA] focus:border-[#E2A856] focus:outline-none disabled:opacity-50"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div
            data-testid="power-saving-suggestion"
            className="pt-4 space-y-3"
          >
            <div className="flex items-start gap-3">
              <BatteryCharging
                className={`h-4 w-4 mt-0.5 shrink-0 ${
                  isAndroidNative && lockScreenStatus?.batteryOptimizationIgnored
                    ? 'text-[#22C55E]'
                    : 'text-[#E2A856]'
                }`}
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-[#F4F6FA]">
                  Power Saving &amp; Battery Optimization
                </p>
                {isAndroidNative && lockScreenStatus?.batteryOptimizationIgnored ? (
                  <p className="text-xs text-[#9BA5B7] leading-relaxed">
                    Battery optimization is off for Nidaa.
                  </p>
                ) : (
                  <>
                    <p className="text-xs text-[#9BA5B7] leading-relaxed">
                      Run Fast Fajr with the screen locked before relying on your daily alarm. If your phone blocks the test, check its app battery settings.
                    </p>
                    <p className="text-xs text-[#8893A8] leading-relaxed">
                      On Android: <span className="text-[#CBD3E1]">Settings → Apps → Nidaa → App battery usage → Unrestricted</span> (and exclude Nidaa from Adaptive Battery or Sleeping Apps on Samsung/Xiaomi).
                    </p>
                  </>
                )}
              </div>
            </div>
            {isAndroidNative &&
              (!lockScreenStatus || !lockScreenStatus.batteryOptimizationIgnored) &&
              onOpenBatterySettings && (
                <div>
                  <button
                    type="button"
                    onClick={onOpenBatterySettings}
                    className="min-h-[40px] rounded-xl border border-[#E2A856]/60 bg-[#E2A856]/12 px-3.5 py-2 text-xs font-semibold text-[#E2A856] hover:bg-[#E2A856] hover:text-[#0B0F17] transition-colors"
                  >
                    Open App Battery Settings
                  </button>
                </div>
              )}
          </div>

          {isAndroidNative && (
            <div className="pt-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Smartphone className="h-4 w-4 text-[#E2A856] mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-[#F4F6FA]">
                      Android Alarm Permissions
                    </p>
                    <p className="text-xs text-[#9BA5B7]">
                      Exact alarms control timing. Full-screen access and high-priority notifications
                      control the incoming call display. Nidaa uses your alarm volume and Do Not Disturb settings.
                    </p>
                    {lockScreenStatus && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs pt-0.5">
                        {[
                          { label: 'Notifications', ok: lockScreenStatus.notificationsGranted },
                          { label: 'Full-screen lock-screen', ok: lockScreenStatus.fullScreenAllowed },
                          { label: 'Exact alarms & reminders', ok: lockScreenStatus.exactAlarmAllowed },
                          { label: 'High-priority alarm channel', ok: lockScreenStatus.channelHigh },
                        ].map((perm) => (
                          <li
                            key={perm.label}
                            className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${
                              perm.ok
                                ? 'border-[#22C55E]/25 bg-[#22C55E]/8 text-[#BBF7D0]'
                                : 'border-[#E2A856]/35 bg-[#E2A856]/10 text-[#FDE68A]'
                            }`}
                          >
                            <span>{perm.label}</span>
                            <span className="font-mono text-[11px] font-semibold">
                              {perm.ok ? 'Allowed' : 'Needed'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {lockScreenStatus &&
                  (!lockScreenStatus.notificationsGranted ||
                    !lockScreenStatus.exactAlarmAllowed ||
                    !lockScreenStatus.channelHigh ||
                    !lockScreenStatus.fullScreenAllowed) &&
                  onRequestLockScreenPermissions && (
                    <button
                      type="button"
                      onClick={onRequestLockScreenPermissions}
                      className="min-h-[40px] rounded-xl bg-[#E2A856] px-3.5 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-[#EBB669] transition-colors"
                    >
                      Grant Next Missing Permission
                    </button>
                  )}

              </div>
            </div>
          )}
        </div>
      </section>

      {/* Muezzin Voice & Calculation Standard */}
      <section
        id="muezzin"
        aria-labelledby="muezzin-heading"
        className="rounded-3xl border border-white/10 bg-[#121824] p-6 sm:p-7 space-y-6"
      >
        <div className="border-b border-white/8 pb-4">
          <h2
            id="muezzin-heading"
            className="font-display text-xl font-semibold text-[#F4F6FA]"
          >
            Muezzin Tone &amp; Prayer Standard
          </h2>
          <p className="mt-1 text-sm text-[#9BA5B7]">
            Choose the Adhan maqam heard when you pick up and your local calculation convention.
          </p>
        </div>

        <div className="space-y-2.5">
          <span className="block text-sm font-medium text-[#F4F6FA]">
            Adhan Recitation Voice
          </span>
          <div className="space-y-2">
            {(Object.keys(MUEZZIN_PROFILES) as MuezzinId[]).map((id) => {
              const profile = MUEZZIN_PROFILES[id];
              const selected = settings.muezzin === id;
              const isPreviewing = previewingMuezzin === id;

              return (
                <div
                  key={id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                    selected
                      ? 'border-[#E2A856] bg-[#E2A856]/10'
                      : 'border-white/10 bg-[#0B0F17]/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ muezzin: id })}
                    className="flex-1 text-left min-h-[44px] focus-visible:outline-2 focus-visible:outline-[#E2A856]"
                  >
                    <p className="text-sm font-semibold text-[#F4F6FA]">{profile.name}</p>
                    <p className="text-xs text-[#9BA5B7]">
                      {profile.maqam}
                      <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                      <span>{profile.origin}</span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPreviewMuezzin(id)}
                    aria-label={
                      isPreviewing
                        ? `Stop preview for ${profile.name}`
                        : `Preview ${profile.name}`
                    }
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isPreviewing
                        ? 'border-[#E2A856] bg-[#E2A856] text-[#0B0F17]'
                        : 'border-white/15 bg-white/5 text-[#F4F6FA] hover:bg-white/10'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{isPreviewing ? 'Stop' : 'Preview'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Calculation Method & Format */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/8">
          <div className="space-y-2">
            <label
              htmlFor="calc-method-select"
              className="block text-sm font-medium text-[#F4F6FA]"
            >
              Calculation Method
            </label>
            <select
              id="calc-method-select"
              value={settings.method}
              onChange={(e) =>
                onUpdateSettings({ method: e.target.value as CalculationMethodId })
              }
              className="w-full min-h-[44px] rounded-xl border border-white/15 bg-[#0B0F17] px-3 py-2 text-sm text-[#F4F6FA] focus:border-[#E2A856] focus:outline-none"
            >
              {(Object.keys(CALCULATION_METHODS) as CalculationMethodId[]).map((key) => (
                <option key={key} value={key}>
                  {CALCULATION_METHODS[key].label}
                </option>
              ))}
            </select>
            <p className="text-xs text-[#8893A8]">
              {CALCULATION_METHODS[settings.method].region}
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[#F4F6FA]">
              Asr Juristic &amp; Clock
            </span>
            <div className="flex items-center gap-2">
              {(['SHAFI', 'HANAFI'] as AsrMethod[]).map((asr) => (
                <button
                  key={asr}
                  type="button"
                  onClick={() => onUpdateSettings({ asrMethod: asr })}
                  className={`flex-1 min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.asrMethod === asr
                      ? 'border-[#E2A856] bg-[#E2A856] text-[#0B0F17]'
                      : 'border-white/15 bg-[#0B0F17] text-[#CBD3E1] hover:border-white/30'
                  }`}
                >
                  {asr === 'SHAFI' ? 'Standard' : 'Hanafi'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onUpdateSettings({ use24Hour: !settings.use24Hour })}
                className="min-h-[44px] rounded-xl border border-white/15 bg-[#0B0F17] px-3 py-2 font-mono text-xs font-semibold text-[#F4F6FA] hover:border-white/30 whitespace-nowrap"
              >
                {settings.use24Hour ? '24H' : '12H'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
