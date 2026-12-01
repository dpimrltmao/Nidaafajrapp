import { PhoneCall } from 'lucide-react';

interface TopBarProps {
  armed: boolean;
  onToggleArmed: () => void;
  onTestCall: () => void;
}

export function TopBar({ armed, onToggleArmed, onTestCall }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 pt-[var(--safe-top)] border-b border-white/8 bg-[#0B0F17]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="font-display text-xl font-semibold tracking-tight text-[#F4F6FA] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E2A856]"
        >
          Nidaa
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9BA5B7]"
        >
          <a
            href="#schedule"
            className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E2A856]"
          >
            Schedule
          </a>
          <a
            href="#call-setup"
            className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E2A856]"
          >
            Call Setup
          </a>
          <a
            href="#muezzin"
            className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E2A856]"
          >
            Muezzin
          </a>
          <a
            href="#streak"
            className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E2A856]"
          >
            Streak
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={armed}
            data-testid="topbar-armed-status"
            onClick={onToggleArmed}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E2A856] ${
              armed
                ? 'border-[#22C55E]/40 bg-[#22C55E]/12 text-[#86EFAC] hover:bg-[#22C55E]/20'
                : 'border-white/15 bg-white/5 text-[#9BA5B7] hover:text-[#F4F6FA]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full shrink-0 ${
                armed ? 'bg-[#22C55E]' : 'bg-[#647084]'
              }`}
            />
            <span>{armed ? 'Call Enabled' : 'Call Disabled'}</span>
          </button>

          <button
            type="button"
            onClick={onTestCall}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#E2A856] px-3.5 sm:px-4 py-2 text-sm font-semibold text-[#0B0F17] transition-transform hover:bg-[#EBB669] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E2A856]"
          >
            <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Test Fajr Call</span>
            <span className="sm:hidden">Test Call</span>
          </button>
        </div>
      </div>
    </header>
  );
}
