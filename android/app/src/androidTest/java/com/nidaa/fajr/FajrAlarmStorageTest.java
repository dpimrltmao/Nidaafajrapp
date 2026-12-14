package com.nidaa.fajr;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeTrue;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class FajrAlarmStorageTest {
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final FajrAlarmStorage.Voice voice = new FajrAlarmStorage.Voice("Fajr", "Adhan", "makkah");

    @Test public void testAndCallbackSchedulingPreserveDailyRegistration() {
        // The test device needs Android's Alarms & reminders access for this package.
        assumeTrue(FajrAlarmStorage.exactAllowed(context));
        String daily = FajrAlarmStorage.DAILY;
        String test = FajrAlarmStorage.TEST;
        String callback = FajrAlarmStorage.CALLBACK;
        long now = System.currentTimeMillis();
        try {
            assertTrue(FajrAlarmStorage.configure(context, true, 52.6386, -1.13169,
                "Europe/London", "MWL", 0, voice, true));
            assertTrue(FajrAlarmStorage.schedule(context, daily, now + 360_000, "2026-12-02", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, test, now + 60_000, "", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, callback, now + 120_000, "2026-12-01", voice, false));
            assertNull(FajrAlarmStorage.claim(context, daily, "obsolete-session"));
            FajrAlarmStorage.cancel(context, test);
            assertEquals(now + 360_000, FajrAlarmStorage.scheduledAt(context, daily));
            assertEquals(now + 120_000, FajrAlarmStorage.scheduledAt(context, callback));
            assertEquals(0, FajrAlarmStorage.scheduledAt(context, test));
        } finally {
            FajrAlarmStorage.disableDaily(context);
            // Run on a fresh test installation so the test never replaces a user's schedule.
            for (String slot : new String[]{daily, test, callback}) {
                FajrAlarmStorage.cancel(context, slot);
            }
        }
    }

    @Test public void locationChangesReplaceDailyAlarmAndRebootChecksConfirmation() {
        assumeTrue(FajrAlarmStorage.exactAllowed(context));
        var prefs = context.createDeviceProtectedStorageContext()
            .getSharedPreferences("nidaa_wake_v2", Context.MODE_PRIVATE);
        try {
            FajrAlarmStorage.disableDaily(context);
            assertTrue(!FajrAlarmStorage.schedule(context, "daily", System.currentTimeMillis() + 60000, "", voice, true));
            assertTrue(FajrAlarmStorage.configure(context, true, 52.6386, -1.13169,
                "Europe/London", "MWL", -10, voice, true));
            long first = FajrAlarmStorage.scheduledAt(context, "daily");
            assertTrue(first > 0);
            assertTrue(FajrAlarmStorage.configure(context, true, 51.44083, 5.47778,
                "Europe/Amsterdam", "MWL", -10, voice, true));
            long second = FajrAlarmStorage.scheduledAt(context, "daily");
            assertTrue(second > 0 && second != first);
            prefs.edit().remove("locationConfirmed").commit();
            FajrAlarmStorage.reconcile(context, true);
            assertEquals(second, FajrAlarmStorage.scheduledAt(context, "daily"));
            prefs.edit().putString("zone", "America/New_York").putString("lat", "40.7128")
                .putString("lon", "-74.006").commit();
            FajrAlarmStorage.reconcile(context, true);
            assertEquals(0, FajrAlarmStorage.scheduledAt(context, "daily"));
            assertTrue(FajrAlarmStorage.configure(context, true, 40.7128, -74.006,
                "America/New_York", "MWL", 0, voice, true));
            assertTrue(FajrAlarmStorage.scheduledAt(context, "daily") > 0);
        } finally {
            FajrAlarmStorage.disableDaily(context);
        }
    }

    @Test public void testOutcomesNeverWriteWakeHistory() {
        String before = FajrAlarmStorage.history(context).toString();
        FajrAlarmStorage.Alarm test = new FajrAlarmStorage.Alarm(
            "test", FajrAlarmStorage.TEST, 0, "2026-12-02", voice, false);
        for (FajrWakeSession.Outcome outcome : FajrWakeSession.Outcome.values()) {
            FajrAlarmStorage.recordOutcome(context, test, outcome);
        }
        assertEquals(before, FajrAlarmStorage.history(context).toString());
    }
}
