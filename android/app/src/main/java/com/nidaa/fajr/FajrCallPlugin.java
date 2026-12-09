package com.nidaa.fajr;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.hardware.SensorManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.Arrays;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;

@CapacitorPlugin(name = "FajrCall", permissions = {
    @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS}),
    @Permission(alias = "approximateLocation", strings = {Manifest.permission.ACCESS_COARSE_LOCATION}),
    @Permission(alias = "physicalActivity", strings = {Manifest.permission.ACTIVITY_RECOGNITION})
})
public class FajrCallPlugin extends Plugin {
    @Override public void load() {
        FajrCallService.createChannel(getContext());
        FajrAlarmStorage.reconcile(getContext(), true);
    }

    @PluginMethod
    public void configureDaily(PluginCall call) {
        Double latitude = call.getDouble("latitude");
        Double longitude = call.getDouble("longitude");
        String zone = call.getString("timeZone", "");
        int offset = call.getInt("offsetMinutes", 0);
        if (latitude == null || longitude == null || !Double.isFinite(latitude) || !Double.isFinite(longitude)
                || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || offset < -30 || offset > 0
                || !Arrays.asList(TimeZone.getAvailableIDs()).contains(zone)) {
            call.reject("Invalid Fajr schedule settings");
            return;
        }
        Context ctx = getContext();
        if (!FajrAlarmStorage.configure(ctx, call.getBoolean("enabled", false), latitude, longitude,
                zone, call.getString("method", "ISNA"), offset, voice(call), call.getBoolean("callback", false))) {
            call.reject("Could not save the Fajr schedule");
            return;
        }
        call.resolve(status());
    }

    @PluginMethod
    public void scheduleTest(PluginCall call) {
        // Capacitor's getDouble ignores Long, which Android JSON uses for JS epoch milliseconds.
        Long time = readTestTrigger(call.getData().opt("triggerAtMs"), System.currentTimeMillis());
        if (time == null) {
            call.reject("Choose a future time for the test call");
            return;
        }
        Context ctx = getContext();
        if (!FajrAlarmStorage.exactAllowed(ctx)) {
            call.reject("Allow Alarms & reminders in Android settings, then start Fast Fajr again.");
            return;
        }
        if (!FajrAlarmStorage.schedule(ctx, FajrAlarmStorage.TEST, time, "", voice(call), false)) {
            call.reject("Android did not register the Fast Fajr alarm. Please try again.");
            return;
        }
        call.resolve(status());
    }

    static Long readTestTrigger(Object value, long now) {
        if (!(value instanceof Number number)) return null;
        double time = number.doubleValue();
        if (!Double.isFinite(time) || time != Math.rint(time) || time <= now || time > now + 48 * 3_600_000L) {
            return null;
        }
        return number.longValue();
    }

    @PluginMethod
    public void testNow(PluginCall call) {
        FajrAlarmStorage.Alarm alarm = new FajrAlarmStorage.Alarm(UUID.randomUUID().toString(),
            FajrAlarmStorage.TEST, System.currentTimeMillis(), "", voice(call), false);
        bridge.executeOnMainThread(() -> {
            if (FajrCallService.start(getContext(), alarm, true)) call.resolve();
            else call.reject("Android could not start the test call. Finish the active wake-up and try again.");
        });
    }

    @PluginMethod
    public void cancelTest(PluginCall call) {
        FajrAlarmStorage.cancel(getContext(), FajrAlarmStorage.TEST);
        call.resolve(status());
    }

    @PluginMethod
    public void cancelCallback(PluginCall call) {
        FajrAlarmStorage.cancel(getContext(), FajrAlarmStorage.CALLBACK);
        call.resolve(status());
    }

    private FajrAlarmStorage.Voice voice(PluginCall call) {
        return new FajrAlarmStorage.Voice(
            call.getString("callerName"), call.getString("callerSubtitle"), call.getString("muezzin"));
    }

    @Override protected void handleOnResume() {
        FajrAlarmStorage.reconcile(getContext(), false);
    }

    @PluginMethod
    public void getLockScreenStatus(PluginCall call) {
        FajrAlarmStorage.reconcile(getContext(), false);
        call.resolve(status());
    }

