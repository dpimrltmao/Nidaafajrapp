import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MUEZZIN_PROFILES } from './adhanAudio';
import { loadPersistedSettings } from './callState';

test('only the reviewed licensed recording is available', () => {
  assert.deepEqual(Object.keys(MUEZZIN_PROFILES), ['malmo']);
  assert.deepEqual(readdirSync('public/audio'), ['malmo.mp3']);
  const bytes = readFileSync('public' + MUEZZIN_PROFILES.malmo.audioUrl);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'e6735b2be6baa0cc0a3cd9b453c547371b6f45df6bb7b2a40eba6f2489e14dd1');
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
