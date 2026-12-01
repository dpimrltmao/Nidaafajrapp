package com.nidaa.fajr;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

/** The Fajr portion of the on-device prayer calculation in prayerTimes.ts. */
final class FajrTime {
    private static final double DAY_MS = 86_400_000;
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");

    record Occurrence(String date, long at) {}

    static Occurrence next(long now, double latitude, double longitude, TimeZone zone,
                           String method, int offsetMinutes, String lastDeliveredDate) {
        Calendar day = Calendar.getInstance(zone);
        day.setTimeInMillis(now);
        day.set(Calendar.HOUR_OF_DAY, 12);
        day.set(Calendar.MINUTE, 0);
        day.set(Calendar.SECOND, 0);
        day.set(Calendar.MILLISECOND, 0);
        day.add(Calendar.DATE, -1); // An offset or a mismatched city/zone can cross midnight.
        SimpleDateFormat dateKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        dateKey.setTimeZone(zone);
        Occurrence next = null;
        for (int i = 0; i < 4; i++, day.add(Calendar.DATE, 1)) {
            String date = dateKey.format(day.getTime());
            if (date.equals(lastDeliveredDate)) continue;
            long at = forDay(day, latitude, longitude, method, offsetMinutes);
            if (at > now && (next == null || at < next.at)) next = new Occurrence(date, at);
        }
        return next;
    }

    private static long forDay(Calendar day, double latitude, double longitude,
                               String method, int offsetMinutes) {
        Calendar midnight = Calendar.getInstance(UTC);
        midnight.clear();
        midnight.set(day.get(Calendar.YEAR), day.get(Calendar.MONTH), day.get(Calendar.DATE));
        long utcMidnight = midnight.getTimeInMillis();
        double jd = utcMidnight / DAY_MS + 2440587.5 - longitude / 360;
        double offset = day.getTimeZone().getOffset(day.getTimeInMillis()) / 3_600_000.0;
        double solarNoon = wrap(12 + offset - longitude / 15 - sun(jd + 0.5).equation, 24);
        double sunrise = solarNoon - hourAngle(jd + 0.25, latitude, 0.833, 6);
        double sunset = solarNoon + hourAngle(jd + 0.75, latitude, 0.833, 6);
        double angle = switch (method) {
            case "MWL", "KARACHI" -> 18;
            case "UMM_AL_QURA" -> 18.5;
            case "EGYPTIAN" -> 19.5;
            case "DUBAI_AWQAF" -> 18.2;
            default -> 15;
        };
        double fajrAngle = hourAngle(jd + 0.2, latitude, angle, Double.NaN);
        double fajr = Double.isNaN(fajrAngle)
            ? sunrise - (24 - (sunset - sunrise)) / 7 : solarNoon - fajrAngle;
        // Dubai applies three minutes to both sunrise and sunset.
        if (Double.isNaN(fajrAngle) && "DUBAI_AWQAF".equals(method)) fajr += 3.0 / 60;
        return utcMidnight + Math.round((fajr - offset) * 3600) * 1000 + offsetMinutes * 60_000L;
    }

    private record Sun(double declination, double equation) {}

    private static Sun sun(double julianDay) {
        double days = julianDay - 2451545.0;
        double anomaly = Math.toRadians(wrap(357.529 + 0.98560028 * days, 360));
        double longitude = wrap(280.459 + 0.98564736 * days, 360);
        double ecliptic = Math.toRadians(longitude + 1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly));
        double tilt = Math.toRadians(23.439 - 0.00000036 * days);
        double ascension = Math.toDegrees(Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic))) / 15;
        double equation = wrap(longitude / 15 - ascension + 12, 24) - 12;
        return new Sun(Math.asin(Math.sin(tilt) * Math.sin(ecliptic)), equation);
    }

    private static double wrap(double value, double period) {
        return value - period * Math.floor(value / period);
    }

    private static double hourAngle(double jd, double latitude, double angle, double fallback) {
        double lat = Math.toRadians(latitude);
        double dec = sun(jd).declination;
        double denominator = Math.cos(lat) * Math.cos(dec);
        if (Math.abs(denominator) < 1e-9) return fallback;
        double ratio = (-Math.sin(Math.toRadians(angle)) - Math.sin(lat) * Math.sin(dec)) / denominator;
        return Math.abs(ratio) > 1 ? fallback : Math.toDegrees(Math.acos(ratio)) / 15;
    }
}
