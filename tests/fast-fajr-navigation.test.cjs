const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { chromium } = require('playwright');

test('Fast Fajr survives tab switches and Back; both quiz paths keep tests out of history', async () => {
  const { preview } = await import('vite');
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  let browser;
  try {
    if (!server.httpServer.listening) await once(server.httpServer, 'listening');
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(() => {
      window.adhanStarts = 0;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.includes('/audio/') && this.volume > 0) {
          window.adhanStarts++;
          window.playingAdhan = this;
        }
        return Promise.resolve();
      };
    });
    await page.clock.install();
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
    const nav = page.getByRole('navigation', { name: 'App screens' });
    const callTab = nav.getByRole('link', { name: 'Call', exact: true });
    const streakTab = nav.getByRole('link', { name: 'Streak' });
    await page.getByRole('heading', { name: /choose your prayer location/i }).waitFor();
    await page.waitForFunction(() => Array.from(document.images).some(img =>
      img.src.includes('fajr_horizon_banner') && img.complete && img.naturalWidth > 0));
    await page.getByRole('button', { name: 'Choose location' }).click();
    await page.getByRole('searchbox').fill('London, UK');
    await page.getByRole('button', { name: /London · .*United Kingdom/ }).first().click();
    await page.getByRole('heading', { name: /today's prayer times/i }).waitFor();
    await page.waitForFunction(() => Array.from(document.images).some(img =>
      img.src.includes('fajr_horizon_banner') && img.complete && img.naturalWidth > 0));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await streakTab.click();
    await page.getByRole('heading', { name: '7-Day Fajr Call Consistency' }).waitFor();
    const historyBefore = await page.getByTestId('streak-count').textContent();
    const logsBefore = await page.evaluate(() => localStorage.getItem('nidaa_logs_v1'));
    await callTab.click();
    const testButton = page.getByTestId('fast-fajr-button');
    await testButton.click();
    await page.getByRole('button', { name: /incoming call in .* cancel/i }).waitFor();
    await nav.getByRole('link', { name: 'Muezzin' }).click();
    await page.getByRole('heading', { name: 'Muezzin', exact: true }).waitFor();
    assert.equal(await testButton.count(), 0);
    await page.goBack();
    await testButton.waitFor();
    assert.equal(await callTab.getAttribute('aria-current'), 'page');
    assert.match(await testButton.textContent(), /cancel/i);
    await streakTab.click();
    await page.clock.fastForward(11_000);

    const call = page.getByTestId('call-overlay');
    const ripple = call.locator('.animate-ring-ripple');
    await ripple.waitFor({ state: 'attached' });
    assert.equal(await ripple.evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.notEqual(await ripple.evaluate(el => getComputedStyle(el).animationName), 'none');
    await call.getByRole('button', { name: 'Decline Fajr call' }).click();
    const quiz = call.getByRole('region', { name: 'Wake verification challenge' });
    await quiz.waitFor();
    assert.equal(await page.evaluate(() => window.adhanStarts), 1);
    const choice = await readSolution(quiz);
    await page.evaluate(() => window.playingAdhan.dispatchEvent(new Event('ended')));
    assert.equal(await readSolution(quiz), choice);
    await quiz.getByRole('button', { name: String(choice - 2), exact: true }).click();
    await quiz.getByText('Not quite. Try again.').waitFor();
    assert.equal(await readSolution(quiz), choice);
    assert.equal(await page.evaluate(() => window.adhanStarts), 1);
    await quiz.getByRole('button', { name: String(choice), exact: true }).click();
    await call.waitFor({ state: 'hidden' });

    await callTab.click();
    await page.getByRole('button', { name: 'Test Call Now' }).click();
    await call.getByRole('button', { name: 'Answer Fajr call', exact: true }).click();
    assert.equal(await quiz.count(), 0);
    await call.getByRole('button', { name: 'End Call' }).click();
    await quiz.waitFor();
    assert.equal(await page.evaluate(() => window.adhanStarts), 2);
    await quiz.getByRole('button', { name: String(await readSolution(quiz)), exact: true }).click();
    await call.waitFor({ state: 'hidden' });

    await streakTab.click();
    assert.equal(await page.getByTestId('streak-count').textContent(), historyBefore);
    assert.equal(await page.evaluate(() => localStorage.getItem('nidaa_logs_v1')), logsBefore);
  } finally {
    await browser?.close();
    await server.close();
  }
});

async function readSolution(quiz) {
  const question = (await quiz.textContent()).match(/(\d+) \+ (\d+) = \?/);
  assert.ok(question);
  return Number(question[1]) + Number(question[2]);
}

test('the privacy policy and app fonts load without any off-device requests', async () => {
  const { preview } = await import('vite');
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  let browser;
  try {
    if (!server.httpServer.listening) await once(server.httpServer, 'listening');
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const remote = [];
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      remote.push(url.href);
      return route.abort();
    });
    await page.goto(origin);
    const families = ['Fraunces', 'JetBrains Mono', 'Plus Jakarta Sans'];
    const loaded = await page.evaluate(async (names) => Promise.all(names.map(async (name) => {
      const faces = await document.fonts.load(`600 20px "${name}"`, 'Nidaa Fajr');
      return faces.some((face) => face.status === 'loaded');
    })), families);
    assert.deepEqual(loaded, [true, true, true]);

    const navigation = page.getByRole('navigation', { name: 'App screens' });
    await navigation.getByRole('link', { name: 'Call', exact: true }).click();
    await page.getByRole('link', { name: 'Privacy Policy' }).click();
    await page.getByRole('heading', { name: 'Nidaa Fajr Privacy Policy', exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/privacy.html');
    await page.goBack();
    assert.equal(await navigation.getByRole('link', { name: 'Call', exact: true }).getAttribute('aria-current'), 'page');
    assert.deepEqual(remote, []);
  } finally {
    await browser?.close();
    await server.close();
  }
});

test('Android schedules Fajr from approximate location and keeps manual selection available after denial', async () => {
  const { preview } = await import('vite');
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  let browser;
  try {
    if (!server.httpServer.listening) await once(server.httpServer, 'listening');
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/London' });
    await page.addInitScript(() => {
      window.locationLookupDenied = true;
      const methods = ['testNow', 'scheduleTest', 'disableDaily', 'configureDaily', 'getLockScreenStatus', 'getApproximateLocation', 'lookupNearbyPlace'];
      window.androidBridge = {};
      window.Capacitor = {
        PluginHeaders: [{ name: 'FajrCall', methods: methods.map(name => ({ name, rtype: 'promise' })) }],
        nativePromise: async (_, name, options) => {
          if (name === 'getApproximateLocation') {
            if (window.locationLookupDenied) throw Object.assign(new Error('Permission denied'), {
              code: 'LOCATION_PERMISSION', data: {androidApi: 37, permission: 'approximate denied', providers: {}, elapsedMs: 6},
            });
            return { latitude: 52.180217, longitude: -1.574812,
              diagnostics: { androidApi: 37, permission: 'approximate granted', location: 'on',
                providers: { 'Play services': 'received position', fused: 'waiting' }, source: 'Play services', elapsedMs: 90,
                lastKnown: window.useLastKnownPosition === true, ageMinutes: window.useLastKnownPosition ? 18 : 0 },
            };
          }
          if (name === 'lookupNearbyPlace') return {name: 'Warwick', country: 'United Kingdom'};
          if (name === 'configureDaily') window.fajrSchedule = options;
          if (name === 'scheduleTest' || name === 'testNow') window.preview = options;
          return {
            alarmLevel: 1, alarmMax: 7, externalOutput: true, interruptionFilter: 2,
            exactAlarmAllowed: true, fullScreenAllowed: true, notificationsGranted: true,
            channelHigh: true, history: [], scheduledAtMs: options?.enabled ? Date.now() + 600_000 : 0,
          };
        },
      };
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
    await page.getByTestId('topbar-armed-status').click();
    assert.equal(await page.evaluate(() => window.fajrSchedule), undefined);
    const dialog = page.getByRole('dialog', { name: 'Select Prayer Location' });
    await dialog.getByRole('button', { name: 'Use my location' }).click();
    await dialog.getByText(/allow location in your app settings/i).waitFor();
    await page.evaluate(() => { window.locationLookupDenied = false; });
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await dialog.getByRole('heading', { name: 'Near Warwick' }).waitFor();
    await dialog.getByRole('button', { name: 'Use this location' }).waitFor();
    assert.equal(await dialog.getByLabel(/latitude|longitude/i).count(), 0);
    assert.equal(await dialog.getByText(/location check details/i).count(), 0);
    await dialog.getByRole('button', { name: 'Choose a city instead' }).click();
    await dialog.getByRole('searchbox').fill('Cairo');
    await dialog.getByRole('button', { name: /Cairo · .*Egypt/i }).first().click();
    await page.getByTestId('hero-armed-switch').click();
    await page.waitForFunction(() => window.fajrSchedule?.enabled && window.fajrSchedule.timeZone === 'Africa/Cairo'
      && window.fajrSchedule.method === 'EGYPTIAN');

    const priorLatitude = await page.evaluate(() => window.fajrSchedule.latitude);
    await page.evaluate(() => { window.useLastKnownPosition = true; });
    await page.getByRole('button', { name: 'Change City' }).click();
    await dialog.getByRole('searchbox').fill('Nidaa unlisted village 987654');
    await dialog.getByText(/No matching city/).waitFor();
    await page.context().setOffline(true);
    await dialog.getByRole('button', { name: 'Use my location' }).click();
    await dialog.getByText(/last known location from about 18 minutes ago/i).waitFor();
    assert.equal(await page.evaluate(() => window.fajrSchedule.latitude), priorLatitude);
    await dialog.getByRole('heading', {name:'Near Warwick'}).waitFor();
    await dialog.getByRole('button', {name:'Use this location'}).click();
    await page.waitForFunction(() => window.fajrSchedule?.locationConfirmed && window.fajrSchedule.enabled
      && window.fajrSchedule.latitude === 52.180217 && window.fajrSchedule.longitude === -1.574812);
    await dialog.waitFor({ state: 'hidden' });
    await page.getByText('Near Warwick, United Kingdom').waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.nidaa_city_v1).nearby.name), 'Warwick');
    await page.context().setOffline(false);
    await page.getByRole('button', { name: 'Change City' }).click();
    await dialog.getByRole('searchbox').fill('Eindhoven, Netherlands');
    await dialog.getByRole('button', {name:/Eindhoven · North Brabant/}).click();
    await page.waitForFunction(() => window.fajrSchedule.latitude === 51.44083 && window.fajrSchedule.timeZone === 'Europe/Amsterdam');
    await page.locator('#calc-method-select').selectOption('ISNA');
    await page.waitForFunction(() => window.fajrSchedule.method === 'ISNA');
    await page.reload();
    await page.waitForFunction(() => window.fajrSchedule?.enabled && window.fajrSchedule.method === 'ISNA' && window.fajrSchedule.longitude === 5.47778);
    await page.getByRole('button', { name: 'Change City' }).click();
    await dialog.getByRole('searchbox').fill('Leicester, UK');
    await dialog.getByRole('button', {name:/Leicester · England/}).click();
    await page.waitForFunction(() => window.fajrSchedule.method === 'ISNA' && window.fajrSchedule.timeZone === 'Europe/London' && window.fajrSchedule.latitude === 52.6386);
    await page.locator('#calc-method-select').selectOption('auto');
    await page.waitForFunction(() => window.fajrSchedule.method === 'MWL');
    await page.getByText('Suggested for your area · Muslim World League').waitFor();
    const nav = page.getByRole('navigation', { name: 'App screens' });
    await nav.getByRole('link', {name:'Call', exact:true}).click();
    await page.getByText('1 / 7', {exact:true}).waitFor();
    await page.getByText(/low or muted/).waitFor();
    await page.getByText(/Check Do Not Disturb/).waitFor();
    await page.getByText(/External audio connected/).waitFor();
    const recitation = page.getByLabel(/Surah recitation after/);
    const maximum = page.getByLabel('Maximum Wake-Up Volume');
    assert.equal(await recitation.isChecked(), true);
    assert.equal(await maximum.isChecked(), false);
    await recitation.uncheck();
    await maximum.check();
    await page.getByRole('button', {name:'10m early'}).click();
    await page.getByText(/Pre-Fajr reminder only/).waitFor();
    await page.waitForFunction(() => window.fajrSchedule.maximum && !window.fajrSchedule.recitation && window.fajrSchedule.offsetMinutes === -10);
    await page.reload();
    await page.waitForFunction(() => window.fajrSchedule?.maximum && window.fajrSchedule.recitation === false);
    assert.equal(await recitation.isChecked(), false);
    await page.getByRole('button', {name:'Test alarm volume'}).click();
    await page.waitForFunction(() => window.preview?.maximum && !window.preview.recitation);
    await page.getByTestId('fast-fajr-button').click();
    await page.waitForFunction(() => window.preview?.triggerAtMs > Date.now() && window.preview.maximum && !window.preview.recitation);
    await recitation.check();
    await maximum.uncheck();
    await page.waitForFunction(() => window.fajrSchedule.recitation && !window.fajrSchedule.maximum);
    await nav.getByRole('link', {name:'Muezzin'}).click();
    await page.getByRole('button', {name:/^Bodufolhudhoo/}).click();
    await page.waitForFunction(() => window.fajrSchedule?.muezzin === 'bodufolhudhoo');
    await page.reload();
    const maldives = page.getByRole('button', {name:/^Bodufolhudhoo/});
    await maldives.waitFor();
    assert.equal(await maldives.getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        window.previewAudio = this;
        return play.call(this);
      };
    });
    // Capacitor serves these files locally. Block off-device requests while testing both previews.
    const origin = new URL(page.url()).origin;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    for (const [name, filename, duration] of [['Malmö', 'malmo', 237], ['Bodufolhudhoo', 'bodufolhudhoo', 284.59]]) {
      await page.getByRole('button', {name:new RegExp('^Preview ' + name)}).click();
      await page.waitForFunction(({ filename, duration }) => window.previewAudio?.src.endsWith('/audio/' + filename + '.mp3')
        && window.previewAudio.currentTime > 0.1 && Math.abs(window.previewAudio.duration - duration) < 0.5,
      {filename, duration});
      await page.getByRole('button', {name:/Stop preview/}).click();
      assert.equal(await page.evaluate(() => window.previewAudio.paused), true);
    }
  } finally {
    await browser?.close();
    await server.close();
  }
});

