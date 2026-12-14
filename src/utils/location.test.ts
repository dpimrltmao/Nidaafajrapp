import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { coordinateLocation, GLOBAL_CITIES, searchCities, shardsFor, validLocation } from '../data/cities';
import { applyLocationMethod, DEFAULT_SETTINGS, migrateCity } from './callState';
import { getLocalDateParts, getNextFajrCallInfo } from './prayerTimes';
import type { CalculationMethodId } from '../types/fajr';

function search(query: string) {
  return searchCities(query, shardsFor(query).map(initial =>
    readFileSync('public/places/' + initial + '.tsv', 'utf8')).join('\n'));
}

test('offline city, country, aliases, diacritics and duplicates', () => {
  for (const query of ['Leicester, United Kingdom', 'leicester uk', 'Leicester England', 'Leicester GB']) {
    assert.equal(search(query)[0].id, 'geo-2644668');
  }
  assert.equal(search('Eindhoven, Netherlands')[0].id, 'geo-2756253');
  assert.equal(search('Eindhoven Holland')[0].timeZone, 'Europe/Amsterdam');
  assert.equal(search('Mecca')[0].name, 'Makkah');
  assert.equal(search('München')[0].name, 'Munich');
  assert.equal(search('Sao Paulo Brazil')[0].timeZone, 'America/Sao_Paulo');
  assert.ok(search('Leicester US').length >= 2);
  assert.equal(search('Leicester MA US')[0].region, 'Massachusetts');
  assert.equal(search('NotRealCity98265').length, 0);
});

test('country-qualified names can be literal even if a different city uses the same alias', () => {
  assert.equal(search('Calcutta US')[0].region, 'Ohio');
  assert.equal(search('Calcutta India')[0].name, 'Kolkata');
  assert.equal(search('Medina OH US')[0].region, 'Ohio');
  assert.equal(search('Mecca, California')[0].country, 'United States');
});

test('every indexed place is in a matching search file with usable coordinates and zone', () => {
  const ids = new Set<string>(), zones = new Set<string>(), countries = new Set<string>();
  for (const file of readdirSync('public/places').filter(file => file.endsWith('.tsv'))) {
    for (const row of readFileSync('public/places/' + file, 'utf8').trimEnd().split('\n')) {
      const [id, name, ascii, code, , , , lat, lon, zone] = row.split('\t');
      assert.ok(lat && lon && Math.abs(+lat) <= 90 && Math.abs(+lon) <= 180, id);
      if (!zones.has(zone)) assert.ok(validLocation(+lat, +lon, zone), zone);
      if ([name, ascii].some(term => term && shardsFor(term).includes(file.slice(0, -4)))) ids.add(id);
      zones.add(zone);
      countries.add(code);
    }
  }
  assert.deepEqual([ids.size, countries.size, zones.size], [172403, 246, 392]);
});

test('manual input and migration never substitute an unrelated city', () => {
  assert.equal(migrateCity(null), null);
  const ny = GLOBAL_CITIES.find(city => city.id === 'new-york')!;
  assert.equal(migrateCity(ny)?.confirmed, false);
  assert.equal(migrateCity({...ny, confirmed:true})?.confirmed, true);
  assert.equal(migrateCity({...ny, timeZone:'UTC+03:00'}), null);
  const fix = migrateCity({...ny, latitude:51.448, longitude:5.46, isGps:true, timeZone:'Europe/Amsterdam'});
  assert.equal(fix?.confirmed, true);
  assert.equal(fix?.latitude, 51.448);
  assert.ok(!fix?.name.includes('Amsterdam'));
  for (const lat of [' ', '0x11', 'NaN', '91', '-90.1', '1e10']) assert.equal(coordinateLocation(lat, '2', 'UTC'), null);
  assert.ok(coordinateLocation('-90', '+180', 'UTC'));
  assert.equal(coordinateLocation('1', '-181', 'UTC'), null);
  assert.equal(validLocation(0, 1, 'Fake/Zone'), false);
});

test('shared Java/TS fixtures cover all methods, DST, travel, high latitudes and offsets', () => {
  const rows = readFileSync('android/app/src/test/resources/solar.csv', 'utf8').trim().split('\n');
  assert.equal(rows.length, 120);
  for (const line of rows) {
    const [name, now, lat, lon, timeZone, method, offset, expected, h, m, s] = line.split(',');
    const city = {name, id:name, country:'', latitude:+lat, longitude:+lon, timeZone};
    const { callTime } = getNextFajrCallInfo(new Date(now), city, method as CalculationMethodId, 'SHAFI', +offset);
    assert.equal(callTime.getTime(), Date.parse(expected), line);
    const local = getLocalDateParts(callTime, timeZone);
    assert.deepEqual([local.hour, local.minute, local.second], [+h,+m,+s]);
  }
});

test('automatic method follows the confirmed prayer location and manual selections stay pinned', () => {
  const dubai = { id: 'dubai', name: 'Current area', country: '', latitude: 25.2, longitude: 55.3,
    isGps: true, timeZone: 'Asia/Dubai', confirmed: true };
  const cairo = { ...dubai, id: 'cairo', name: 'Cairo', country: 'Egypt',
    isGps: false, timeZone: 'Africa/Cairo' };
  const amsterdam = { ...dubai, id: 'amsterdam', name: 'Amsterdam', country: 'Netherlands',
    isGps: false, timeZone: 'Europe/Amsterdam' };
  const automatic = { ...DEFAULT_SETTINGS, methodMode: 'auto' as const };
  assert.equal(applyLocationMethod(automatic, dubai).method, 'DUBAI_AWQAF');
  assert.equal(applyLocationMethod(automatic, cairo).method, 'EGYPTIAN');
  assert.equal(applyLocationMethod(automatic, amsterdam).method, 'MWL');
  assert.equal(applyLocationMethod(automatic, { ...dubai, confirmed: false }).method, automatic.method);
  const manual = { ...automatic, methodMode: 'manual' as const, method: 'ISNA' as const };
  assert.equal(applyLocationMethod(manual, dubai).method, 'ISNA');
});
