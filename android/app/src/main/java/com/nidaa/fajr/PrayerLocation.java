package com.nidaa.fajr;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

final class PrayerLocation {
    static final long FRESH_AGE_MS = 120_000;
    static final long LAST_KNOWN_AGE_MS = 24 * 60 * 60 * 1000L;
    private static final Set<String> ZONES = new HashSet<>(Arrays.asList(TimeZone.getAvailableIDs()));

    static boolean valid(double lat, double lon, String zone) {
        return Double.isFinite(lat) && Double.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
            && zone != null && ("UTC".equals(zone) || (zone.contains("/") && ZONES.contains(zone)));
    }

    static boolean legacyConfirmed(double lat, double lon, String zone) {
        return valid(lat, lon, zone) && !(lat == 40.7128 && lon == -74.006 && "America/New_York".equals(zone));
    }

    static boolean usableLastKnownFix(long ageNanos, double latitude, double longitude) {
        return ageNanos >= 0 && ageNanos <= LAST_KNOWN_AGE_MS * 1_000_000L && valid(latitude, longitude, "UTC");
    }

    static boolean usableFix(long ageNanos, double latitude, double longitude) {
        return ageNanos >= 0 && ageNanos <= FRESH_AGE_MS * 1_000_000L && valid(latitude, longitude, "UTC");
    }
}
