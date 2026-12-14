package com.nidaa.fajr;

import org.junit.Test;
import java.time.Instant;
import java.util.Scanner;
import java.util.TimeZone;
import static org.junit.Assert.*;

public class PrayerLocationTest {
    @Test public void validateLegacyAndDeviceFixes() {
        assertFalse(PrayerLocation.legacyConfirmed(40.7128, -74.006, "America/New_York"));
        assertTrue(PrayerLocation.legacyConfirmed(51.44, 5.48, "Europe/Amsterdam"));
        assertFalse(PrayerLocation.valid(Double.NaN, 0, "UTC"));
        assertFalse(PrayerLocation.valid(91, 0, "UTC"));
        assertFalse(PrayerLocation.valid(0, 181, "UTC"));
        assertFalse(PrayerLocation.valid(0, 0, "Europe/Invalid"));
        assertTrue(PrayerLocation.usableFix(60_000_000_000L, 52.6, -1.1));
        assertFalse(PrayerLocation.usableFix(121_000_000_000L, 52.6, -1.1));
        assertFalse(PrayerLocation.usableFix(-1, 52.6, -1.1));
    }

    @Test public void acceptsOlderCoordinatesForReviewWithinOneDay() {
        assertFalse(PrayerLocation.usableFix(180_000_000_000L, 52.6, -1.1));
        assertTrue(PrayerLocation.usableLastKnownFix(180_000_000_000L, 52.6, -1.1));
        assertFalse(PrayerLocation.usableLastKnownFix(86_401_000_000_000L, 52.6, -1.1));
        assertFalse(PrayerLocation.usableLastKnownFix(-1, 52.6, -1.1));
        assertFalse(PrayerLocation.usableLastKnownFix(0, 91, -1.1));
    }

    @Test public void matchesWebSolarInstantsAcrossMethodsAndClockChanges() {
        try (Scanner scanner = new Scanner(getClass().getResourceAsStream("/solar.csv"))) {
            int count = 0;
            while (scanner.hasNextLine()) {
                String line = scanner.nextLine();
                String[] f = line.split(",");
                var occurrence = FajrTime.next(Instant.parse(f[1]).toEpochMilli(), Double.parseDouble(f[2]),
                    Double.parseDouble(f[3]), TimeZone.getTimeZone(f[4]), f[5], Integer.parseInt(f[6]), "");
                assertEquals(line, Instant.parse(f[7]).toEpochMilli(), occurrence.at());
                count++;
            }
            assertEquals(120, count);
        }
    }
}
