package com.nidaa.fajr;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import android.Manifest;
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
            } finally {
                manager.removeTestProvider(network);
            }
        }
    }
}
