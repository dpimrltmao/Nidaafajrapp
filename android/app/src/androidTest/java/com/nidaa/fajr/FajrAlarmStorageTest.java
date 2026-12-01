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

    @Test public void testAndSnoozeSchedulingPreserveDailyRegistration() {
        // The test device needs Android's Alarms & reminders access for this package.
        assumeTrue(FajrAlarmStorage.exactAllowed(context));
        String daily = FajrAlarmStorage.DAILY;
        String test = FajrAlarmStorage.TEST;
        String snooze = FajrAlarmStorage.SNOOZE;
        String testSnooze = FajrAlarmStorage.TEST_SNOOZE;
        long now = System.currentTimeMillis();
        try {
            assertTrue(FajrAlarmStorage.schedule(context, daily, now + 360_000, "2026-12-02", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, test, now + 60_000, "", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, testSnooze, now + 90_000, "", voice, false));
            assertTrue(FajrAlarmStorage.schedule(context, snooze, now + 120_000, "2026-12-01", voice, false));
            assertNull(FajrAlarmStorage.claim(context, daily, "obsolete-session"));
            FajrAlarmStorage.cancel(context, test);
            assertEquals(now + 360_000, FajrAlarmStorage.scheduledAt(context, daily));
            assertEquals(now + 120_000, FajrAlarmStorage.scheduledAt(context, snooze));
            assertEquals(now + 90_000, FajrAlarmStorage.scheduledAt(context, testSnooze));
            assertEquals(0, FajrAlarmStorage.scheduledAt(context, test));
        } finally {
            // Run on a fresh test installation so the test never replaces a user's schedule.
            for (String slot : new String[]{daily, test, snooze, testSnooze}) {
                FajrAlarmStorage.cancel(context, slot);
            }
        }
    }

    @Test public void answeringOrMissingATestDoesNotWriteHistory() {
        String before = FajrAlarmStorage.history(context).toString();
        for (String slot : new String[]{FajrAlarmStorage.TEST, FajrAlarmStorage.TEST_SNOOZE}) {
            FajrAlarmStorage.Alarm test = new FajrAlarmStorage.Alarm("test", slot, 0, "2026-12-02", voice, false);
            FajrAlarmStorage.recordOutcome(context, test, false);
            FajrAlarmStorage.recordOutcome(context, test, true);
        }
        assertEquals(before, FajrAlarmStorage.history(context).toString());
    }
}
