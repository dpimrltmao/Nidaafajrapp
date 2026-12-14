import type { AsrMethod, CalculationMethodId, CallSettings } from '../types/fajr';
import { CALCULATION_METHODS } from '../utils/prayerTimes';

interface PrayerCalculationSettingsProps {
  settings: CallSettings;
  hasLocation: boolean;
  onUpdateSettings: (patch: Partial<CallSettings>) => void;
}

export function PrayerCalculationSettings({ settings, hasLocation, onUpdateSettings }: PrayerCalculationSettingsProps) {
  return (
    <section aria-labelledby="prayer-calculation-heading" className="rounded-3xl border border-white/10 bg-[#121824] p-6 space-y-4">
      <h2 id="prayer-calculation-heading" className="font-display text-xl font-semibold">Prayer-time settings</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label
            htmlFor="calc-method-select"
            className="block text-sm font-medium text-[#F4F6FA]"
          >
            Calculation Method
          </label>
          <select
            id="calc-method-select"
            value={settings.methodMode === 'auto' ? 'auto' : settings.method}
            onChange={(e) => {
              const method = e.target.value;
              onUpdateSettings(method === 'auto'
                ? { methodMode: 'auto' }
                : { methodMode: 'manual', method: method as CalculationMethodId });
            }}
            className="w-full min-h-[44px] rounded-xl border border-white/15 bg-[#0B0F17] px-3 py-2 text-sm text-[#F4F6FA] focus:border-[#E2A856] focus:outline-none"
          >
            <option value="auto">Automatic (by location)</option>
            {(Object.keys(CALCULATION_METHODS) as CalculationMethodId[]).map((key) => (
              <option key={key} value={key}>
                {CALCULATION_METHODS[key].label}
              </option>
            ))}
          </select>
          <p className="text-xs text-[#8893A8]">
            {settings.methodMode === 'auto' && !hasLocation ? 'Choose a location to see the suggested method.'
              : settings.methodMode === 'auto'
                ? `Suggested for your area · ${CALCULATION_METHODS[settings.method].label}`
                : CALCULATION_METHODS[settings.method].region}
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
  );
}
