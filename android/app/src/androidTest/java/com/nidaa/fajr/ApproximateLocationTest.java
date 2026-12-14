package com.nidaa.fajr;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import android.Manifest;
import android.app.AlarmManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Criteria;
import android.location.Location;
import android.location.LocationManager;
import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.tasks.CancellationTokenSource;
import com.google.android.gms.tasks.Tasks;
import java.util.TimeZone;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ApproximateLocationTest {
    @Test @SuppressWarnings("deprecation")
    public void coarseOnlyPluginReturnsUnlistedCoordinates() throws Exception {
        assumeTrue("true".equals(InstrumentationRegistry.getArguments().getString("disposableEmulator")));
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals(PackageManager.PERMISSION_GRANTED, ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION));
        assertEquals(PackageManager.PERMISSION_DENIED, ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION));
        assertEquals(PackageManager.PERMISSION_DENIED, ctx.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION));
        LocationManager manager = ctx.getSystemService(LocationManager.class);
        String network = LocationManager.NETWORK_PROVIDER;
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            manager.addTestProvider(network, false, false, false, false, false, false, false,
                Criteria.POWER_LOW, Criteria.ACCURACY_COARSE);
            try {
                manager.setTestProviderEnabled(network, true);
                Location rural = new Location(network);
                rural.setLatitude(52.180217);
                rural.setLongitude(-1.574812);
                rural.setAccuracy(100);
                rural.setTime(System.currentTimeMillis());
                rural.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
                manager.setTestProviderLocation(network, rural);
                CountDownLatch result = new CountDownLatch(1);
                JSObject[] fix = { null };
                String[] error = { "No response from Android location provider" };
                scenario.onActivity(activity -> {
                    var plugin = (FajrCallPlugin) activity.getBridge().getPlugin("FajrCall").getInstance();
                    plugin.getApproximateLocation(new PluginCall(null, "FajrCall", "test", "getApproximateLocation", new JSObject()) {
                        @Override public void resolve(JSObject data) { fix[0] = data; result.countDown(); }
                        @Override public void reject(String message) { error[0] = message; result.countDown(); }
                    });
                });
                assertTrue(result.await(20, TimeUnit.SECONDS));
                assertNotNull(error[0], fix[0]);
                var details = fix[0].getJSObject("diagnostics");
                assertEquals("approximate granted", details.getString("permission"));
                assertFalse(details.has("latitude"));
                assertFalse(details.has("longitude"));
                assertNotNull(details.getString("source"));
                // Coarse permission deliberately perturbs the fix. No city data is consulted.
                float[] distance = new float[1];
                Location.distanceBetween(rural.getLatitude(), rural.getLongitude(), fix[0].getDouble("latitude"),
                    fix[0].getDouble("longitude"), distance);
                assertTrue("Unexpected coarse fix", distance[0] < 8000);
                // The user confirms a zone on the web side. No city name or database ID is passed.
                JSObject config = fix[0];
                config.put("timeZone", "Europe/London");
                config.put("method", "MWL");
                config.put("enabled", true);
                config.put("locationConfirmed", true);
                long expected = FajrTime.next(System.currentTimeMillis(), config.getDouble("latitude"),
                    config.getDouble("longitude"), TimeZone.getTimeZone("Europe/London"), "MWL", 0, "").at();
                long[] scheduled = { 0L };
                scenario.onActivity(activity -> {
                    var plugin = (FajrCallPlugin) activity.getBridge().getPlugin("FajrCall").getInstance();
                    plugin.configureDaily(new PluginCall(null, "FajrCall", "test", "configureDaily", config) {
                        @Override public void resolve(JSObject data) { scheduled[0] = data.optLong("scheduledAtMs"); }
                        @Override public void reject(String message) { fail(message); }
                    });
                });
                assertEquals(expected, scheduled[0]);
                var saved = ctx.createDeviceProtectedStorageContext().getSharedPreferences("nidaa_wake_v2", Context.MODE_PRIVATE);
                assertEquals(config.getDouble("latitude"), Double.parseDouble(saved.getString("lat", "")), 0.0);
                assertEquals(config.getDouble("longitude"), Double.parseDouble(saved.getString("lon", "")), 0.0);
                var alarms = ctx.getSystemService(AlarmManager.class);
                long deadline = SystemClock.elapsedRealtime() + 5000;
                while (alarms.getNextAlarmClock() == null && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(100);
                var next = alarms.getNextAlarmClock();
                assertNotNull(next);
                assertEquals(ctx.getPackageName(), next.getShowIntent().getCreatorPackage());
                assertEquals(expected, next.getTriggerTime());
            } finally {
                FajrAlarmStorage.disableDaily(ctx);
                manager.removeTestProvider(network);
            }
        }
    }
    @Test public void playServicesReturnsCoarseMockFixAfterSystemLocationIsEnabled() throws Exception {
        var instrumentation = InstrumentationRegistry.getInstrumentation();
        assumeTrue("true".equals(InstrumentationRegistry.getArguments().getString("googleApis")));
        Context ctx = instrumentation.getTargetContext();
        assertEquals(ConnectionResult.SUCCESS, GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx));
        assertEquals(PackageManager.PERMISSION_GRANTED, ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION));
        assertEquals(PackageManager.PERMISSION_DENIED, ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION));
        var gms = LocationServices.getFusedLocationProviderClient(ctx);
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            setLocationEnabled(false);
            try {
                CountDownLatch denied = new CountDownLatch(1);
                JSObject[] failure = {null};
                scenario.onActivity(activity -> {
                    var plugin = (FajrCallPlugin) activity.getBridge().getPlugin("FajrCall").getInstance();
                    plugin.getApproximateLocation(new PluginCall(null, "FajrCall", "off", "getApproximateLocation", new JSObject()) {
                        @Override public void reject(String message, String code, JSObject data) {
                            if ("LOCATION_OFF".equals(code)) failure[0] = data;
                            denied.countDown();
                        }
                    });
                });
                assertTrue(denied.await(5, TimeUnit.SECONDS));
                assertNotNull(failure[0]);
                assertEquals("off", failure[0].getString("location"));
            } finally {
                setLocationEnabled(true);
            }

            Tasks.await(gms.setMockMode(true), 15, TimeUnit.SECONDS);
            try {
                var injected = new Location("fused");
                injected.setLatitude(52.180217);
                injected.setLongitude(-1.574812);
                injected.setAccuracy(100);
                injected.setTime(System.currentTimeMillis());
                injected.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
                Tasks.await(gms.setMockLocation(injected), 15, TimeUnit.SECONDS);

                CountDownLatch response = new CountDownLatch(1);
                JSObject[] result = {null};
                String[] error = {"No response"};
                scenario.onActivity(activity -> {
                    var plugin = (FajrCallPlugin) activity.getBridge().getPlugin("FajrCall").getInstance();
                    plugin.getApproximateLocation(new PluginCall(null, "FajrCall", "retry", "getApproximateLocation", new JSObject()) {
                        @Override public void resolve(JSObject data) { result[0] = data; response.countDown(); }
                        @Override public void reject(String message, String code, JSObject data) {
                            error[0] = code + " " + data;
                            response.countDown();
                        }
                    });
                });
                assertTrue(response.await(20, TimeUnit.SECONDS));
                assertNotNull(error[0], result[0]);
                String provider = result[0].getJSObject("diagnostics").getString("source");
                assertTrue("Unexpected provider " + provider, "Play services".equals(provider) || "Play services cache".equals(provider) || "fused".equals(provider));

                // The OS fused provider may win the race. Check the exact Google request separately.
                var token = new CancellationTokenSource();
                try {
                    var playFix = Tasks.await(FajrCallPlugin.coarsePlayServicesFix(ctx, token.getToken(), 120_000), 15, TimeUnit.SECONDS);
                    assertNotNull("No fix through the Google Play services request", playFix);
                    float[] playDistance = new float[1];
                    Location.distanceBetween(injected.getLatitude(), injected.getLongitude(), playFix.getLatitude(),
                        playFix.getLongitude(), playDistance);
                    assertTrue("Unexpected Play services fix", playDistance[0] < 8000);
                } finally {
                    token.cancel();
                }
                float[] distance = new float[1];
                Location.distanceBetween(injected.getLatitude(), injected.getLongitude(), result[0].getDouble("latitude"),
                    result[0].getDouble("longitude"), distance);
                assertTrue("Unexpected coarse fix", distance[0] < 8000);
            } finally {
                Tasks.await(gms.setMockMode(false), 15, TimeUnit.SECONDS);
            }
        }
    }

    private static void setLocationEnabled(boolean enabled) throws Exception {
        var instrumentation = InstrumentationRegistry.getInstrumentation();
        var result = instrumentation.getUiAutomation().executeShellCommand("cmd location set-location-enabled " + enabled);
        try (var output = new android.os.ParcelFileDescriptor.AutoCloseInputStream(result)) {
            output.readAllBytes();
        }
        var manager = instrumentation.getTargetContext().getSystemService(LocationManager.class);
        long deadline = SystemClock.elapsedRealtime() + 5000;
        while (manager.isLocationEnabled() != enabled && SystemClock.elapsedRealtime() < deadline) {
            SystemClock.sleep(100);
        }
        assertEquals(enabled, manager.isLocationEnabled());
    }

}
