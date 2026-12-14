import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Navigation, X } from 'lucide-react';
import type { CityLocation } from '../types/fajr';
import { coordinateLocation, searchCities, shardsFor } from '../data/cities';
import { FajrCall, isNativeAndroid, type LocationDiagnostics } from '../utils/nativeFajrBridge';

interface Props {
  currentCity: CityLocation | null;
  onClose: () => void;
  onSelectCity: (city: CityLocation) => void;
}

const input = 'w-full min-h-11 rounded-xl border border-white/15 bg-[#0B0F17] px-3 text-sm focus:border-[#E2A856]';
const accent = 'w-full min-h-11 flex items-center justify-center gap-2 rounded-xl border border-[#E2A856]/40 bg-[#E2A856]/12 text-sm font-semibold text-[#E2A856] disabled:opacity-50';

export function CityPickerModal({ currentCity, onClose, onSelectCity }: Props) {
  const [query, setQuery] = useState('');
  const [shard, setShard] = useState({ key: '', data: '', failed: false });
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [diagnostics, setDiagnostics] = useState<LocationDiagnostics | null>(null);
  const [mode, setMode] = useState<'search' | 'gps' | 'manual'>('search');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [zone, setZone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const pending = useRef(0);
  useEffect(() => () => { pending.current++; }, []);
  const key = query.trim() ? shardsFor(query).join(',') : '';
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    Promise.all(key.split(',').map(async initial => {
      const response = await fetch('/places/' + initial + '.tsv', { signal: controller.signal });
      if (!response.ok) throw Error();
      return response.text();
    }))
      .then(parts => { if (!controller.signal.aborted) setShard({ key, data: parts.join('\n'), failed: false }); })
      .catch(() => { if (!controller.signal.aborted) setShard({ key, data: '', failed: true }); });
    return () => controller.abort();
  }, [key]);
  const loading = key && key !== shard.key;
  const filtered = useMemo(() => searchCities(query, shard.key === key ? shard.data : ''), [query, shard, key]);
  const coordinates = coordinateLocation(lat, lon, zone, mode === 'gps');
  function select(city: CityLocation) {
    pending.current++;
    onSelectCity({ ...city, confirmed: true });
    onClose();
  }
  async function locate() {
    const request = ++pending.current;
    setError('');
    setDiagnostics(null);
    setLocating(true);
    try {
      const fix = isNativeAndroid()
        ? await FajrCall.getApproximateLocation()
        : await new Promise<GeolocationCoordinates>((resolve, reject) => {
            if (!navigator.geolocation) return reject(Error('Location is unavailable.'));
            navigator.geolocation.getCurrentPosition(p => resolve(p.coords), reject, { timeout: 15000, maximumAge: 60000 });
          });
      if (request !== pending.current) return;
      setLat(String(fix.latitude));
      setLon(String(fix.longitude));
      if ('diagnostics' in fix) setDiagnostics(fix.diagnostics ?? null);
      setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
      setMode('gps');
    } catch (e) {
      if (request !== pending.current) return;
      const message = e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Location unavailable.';
      setError(message + ' Retry or choose a location manually.');
      if (e && typeof e === 'object' && 'data' in e && e.data &&
          typeof e.data === 'object' && 'providers' in e.data) {
        setDiagnostics(e.data as LocationDiagnostics);
      }
    } finally {
      if (request === pending.current) setLocating(false);
    }
  }
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="city-picker-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm pb-[var(--safe-bottom)] pt-[var(--safe-top)] sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#121824] p-5 shadow-2xl max-h-[90dvh] overflow-auto space-y-3">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 id="city-picker-title" className="font-display text-xl font-semibold">Select Prayer Location</h2>
            <p className="text-xs text-[#9BA5B7]">{currentCity?.confirmed
              ? currentCity.name + ' · ' + currentCity.timeZone : 'Choose a location before enabling daily calls.'}</p>
          </div>
          <button onClick={onClose} aria-label="Close city picker" className="p-3"><X size={20}/></button>
        </div>
        {diagnostics && <details className="rounded-xl border border-white/10 px-3 py-2 text-xs text-[#CBD3E1]">
          <summary className="cursor-pointer py-1 text-sm">Location check details</summary>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2">
            <dt>Permission</dt><dd>{diagnostics.permission}</dd>
            {diagnostics.location && <><dt>Android location</dt><dd>{diagnostics.location}</dd></>}
            {Object.entries(diagnostics.providers).map(([provider, outcome]) =>
              <div key={provider} className="contents"><dt>{provider}</dt><dd>{outcome}</dd></div>)}
            {diagnostics.source && <><dt>Used</dt><dd>{diagnostics.source}</dd></>}
            <dt>Elapsed</dt><dd>{(diagnostics.elapsedMs / 1000).toFixed(1)} s</dd>
          </dl>
        </details>}
        {mode === 'search' ? <>
          <button onClick={locate} disabled={locating} className={accent}>
            <Navigation size={16}/>{locating ? 'Finding your location…' : error ? 'Retry approximate location' : 'Use approximate location'}
          </button>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <input id="city-search-input" type="search" className={input} aria-label="Search city or country"
            placeholder="City and optional country · Leicester, UK" value={query} onChange={e => {
              ++pending.current; setLocating(false); setQuery(e.target.value);
            }}/>
          <button className="min-h-11 text-sm text-[#E2A856]" onClick={() => {
            ++pending.current; setLocating(false); setMode('manual');
          }}>Enter coordinates and time zone</button>
          <p className="text-xs text-[#9BA5B7]">172,403 places offline · © <a className="underline" href="https://www.geonames.org/">GeoNames</a> · <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · Filtered and indexed</p>
          {loading ? <p role="status">Searching…</p> : <>
            {key && shard.failed && <p role="alert">Full index unavailable. Try coordinates.</p>}
            {!filtered.length && <p>No matching city. Use approximate location or enter coordinates. Neither needs a city listing.</p>}
            <ul className="divide-y divide-white/10">
              {filtered.map(city => <li key={city.id}>
                <button onClick={() => select(city)} className="w-full flex items-center gap-3 py-3 text-left">
                  <MapPin size={16} className="shrink-0 text-[#E2A856]"/>
                  <span className="text-sm">{city.name} · {[city.region, city.country].filter(Boolean).join(', ')}
                    <span className="block text-xs text-[#9BA5B7]">{city.timeZone} · {city.latitude}, {city.longitude}</span>
                  </span>
                </button>
              </li>)}
            </ul>
          </>}
        </> : <>
          {mode === 'gps' && diagnostics?.lastKnown ? (
            <p className="text-sm text-[#FDE68A]" role="status">
              Last known position from about {diagnostics.ageMinutes} minutes ago. Save it only if you are still in this area.
              Check the time zone below.
            </p>
          ) : <p className="text-sm">{mode === 'gps' ? 'Approximate device coordinates. ' : ''}
            Check the suggested device time zone against this location before confirming.</p>}
          <label className="block text-sm">Latitude (−90 to 90)
            <input className={input} readOnly={mode === 'gps'} value={lat} onChange={e => setLat(e.target.value)}/></label>
          <label className="block text-sm">Longitude (−180 to 180)
            <input className={input} readOnly={mode === 'gps'} value={lon} onChange={e => setLon(e.target.value)}/></label>
          <label className="block text-sm">IANA time zone
            <input className={input} list="zones" placeholder="Europe/Amsterdam" autoCapitalize="none" value={zone} onChange={e => setZone(e.target.value)}/></label>
          <datalist id="zones">{Intl.supportedValuesOf?.('timeZone').map(z => <option key={z} value={z}/>)}</datalist>
          {!coordinates && <p className="text-sm text-[#FDE68A]">Enter decimal degrees and a valid time zone.</p>}
          <button className={accent} disabled={!coordinates} onClick={() => coordinates && select(coordinates)}>Confirm location</button>
          <button className="min-h-11" onClick={() => setMode('search')}>Back to search</button>
        </>}
      </div>
    </div>
  );
}