    private JSObject status() {
        Context ctx = getContext();
        NotificationManager manager = ctx.getSystemService(NotificationManager.class);
        PowerManager power = ctx.getSystemService(PowerManager.class);
        boolean channelEnabled = true;
        boolean channelHigh = true;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = manager.getNotificationChannel(FajrCallService.CHANNEL);
            channelEnabled = channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
            channelHigh = channelEnabled && channel.getImportance() >= NotificationManager.IMPORTANCE_HIGH;
        }
        JSObject result = new JSObject();
        result.put("notificationsGranted", NotificationManagerCompat.from(ctx).areNotificationsEnabled() && channelEnabled);
        result.put("channelHigh", channelHigh);
        result.put("fullScreenAllowed", Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent());
        result.put("exactAlarmAllowed", FajrAlarmStorage.exactAllowed(ctx));
        result.put("batteryOptimizationIgnored", power.isIgnoringBatteryOptimizations(ctx.getPackageName()));
        result.put("scheduledAtMs", FajrAlarmStorage.scheduledAt(ctx, FajrAlarmStorage.DAILY));
        result.put("testAtMs", FajrAlarmStorage.scheduledAt(ctx, FajrAlarmStorage.TEST));
        result.put("callbackAtMs", FajrAlarmStorage.scheduledAt(ctx, FajrAlarmStorage.CALLBACK));
        var sensor = FajrStepSensors.find(ctx.getSystemService(SensorManager.class));
        result.put("stepTracking", FajrStepSensors.availability(ctx, sensor).name().toLowerCase(Locale.ROOT));
        result.put("history", FajrAlarmStorage.history(ctx));
        return result;
    }

    @PluginMethod
    public void getApproximateLocation(PluginCall call) {
        bridge.executeOnMainThread(() -> {
            if (getPermissionState("approximateLocation") == PermissionState.GRANTED) {
                afterLocationPermission(call);
            } else {
                requestPermissionForAlias("approximateLocation", call, "afterLocationPermission");
            }
        });
    }

    @PermissionCallback
    private void afterLocationPermission(PluginCall call) {
        if (getPermissionState("approximateLocation") != PermissionState.GRANTED) {
            call.reject("Location permission was not granted.");
            return;
        }
        Context context = getContext();
        LocationManager manager = context.getSystemService(LocationManager.class);
        if (manager == null || !LocationManagerCompat.isLocationEnabled(manager)) {
            call.reject("Android location is turned off.");
            return;
        }
        String provider = Build.VERSION.SDK_INT >= 31 && manager.isProviderEnabled(LocationManager.FUSED_PROVIDER)
            ? LocationManager.FUSED_PROVIDER : LocationManager.NETWORK_PROVIDER;
        if (!manager.isProviderEnabled(provider)) {
            call.reject("Approximate location is unavailable on this device.");
            return;
        }
        Handler handler = new Handler(Looper.getMainLooper());
        CancellationSignal cancellation = new CancellationSignal();
        Runnable timeout = () -> {
            cancellation.cancel();
            call.reject("The approximate location request timed out.");
        };
        handler.postDelayed(timeout, 8_000);
        try {
            LocationManagerCompat.getCurrentLocation(manager, provider, cancellation,
                ContextCompat.getMainExecutor(context), location -> {
                    handler.removeCallbacks(timeout);
                    if (cancellation.isCanceled()) return;
                    if (location == null) {
                        call.reject("Approximate location is unavailable right now.");
                        return;
                    }
                    JSObject result = new JSObject();
                    result.put("latitude", location.getLatitude());
                    result.put("longitude", location.getLongitude());
                    call.resolve(result);
                });
        } catch (SecurityException | IllegalArgumentException exception) {
            handler.removeCallbacks(timeout);
            cancellation.cancel();
            call.reject("Approximate location is unavailable right now.");
        }
    }

    @PluginMethod
    public void requestStepPermission(PluginCall call) {
        bridge.executeOnMainThread(() -> {
            Context ctx = getContext();
            var sensor = FajrStepSensors.find(ctx.getSystemService(SensorManager.class));
            if (FajrStepSensors.availability(ctx, sensor) != FajrStepCounter.Availability.PERMISSION_REQUIRED) {
                call.resolve(status());
                return;
            }
            if (getPermissionState("physicalActivity") == PermissionState.DENIED) {
                openSettings(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + ctx.getPackageName())));
                call.resolve(status());
            } else {
                requestPermissionForAlias("physicalActivity", call, "afterStepPermission");
            }
        });
    }

    @PermissionCallback
    private void afterStepPermission(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void requestLockScreenPermissions(PluginCall call) {
        bridge.executeOnMainThread(() -> requestNextPermission(call));
    }

    private void requestNextPermission(PluginCall call) {
        Context ctx = getContext();
        NotificationManager manager = ctx.getSystemService(NotificationManager.class);
        Uri packageUri = Uri.parse("package:" + ctx.getPackageName());
        if (Build.VERSION.SDK_INT >= 31 && !FajrAlarmStorage.exactAllowed(ctx)) {
            openSettings(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri));
        } else if (Build.VERSION.SDK_INT >= 33 && (getPermissionState("notifications") == PermissionState.PROMPT
                || getPermissionState("notifications") == PermissionState.PROMPT_WITH_RATIONALE)) {
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        } else if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) {
            if (Build.VERSION.SDK_INT >= 26) {
                openSettings(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName()));
            } else {
                openSettings(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri));
            }
        } else if (Build.VERSION.SDK_INT >= 26 &&
                manager.getNotificationChannel(FajrCallService.CHANNEL).getImportance()
                    < NotificationManager.IMPORTANCE_HIGH) {
            openSettings(new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName())
                .putExtra(Settings.EXTRA_CHANNEL_ID, FajrCallService.CHANNEL));
        } else if (Build.VERSION.SDK_INT >= 34 && !manager.canUseFullScreenIntent()) {
            openSettings(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, packageUri));
        }
        call.resolve();
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        openSettings(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    private void openSettings(Intent intent) {
        try {
            getActivity().startActivity(intent);
        } catch (android.content.ActivityNotFoundException exception) {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())));
        }
    }
}
