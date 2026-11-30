package com.nidaa.fajr;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FajrCall")
public class FajrCallPlugin extends Plugin {
    private static FajrCallPlugin activeInstance;
    private static final int REQ_NOTIFICATIONS = 7101;

    @Override
    public void load() {
        activeInstance = this;
    }

    public static void emitCallTriggered(boolean answerImmediately, String muezzin) {
        if (activeInstance != null) {
            JSObject data = new JSObject();
            data.put("answerImmediately", answerImmediately);
            if (muezzin != null) {
                data.put("muezzin", muezzin);
            }
            activeInstance.notifyListeners("fajrCallTriggered", data, true);
        }
    }

    @PluginMethod
    public void scheduleCall(PluginCall call) {
        Double triggerDouble = call.getDouble("triggerAtMs");
        if (triggerDouble == null) {
            call.reject("triggerAtMs is required");
            return;
        }
        long triggerAtMs = triggerDouble.longValue();
        String callerName = call.getString("callerName", "Fajr Wake Call");
        String callerSubtitle = call.getString("callerSubtitle", "Dawn Prayer · Adhan");
        String ringBehavior = call.getString("ringBehavior", "phone_then_adhan");
        String muezzin = call.getString("muezzin", "makkah");
        Boolean isCallback = call.getBoolean("isCallback", false);

        Context ctx = getContext();
        FajrAlarmStorage.saveScheduled(
            ctx,
            triggerAtMs,
            callerName,
            callerSubtitle,
            ringBehavior,
            muezzin,
            Boolean.TRUE.equals(isCallback)
        );
        FajrAlarmStorage.scheduleExactAlarm(ctx, triggerAtMs);

        JSObject ret = new JSObject();
        ret.put("scheduled", true);
        ret.put("triggerAtMs", triggerAtMs);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelCall(PluginCall call) {
        FajrAlarmStorage.cancelExactAlarm(getContext());
        call.resolve();
    }

    @PluginMethod
    public void answerCall(PluginCall call) {
        String muezzin = call.getString("muezzin", FajrAlarmStorage.getMuezzin(getContext()));
        Intent intent = new Intent(getContext(), FajrCallService.class);
        intent.setAction(FajrCallService.ACTION_ANSWER_CALL);
        intent.putExtra("muezzin", muezzin);
        try {
            getContext().startService(intent);
        } catch (IllegalStateException ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void stopCall(PluginCall call) {
        Intent intent = new Intent(getContext(), FajrCallService.class);
        intent.setAction(FajrCallService.ACTION_STOP_CALL);
        try {
            getContext().startService(intent);
        } catch (IllegalStateException ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void setMuted(PluginCall call) {
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        Intent intent = new Intent(getContext(), FajrCallService.class);
        intent.setAction(FajrCallService.ACTION_MUTE);
        intent.putExtra("muted", muted);
        try {
            getContext().startService(intent);
        } catch (IllegalStateException ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void setSpeaker(PluginCall call) {
        boolean speaker = Boolean.TRUE.equals(call.getBoolean("speaker", true));
        Intent intent = new Intent(getContext(), FajrCallService.class);
        intent.setAction(FajrCallService.ACTION_SPEAKER);
        intent.putExtra("speaker", speaker);
        try {
            getContext().startService(intent);
        } catch (IllegalStateException ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void consumePendingTrigger(PluginCall call) {
        boolean pending = FajrAlarmStorage.consumePendingTrigger(getContext());
        JSObject ret = new JSObject();
        ret.put("pending", pending);
        call.resolve(ret);
    }

    @PluginMethod
    public void getLockScreenStatus(PluginCall call) {
        Context ctx = getContext();
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);

        boolean notificationsGranted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationsGranted = ContextCompat.checkSelfPermission(
                ctx,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;
        }

        boolean exactAlarmAllowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exactAlarmAllowed = am == null || am.canScheduleExactAlarms();
        }

        boolean fullScreenAllowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            fullScreenAllowed = nm == null || nm.canUseFullScreenIntent();
        }

        boolean dndAccessGranted = nm == null || nm.isNotificationPolicyAccessGranted();

        boolean batteryOptimizationIgnored = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            batteryOptimizationIgnored =
                pm == null || pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject ret = new JSObject();
        ret.put("notificationsGranted", notificationsGranted);
        ret.put("exactAlarmAllowed", exactAlarmAllowed);
        ret.put("fullScreenAllowed", fullScreenAllowed);
        ret.put("dndAccessGranted", dndAccessGranted);
        ret.put("batteryOptimizationIgnored", batteryOptimizationIgnored);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestLockScreenPermissions(PluginCall call) {
        Context ctx = getContext();
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    getActivity(),
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    REQ_NOTIFICATIONS
                );
                call.resolve();
                return;
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            if (nm != null && !nm.canUseFullScreenIntent()) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
                call.resolve();
                return;
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am != null && !am.canScheduleExactAlarms()) {
                Intent intent = new Intent(
                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
                call.resolve();
                return;
            }
        }

        if (nm != null && !nm.isNotificationPolicyAccessGranted()) {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }

        call.resolve();
    }

    @PluginMethod
    public void requestDndAccess(PluginCall call) {
        Context ctx = getContext();
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null && !nm.isNotificationPolicyAccessGranted()) {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(fallback);
        }
        call.resolve();
    }
}
