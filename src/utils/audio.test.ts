import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MUEZZIN_PROFILES } from './adhanAudio';
import { loadPersistedSettings } from './callState';

test('both reviewed recordings are available with their documented bytes and credits', () => {
  const checksums = {
    malmo: 'e6735b2be6baa0cc0a3cd9b453c547371b6f45df6bb7b2a40eba6f2489e14dd1',
    bodufolhudhoo: '6ece71f54285132f5858d6ad5cfddf1c3816d7982ef4b820054bd69b5f5290d7',
  };
  assert.deepEqual(Object.keys(MUEZZIN_PROFILES).sort(), Object.keys(checksums).sort());
  assert.deepEqual(readdirSync('public/audio').sort(), Object.keys(checksums).map(id => id + '.mp3').sort());
  for (const profile of Object.values(MUEZZIN_PROFILES)) {
    assert.ok(profile.credit && profile.licenseUrl && profile.sourceUrl);
    const bytes = readFileSync('public' + profile.audioUrl);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), checksums[profile.id]);
  }
});

test('the selected Bodufolhudhoo recording survives settings reload', () => {
  Object.defineProperty(globalThis, 'window', { configurable:true,
    value:{localStorage:{getItem:() => JSON.stringify({ muezzin: 'bodufolhudhoo' })}}});
  try { assert.equal(loadPersistedSettings().muezzin, 'bodufolhudhoo'); }
  finally { Reflect.deleteProperty(globalThis, 'window'); }
});

test('legacy voice IDs and soft preference migrate without authorizing volume changes', () => {
  for (const muezzin of ['makkah', 'madinah', 'alaqsa', 'dawn_chime', 'unknown']) {
    const old = {muezzin, maximum:'true', method:'KARACHI', callerName:'Home', offsetMinutes:-10};
    Object.defineProperty(globalThis, 'window', { configurable:true,
      value:{localStorage:{getItem:() => JSON.stringify(old)}}});
    const result = loadPersistedSettings();
    assert.equal(result.muezzin, 'malmo');
    assert.equal(result.gentle, muezzin === 'dawn_chime');
    assert.equal(result.maximum, false);
    assert.equal(result.method, 'KARACHI');
    assert.equal(result.callerName, 'Home');
    assert.equal(result.offsetMinutes, -10);
  }
  Reflect.deleteProperty(globalThis, 'window');
});
