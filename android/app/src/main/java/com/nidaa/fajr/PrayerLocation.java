package com.nidaa.fajr;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

final class PrayerLocation {
    private static final Set<String> ZONES = new HashSet<>(Arrays.asList(TimeZone.getAvailableIDs()));

    static boolean valid(double lat, double lon, String zone) {
        return Double.isFinite(lat) && Double.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
            && zone != null && ("UTC".equals(zone) || (zone.contains("/") && ZONES.contains(zone)));
    }

    static boolean legacyConfirmed(double lat, double lon, String zone) {
        return valid(lat, lon, zone) && !(lat == 40.7128 && lon == -74.006 && "America/New_York".equals(zone));
    }

    static boolean usableFix(long ageNanos, double latitude, double longitude) {
        return ageNanos >= 0 && ageNanos <= 120_000_000_000L && valid(latitude, longitude, "UTC");
    }
}
