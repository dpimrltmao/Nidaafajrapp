import type { CityLocation, DailyPrayerTimes, PrayerName } from '../types/fajr';
import {
  CALCULATION_METHODS,
  formatLocalClock,
  formatPrayerTime,
} from '../utils/prayerTimes';
import type { CalculationMethodId } from '../types/fajr';

interface PrayerScheduleCardProps {
  city: CityLocation;
  now: Date;
  todayTimes: DailyPrayerTimes;
  method: CalculationMethodId;
  use24Hour: boolean;
}

export function PrayerScheduleCard({
  city,
  now,
  todayTimes,
  method,
  use24Hour,
}: PrayerScheduleCardProps) {
  const rows: { name: PrayerName; time: Date; note: string }[] = [
    { name: 'Fajr', time: todayTimes.fajr, note: 'Dawn call target' },
    { name: 'Sunrise', time: todayTimes.sunrise, note: 'Fajr window ends' },
    { name: 'Dhuhr', time: todayTimes.dhuhr, note: 'Midday' },
    { name: 'Asr', time: todayTimes.asr, note: 'Afternoon' },
    { name: 'Maghrib', time: todayTimes.maghrib, note: 'Sunset' },
    { name: 'Isha', time: todayTimes.isha, note: 'Night' },
  ];

  const nextUpcoming = rows.find((row) => row.time.getTime() > now.getTime())?.name ?? 'Fajr';

  return (
    <section
      id="schedule"
      aria-labelledby="schedule-heading"
      className="h-full rounded-3xl border border-white/10 bg-[#121824] p-6 sm:p-7 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
          <div>
            <h2
              id="schedule-heading"
              className="font-display text-xl font-semibold text-[#F4F6FA]"
            >
              Today&apos;s Prayer Times
            </h2>
            <p className="mt-1 text-xs text-[#9BA5B7]">
              {todayTimes.dateKey}
              <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
              <span>{CALCULATION_METHODS[method].label}</span>
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-[#9BA5B7]">Local time</p>
            <p
              data-testid="local-city-clock"
              className="font-mono text-sm font-medium text-[#F4F6FA] tabular-nums"
            >
              {formatLocalClock(now, city.timeZone, use24Hour)}
            </p>
          </div>
        </div>

        {todayTimes.estimate && <p className="mt-3 text-xs text-[#FDE68A]">
          {todayTimes.estimate === 'polar' ? 'Polar conditions. Times use estimated sunrise or sunset.' :
            'Fajr angle not reached. Estimated using one seventh of the night.'} Check your local timetable.
        </p>}
        <ul className="divide-y divide-white/8 mt-2">
          {rows.map((row) => {
            const isFajr = row.name === 'Fajr';
            const isNext = row.name === nextUpcoming;

            return (
              <li
                key={row.name}
                className={`flex items-center justify-between py-3.5 px-2 rounded-lg transition-colors ${
                  isFajr ? 'bg-[#E2A856]/8' : ''
                }`}
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span
                    className={`text-sm font-semibold ${
                      isFajr
                        ? 'text-[#E2A856]'
                        : isNext
                          ? 'text-[#F4F6FA]'
                          : 'text-[#CBD3E1]'
                    }`}
                  >
                    {row.name}
                  </span>
                  <span className="text-xs text-[#8893A8] truncate">
                    {isNext ? 'Next' : row.note}
                  </span>
                </div>

                <span
                  data-testid={`prayer-time-${row.name.toLowerCase()}`}
                  className={`font-mono text-base font-medium tabular-nums shrink-0 ${
                    isFajr ? 'text-[#E2A856] font-semibold' : 'text-[#F4F6FA]'
                  }`}
                >
                  {formatPrayerTime(row.time, city.timeZone, use24Hour)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-5 border-t border-white/8 pt-4 text-xs text-[#8893A8]">
        Coordinates: <span className="font-mono tabular-nums">{city.latitude.toFixed(2)}°, {city.longitude.toFixed(2)}°</span>
        <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
        <span>{city.timeZone}</span>
      </p>
    </section>
  );
}