test('upgrade keeps the ambiguous New York entry paused and validates manual offline input', async () => {
  const { preview } = await import('vite');
  const server = await preview({ preview:{host:'127.0.0.1', port:0} });
  let browser;
  try {
    if (!server.httpServer.listening) await once(server.httpServer, 'listening');
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
    const page = await browser.newPage({viewport:{width:360,height:740}});
    await page.addInitScript(() => {
      if (localStorage.getItem('nidaa_settings_v1')) return;
      localStorage.setItem('nidaa_settings_v1', JSON.stringify({armed:true, muezzin:'dawn_chime', method:'EGYPTIAN'}));
      localStorage.setItem('nidaa_city_v1', JSON.stringify({id:'new-york', name:'New York', country:'United States',
        latitude:40.7128, longitude:-74.006, timeZone:'America/New_York'}));
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`);
    await page.getByText(/Confirm saved location/).waitFor();
    assert.equal(await page.getByTestId('topbar-armed-status').getAttribute('aria-checked'), 'false');
    assert.equal(await page.getByTestId('next-call-time').count(), 0);
    await page.getByText(/Confirm saved location/).click();
    await page.getByTestId('next-call-time').waitFor();
    await page.reload();
    await page.getByRole('button', {name:'Change City'}).click();
    await page.context().setOffline(true);
    await page.getByRole('button', {name:'Enter location manually'}).click();
    await page.getByLabel(/Latitude/).fill('91');
    await page.getByLabel(/Longitude/).fill('5.412');
    const confirm = page.getByRole('button', {name:'Confirm location'});
    assert.ok(await confirm.isDisabled());
    await page.getByLabel(/Latitude/).fill('51.594');
    await page.getByLabel(/^Time zone$/).fill('No/SuchCity');
    assert.ok(await confirm.isDisabled());
    await page.getByLabel(/^Time zone$/).fill('Europe/Amsterdam');
    await confirm.click();
    await page.waitForFunction(() => JSON.parse(localStorage.nidaa_city_v1).latitude === 51.594);
    const settings = await page.evaluate(() => JSON.parse(localStorage.nidaa_settings_v1));
    assert.equal(settings.method,'EGYPTIAN');
    assert.equal(settings.recitation,true);
    assert.equal(settings.muezzin,'malmo');
    assert.equal(settings.gentle,true);
    assert.equal(settings.armed,false);
  } finally {
    await browser?.close();
    await server.close();
  }
});
