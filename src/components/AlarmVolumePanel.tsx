import type { LockScreenStatus } from '../utils/nativeFajrBridge';

interface Props {
  status: LockScreenStatus | null;
  maximum: boolean;
  compact?: boolean;
  onChange: (enabled: boolean) => void;
  onTest: () => void;
  onSettings: () => void;
}

export function AlarmVolumePanel({ status, maximum, compact, onChange, onTest, onSettings }: Props) {
  const known = status && !status.volumeUnavailable && status.alarmMax > 0 && status.alarmLevel >= 0;
  if (compact) {
    const alerts = [
      !known && 'Check sound settings',
      known && status.alarmLevel * 2 < status.alarmMax && 'Low or muted',
      status?.fixedVolume && 'Fixed volume',
      status && status.interruptionFilter !== 1 && 'Check Do Not Disturb',
      status?.externalOutput && 'External audio connected',
    ].filter(Boolean);
    return <div role="status" className="rounded-2xl border border-white/10 bg-[#121824] px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2">
      <div>
        <p>Alarm volume · {known ? status.alarmLevel + ' / ' + status.alarmMax : 'Unavailable'}{maximum && ' · Maximum requested at wake-up'}</p>
        {alerts.length > 0 && <p className="text-[#FDE68A] text-xs mt-1">{alerts.join(' · ')}</p>}
      </div>
      <a href="#tab/call" className="inline-flex items-center min-h-11 font-semibold text-[#E2A856]">Check and test volume</a>
    </div>;
  }
  return <section className="mx-auto max-w-4xl space-y-3 rounded-2xl border border-white/10 bg-[#121824] p-5 text-sm">
    <div className="flex flex-wrap justify-between gap-2">
      <h2 className="font-display text-lg font-semibold">Alarm volume</h2>
      <span className="font-mono" aria-live="polite">{known ? status.alarmLevel + ' / ' + status.alarmMax : 'Level unavailable'}</span>
    </div>
    <label className="flex items-center gap-3 min-h-11 font-semibold">
      <input type="checkbox" className="size-5 accent-[#E2A856]" checked={maximum} onChange={event => onChange(event.target.checked)}/>
      Maximum Wake-Up Volume
    </label>
    <p className="text-[#CBD3E1]">Use your phone ringtone at the highest alarm volume Android allows. The Adhan plays without a fade-in. Nidaa tries to restore your previous alarm volume afterward unless you change it.</p>
    <div role="status" className="space-y-1 text-[#FDE68A]">
      {!known && <p>Check Android sound settings before relying on this alarm.</p>}
      {known && status.alarmLevel * 2 < status.alarmMax && <p>Alarm volume is low or muted. Test it before bed.</p>}
      {status?.fixedVolume && <p>This device has fixed volume. Android controls the level.</p>}
      {status && status.interruptionFilter !== 1 && <p>Check Do Not Disturb. It may silence alarms.</p>}
      {status?.externalOutput && <p>External audio connected. Check Bluetooth and headphones before testing.</p>}
      <p>Routing, device limits and Do Not Disturb may affect loudness. Remove headphones before testing.</p>
    </div>
    <div className="flex gap-4 flex-wrap">
      <button className="min-h-11 rounded-xl bg-[#E2A856] text-[#0B0F17] px-4 font-semibold" onClick={onTest}>Test alarm volume</button>
      <button className="min-h-11 text-[#E2A856]" onClick={onSettings}>Sound settings</button>
    </div>
  </section>;
}
