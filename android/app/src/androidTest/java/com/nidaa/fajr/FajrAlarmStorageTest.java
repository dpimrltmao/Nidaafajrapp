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
            assertTrue(FajrAlarmStorage.schedule(context, daily, now + 360_000, "2026-12-02", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, test, now + 60_000, "", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, callback, now + 120_000, "2026-12-01", voice, false));
            assertNull(FajrAlarmStorage.claim(context, daily, "obsolete-session"));
            FajrAlarmStorage.cancel(context, test);
            assertEquals(now + 360_000, FajrAlarmStorage.scheduledAt(context, daily));
            assertEquals(now + 120_000, FajrAlarmStorage.scheduledAt(context, callback));
            assertEquals(0, FajrAlarmStorage.scheduledAt(context, test));
        } finally {
            // Run on a fresh test installation so the test never replaces a user's schedule.
            for (String slot : new String[]{daily, test, callback}) {
                FajrAlarmStorage.cancel(context, slot);
            }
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
