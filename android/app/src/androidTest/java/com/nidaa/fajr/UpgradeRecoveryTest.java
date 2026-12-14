package com.nidaa.fajr;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import android.app.AlarmManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs against both app versions on the same disposable emulator. Uses only APIs present in v23. */
@RunWith(AndroidJUnit4.class)
public class UpgradeRecoveryTest {
    private final Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final SharedPreferences prefs = ctx.createDeviceProtectedStorageContext()
        .getSharedPreferences("nidaa_wake_v2", Context.MODE_PRIVATE);

    private void await(String message, BooleanSupplier check) {
        long deadline = SystemClock.elapsedRealtime() + 20000;
        do {
            if (check.getAsBoolean()) return;
            SystemClock.sleep(200);
        } while (SystemClock.elapsedRealtime() < deadline);
        fail(message);
    }

    private void verifyAlarm() {
        var alarms = ctx.getSystemService(AlarmManager.class);
        await("No daily alarm registered in Android", () -> {
            var alarm = alarms.getNextAlarmClock();
            return alarm != null && alarm.getShowIntent() != null
                && ctx.getPackageName().equals(alarm.getShowIntent().getCreatorPackage())
                && prefs.getLong("dailyAt", 0) == alarm.getTriggerTime();
        });
        assertTrue(prefs.getBoolean("enabled", false));
        assertEquals("Europe/Amsterdam", prefs.getString("zone", ""));
        assertEquals("51.448", prefs.getString("lat", ""));
        assertEquals("5.46", prefs.getString("lon", ""));
        assertEquals("MWL", prefs.getString("method", ""));
        assertEquals(-10, prefs.getInt("offset", 0));
        assertTrue(prefs.getBoolean("callback", false));
    }

    @Test public void retainedSchedule() throws Exception {
        var args = InstrumentationRegistry.getArguments();
        assumeTrue("true".equals(args.getString("disposableEmulator")) && args.containsKey("phase"));
        long code = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).getLongVersionCode();
        String phase = args.getString("phase");
        if ("seed".equals(phase)) {
            assertEquals(23, code);
            try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
                await("v23 did not finish first configuration", () -> prefs.contains("zone"));
                CountDownLatch seeded = new CountDownLatch(1);
                scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(
                    "localStorage.nidaa_city_v1=JSON.stringify({id:'gps',isGps:true,name:'Amsterdam',"
                        + "country:'Netherlands',latitude:51.448,longitude:5.46,timeZone:'Europe/Amsterdam'});"
                        + "localStorage.nidaa_settings_v1=JSON.stringify({armed:true,method:'MWL',offsetMinutes:-10,"
                        + "autoCallbackOnMiss:true,muezzin:'dawn_chime'});true",
                    result -> { if ("true".equals(result)) seeded.countDown(); }));
                assertTrue(seeded.await(10, TimeUnit.SECONDS));
                scenario.onActivity(activity -> activity.getBridge().getWebView().reload());
                verifyAlarm();
                assertEquals("dawn_chime", prefs.getString("muezzin", ""));
                assertFalse(prefs.contains("locationConfirmed"));
            }
        } else {
            assertEquals(27, code);
            // Before any Activity launch. Registration must survive replacement and boot.
            verifyAlarm();
            if ("upgrade".equals(phase)) {
                try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
                    await("WebView did not migrate the location", () -> prefs.getBoolean("locationConfirmed", false));
                    verifyAlarm();
                }
            }
            assertEquals("malmo", prefs.getString("muezzin", ""));
            assertTrue(prefs.getBoolean("gentle", false));
            assertTrue(prefs.getBoolean("recitation", false));
            assertFalse(prefs.getBoolean("maximum", true));
        }
    }
}
