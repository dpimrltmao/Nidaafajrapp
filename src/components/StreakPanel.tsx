import { Check, X, Clock } from 'lucide-react';
import type { WakeLogEntry } from '../types/fajr';
import { calculateStreakCount } from '../utils/callState';

interface StreakPanelProps {
  logs: WakeLogEntry[];
  usesStepGoal?: boolean;
}

export function StreakPanel({ logs, usesStepGoal = false }: StreakPanelProps) {
  const streak = calculateStreakCount(logs);
  const confirmedCount = logs.filter((l) => l.status === 'answered' || l.status === 'confirmed').length;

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
            {usesStepGoal
              ? 'Completing Walk to Wudu after your Fajr alarm counts toward your streak. Test and practice calls are excluded.'
              : 'Completing a Fajr wake-up quiz counts toward your streak. Test calls are excluded.'}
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
              {confirmedCount}/{logs.length}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-4 sm:grid-cols-7 gap-2.5 sm:gap-3">
        {logs.map((entry) => {
          const isConfirmed = entry.status === 'confirmed';
          const isAwake = entry.status === 'answered' || isConfirmed;
          const isMissed = entry.status === 'missed';
          const isUnrecorded = entry.status === 'unrecorded';

          return (
            <div
              key={entry.dateKey}
              title={isConfirmed ? entry.answeredAt : undefined}
              className={`flex flex-col items-center justify-between rounded-2xl border p-3 text-center ${
                isAwake
                  ? 'border-[#22C55E]/35 bg-[#22C55E]/10'
                  : isMissed || isUnrecorded
                    ? 'border-white/8 bg-[#0B0F17]/50'
                    : 'border-[#E2A856]/30 bg-[#E2A856]/8'
              }`}
            >
              <span className="text-xs font-medium text-[#CBD3E1]">{entry.label}</span>
              <div className="my-2 flex h-8 w-8 items-center justify-center rounded-full">
                {isAwake ? (
                  <Check className="h-4 w-4 text-[#22C55E]" aria-label={isConfirmed ? 'Confirmed after declining' : 'Answered'} />
                ) : isMissed ? (
                  <X className="h-4 w-4 text-[#647084]" aria-label="Missed" />
                ) : isUnrecorded ? (
                  <span aria-label="No result">–</span>
                ) : (
                  <Clock className="h-4 w-4 text-[#E2A856]" aria-label="Upcoming" />
                )}
              </div>
              <span className="font-mono text-[11px] text-[#9BA5B7] tabular-nums whitespace-nowrap">
                {isAwake ? isConfirmed ? 'Confirmed' : entry.answeredAt ?? 'Answered' : isMissed ? 'Missed' : isUnrecorded ? '–' : 'Next'}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
