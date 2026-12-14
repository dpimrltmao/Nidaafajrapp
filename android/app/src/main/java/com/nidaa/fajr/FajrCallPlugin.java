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
import android.os.SystemClock;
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

import java.util.ArrayList;
import java.util.Locale;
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
    public void disableDaily(PluginCall call) {
        FajrAlarmStorage.setPreferences(getContext(), call.getBoolean("maximum", false),
            call.getBoolean("recitation", true));
        FajrAlarmStorage.disableDaily(getContext());
        call.resolve(status());
    }

    @PluginMethod
    public void configureDaily(PluginCall call) {
        Double latitude = call.getDouble("latitude");
        Double longitude = call.getDouble("longitude");
        String zone = call.getString("timeZone", "");
        int offset = call.getInt("offsetMinutes", 0);
        if (!call.getBoolean("locationConfirmed", false) || latitude == null || longitude == null ||
                !PrayerLocation.valid(latitude, longitude, zone) || offset < -30 || offset > 0) {
            FajrAlarmStorage.disableDaily(getContext());
            call.reject("Confirm valid coordinates and an Android time zone before scheduling.");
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
            call.getString("callerName"), call.getString("callerSubtitle"), call.getString("muezzin"),
            call.getBoolean("gentle", false), call.getInt("offsetMinutes", 0) < 0, call.getBoolean("maximum", false),
            call.getBoolean("recitation", true));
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
        WakeAudio.status(ctx, result);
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
            PermissionState state = getPermissionState("approximateLocation");
            if (state == PermissionState.GRANTED || state == PermissionState.DENIED) {
                afterLocationPermission(call);
            } else {
                requestPermissionForAlias("approximateLocation", call, "afterLocationPermission");
            }
        });
    }

    @PermissionCallback
    private void afterLocationPermission(PluginCall call) {
        if (getPermissionState("approximateLocation") != PermissionState.GRANTED) {
            call.reject("Location permission denied. Allow approximate location under Android app permissions.");
            return;
        }
        LocationManager manager = getContext().getSystemService(LocationManager.class);
        try {
            if (manager == null) {
                call.reject("No Android location service is available.");
            } else if (!LocationManagerCompat.isLocationEnabled(manager)) {
                call.reject("Turn on Location in Android settings.");
            } else {
                new LocationRequest(call).start(manager);
            }
        } catch (SecurityException e) {
            call.reject("Android restricted location access. Check app permissions.");
        }
    }

    // One main-thread completion per request. A stalled fused provider must not block network fixes.
    private final class LocationRequest {
        private final PluginCall call;
        private final Handler handler = new Handler(Looper.getMainLooper());
        private final ArrayList<CancellationSignal> signals = new ArrayList<>();
        private int outstanding;
        private boolean done;
        private final Runnable timeout = () -> fail("Location timed out. Check your connection and location settings.");

        LocationRequest(PluginCall call) { this.call = call; }

        void start(LocationManager manager) {
            ArrayList<String> providers = new ArrayList<>();
            if (Build.VERSION.SDK_INT >= 31) providers.add(LocationManager.FUSED_PROVIDER);
            providers.add(LocationManager.NETWORK_PROVIDER);
            providers.removeIf(name -> {
                try { return !manager.isProviderEnabled(name); }
                catch (IllegalArgumentException | SecurityException unavailable) { return true; }
            });
            outstanding = providers.size();
            if (outstanding == 0) {
                fail("No approximate location provider is enabled.");
                return;
            }
            handler.postDelayed(timeout, 15_000);
            for (String provider : providers) {
                if (done) break;
                CancellationSignal signal = new CancellationSignal();
                signals.add(signal);
                try {
                    LocationManagerCompat.getCurrentLocation(manager, provider, signal,
                        ContextCompat.getMainExecutor(getContext()), fix -> {
                            if (done) return;
                            if (fix == null || !PrayerLocation.usableFix(
                                    SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos(),
                                    fix.getLatitude(), fix.getLongitude())) {
                                unavailable();
                                return;
                            }
                            finish();
                            JSObject result = new JSObject();
                            result.put("latitude", fix.getLatitude());
                            result.put("longitude", fix.getLongitude());
                            call.resolve(result);
                        });
                } catch (RuntimeException unavailable) {
                    unavailable();
                }
            }
        }

        private void unavailable() {
            if (--outstanding == 0) fail("No recent approximate location available.");
        }

        private void fail(String message) {
            if (done) return;
            finish();
            call.reject(message);
        }

        private void finish() {
            done = true;
            handler.removeCallbacks(timeout);
            for (CancellationSignal signal : signals) signal.cancel();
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
    public void openSoundSettings(PluginCall call) {
        openSettings(new Intent(Settings.ACTION_SOUND_SETTINGS));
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
