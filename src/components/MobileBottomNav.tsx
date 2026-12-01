import { CalendarClock, PhoneCall, Sliders, Award } from 'lucide-react';

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile quick sections"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] border-t border-white/10 bg-[#0B0F17]/95 backdrop-blur-md"
    >
      <div className="grid grid-cols-4 h-14 items-center">
        <a
          href="#schedule"
          className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[#9BA5B7] hover:text-[#F4F6FA]"
        >
          <CalendarClock className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-medium">Schedule</span>
        </a>
        <a
          href="#call-setup"
          className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[#9BA5B7] hover:text-[#F4F6FA]"
        >
          <PhoneCall className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-medium">Call</span>
        </a>
        <a
          href="#muezzin"
          className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[#9BA5B7] hover:text-[#F4F6FA]"
        >
          <Sliders className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-medium">Muezzin</span>
        </a>
        <a
          href="#streak"
          className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[#9BA5B7] hover:text-[#F4F6FA]"
        >
          <Award className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-medium">Streak</span>
        </a>
      </div>
    </nav>
  );
}
