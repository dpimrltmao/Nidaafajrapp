import { Volume2 } from 'lucide-react';
import type { CallSettings, MuezzinId } from '../types/fajr';
import { MUEZZIN_PROFILES } from '../utils/adhanAudio';

interface MuezzinPanelProps {
  settings: CallSettings;
  previewingMuezzin: MuezzinId | null;
  onUpdateSettings: (patch: Partial<CallSettings>) => void;
  onPreviewMuezzin: (muezzin: MuezzinId) => void;
}

export function MuezzinPanel({ settings, previewingMuezzin, onUpdateSettings, onPreviewMuezzin }: MuezzinPanelProps) {
  return (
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
          Muezzin
        </h2>
        <p className="mt-1 text-sm text-[#9BA5B7]">
          Preview the Fajr Adhan offline. Early reminders ring without the Adhan.
        </p>
      </div>

      <div className="space-y-2.5">
        <span className="block text-sm font-medium text-[#F4F6FA]">
          Adhan Recitation Voice
        </span>
        <ul className="space-y-2">
          {(Object.keys(MUEZZIN_PROFILES) as MuezzinId[]).map((id) => {
            const profile = MUEZZIN_PROFILES[id];
            const selected = settings.muezzin === id;
            const isPreviewing = previewingMuezzin === id;

            return (
              <li
                key={id}
                className={`space-y-2 rounded-2xl border p-3.5 transition-colors ${
                  selected
                    ? 'border-[#E2A856] bg-[#E2A856]/10'
                    : 'border-white/10 bg-[#0B0F17]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ muezzin: id })}
                    aria-pressed={selected}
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
                <p className="text-xs text-[#9BA5B7]">
                  <a className="underline" href={profile.sourceUrl}>{profile.credit}</a>
                  {' · '}
                  <a className="underline" href={profile.licenseUrl}>{profile.license}</a>
                  {profile.edits && <span className="block mt-1">{profile.edits}</span>}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
      <label className="flex items-center gap-3 min-h-11 text-sm">
        <input type="checkbox" disabled={settings.maximum} checked={settings.gentle && !settings.maximum} onChange={e => onUpdateSettings({ gentle: e.target.checked })}/>
        Gentle Adhan fade-in {settings.maximum && '(off in maximum mode)'}
      </label>
    </section>
  );
}
