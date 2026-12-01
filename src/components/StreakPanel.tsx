import { Check, X, Clock } from 'lucide-react';
import type { WakeLogEntry } from '../types/fajr';
import { calculateStreakCount } from '../utils/callState';

interface StreakPanelProps {
  logs: WakeLogEntry[];
  nativeHistory?: boolean;
}

export function StreakPanel({ logs, nativeHistory = false }: StreakPanelProps) {
  const streak = calculateStreakCount(logs);
  const answeredCount = logs.filter((l) => l.status === 'answered').length;

  return (
    <section
      id="streak"
      aria-labelledby="streak-heading"
      className="rounded-3xl border border-white/10 bg-[#121824] p-6 sm:p-7"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/8 pb-5">
        <div>
          <h2
            id="streak-heading"
            className="font-display text-xl font-semibold text-[#F4F6FA]"
          >
            7-Day Fajr Call Consistency
          </h2>
          <p className="mt-1 text-sm text-[#9BA5B7]">
            {nativeHistory
              ? 'Answering a Fajr call records it here. Test calls are excluded.'
              : 'Answering a dawn call and confirming wake-up logs today automatically.'}
          </p>
        </div>

        <div className="flex items-baseline gap-6 shrink-0">
          <div>
            <p className="text-xs text-[#9BA5B7]">Current Streak</p>
            <p
              data-testid="streak-count"
              className="font-mono text-2xl font-semibold text-[#E2A856] tabular-nums"
            >
              {streak} {streak === 1 ? 'day' : 'days'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#9BA5B7]">Last 7 Days</p>
            <p className="font-mono text-2xl font-semibold text-[#F4F6FA] tabular-nums">
              {answeredCount}/{logs.length}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-4 sm:grid-cols-7 gap-2.5 sm:gap-3">
        {logs.map((entry) => {
          const isAnswered = entry.status === 'answered';
          const isMissed = entry.status === 'missed';
          const isUnrecorded = entry.status === 'unrecorded';

          return (
            <div
              key={entry.dateKey}
              className={`flex flex-col items-center justify-between rounded-2xl border p-3 text-center ${
                isAnswered
                  ? 'border-[#22C55E]/35 bg-[#22C55E]/10'
                  : isMissed || isUnrecorded
                    ? 'border-white/8 bg-[#0B0F17]/50'
                    : 'border-[#E2A856]/30 bg-[#E2A856]/8'
              }`}
            >
              <span className="text-xs font-medium text-[#CBD3E1]">{entry.label}</span>
              <div className="my-2 flex h-8 w-8 items-center justify-center rounded-full">
                {isAnswered ? (
                  <Check className="h-4 w-4 text-[#22C55E]" aria-label="Answered" />
                ) : isMissed ? (
                  <X className="h-4 w-4 text-[#647084]" aria-label="Missed" />
                ) : isUnrecorded ? (
                  <span aria-label="No result">–</span>
                ) : (
                  <Clock className="h-4 w-4 text-[#E2A856]" aria-label="Upcoming" />
                )}
              </div>
              <span className="font-mono text-[11px] text-[#9BA5B7] tabular-nums whitespace-nowrap">
                {isAnswered ? entry.answeredAt ?? 'Awake' : isMissed ? 'Missed' : isUnrecorded ? '–' : 'Next'}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
