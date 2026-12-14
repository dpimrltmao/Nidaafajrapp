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
}
