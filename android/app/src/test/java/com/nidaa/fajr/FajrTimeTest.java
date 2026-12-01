package com.nidaa.fajr;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.time.Instant;
import java.util.TimeZone;
import org.junit.Test;

public class FajrTimeTest {
    @Test public void agreesWithPrayerTimeFixtures() {
        assertOccurrence("2026-12-02T00:00:00Z", 25.2048, 55.2708, "Asia/Dubai", "DUBAI_AWQAF",
            0, "", "2026-12-02", "2026-12-02T01:26:09Z");
        assertOccurrence("2026-12-02T00:00:00Z", 21.3891, 39.8579, "Asia/Riyadh", "UMM_AL_QURA",
            -10, "", "2026-12-02", "2026-12-02T02:11:31Z");
        assertOccurrence("2026-06-21T00:00:00Z", 51.5072, -0.1276, "Europe/London", "MWL",
            0, "", "2026-06-21", "2026-06-21T02:40:05Z");
    }

    @Test public void skipsAClaimedDayEvenWhenTimeMovesBackwards() {
        assertOccurrence("2026-11-01T06:00:00Z", 40.7128, -74.006, "America/New_York", "ISNA",
            0, "2026-11-01", "2026-11-02", "2026-11-02T10:10:41Z");
    }

    @Test public void advancesByLocalDayDuringFallBack() {
        // It is 00:01 EDT on Nov 1. Adding 24 hours would land at 23:01 EST on Nov 1.
        assertOccurrence("2026-11-01T04:01:00Z", 40.7128, -74.006, "America/New_York", "ISNA",
            0, "2026-11-01", "2026-11-02", "2026-11-02T10:10:41Z");
    }

    @Test public void handlesSpringForwardUsingTheActualSolarInstant() {
        assertOccurrence("2026-03-08T05:00:00Z", 40.7128, -74.006, "America/New_York", "ISNA",
            0, "", "2026-03-08", "2026-03-08T10:04:01Z");
    }

    @Test public void nextOccurrenceCanBelongToTomorrowWhenLeadTimeCrossesMidnight() {
        TimeZone zone = TimeZone.getTimeZone("UTC");
        long now = millis("2026-03-21T18:00:00Z");
        FajrTime.Occurrence result = FajrTime.next(now, 0, 78, zone, "ISNA", -30, "");
        assertEquals("2026-03-22", result.date());
        assertTrue(result.at() < millis("2026-03-22T00:00:00Z"));
    }

    private static void assertOccurrence(String now, double lat, double lon, String zone, String method,
                                         int offset, String delivered, String date, String expected) {
        FajrTime.Occurrence actual = FajrTime.next(millis(now), lat, lon, TimeZone.getTimeZone(zone),
            method, offset, delivered);
        assertEquals(date, actual.date());
        assertEquals(millis(expected), actual.at());
    }

    private static long millis(String iso) {
        return Instant.parse(iso).toEpochMilli();
    }
}
