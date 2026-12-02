import { Award, CalendarClock, PhoneCall, Sliders } from 'lucide-react';
import { APP_TABS, type AppTab } from '../utils/appNavigation';

const items = {
  schedule: { label: 'Schedule', icon: CalendarClock },
  call: { label: 'Call', icon: PhoneCall },
  muezzin: { label: 'Muezzin', icon: Sliders },
  streak: { label: 'Streak', icon: Award },
};

export function AppNavigation({ activeTab, mobile = false }: { activeTab: AppTab; mobile?: boolean }) {
  return (
    <nav
      aria-label="App screens"
      className={mobile
        ? 'md:hidden fixed bottom-0 left-0 right-0 z-30 pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] border-t border-white/10 bg-[#0B0F17]/95 backdrop-blur-md'
        : 'hidden md:flex gap-1 lg:gap-3'}
    >
      <div className={mobile ? 'grid grid-cols-4 h-14 items-center' : 'flex gap-1 lg:gap-3'}>
        {APP_TABS.map((tab) => {
          const { label, icon: Icon } = items[tab];
          const active = activeTab === tab;
          return (
            <a
              key={tab}
              href={`#tab/${tab}`}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-center gap-1 min-h-[44px] rounded-xl px-2 focus-visible:outline-2 focus-visible:outline-[#E2A856] ${mobile
                ? 'mx-1 flex-col text-[11px]'
                : 'text-sm'} ${active
                ? 'bg-[#E2A856]/12 text-[#E2A856] font-semibold'
                : 'text-[#9BA5B7] hover:text-[#F4F6FA]'}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
