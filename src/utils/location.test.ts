import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coordinateLocation, GLOBAL_CITIES, searchCities, shardFor, validLocation } from '../data/cities';
import { migrateCity } from './callState';
import { getLocalDateParts, getNextFajrCallInfo } from './prayerTimes';
import type { CalculationMethodId } from '../types/fajr';

function search(query: string) {
  return searchCities(query, readFileSync('public/places/' + shardFor(query) + '.tsv', 'utf8'));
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
