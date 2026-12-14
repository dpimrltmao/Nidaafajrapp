import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Navigation, X } from 'lucide-react';
import type { CityLocation, NearbyPlace } from '../types/fajr';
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
  const [nearby, setNearby] = useState<NearbyPlace>();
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
  const coordinates = coordinateLocation(lat, lon, zone, mode === 'gps', nearby);
  const timeZoneLabel = (timeZone: string) => new Intl.DateTimeFormat(undefined, {
    timeZone, timeZoneName: 'longGeneric',
  }).formatToParts().find(part => part.type === 'timeZoneName')?.value ?? timeZone;
  function openManual() {
    pending.current++;
    setLocating(false);
    setMode('manual');
  }
  function select(city: CityLocation) {
    pending.current++;
    onSelectCity({ ...city, confirmed: true });
    onClose();
  }
  async function locate() {
    const request = ++pending.current;
    setError('');
    setDiagnostics(null);
    setNearby(undefined);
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
      if (isNativeAndroid()) {
        void FajrCall.lookupNearbyPlace({ latitude: fix.latitude, longitude: fix.longitude })
          .then(place => {
            if (request === pending.current && place.name && place.country) {
              setNearby({ name: place.name, country: place.country });
            }
          }).catch(() => {});
      }
    } catch (e) {
      if (request !== pending.current) return;
      const code = e && typeof e === 'object' && 'code' in e ? e.code : undefined;
      setError(code === 'LOCATION_OFF'
        ? 'Turn on Location in your phone settings or search for your city.'
        : code === 'LOCATION_PERMISSION' || code === 'LOCATION_RESTRICTED'
          ? 'Allow location in your app settings or search for your city.'
          : 'We couldn’t find your location. Try again or search for your city.');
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
              ? [currentCity.name, currentCity.country].filter(Boolean).join(', ') : 'Choose a location before enabling daily calls.'}</p>
          </div>
          <button onClick={onClose} aria-label="Close city picker" className="p-3"><X size={20}/></button>
        </div>
        {mode === 'search' ? <>
          <button onClick={locate} disabled={locating} className={accent}>
            <Navigation size={16}/>{locating ? 'Finding your location…' : error ? 'Try again' : 'Use my location'}
          </button>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <label className="block space-y-2 text-sm font-medium">Or find your city
            <input id="city-search-input" type="search" className={input}
              placeholder="Search by city" value={query} onChange={e => {
                ++pending.current; setLocating(false); setQuery(e.target.value);
              }}/>
          </label>
          {loading ? <p role="status">Searching…</p> : key && <>
            {shard.failed && <p role="alert">Some cities are unavailable. Try your current location.</p>}
            {!filtered.length && <p>No matching city. Try another spelling or use your location.</p>}
            <ul className="divide-y divide-white/10">
              {filtered.map(city => <li key={city.id}>
                <button onClick={() => select(city)} className="w-full flex items-center gap-3 py-3 text-left">
                  <MapPin size={16} className="shrink-0 text-[#E2A856]"/>
                  <span className="text-sm">{city.name} · {[city.region, city.country].filter(Boolean).join(', ')}

                  </span>
                </button>
              </li>)}
            </ul>
          </>}
          <button type="button" onClick={openManual} className="min-h-11 text-sm text-[#9BA5B7]">Enter location manually</button>
          <p className="text-xs text-[#9BA5B7]">City data from <a className="underline" href="https://www.geonames.org/">GeoNames</a> · <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p>
        </> : mode === 'gps' ? <>
          <div className="flex items-start gap-3 rounded-2xl border border-[#E2A856]/25 bg-[#E2A856]/8 p-4" role="status">
            <MapPin size={21} aria-hidden="true" className="mt-1 shrink-0 text-[#E2A856]"/>
            <div>
              <h3 className="text-lg font-semibold">{coordinates?.name ?? 'Your location'}</h3>
              {coordinates?.country && <p className="text-sm text-[#CBD3E1]">{coordinates.country}</p>}
              {coordinates && <p className="mt-1 text-sm text-[#9BA5B7]">{timeZoneLabel(coordinates.timeZone)}</p>}
            </div>
          </div>
          {diagnostics?.lastKnown ? <p className="text-sm text-[#FDE68A]">
            Last known location from about {diagnostics.ageMinutes} minutes ago. Use it if you’re still in this area.
          </p> : <p className="text-sm text-[#CBD3E1]">Use this area to calculate your prayer times.</p>}
          {coordinates ? <button className={accent} onClick={() => select(coordinates)}>Use this location</button>
            : <button className={accent} onClick={openManual}>Check time zone</button>}
          <div className="flex flex-wrap justify-between gap-3">
            <button className="min-h-11 text-sm text-[#E2A856]" onClick={() => setMode('search')}>Choose a city instead</button>
            <button className="min-h-11 text-sm text-[#9BA5B7]" onClick={openManual}>Edit time zone</button>
          </div>
        </> : <>
          <p className="text-sm">Enter coordinates and the time zone for this location.</p>
          <label className="block text-sm">Latitude (−90 to 90)
            <input className={input} value={lat} onChange={e => setLat(e.target.value)}/></label>
          <label className="block text-sm">Longitude (−180 to 180)
            <input className={input} value={lon} onChange={e => setLon(e.target.value)}/></label>
          <label className="block text-sm">Time zone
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
