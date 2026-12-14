package com.nidaa.fajr;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.net.Uri;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.TimeZone;
import java.util.UUID;

final class FajrAlarmStorage {
    static final String DELIVERY = "com.nidaa.fajr.DELIVER";
    static final String ID = "sessionId";
    static final String SLOT = "slot";
    static final String DAILY = "daily";
    static final String CALLBACK = "callback";
    static final String TEST = "test";
    private static final String LEGACY_SNOOZE = "snooze";
    private static final String LEGACY_TEST_SNOOZE = "testSnooze";
    private static final String[] FOLLOW_UP_SLOTS = {CALLBACK, TEST};
    private static final String[] SLOTS = {DAILY, CALLBACK, TEST};
    private static final long MAX_LATENESS = 120_000;

    record Voice(String name, String subtitle, String muezzin, boolean gentle, boolean early, boolean maximum, boolean recitation) {
        Voice(String name, String subtitle, String muezzin) {
            this(name, subtitle, muezzin, "dawn_chime".equals(muezzin), false, false, true);
        }

        Voice {
            if (name == null || name.trim().isEmpty()) name = "Fajr Wake Call";
            if (name.length() > 60) name = name.substring(0, 60);
            if (subtitle == null || subtitle.trim().isEmpty()) subtitle = "Dawn prayer · Adhan";
            if (subtitle.length() > 80) subtitle = subtitle.substring(0, 80);
            if (!"bodufolhudhoo".equals(muezzin)) muezzin = "malmo";
            if (early) subtitle = "Pre-Fajr reminder · Prayer time is later";
        }
    }

    record Alarm(String id, String slot, long at, String date, Voice voice, boolean callback) {
        boolean test() { return TEST.equals(slot); }
    }

    private FajrAlarmStorage() {}

    private static SharedPreferences prefs(Context context) {
        return context.createDeviceProtectedStorageContext()
            .getSharedPreferences("nidaa_wake_v2", Context.MODE_PRIVATE);
    }

    // Re-read the current opt-in at delivery, including queued tests and callbacks.
    static synchronized boolean setPreferences(Context ctx, boolean maximum, boolean recitation) {
        return prefs(ctx).edit().putBoolean("maximum", maximum).putBoolean("recitation", recitation).commit();
    }

    static synchronized void disableDaily(Context ctx) {
        prefs(ctx).edit().putBoolean("enabled", false).putBoolean("locationConfirmed", false).commit();
        cancelLegacy(ctx);
        cancel(ctx, DAILY);
        cancel(ctx, CALLBACK);
    }

    private static boolean confirmed(SharedPreferences p) {
        try {
            double lat = Double.parseDouble(p.getString("lat", "NaN"));
            double lon = Double.parseDouble(p.getString("lon", "NaN"));
            String zone = p.getString("zone", "");
            return PrayerLocation.valid(lat, lon, zone)
                && p.getBoolean("locationConfirmed", PrayerLocation.legacyConfirmed(lat, lon, zone));
        } catch (NumberFormatException | ClassCastException e) {
            return false;
        }
    }

    static synchronized boolean configure(Context ctx, boolean enabled, double latitude, double longitude,
                                          String zone, String method, int offset, Voice voice, boolean callback) {
        SharedPreferences p = prefs(ctx);
        if (!PrayerLocation.valid(latitude, longitude, zone)) return false;
        boolean changed = !Double.toString(latitude).equals(p.getString("lat", ""))
            || !Double.toString(longitude).equals(p.getString("lon", "")) || !zone.equals(p.getString("zone", ""))
            || !method.equals(p.getString("method", "")) || offset != p.getInt("offset", 0);
        boolean saved = p.edit().putBoolean("enabled", enabled).putBoolean("locationConfirmed", true)
            .putString("lat", Double.toString(latitude)).putString("lon", Double.toString(longitude))
            .putString("zone", zone).putString("method", method).putInt("offset", offset)
            .putString("name", voice.name()).putString("subtitle", voice.subtitle()).putString("muezzin", voice.muezzin())
            .putBoolean("maximum", voice.maximum()).putBoolean("recitation", voice.recitation())
            .putBoolean("gentle", voice.gentle()).putBoolean("callback", callback).commit();
        if (!saved) return false;
        cancelLegacy(ctx);
        if (changed) cancel(ctx, DAILY);
        if (changed || !enabled || !callback) cancel(ctx, CALLBACK);
        reconcile(ctx, false);
        return true;
    }

