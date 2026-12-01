package com.nidaa.fajr;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

public final class FajrAlarmStorage {
    private static final String PREFS_NAME = "nidaa_fajr_alarm_prefs";
    private static final String KEY_TRIGGER_AT_MS = "trigger_at_ms";
    private static final String KEY_CALLER_NAME = "caller_name";
    private static final String KEY_CALLER_SUBTITLE = "caller_subtitle";
    private static final String KEY_RING_BEHAVIOR = "ring_behavior";
    private static final String KEY_MUEZZIN = "muezzin";
    private static final String KEY_IS_CALLBACK = "is_callback";
    private static final String KEY_PENDING_TRIGGER = "pending_trigger";

    private static final int ALARM_REQUEST_CODE = 5041;
    private static final int SHOW_REQUEST_CODE = 5042;

    private FajrAlarmStorage() {}

    public static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void saveScheduled(
        Context context,
        long triggerAtMs,
        String callerName,
        String callerSubtitle,
        String ringBehavior,
        String muezzin,
        boolean isCallback
    ) {
        prefs(context)
            .edit()
            .putLong(KEY_TRIGGER_AT_MS, triggerAtMs)
            .putString(KEY_CALLER_NAME, callerName)
            .putString(KEY_CALLER_SUBTITLE, callerSubtitle)
            .putString(KEY_RING_BEHAVIOR, ringBehavior)
            .putString(KEY_MUEZZIN, muezzin)
            .putBoolean(KEY_IS_CALLBACK, isCallback)
            .commit();
    }

    public static void clearScheduled(Context context) {
        prefs(context).edit().remove(KEY_TRIGGER_AT_MS).commit();
    }

    public static long getScheduledTriggerAtMs(Context context) {
        return prefs(context).getLong(KEY_TRIGGER_AT_MS, -1L);
    }

    public static String getCallerName(Context context) {
        return prefs(context).getString(KEY_CALLER_NAME, "Fajr Wake Call");
    }

    public static String getCallerSubtitle(Context context) {
        return prefs(context).getString(KEY_CALLER_SUBTITLE, "Dawn Prayer · Adhan");
    }

    public static String getRingBehavior(Context context) {
        return prefs(context).getString(KEY_RING_BEHAVIOR, "phone_then_adhan");
    }

    public static String getMuezzin(Context context) {
        return prefs(context).getString(KEY_MUEZZIN, "makkah");
    }

    public static boolean getIsCallback(Context context) {
        return prefs(context).getBoolean(KEY_IS_CALLBACK, false);
    }

    public static void setPendingTrigger(Context context, boolean pending) {
        prefs(context).edit().putBoolean(KEY_PENDING_TRIGGER, pending).commit();
    }

    public static boolean consumePendingTrigger(Context context) {
        boolean pending = prefs(context).getBoolean(KEY_PENDING_TRIGGER, false);
        if (pending) {
            prefs(context).edit().putBoolean(KEY_PENDING_TRIGGER, false).commit();
        }
        return pending;
    }

    public static long getSystemNextAlarmMs(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return -1L;
        AlarmManager.AlarmClockInfo next = alarmManager.getNextAlarmClock();
        return next != null ? next.getTriggerTime() : -1L;
    }

    public static boolean scheduleExactAlarm(Context context, long triggerAtMs) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return false;

        Intent receiverIntent = new Intent(context, FajrAlarmReceiver.class);
        receiverIntent.putExtra("callerName", getCallerName(context));
        receiverIntent.putExtra("callerSubtitle", getCallerSubtitle(context));
        receiverIntent.putExtra("ringBehavior", getRingBehavior(context));
        receiverIntent.putExtra("muezzin", getMuezzin(context));
        receiverIntent.putExtra("isCallback", getIsCallback(context));

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent alarmPi = PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST_CODE,
            receiverIntent,
            flags
        );

        Intent showIntent = new Intent(context, MainActivity.class);
        showIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent showPi = PendingIntent.getActivity(
            context,
            SHOW_REQUEST_CODE,
            showIntent,
            flags
        );

        // setAlarmClock wakes locked devices out of Doze mode reliably
        try {
            AlarmManager.AlarmClockInfo clockInfo = new AlarmManager.AlarmClockInfo(triggerAtMs, showPi);
            alarmManager.setAlarmClock(clockInfo, alarmPi);
            return true;
        } catch (SecurityException se) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, alarmPi);
                } else {
                    alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, alarmPi);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        } catch (Exception e) {
            return false;
        }
    }

    public static void cancelExactAlarm(Context context) {
        clearScheduled(context);
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        Intent receiverIntent = new Intent(context, FajrAlarmReceiver.class);
        int flags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent existing = PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST_CODE,
            receiverIntent,
            flags
        );
        if (existing != null) {
            alarmManager.cancel(existing);
            existing.cancel();
        }
    }
}
