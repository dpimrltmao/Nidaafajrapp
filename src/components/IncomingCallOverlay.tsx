import { useEffect, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Volume2,
  VolumeX,
  MicOff,
  Mic,
  RotateCcw,
  Clock,
  ChevronRight,
} from 'lucide-react';
import type { CallPhase, CallSettings, CityLocation, RingBehavior } from '../types/fajr';
import { FAJR_ADHAN_PHRASES, MUEZZIN_PROFILES } from '../utils/adhanAudio';
import { formatPrayerTime } from '../utils/prayerTimes';
import { createWakeChallenge, verifyWakeChallenge, type WakeChallenge } from '../utils/callState';

interface IncomingCallOverlayProps {
  phase: CallPhase;
  settings: CallSettings;
  activeRingBehavior?: RingBehavior;
  city: CityLocation;
  fajrTime: Date;
  now: Date;
  activePhraseIndex: number;
  callSeconds: number;
  isMuted: boolean;
  isSpeakerphone: boolean;
  isCallback: boolean;
  onAnswer: () => void;
  onDecline: () => void;
  onSnooze5Min: () => void;
  onSilenceRing: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onReplayAdhan: () => void;
  onConfirmAwakeAndEnd: () => void;
}

export function IncomingCallOverlay({
  phase,
  settings,
  activeRingBehavior,
  city,
  fajrTime,
  now,
  activePhraseIndex,
  callSeconds,
  isMuted,
  isSpeakerphone,
  isCallback,
  onAnswer,
  onDecline,
  onSnooze5Min,
  onSilenceRing,
  onToggleMute,
  onToggleSpeaker,
  onReplayAdhan,
  onConfirmAwakeAndEnd,
}: IncomingCallOverlayProps) {
  const [avatarError, setAvatarError] = useState(false);
  const [slideValue, setSlideValue] = useState(0);
  const [challenge, setChallenge] = useState<WakeChallenge | null>(null);
  const [challengeError, setChallengeError] = useState(false);

  useEffect(() => {
    if (phase === 'ringing') {
      setSlideValue(0);
      setChallenge(null);
      setChallengeError(false);
    }
  }, [phase]);

  if (phase !== 'ringing' && phase !== 'connected') return null;

  const muezzin = MUEZZIN_PROFILES[settings.muezzin];
  const currentPhrase = FAJR_ADHAN_PHRASES[activePhraseIndex] ?? FAJR_ADHAN_PHRASES[0];
  const mins = String(Math.floor(callSeconds / 60)).padStart(2, '0');
  const secs = String(callSeconds % 60).padStart(2, '0');
  const formattedLocalNow = formatPrayerTime(now, city.timeZone, settings.use24Hour);
  const formattedFajr = formatPrayerTime(fajrTime, city.timeZone, settings.use24Hour);

  const handleSlideChange = (val: number) => {
    setSlideValue(val);
    if (val >= 92) {
      onAnswer();
    }
  };

  const handleEndButtonClick = () => {
    if (settings.wakeChallengeEnabled && !challenge) {
      setChallenge(createWakeChallenge());
      setChallengeError(false);
      return;
    }
    onConfirmAwakeAndEnd();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={phase === 'ringing' ? 'Incoming Fajr Call' : 'Active Fajr Call'}
      data-testid="call-overlay"
      data-call-phase={phase}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#070B12] text-[#F4F6FA] pl-[calc(1.5rem+var(--safe-left))] pr-[calc(1.5rem+var(--safe-right))] pt-[calc(2rem+var(--safe-top))] pb-[calc(2rem+var(--safe-bottom))] overflow-y-auto"
    >
      {/* Ambient dawn radial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_22%,rgba(226,168,86,0.16),rgba(11,15,23,0.96)_62%)]"
      />

      {/* Top Status Row */}
      <div className="relative z-10 mx-auto w-full max-w-md flex items-center justify-between text-xs text-[#9BA5B7]">
        <span className="font-mono tabular-nums">{formattedLocalNow}</span>
        <span>
          {city.name} · Fajr {formattedFajr}
        </span>
      </div>

      {/* Center Caller Identity / Connected Call Content */}
      <div className="relative z-10 mx-auto w-full max-w-md flex-1 flex flex-col items-center justify-center text-center my-6">
        <div className="relative flex items-center justify-center">
          {phase === 'ringing' && (
            <>
              <span
                aria-hidden="true"
                className="absolute h-32 w-32 rounded-full border border-[#E2A856]/40 animate-ring-ripple"
              />
              <span
                aria-hidden="true"
                className="absolute h-32 w-32 rounded-full border border-[#22C55E]/35 animate-ring-ripple-delayed"
              />
            </>
          )}

          <div className="relative h-28 w-28 sm:h-32 sm:w-32 overflow-hidden rounded-full border-2 border-white/20 bg-[#141C2B] shadow-2xl flex items-center justify-center">
            {!avatarError ? (
              <img
                src="/src/assets/images/caller_dawn_avatar_1796005222685.jpg"
                alt={settings.callerName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Phone className="h-10 w-10 text-[#E2A856]" aria-hidden="true" />
            )}
          </div>
        </div>

        <p className="mt-5 text-xs font-medium tracking-wide text-[#E2A856]">
          {phase === 'ringing'
            ? isCallback
              ? 'Incoming Callback · Answer for Fajr Adhan'
              : (activeRingBehavior ?? settings.ringBehavior) === 'direct_adhan'
                ? 'Incoming Call · Fajr Adhan Playing'
                : 'Incoming Audio Call · Answer to hear Adhan'
            : 'Call Connected · Fajr Adhan'}
        </p>

        <h2 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#F4F6FA]">
          {settings.callerName || 'Fajr Wake Call'}
        </h2>

        <p className="mt-1.5 text-sm text-[#9BA5B7]">
          {settings.callerSubtitle}
          <span aria-hidden="true" className="mx-2 text-white/30">·</span>
          <span>{muezzin.name}</span>
        </p>

        {phase === 'connected' && (
          <div className="mt-6 w-full space-y-5">
            <div className="flex items-center justify-center gap-3">
              <span
                data-testid="call-timer"
                className="font-mono text-lg font-medium text-[#22C55E] tabular-nums"
              >
                {mins}:{secs}
              </span>
              {!isMuted && (
                <div className="flex items-center gap-1 h-4" aria-hidden="true">
                  <span className="w-1 h-3 rounded-full bg-[#E2A856] animate-wave-bar" />
                  <span className="w-1 h-4 rounded-full bg-[#E2A856] animate-wave-bar [animation-delay:150ms]" />
                  <span className="w-1 h-2.5 rounded-full bg-[#E2A856] animate-wave-bar [animation-delay:300ms]" />
                  <span className="w-1 h-3.5 rounded-full bg-[#E2A856] animate-wave-bar [animation-delay:450ms]" />
                </div>
              )}
            </div>

            {/* Live Adhan Recitation Card */}
            <div className="rounded-3xl border border-white/12 bg-[#121824]/90 p-5 text-center space-y-2.5">
              <p
                dir="rtl"
                lang="ar"
                className="text-2xl sm:text-3xl font-semibold text-[#F4F6FA] leading-relaxed"
              >
                {currentPhrase.arabic}
              </p>
              <p className="text-sm font-medium text-[#E2A856]">
                {currentPhrase.transliteration}
              </p>
              <p className="text-xs text-[#9BA5B7]">{currentPhrase.english}</p>
              <p className="pt-1 font-mono text-[11px] text-[#647084] tabular-nums">
                Phrase {activePhraseIndex + 1} of {FAJR_ADHAN_PHRASES.length}
              </p>
            </div>

            {/* Optional Wake-Up Verification Prompt */}
            {challenge && (
              <div
                role="region"
                aria-label="Wake verification challenge"
                className="rounded-2xl border border-[#E2A856]/40 bg-[#1B2333] p-4 space-y-3"
              >
                <p className="text-sm font-semibold text-[#F4F6FA]">
                  Confirm you&apos;re awake to end call: <span className="font-mono text-[#E2A856]">{challenge.prompt} = ?</span>
                </p>
                {challengeError && (
                  <p className="text-xs text-[#FCA5A5]">
                    Not quite — try again to confirm you&apos;re awake.
                  </p>
                )}
                <div className="grid grid-cols-4 gap-2">
                  {challenge.choices.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => {
                        if (verifyWakeChallenge(challenge, choice)) {
                          onConfirmAwakeAndEnd();
                        } else {
                          setChallengeError(true);
                        }
                      }}
                      className="min-h-[44px] rounded-xl border border-white/15 bg-[#0B0F17] font-mono text-sm font-semibold text-[#F4F6FA] hover:border-[#E2A856] hover:bg-[#E2A856] hover:text-[#0B0F17] transition-colors"
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls (Thumb Zone) */}
      <div className="relative z-10 mx-auto w-full max-w-md space-y-6">
        {phase === 'ringing' ? (
          <>
            {/* Secondary Call Actions: Remind in 5m & Silence */}
            <div className="flex items-center justify-center gap-8">
              <button
                type="button"
                onClick={onSnooze5Min}
                className="flex flex-col items-center gap-1.5 min-h-[44px] min-w-[72px] text-[#CBD3E1] hover:text-[#F4F6FA] transition-colors"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium">Remind 5m</span>
              </button>

              <button
                type="button"
                onClick={onSilenceRing}
                className="flex flex-col items-center gap-1.5 min-h-[44px] min-w-[72px] text-[#CBD3E1] hover:text-[#F4F6FA] transition-colors"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-[#FCA5A5]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <span className="text-xs font-medium">
                  {isMuted ? 'Ring Muted' : 'Silence'}
                </span>
              </button>
            </div>

            {/* Decline & Answer Primary Call Buttons */}
            <div className="flex items-center justify-around px-4">
              <button
                type="button"
                onClick={onDecline}
                aria-label="Decline Fajr call"
                className="flex flex-col items-center gap-2 group"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EF4444] text-white shadow-lg transition-transform group-hover:scale-105 group-active:scale-95">
                  <PhoneOff className="h-7 w-7" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-[#F4F6FA]">Decline</span>
              </button>

              <button
                type="button"
                onClick={onAnswer}
                aria-label="Answer Fajr call"
                className="flex flex-col items-center gap-2 group"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#22C55E] text-[#052E16] shadow-lg transition-transform group-hover:scale-105 group-active:scale-95 animate-phone-vibrate">
                  <Phone className="h-7 w-7" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-[#F4F6FA]">Answer</span>
              </button>
            </div>

            {/* Lock-screen style Slide to Answer bar */}
            <div className="relative mx-auto w-full max-w-xs">
              <div className="relative flex h-14 items-center rounded-full border border-white/15 bg-white/8 px-2 overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex w-full items-center justify-center gap-1 text-xs font-medium text-[#CBD3E1]"
                >
                  <span>Slide to answer</span>
                  <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={slideValue}
                  aria-label="Slide to answer Fajr call"
                  onChange={(e) => handleSlideChange(Number(e.target.value))}
                  onMouseUp={() => {
                    if (slideValue < 92) setSlideValue(0);
                  }}
                  onTouchEnd={() => {
                    if (slideValue < 92) setSlideValue(0);
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
                <div
                  aria-hidden="true"
                  style={{ transform: `translateX(${(slideValue / 100) * 258}px)` }}
                  className="pointer-events-none absolute left-1.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#22C55E] text-[#052E16] shadow-md transition-transform duration-75"
                >
                  <Phone className="h-5 w-5" />
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-6">
            {/* Active In-Call 3-Button Grid */}
            <div className="grid grid-cols-3 gap-4 max-w-xs mx-auto">
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={isMuted}
                className="flex flex-col items-center gap-2"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full transition-colors ${
                    isMuted
                      ? 'bg-[#F4F6FA] text-[#0B0F17]'
                      : 'bg-white/12 text-[#F4F6FA] hover:bg-white/20'
                  }`}
                >
                  {isMuted ? (
                    <MicOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Mic className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-xs font-medium text-[#CBD3E1]">
                  {isMuted ? 'Unmute' : 'Mute'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-pressed={isSpeakerphone}
                className="flex flex-col items-center gap-2"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full transition-colors ${
                    isSpeakerphone
                      ? 'bg-[#E2A856] text-[#0B0F17]'
                      : 'bg-white/12 text-[#F4F6FA] hover:bg-white/20'
                  }`}
                >
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-[#CBD3E1]">Speaker</span>
              </button>

              <button
                type="button"
                onClick={onReplayAdhan}
                className="flex flex-col items-center gap-2"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-[#F4F6FA] hover:bg-white/20 transition-colors">
                  <RotateCcw className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-[#CBD3E1]">Replay</span>
              </button>
            </div>

            {/* End Call / Confirm Awake CTA */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={handleEndButtonClick}
                className="inline-flex min-h-[56px] w-full max-w-xs items-center justify-center gap-2.5 rounded-full bg-[#EF4444] px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-transform hover:bg-[#F87171] active:scale-[0.98]"
              >
                <PhoneOff className="h-5 w-5" aria-hidden="true" />
                <span>
                  {settings.wakeChallengeEnabled && !challenge
                    ? 'Solve Wake Check to End Call'
                    : "End Call · I'm Awake"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