    private static void cancelLegacy(Context ctx) {
        AlarmManager manager = ctx.getSystemService(AlarmManager.class);
        PendingIntent old = PendingIntent.getBroadcast(ctx, 5041, new Intent(ctx, FajrAlarmReceiver.class),
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (manager != null && old != null) {
            manager.cancel(old);
            old.cancel();
        }
    }

    static synchronized void reconcile(Context ctx, boolean restore) {
        SharedPreferences p = prefs(ctx);
        long now = System.currentTimeMillis();
        if (!exactAllowed(ctx)) {
            for (String slot : SLOTS) cancel(ctx, slot);
            return;
        }
        if (!confirmed(p)) {
            cancel(ctx, CALLBACK);
            cancel(ctx, DAILY);
        }
        if (restore) {
            cancel(ctx, LEGACY_SNOOZE);
            cancel(ctx, LEGACY_TEST_SNOOZE);
            for (String slot : FOLLOW_UP_SLOTS) {
                Alarm saved = read(p, slot);
                if (saved == null) continue;
                if (saved.at() <= now) cancel(ctx, slot);
                else if (!register(ctx, saved)) cancel(ctx, slot);
            }
        }
        if (!confirmed(p) || !p.getBoolean("enabled", false)) {
            cancel(ctx, DAILY);
            return;
        }
        FajrTime.Occurrence occurrence = FajrTime.next(now,
            Double.parseDouble(p.getString("lat", "0")), Double.parseDouble(p.getString("lon", "0")),
            TimeZone.getTimeZone(p.getString("zone", "UTC")), p.getString("method", "ISNA"),
            p.getInt("offset", 0), p.getString("lastDate", ""));
        if (occurrence == null) return;
        String id = p.getString("muezzin", "");
        Voice voice = new Voice(p.getString("name", ""), p.getString("subtitle", ""), id,
            p.getBoolean("gentle", "dawn_chime".equals(id)), p.getInt("offset", 0) < 0, p.getBoolean("maximum", false),
            p.getBoolean("recitation", true));
        boolean callback = p.getBoolean("callback", false);
        Alarm previous = read(p, DAILY);
        if (previous != null && previous.at() <= now && now - previous.at() <= MAX_LATENESS && !restore) {
            // Registration may already have handed this occurrence to Android for delivery.
            return;
        }
        if (previous != null && previous.at() == occurrence.at() && previous.date().equals(occurrence.date())
                && previous.voice().equals(voice) && previous.callback() == callback) {
            if (restore && !register(ctx, previous)) cancel(ctx, DAILY);
            return;
        }
        if (!schedule(ctx, DAILY, occurrence.at(), occurrence.date(), voice, callback)) {
            cancel(ctx, DAILY);
        }
    }

    static boolean exactAllowed(Context ctx) {
        AlarmManager manager = ctx.getSystemService(AlarmManager.class);
        return manager != null && (Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms());
    }

    static synchronized boolean schedule(Context ctx, String slot, long at, String date,
                                         Voice voice, boolean callback) {
        if (!TEST.equals(slot) && (!confirmed(prefs(ctx)) || !prefs(ctx).getBoolean("enabled", false))) return false;
        if (at <= System.currentTimeMillis() || !exactAllowed(ctx)) return false;
        return register(ctx, new Alarm(UUID.randomUUID().toString(), slot, at, date, voice, callback));
    }

    private static int requestCode(String slot) {
        return switch (slot) {
            case DAILY -> 5043;
            case CALLBACK, LEGACY_SNOOZE -> 5044;
            case TEST -> 5045;
            case LEGACY_TEST_SNOOZE -> 5046;
            default -> throw new IllegalArgumentException("Unknown alarm slot");
        };
    }

    private static PendingIntent sender(Context ctx, String slot, String id, int flags) {
        Intent intent = new Intent(ctx, FajrAlarmReceiver.class).setAction(DELIVERY)
            .setData(Uri.parse("nidaa://alarm/" + id)).putExtra(SLOT, slot).putExtra(ID, id);
        return PendingIntent.getBroadcast(ctx, requestCode(slot), intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static boolean register(Context ctx, Alarm alarm) {
        AlarmManager manager = ctx.getSystemService(AlarmManager.class);
        if (manager == null) return false;
        String slot = alarm.slot();
        Alarm previous = read(prefs(ctx), slot);
        PendingIntent delivery = sender(ctx, slot, alarm.id(), 0);
        PendingIntent show = PendingIntent.getActivity(ctx, 5042, new Intent(ctx, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE);
        try {
            manager.setAlarmClock(new AlarmManager.AlarmClockInfo(alarm.at(), show), delivery);
            boolean saved = prefs(ctx).edit().putString(slot + "Id", alarm.id())
                .putLong(slot + "At", alarm.at()).putString(slot + "Date", alarm.date())
                .putString(slot + "Name", alarm.voice().name()).putString(slot + "Subtitle", alarm.voice().subtitle())
                .putString(slot + "Voice", alarm.voice().muezzin())
                .putBoolean(slot + "Gentle", alarm.voice().gentle())
                .putBoolean(slot + "Early", alarm.voice().early())
                .putBoolean(slot + "Callback", alarm.callback()).commit();
            if (saved) {
                if (previous != null && !previous.id().equals(alarm.id())) remove(ctx, previous);
                return true;
            }
        } catch (RuntimeException exception) {
            Log.w("NidaaAlarm", "Alarm registration failed for " + slot, exception);
        }
        remove(ctx, alarm);
        return false;
    }

    static synchronized Alarm claim(Context ctx, String slot, String id) {
        if (id == null || !(DAILY.equals(slot) || CALLBACK.equals(slot) || TEST.equals(slot))) return null;
        SharedPreferences p = prefs(ctx);
        if (!TEST.equals(slot) && (!confirmed(p) || !p.getBoolean("enabled", false))) return null;
        Alarm alarm = read(p, slot);
        long now = System.currentTimeMillis();
        if (alarm == null || !alarm.id().equals(id) || alarm.at() > now) return null;

        SharedPreferences.Editor update = p.edit().remove(slot + "Id");
        boolean stale = now - alarm.at() > MAX_LATENESS;
        if (DAILY.equals(slot) && !stale) {
            update.putString("lastDate", alarm.date());
            cancel(ctx, CALLBACK);
        }
        if (!update.commit()) return null;
        remove(ctx, alarm);
        if (DAILY.equals(slot)) reconcile(ctx, false);
        return stale ? null : alarm;
    }

    static synchronized void cancel(Context ctx, String slot) {
        Alarm alarm = read(prefs(ctx), slot);
        if (alarm == null) return;
        prefs(ctx).edit().remove(slot + "Id").commit();
        remove(ctx, alarm);
    }

    private static void remove(Context ctx, Alarm alarm) {
        PendingIntent sender = sender(ctx, alarm.slot(), alarm.id(), PendingIntent.FLAG_NO_CREATE);
        AlarmManager manager = ctx.getSystemService(AlarmManager.class);
        if (sender != null && manager != null) {
            manager.cancel(sender);
            sender.cancel();
        }
    }

    private static Alarm read(SharedPreferences p, String slot) {
        String id = p.getString(slot + "Id", null);
        if (id == null) return null;
        String voice = p.getString(slot + "Voice", "");
        return new Alarm(id, slot, p.getLong(slot + "At", 0), p.getString(slot + "Date", ""),
            new Voice(p.getString(slot + "Name", ""), p.getString(slot + "Subtitle", ""), voice,
                p.getBoolean(slot + "Gentle", "dawn_chime".equals(voice)),
                p.getBoolean(slot + "Early", !TEST.equals(slot) && p.getInt("offset", 0) < 0), p.getBoolean("maximum", false),
                p.getBoolean("recitation", true)),
            p.getBoolean(slot + "Callback", false));
    }

    static synchronized long scheduledAt(Context ctx, String slot) {
        Alarm alarm = read(prefs(ctx), slot);
        return exactAllowed(ctx) && alarm != null && alarm.at() > System.currentTimeMillis() ? alarm.at() : 0;
    }

    static synchronized void recordOutcome(Context ctx, Alarm alarm, FajrWakeSession.Outcome outcome) {
        if (alarm.test()) return;
        SharedPreferences p = prefs(ctx);
        String key = "history:" + alarm.date();
        long previous = p.getLong(key, -1);
        if (outcome == FajrWakeSession.Outcome.MISSED && previous != -1) return;
        // Keep existing answers and misses readable. A negative timestamp records a Decline confirmation.
        long now = System.currentTimeMillis();
        long value = switch (outcome) {
            case ANSWERED -> now;
            case CONFIRMED -> -now;
            case MISSED -> -1;
        };
        SharedPreferences.Editor update = p.edit().putLong(key, value);
        p.getAll().keySet().stream().filter(old -> old.startsWith("history:")).sorted(java.util.Comparator.reverseOrder())
            .skip(13).filter(old -> !old.equals(key)).forEach(update::remove);
        update.commit();
    }

    static synchronized JSONArray history(Context ctx) {
        SharedPreferences p = prefs(ctx);
        JSONArray result = new JSONArray();
        p.getAll().entrySet().stream().filter(entry -> entry.getKey().startsWith("history:"))
            .sorted((a, b) -> b.getKey().compareTo(a.getKey())).limit(14).forEach(entry -> {
                try {
                    long value = (Long) entry.getValue();
                    result.put(new JSONObject().put("dateKey", entry.getKey().substring(8))
                        .put("status", value > 0 ? "answered" : value < -1 ? "confirmed" : "missed")
                        .put("atMs", value == -1 ? 0 : Math.abs(value)));
                } catch (JSONException exception) {
                    throw new IllegalStateException(exception);
                }
            });
        return result;
    }
}
