import { useState } from 'react';
import { MapPin, Navigation, Search, X } from 'lucide-react';
import type { CityLocation } from '../types/fajr';
import { findNearestCity, searchCities } from '../data/cities';

interface CityPickerModalProps {
  open: boolean;
  currentCity: CityLocation;
  onClose: () => void;
  onSelectCity: (city: CityLocation) => void;
}

export function CityPickerModal({
  open,
  currentCity,
  onClose,
  onSelectCity,
}: CityPickerModalProps) {
  const [query, setQuery] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  if (!open) return null;

  const filtered = searchCities(query);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsError(null);
    setGpsStatus('Locating coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const nearest = findNearestCity(latitude, longitude);
        const browserTz =
          Intl.DateTimeFormat().resolvedOptions().timeZone || nearest.timeZone;

        const gpsCity: CityLocation = {
          id: `gps-${latitude.toFixed(2)}-${longitude.toFixed(2)}`,
          name: `Near ${nearest.name}`,
          country: nearest.country,
          latitude,
          longitude,
          timeZone: browserTz,
          isGps: true,
        };
        setGpsStatus(null);
        onSelectCity(gpsCity);
        onClose();
      },
      () => {
        setGpsStatus(null);
        setGpsError('Location permission denied. Select your city below.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-picker-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm pb-[var(--safe-bottom)] pt-[var(--safe-top)] pl-[var(--safe-left)] pr-[var(--safe-right)] sm:p-4"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#121824] p-6 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2
              id="city-picker-title"
              className="font-display text-xl font-semibold text-[#F4F6FA]"
            >
              Select Prayer Location
            </h2>
            <p className="mt-0.5 text-xs text-[#9BA5B7]">
              Currently set to {currentCity.name}, {currentCity.country}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close city picker"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9BA5B7] hover:bg-white/10 hover:text-[#F4F6FA] transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={handleUseGps}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#E2A856]/40 bg-[#E2A856]/12 px-4 py-2.5 text-sm font-semibold text-[#E2A856] hover:bg-[#E2A856]/20 transition-colors"
          >
            <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{gpsStatus ?? 'Use Current GPS Location'}</span>
          </button>

          {gpsError && (
            <p role="alert" className="text-xs text-[#FCA5A5]">
              {gpsError}
            </p>
          )}

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8893A8]"
              aria-hidden="true"
            />
            <label htmlFor="city-search-input" className="sr-only">
              Search city or country
            </label>
            <input
              id="city-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city or country (e.g. London, Cairo, Tokyo)"
              autoFocus
              className="w-full min-h-[44px] rounded-xl border border-white/15 bg-[#0B0F17] pl-10 pr-4 py-2.5 text-sm text-[#F4F6FA] placeholder:text-[#647084] focus:border-[#E2A856] focus:outline-none"
            />
          </div>
        </div>

        <ul className="mt-4 flex-1 overflow-y-auto divide-y divide-white/8 pr-1">
          {filtered.length === 0 ? (
            <li className="py-8 text-center text-sm text-[#9BA5B7]">
              No matching city found for &ldquo;{query}&rdquo;.
            </li>
          ) : (
            filtered.map((city) => {
              const selected = city.id === currentCity.id;
              return (
                <li key={city.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity(city);
                      onClose();
                    }}
                    className={`w-full min-h-[52px] flex items-center justify-between gap-3 px-3 py-3 text-left rounded-xl transition-colors ${
                      selected
                        ? 'bg-[#E2A856]/14 text-[#F4F6FA]'
                        : 'hover:bg-white/6 text-[#CBD3E1]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MapPin
                        className={`h-4 w-4 shrink-0 ${
                          selected ? 'text-[#E2A856]' : 'text-[#647084]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{city.name}</p>
                        <p className="text-xs text-[#9BA5B7] truncate">{city.country}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#8893A8] shrink-0">
                      {city.timeZone}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
